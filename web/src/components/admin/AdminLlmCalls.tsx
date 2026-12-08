import { Fragment, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  api,
  type Accountant,
  type AdminClient,
  type CacheMapPart,
  type CacheMapPartStatus,
  type CacheMapView,
  type LlmCallDetail,
  type LlmCallPayload,
  type LlmCallSummary,
} from '../../api';
import { displayClientName, formatTimestamp, formatUsd, humanizePurpose, LOCALE } from '../../format';
import { useT } from '../../i18n';
import { CopyButton } from '../CopyButton';
import { callDetailsText, callLinkOf, withNamedIds } from '../callLink';
import { callTurnsOf, type AnswerItem } from '../callTurns';
import { DocumentPane, isTwoPane, useDocumentOf } from '../DocumentPane';
import { Dropdown } from '../Dropdown';
import { MarkdownPane } from '../MarkdownPane';
import { payloadLinesOf, payloadRunsOf, payloadSummaryOf, type PayloadMark } from '../sentPayload';
import { querySectionsOf, sectionItemCountOf, sectionPartsOf, type SectionPart } from '../querySections';
import { directedLinesOf } from '../textDirection';
import { cacheWriteCost, cacheWriteLines, fullPriceInputTokens, type CacheWriteLine } from '../tokens';
import { MODEL_LABELS } from './shared';

const PAGE_SIZE = 50;

/** Input (full price only) / output / thinking / cached / cache-write: every part that has its own price. */
function tokensCell(c: LlmCallSummary): string {
  const f = (n: number) => n.toLocaleString(LOCALE);
  return `${f(fullPriceInputTokens(c))} / ${f(c.outputTokens)} / ${f(c.thinkingTokens)} / ${f(c.cachedTokens)} / ${f(c.cacheWriteTokens ?? 0)}`;
}

/** USD per 1M tokens, from the stored per-single-token rate. */
function perMillion(rate: number | null): string {
  return rate === null ? '—' : `$${(rate * 1_000_000).toFixed(3)}`;
}

/** Token counts of a call or of one of its turns; inputTokens is the whole prompt. */
type TileCounts = {
  inputTokens: number;
  outputTokens: number;
  thinkingTokens: number;
  cachedTokens: number;
  cacheWriteTokens?: number | null;
  cacheWrite5mTokens?: number | null;
  cacheWrite1hTokens?: number | null;
};
type TilePrices = Pick<
  LlmCallSummary,
  | 'inputPricePerToken'
  | 'outputPricePerToken'
  | 'thinkingPricePerToken'
  | 'cachedPricePerToken'
  | 'cacheWritePricePerToken'
  | 'cacheWrite5mPricePerToken'
  | 'cacheWrite1hPricePerToken'
  | 'cacheTtl'
>;
type TileKey = 'inputTokens' | 'outputTokens' | 'thinkingTokens' | 'cachedTokens' | 'cacheWriteTokens';

/** One token kind of a tiles row. The cache-write kind carries a line per lifetime: a call can write with both, each at its own rate. */
type TilePart = { key: TileKey; count: number; rate: number | null; lines?: CacheWriteLine[] };

/** The five token kinds of a tiles row: count and price each. The input count is only the tokens billed at the input price. */
function tileParts(counts: TileCounts, prices: TilePrices): TilePart[] {
  return [
    { key: 'cachedTokens', count: counts.cachedTokens, rate: prices.cachedPricePerToken },
    { key: 'cacheWriteTokens', count: counts.cacheWriteTokens ?? 0, rate: prices.cacheWritePricePerToken ?? null, lines: cacheWriteLines(counts, prices) },
    { key: 'inputTokens', count: fullPriceInputTokens(counts), rate: prices.inputPricePerToken },
    { key: 'thinkingTokens', count: counts.thinkingTokens, rate: prices.thinkingPricePerToken },
    { key: 'outputTokens', count: counts.outputTokens, rate: prices.outputPricePerToken },
  ];
}

/** What a tile's tokens cost: count times price, or the sum of its lifetime lines; null when a price was not recorded. */
function tilePartCost(part: TilePart): number | null {
  if (part.lines && part.lines.length > 0) return cacheWriteCost(part.lines);
  return part.rate === null ? null : part.count * part.rate;
}

/** The same as text: "$0" for nothing, a dash when the price was not recorded. */
function tileCostText(part: TilePart): string {
  const cost = tilePartCost(part);
  if (cost === null) return '—';
  return part.count === 0 ? '$0' : formatUsd(cost);
}

/** One turn's cost: the sum of its five tile costs; null when a kind with tokens has no price. */
function turnCost(counts: TileCounts, prices: TilePrices): number | null {
  let sum = 0;
  for (const part of tileParts(counts, prices)) {
    if (part.count === 0) continue;
    const cost = tilePartCost(part);
    if (cost === null) return null;
    sum += cost;
  }
  return sum;
}

/**
 * One row of six tiles (openspec `token-tiles-cost-and-per-turn`): the five
 * token kinds, each with its count, what those tokens cost and the price per
 * million, then the cost of the whole row. Used for the whole call and for
 * each turn of a multi-turn call.
 */
function TokenTiles({
  counts,
  prices,
  cost,
  costLabel,
  costNote,
  cacheTtl,
  small,
}: {
  counts: TileCounts;
  prices: TilePrices;
  cost: number | null;
  costLabel: string;
  costNote?: string;
  /** The cache lifetime line of the cache-write tile; left out on turn rows. */
  cacheTtl?: LlmCallSummary['cacheTtl'];
  small?: boolean;
}) {
  const { t } = useT();
  return (
    <div className={`llm-meta-tiles${small ? ' llm-meta-tiles-small' : ''}`}>
      {tileParts(counts, prices).map((part) => (
        <div key={part.key} className="llm-meta-tile">
          <span className="stat-label">{t[part.key]}</span>
          <span className="llm-meta-value">{part.count.toLocaleString(LOCALE)}</span>
          <span className="llm-meta-cost" dir="ltr">
            {tileCostText(part)}
          </span>
          {part.lines && part.lines.length > 0 ? (
            // Written tokens: one line per lifetime, each with its count and its own price.
            part.lines.map((line) => (
              <span key={line.ttl} className="llm-meta-sub">
                {line.ttl === '1h' ? t.cacheTtl1h : t.cacheTtl5m}: <span dir="ltr">{line.tokens.toLocaleString(LOCALE)}</span> ·{' '}
                <span dir="ltr">
                  {perMillion(line.rate)} {t.adminLlmCallPerMillion}
                </span>
              </span>
            ))
          ) : (
            <>
              <span className="llm-meta-sub" dir="ltr">
                {perMillion(part.rate)} {t.adminLlmCallPerMillion}
              </span>
              {part.key === 'cacheWriteTokens' && cacheTtl !== undefined && (
                <span className="llm-meta-sub">
                  {t.cacheTtlLabel}: {cacheTtl === '1h' ? t.cacheTtl1h : cacheTtl === '5m' ? t.cacheTtl5m : '—'}
                </span>
              )}
            </>
          )}
        </div>
      ))}
      <div className="llm-meta-tile llm-meta-tile-total">
        <span className="stat-label">{costLabel}</span>
        <span className="llm-meta-value" dir="ltr">
          {cost !== null ? formatUsd(cost) : '—'}
        </span>
        {costNote && <span className="llm-meta-sub">{costNote}</span>}
      </div>
    </div>
  );
}

/**
 * The text of one request turn as the model saw it: its text parts joined,
 * binary parts as their logged placeholder ({mimeType, sizeBytes}).
 */
function turnText(entry: unknown): string {
  if (typeof entry === 'string') return entry;
  const e = entry as { parts?: unknown };
  if (!Array.isArray(e?.parts)) return JSON.stringify(entry, null, 2);
  const pieces = e.parts.map((p) => {
    const part = p as { text?: unknown; inlineData?: { mimeType?: string; sizeBytes?: number } };
    if (typeof part.text === 'string') return part.text;
    if (part.inlineData) return `[${part.inlineData.mimeType ?? 'binary'} · ${part.inlineData.sizeBytes ?? '?'} bytes]`;
    return JSON.stringify(p);
  });
  return pieces.join('\n\n');
}

/**
 * Splits the request's `contents` into the conversation history (every turn
 * but the last — only multi-turn requests have one) and the query (the last
 * turn, the one the answer replies to). A string request is a single query.
 */
function splitContents(contents: unknown): { history: { role: string; text: string }[]; query: string } {
  if (Array.isArray(contents) && contents.length > 0) {
    const turns = contents.map((entry) => ({
      role: typeof (entry as { role?: unknown })?.role === 'string' ? ((entry as { role: string }).role) : 'user',
      text: turnText(entry),
    }));
    const last = turns[turns.length - 1]!;
    return { history: turns.slice(0, -1), query: last.text };
  }
  if (typeof contents === 'string') return { history: [], query: contents };
  return { history: [], query: JSON.stringify(contents, null, 2) };
}

/** Pretty-prints when the text is JSON (structured-output responses); leaves prose untouched. */
function maybePrettyJson(text: string): { text: string; isJson: boolean } {
  try {
    return { text: JSON.stringify(JSON.parse(text), null, 2), isJson: true };
  } catch {
    return { text, isJson: false };
  }
}

interface DeclaredTool {
  name: string;
  description: string;
  parameters: unknown;
}

/** The tools a logged request offered (`config.tools[].functionDeclarations`); [] for a form-answer call. */
function declaredToolsOf(tools: unknown): DeclaredTool[] {
  if (!Array.isArray(tools)) return [];
  return tools.flatMap((t) => {
    const declarations = (t as { functionDeclarations?: unknown })?.functionDeclarations;
    if (!Array.isArray(declarations)) return [];
    return declarations.map((d) => {
      const decl = d as { name?: unknown; description?: unknown; parametersJsonSchema?: unknown; parameters?: unknown };
      return { name: String(decl.name ?? ''), description: String(decl.description ?? ''), parameters: decl.parametersJsonSchema ?? decl.parameters ?? {} };
    });
  });
}

/**
 * The items of a tool-call answer: a JSON list of calls ({name, args, turn?,
 * result?}) and, since the loop, text turns ({turn, text}); null when the
 * response is anything else.
 */
function answerItemsOf(responseText: string): AnswerItem[] | null {
  try {
    const parsed = JSON.parse(responseText) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    const items: AnswerItem[] = [];
    for (const c of parsed) {
      if (typeof c !== 'object' || c === null) return null;
      const o = c as { name?: unknown; args?: unknown; turn?: unknown; result?: unknown; text?: unknown };
      const turn = typeof o.turn === 'number' ? { turn: o.turn } : {};
      if (typeof o.name === 'string' && 'args' in o) items.push({ kind: 'call', name: o.name, args: o.args, ...turn, ...(typeof o.result === 'string' ? { result: o.result } : {}) });
      else if (typeof o.text === 'string') items.push({ kind: 'text', text: o.text, ...turn });
      else return null;
    }
    return items.some((i) => i.kind === 'call') ? items : null;
  } catch {
    return null;
  }
}

/** The loop rule a logged request carried (`request.continuation`): the terminal tools, the turn cap and (newer rows) the corrective note sent after a turn without calls; older rows name the closing tool (`untilTool`). */
function continuationOf(value: unknown): { terminalTools: string[]; maxTurns: number; correctiveNote: string | null } | null {
  const c = value as { untilTool?: unknown; terminalTools?: unknown; maxTurns?: unknown; correctiveNote?: unknown } | null | undefined;
  if (!c || typeof c !== 'object' || typeof c.maxTurns !== 'number') return null;
  const correctiveNote = typeof c.correctiveNote === 'string' ? c.correctiveNote : null;
  if (Array.isArray(c.terminalTools)) return { terminalTools: c.terminalTools.map(String), maxTurns: c.maxTurns, correctiveNote };
  if (typeof c.untilTool === 'string') return { terminalTools: [c.untilTool], maxTurns: c.maxTurns, correctiveNote };
  return null;
}

/**
 * One scrollable text pane of the drill-down (input / schema / response /
 * system instruction): tinted background per field so boundaries are obvious,
 * its own scrollbar, and a copy button pinned to the corner the text doesn't
 * start in.
 */
function CallPane({
  tone,
  text,
  ltr,
  mono,
  byLine,
  copyTitle,
  noCopy,
}: {
  tone: string;
  text: string;
  ltr?: boolean;
  /** JSON schema panes: the monospaced code font. Other panes read in the app's text face. */
  mono?: boolean;
  /** Query text: each line gets its own direction (`BidiText`) instead of one direction for the pane. */
  byLine?: boolean;
  copyTitle: string;
  noCopy?: boolean;
}) {
  return (
    <div className={`llm-pane-wrap ${ltr ? 'llm-pane-copy-right' : 'llm-pane-copy-left'}`}>
      {!noCopy && <CopyButton text={text} title={copyTitle} />}
      {byLine ? (
        <pre className={`llm-pane llm-pane-${tone}`}>
          <BidiText text={text} />
        </pre>
      ) : (
        <pre
          className={`llm-pane llm-pane-${tone} ${mono ? 'llm-pane-mono' : ''}`}
          dir={ltr ? 'ltr' : 'auto'}
          style={{ textAlign: ltr ? 'left' : 'right' }}
        >
          {text}
        </pre>
      )}
    </div>
  );
}

/**
 * A text that mixes Hebrew and English, line by line (openspec
 * `llm-call-modal-card-text-direction`): each line has its own direction, set
 * by its words, and a piece in the other direction is isolated so it cannot
 * move the words around it. The characters are the model's own, unchanged.
 */
function BidiText({ text }: { text: string }) {
  const lines = useMemo(() => directedLinesOf(text), [text]);
  return (
    <>
      {lines.map((line, i) => (
        <span key={i} className="llm-line" dir={line.dir}>
          {line.runs.map((run, j) =>
            run.isolate ? (
              <bdi key={j} dir={run.isolate}>
                {run.text}
              </bdi>
            ) : (
              run.text
            ),
          )}
        </span>
      ))}
    </>
  );
}

/** One part of a section body: plain lines, a card, or a card that holds inner parts (the files of one message). */
function SectionPartView({ part, alt, inner }: { part: SectionPart; alt: boolean; inner?: boolean }) {
  if (part.kind === 'text') {
    return (
      <pre className="llm-query-item-text">
        <BidiText text={part.text} />
      </pre>
    );
  }
  // Only inner cards have shades (openspec `llm-call-modal-card-dark-background`); a top-level card is always dark.
  const className = `llm-query-item${inner ? ' llm-query-item-inner' : ''}${inner && alt ? ' llm-query-item-alt' : ''}`;
  if (!part.parts) {
    return (
      <pre className={className}>
        <BidiText text={part.text} />
      </pre>
    );
  }
  let innerCount = 0;
  return (
    <div className={className}>
      {part.parts.map((p, i) => (
        // Shades alternate over the inner cards only, so plain lines between two cards do not break the pattern.
        <SectionPartView key={i} part={p} alt={p.kind === 'item' && innerCount++ % 2 === 1} inner />
      ))}
    </div>
  );
}

/**
 * The text of an open section (openspec `llm-call-modal-section-cards`): a
 * section that holds repeated items shows one card per item, the text inside
 * unchanged; any other section is the one pane it was.
 */
function SectionBody({ name, body, copyTitle }: { name: string; body: string; copyTitle: string }) {
  const parts = useMemo(() => sectionPartsOf(name, body), [name, body]);
  if (!parts.some((p) => p.kind === 'item')) return <CallPane tone="input" text={body} byLine copyTitle={copyTitle} noCopy />;
  return (
    <div className="llm-query-items">
      {parts.map((part, i) => (
        <SectionPartView key={i} part={part} alt={false} />
      ))}
    </div>
  );
}

/**
 * A prompt text section by section (openspec `llm-call-modal-query-sections`):
 * one collapsible box per section the model received, closed at first, each
 * with its name, its size (its cards, or its lines when it has no cards) and its own copy button; text outside the
 * sections stays visible in its place. A text with no sections is one plain pane.
 */
function QueryPane({ text }: { text: string }) {
  const { t } = useT();
  const blocks = useMemo(() => querySectionsOf(text), [text]);
  // Counted for every section, so a closed one shows its number of cards too.
  const itemCounts = useMemo(() => blocks.map((b) => (b.kind === 'section' ? sectionItemCountOf(b.name, b.body) : 0)), [blocks]);
  const sectionIndexes = useMemo(() => blocks.flatMap((b, i) => (b.kind === 'section' ? [i] : [])), [blocks]);
  const [open, setOpen] = useState<ReadonlySet<number>>(new Set());
  useEffect(() => setOpen(new Set()), [text]);

  if (sectionIndexes.length === 0) return <CallPane tone="input" text={text} byLine copyTitle={t.copyText} />;

  const allOpen = sectionIndexes.every((i) => open.has(i));
  const toggle = (i: number) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (!next.delete(i)) next.add(i);
      return next;
    });

  return (
    <div className="llm-query-sections">
      <div className="llm-query-bar">
        <button type="button" className="btn btn-ghost" onClick={() => setOpen(allOpen ? new Set() : new Set(sectionIndexes))}>
          {allOpen ? t.adminLlmCallSectionsCloseAll : t.adminLlmCallSectionsOpenAll}
        </button>
        <CopyButton text={text} label={t.adminLlmCallQueryCopyAll} />
      </div>
      {blocks.map((block, i) =>
        block.kind === 'text' ? (
          <CallPane key={i} tone="input" text={block.text} byLine copyTitle={t.copyText} />
        ) : (
          <details key={i} className="llm-query-section" open={open.has(i)}>
            {/* The open state lives in React so "open all" can drive it: the native toggle is cancelled. */}
            <summary
              onClick={(e) => {
                e.preventDefault();
                toggle(i);
              }}
            >
              <span className="llm-query-section-name mono" dir="ltr">
                {block.name}
              </span>
              <span className="muted llm-query-section-size">{itemCounts[i]! > 0 ? t.adminLlmCallSectionItems(itemCounts[i]!) : t.adminLlmCallSectionLines(block.lines)}</span>
              {/* Copies the section as the model received it, border lines included; the click does not toggle the box. */}
              <span className="llm-query-section-copy" onClick={(e) => e.stopPropagation()}>
                <CopyButton text={block.raw} title={t.copyText} />
              </span>
            </summary>
            {open.has(i) && <SectionBody name={block.name} body={block.body} copyTitle={t.copyText} />}
          </details>
        ),
      )}
    </div>
  );
}

/**
 * One titled part of the call modal (the raw usage report, the system
 * instruction, the query, the answer…) as a box that opens and closes with a
 * click on its title row — the look of a query section (openspec
 * `llm-call-modal-collapsible-sections`). The body is built only while the box
 * is open; `action` sits at the end of the title row and its click does not
 * toggle the box.
 */
function ModalSection({ title, defaultOpen = false, action, children }: { title: ReactNode; defaultOpen?: boolean; action?: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <details className="llm-modal-section" open={open}>
      {/* The open state lives in React, like the query sections: the native toggle is cancelled. */}
      <summary
        onClick={(e) => {
          e.preventDefault();
          setOpen((prev) => !prev);
        }}
      >
        <span className="llm-modal-section-title">{title}</span>
        {action && (
          <span className="llm-query-section-copy" onClick={(e) => e.stopPropagation()}>
            {action}
          </span>
        )}
      </summary>
      {open && <div className="llm-modal-section-body">{children}</div>}
    </details>
  );
}

/** The stage whose calls store the request body as sent (the server's SENT_BODY_PURPOSES). */
const RAW_PAYLOAD_PURPOSE = 'planner';

/**
 * The cache map of a planner call's first turn (openspec
 * `planner-cache-block-map`): where the read from the prompt cache ended, the
 * first part that was not read, and every part of the request with its
 * status — a colour and the same status as text.
 */
function CacheMapSection({ map }: { map: CacheMapView }) {
  const { t } = useT();
  if (map.state === 'pending') return <p className="muted">{t.cacheMapPending}</p>;
  if (map.state === 'failed') {
    return (
      <div className="error-banner">
        {t.cacheMapFailed}
        {map.error && (
          <>
            : <span dir="ltr">{map.error}</span>
          </>
        )}
      </div>
    );
  }
  const statusLabel: Record<CacheMapPartStatus, string> = {
    read: t.cacheMapStatusRead,
    stored_1h: t.cacheMapStatusStored1h,
    stored_5m: t.cacheMapStatusStored5m,
    not_stored: t.cacheMapStatusNotStored,
  };
  const nameOf = (part: CacheMapPart): string =>
    part.kind === 'tools' ? t.cacheMapTools(part.name) : part.kind === 'instructions' ? t.cacheMapInstructions : t.cacheMapBlock(part.block ?? 0);
  const blockCount = map.parts.filter((p) => p.kind === 'input').length;
  const summary =
    map.readEnd.kind === 'none'
      ? t.cacheMapReadEndNone
      : map.readEnd.kind === 'instructions'
        ? t.cacheMapReadEndInstructions
        : t.cacheMapReadEndInput(map.readEnd.block ?? 0, blockCount);
  return (
    <div className="cache-map">
      <p className="cache-map-summary">{summary}</p>
      <p className="cache-map-summary">
        {map.firstMissed ? (
          <>
            {t.cacheMapFirstMissed}: <strong>{nameOf(map.firstMissed)}</strong>
            {map.firstMissed.kind === 'input' && map.firstMissed.name && (
              <>
                {' — '}
                <span dir="auto">{map.firstMissed.name}</span>
              </>
            )}
          </>
        ) : (
          t.cacheMapAllRead
        )}
      </p>
      <dl className="detail-grid llm-meta-grid cache-map-numbers">
        <div>
          <dt>{t.cacheMapReadTokens}</dt>
          <dd>{map.readTokens.toLocaleString(LOCALE)}</dd>
        </div>
        <div>
          <dt>{t.cacheMapCountedTokens}</dt>
          <dd>{map.countedTokens !== null ? map.countedTokens.toLocaleString(LOCALE) : '—'}</dd>
        </div>
        <div>
          <dt>{t.cacheMapCountRequests}</dt>
          <dd>{map.source === 'usage' ? `0 · ${t.cacheMapFromUsage}` : map.countRequests}</dd>
        </div>
      </dl>
      <p className="cache-map-legend muted">
        <span className="cache-map-mark">{t.cacheMapMark}</span> {t.cacheMapMarkLegend}
      </p>
      <ol className="cache-map-parts">
        {map.parts.map((part, i) => (
          <li key={i} className={`cache-map-part cache-map-${part.status}${part.mark ? ' cache-map-marked' : ''}`}>
            <span className="cache-map-status">{statusLabel[part.status]}</span>
            <span className="cache-map-name">{nameOf(part)}</span>
            <span className="cache-map-label" dir="auto">
              {part.kind === 'input' ? part.name : part.kind === 'instructions' && part.tokens !== null ? t.cacheMapToolsAndInstructions : ''}
            </span>
            {part.mark && <span className="cache-map-mark">{part.mark === '1h' ? t.cacheMapMark1h : t.cacheMapMark5m}</span>}
            <span className="cache-map-tokens" dir="ltr" title={t.cacheMapTokensTitle}>
              {part.kind === 'tools' ? '' : part.tokens !== null ? part.tokens.toLocaleString(LOCALE) : '—'}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/**
 * The bodies asked for, by call id: closing and reopening the section (or a
 * second mount) asks the server once. A failed load is forgotten, so "retry"
 * asks again. A few calls only — a body is as large as the query.
 */
const payloadCache = new Map<string, Promise<LlmCallPayload>>();
function payloadOf(callId: string): Promise<LlmCallPayload> {
  const known = payloadCache.get(callId);
  if (known) return known;
  if (payloadCache.size >= 4) payloadCache.clear();
  const asked = api.adminGetLlmCallPayload(callId);
  payloadCache.set(callId, asked);
  asked.catch(() => {
    if (payloadCache.get(callId) === asked) payloadCache.delete(callId);
  });
  return asked;
}

const PROVIDER_NAMES: Record<string, string> = { anthropic: 'Anthropic', openai: 'OpenAI', gemini: 'Gemini' };

/**
 * The body of the "raw request as sent" section of a planner call (openspec
 * `llm-call-modal-raw-payload`): the request exactly as the provider received
 * it, per model turn, with a summary of its content blocks and prompt-cache
 * marks. Mounted only while the section is open, so the body is asked for on
 * the first opening and never for a section that stays closed.
 */
function RawPayloadSection({ callId }: { callId: string }) {
  const { t } = useT();
  const [payload, setPayload] = useState<LlmCallPayload | null>(null);
  const [failed, setFailed] = useState(false);
  const [turn, setTurn] = useState(0);

  const load = useCallback(() => {
    let current = true;
    setFailed(false);
    payloadOf(callId).then(
      (p) => current && setPayload(p),
      () => current && setFailed(true),
    );
    return () => {
      current = false;
    };
  }, [callId]);
  useEffect(() => load(), [load]);

  const bodies = payload?.bodies ?? null;
  const body = bodies ? bodies[Math.min(turn, bodies.length - 1)] : undefined;
  const shown = useMemo(
    () =>
      body === undefined || !payload
        ? null
        : { summary: payloadSummaryOf(payload.provider, body), runs: payloadRunsOf(payloadLinesOf(body)), json: JSON.stringify(body, null, 2) },
    [body, payload],
  );

  if (failed)
    return (
      <div className="error-banner llm-payload-error">
        <span>{t.adminLlmCallPayloadFailed}</span>
        <button type="button" className="btn btn-ghost" onClick={() => void load()}>
          {t.adminLlmCallPayloadRetry}
        </button>
      </div>
    );
  if (!payload) return <p className="muted">{t.loading}</p>;
  // A call recorded before the bodies were kept (or one that sent nothing): one line, nothing rebuilt.
  if (!bodies || !shown) return <p className="muted">{t.adminLlmCallPayloadNone}</p>;

  const ttlLabel = (ttl: string | null) => (ttl === '5m' ? t.cacheTtl5m : ttl === '1h' ? t.cacheTtl1h : (ttl ?? t.adminLlmCallPayloadTtlDefault));
  const markLine = (mark: PayloadMark) => {
    const where =
      mark.at === 'system' ? (
        t.adminLlmCallPayloadMarkSystem
      ) : mark.at === 'last_message' ? (
        t.adminLlmCallPayloadMarkLast
      ) : mark.at === 'message' ? (
        t.adminLlmCallPayloadMarkMessage(mark.message, mark.block)
      ) : (
        <>
          {t.adminLlmCallPayloadMarkBlock(mark.block)}
          {mark.section && (
            <>
              {' '}
              ({t.adminLlmCallPayloadMarkSection}{' '}
              <bdi dir="ltr" className="llm-payload-section-name">
                {mark.section}
              </bdi>
              )
            </>
          )}
          {mark.newest && <> · {t.adminLlmCallPayloadMarkNewest}</>}
        </>
      );
    return (
      <>
        {where} · {t.adminLlmCallPayloadTtl}: {ttlLabel(mark.ttl)}
      </>
    );
  };

  return (
    <div className="llm-payload">
      {bodies.length > 1 && (
        <div className="llm-payload-turns" role="tablist">
          {bodies.map((_, i) => (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={i === turn}
              className={`llm-payload-turn ${i === turn ? 'active' : ''}`}
              onClick={() => setTurn(i)}
            >
              {t.adminLlmCallRawUsageTurn} {i + 1}
            </button>
          ))}
        </div>
      )}
      <ul className="llm-payload-summary">
        <li>
          {t.adminLlmCallPayloadProvider}: <bdi dir="ltr">{PROVIDER_NAMES[payload.provider] ?? payload.provider}</bdi>
        </li>
        <li>{shown.summary.blocks === null ? t.adminLlmCallPayloadNoQuery : t.adminLlmCallPayloadBlocks(shown.summary.blocks)}</li>
        {shown.summary.marks.length === 0 ? <li>{t.adminLlmCallPayloadNoMarks}</li> : shown.summary.marks.map((mark, i) => <li key={i}>{markLine(mark)}</li>)}
      </ul>
      <div className="llm-payload-copy">
        <CopyButton text={shown.json} label={t.copyText} />
      </div>
      {/* The body as JSON; an object that carries a cache mark stands out, with its lifetime. */}
      <pre className="llm-pane llm-pane-schema llm-pane-mono llm-payload-json" dir="ltr">
        {shown.runs.map((run, i) =>
          run.mark === null ? (
            <span key={i} className="llm-payload-run">
              {run.text}
            </span>
          ) : (
            <span key={i} className="llm-payload-run llm-payload-marked">
              <span className="llm-payload-badge">
                {t.adminLlmCallPayloadBadge}
                {run.mark !== '' && <> · {run.mark}</>}
              </span>
              {run.text}
            </span>
          ),
        )}
      </pre>
    </div>
  );
}

/**
 * One LLM call's drill-down: metadata, the system prompt, the conversation
 * history (multi-turn requests only), the query turn and the answer. Used by
 * the admin call browser (#/llm-calls/:id) and by the admin trace inside the
 * workspace conversation (Timeline).
 */
export function CallDetailModal({ callId, onClose }: { callId: string; onClose: () => void }) {
  const { t } = useT();
  const [call, setCall] = useState<LlmCallDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .adminGetLlmCall(callId)
      .then(({ call: c }) => setCall(c))
      .catch(() => setError(t.adminLlmCallLoadFailed));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callId]);

  // Esc closes the modal, like the step-detail and file-view modals.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  // A call that read a file shows it beside the details, like a file step's
  // modal. The document is asked for (by call id) once the call says it has
  // one; a call without a file asks for nothing.
  const doc = useDocumentOf(call?.documentFileId ? call.id : null, api.adminGetCallFile);
  const twoPane = isTwoPane(doc);

  // The schema / tools as declared in the code, and — when the provider adapter
  // changed them before sending (Anthropic, OpenAI) — as the provider received
  // them (`request.sent`, openspec `conversation-trace`). The panes show the
  // sent version and keep the declared one collapsed when the two differ; an
  // old row (no `sent`) shows the declared one with a note.
  const declaredSchema = call?.request?.config?.['responseJsonSchema'];
  const sent = call?.request?.sent;
  const schema = sent?.responseJsonSchema !== undefined ? sent.responseJsonSchema : declaredSchema;
  const schemaDiffers = sent?.responseJsonSchema !== undefined && JSON.stringify(sent.responseJsonSchema) !== JSON.stringify(declaredSchema);
  // A tool-call stage (the planner, openspec `planner-answer-tools`): the offered tools in the request, the calls as the response.
  const declaredTools = declaredToolsOf(call?.request?.config?.['tools']);
  const tools: (DeclaredTool & { strict?: boolean })[] = sent?.tools ?? declaredTools;
  const toolsDiffer =
    sent?.tools !== undefined &&
    JSON.stringify(sent.tools.map((t) => ({ name: t.name, parameters: t.parameters }))) !==
      JSON.stringify(declaredTools.map((t) => ({ name: t.name, parameters: t.parameters })));
  const sentLabel = sent ? (sent.provider === 'anthropic' ? 'Anthropic' : sent.provider === 'openai' ? 'OpenAI' : sent.provider) : null;
  const sentNote = sent && sent.omitted.length > 0 ? t.adminLlmCallOmitted(sent.omitted.join(', ')) : null;
  const { history, query } = splitContents(call?.request?.contents);
  const response = call?.response != null && call.response.trim() !== '' ? maybePrettyJson(call.response) : null;
  const answerItems = response ? answerItemsOf(response.text) : null;
  const toolCalls = answerItems;
  // A tool loop (every turn's calls answered with their results, until a terminal call): the rule in the request, the turn on every item.
  const continuation = continuationOf(call?.request?.continuation);
  // A call of several turns is shown turn by turn: the query each turn received, then its answer (openspec `planner-answer-tools`).
  const turns = answerItems ? callTurnsOf(query, answerItems, continuation?.correctiveNote ?? null, call?.turnUsage?.length ?? 0) : [];
  const turnCount = answerItems ? turns.length : 0;
  const byTurn = turnCount > 1;

  // One item of a tool-call answer. `result`: under the call as the text the model was answered with ('sent', the
  // one-turn layout), marked as never sent back (the last turn of several), or left to the next turn's query ('none').
  const renderItem = (tc: AnswerItem, key: number, result: 'sent' | 'unsent' | 'none') => (
    <div key={key} className="llm-stage-tool">
      <div dir="ltr" style={{ textAlign: 'left' }}>
        <span className="badge badge-neutral mono">{tc.kind === 'call' ? tc.name : t.adminLlmCallTextTurn}</span>
        {turnCount > 1 && tc.turn !== undefined && (
          <span className="badge badge-neutral llm-call-turn" style={{ marginInlineStart: 8 }}>
            {t.adminLlmCallTurn(tc.turn, turnCount)}
          </span>
        )}
      </div>
      {tc.kind === 'call' ? (
        <>
          {/* Names beside the ids (openspec `conversation-trace`): `document_name` after `document_id`, the ids untouched. */}
          <CallPane tone="response" text={JSON.stringify(withNamedIds(tc.args, call?.names), null, 2)} ltr copyTitle={t.copyText} />
          {/* The result the model was answered with (openspec `planner-answer-tools`); older rows have none. */}
          {result !== 'none' && tc.result !== undefined && (
            <div className="llm-call-result">
              <span className="muted">{result === 'sent' ? t.adminLlmCallResult : t.adminLlmCallResultUnsent}</span>
              <CallPane tone="input" text={tc.result} copyTitle={t.copyText} />
            </div>
          )}
        </>
      ) : (
        <CallPane tone="response" text={tc.text} copyTitle={t.copyText} />
      )}
    </div>
  );

  return createPortal(
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className={`card modal${twoPane ? ' gate-modal-with-doc' : ''}`}
        onClick={(e) => e.stopPropagation()}
        style={twoPane ? undefined : { width: 'min(860px, 94vw)', maxHeight: '88vh', overflowY: 'auto' }}
      >
        <div className="gate-modal-details">
          <div className="gate-modal-head">
            <h2>{t.adminLlmCallTitle}</h2>
            {/* The call's link and its full details as text — the same two buttons as the step modal. */}
            {call && (
              <div className="btn-row gate-modal-copy">
                <CopyButton text={callLinkOf(call.id, window.location.origin)} label={t.callCopyLink} />
                <CopyButton text={callDetailsText(call, window.location.origin)} label={t.callCopyDetails} />
              </div>
            )}
          </div>
          {error && <div className="error-banner">{error}</div>}
          {!call && !error && <p className="muted">{t.loading}</p>}
          {call && (
            <Fragment key={call.id}>
              {doc === 'missing' && <p className="muted gate-modal-doc-missing">{t.stepDocMissing}</p>}
              {/* Stage header: the human label, the technical key, the outcome. */}
              <div className="llm-meta-head">
                <span className="llm-meta-stage">{t.llmPurposeLabels[call.purpose] ?? humanizePurpose(call.purpose)}</span>
                <span className="badge badge-neutral mono" dir="ltr" title={t.adminLlmCallStageKey}>
                  {call.purpose}
                </span>
                {call.documentFileName && (
                  <span className="badge badge-neutral" dir="auto" title={t.adminLlmCallFile}>
                    {call.documentFileName}
                  </span>
                )}
                {call.status === 'error' ? (
                  <span className="badge badge-danger">{t.adminLlmCallsStatusError}</span>
                ) : (
                  <span className="badge badge-success">{t.adminLlmCallStatusOk}</span>
                )}
              </div>

              {/* Who / when / what — labelled fields, not a dotted sentence. */}
              <dl className="detail-grid llm-meta-grid">
                <div>
                  <dt>{t.adminLlmCallsColWhen}</dt>
                  <dd>{formatTimestamp(call.createdAt)}</dd>
                </div>
                <div>
                  <dt>{t.adminLlmCallsColModel}</dt>
                  <dd>{MODEL_LABELS[call.model] ?? call.model}</dd>
                </div>
                {/* A backup call's fallback mark (openspec `fallbacks-dashboard`): the primary it replaced and why. */}
                {call.fallbackFromModel && (
                  <div>
                    <dt>{t.adminLlmCallMetaFallback}</dt>
                    <dd>{t.adminLlmCallMetaFallbackFor(MODEL_LABELS[call.fallbackFromModel] ?? call.fallbackFromModel, call.fallbackReason ?? '')}</dd>
                  </div>
                )}
                {/* The accountant's dedicated Anthropic key the call was sent on (openspec `accountant-anthropic-key`); none for the generic key. */}
                {call.dedicatedKeyHint && (
                  <div>
                    <dt>{t.adminLlmCallMetaDedicatedKey}</dt>
                    <dd>{t.adminLlmCallMetaDedicatedKeyValue(call.dedicatedKeyHint)}</dd>
                  </div>
                )}
                {/* The build that made the call (openspec `cost-per-version`); calls older than 078 have none. */}
                {call.appVersion && (
                  <div>
                    <dt>{t.adminLlmCallMetaVersion}</dt>
                    <dd className="mono" dir="ltr">
                      {call.appVersion}
                    </dd>
                  </div>
                )}
                <div>
                  <dt>{t.adminLlmCallsColClient}</dt>
                  <dd>{call.clientName ? displayClientName(call.clientName) : '—'}</dd>
                </div>
                <div>
                  <dt>{t.adminLlmCallMetaAttempts}</dt>
                  <dd>{call.attempts}</dd>
                </div>
                <div>
                  <dt>{t.adminLlmCallsColDuration}</dt>
                  <dd>{call.durationMs !== null ? `${(call.durationMs / 1000).toFixed(1)}s` : '—'}</dd>
                </div>
              </dl>

              {/* Tokens by kind, each with its price and its cost, plus the total: six tiles on one line. */}
              <TokenTiles counts={call} prices={call} cost={call.cost} costLabel={t.totalCost} costNote={t.adminLlmCallPricesTitle} cacheTtl={call.cacheTtl} />
              {/* A call of several model turns: the same six tiles for each turn (openspec `token-tiles-cost-and-per-turn`). */}
              {call.turnUsage &&
                call.turnUsage.length > 1 &&
                call.turnUsage.map((turn, i) => (
                  <div key={i} className="llm-turn-tiles">
                    <span className="llm-turn-label">
                      {t.adminLlmCallRawUsageTurn} {i + 1}
                    </span>
                    <TokenTiles counts={turn} prices={call} cost={turnCost(turn, call)} costLabel={t.adminLlmCallTurnCost} small />
                  </div>
                ))}
              {call.error && (
                <div className="error-banner" dir="ltr">
                  {t.adminLlmCallErrorLabel}: {call.error}
                </div>
              )}

              {/* Which parts of the first turn were read from the prompt cache (openspec `planner-cache-block-map`). */}
              {call.cacheMap && (
                <ModalSection title={t.cacheMapTitle} defaultOpen>
                  <CacheMapSection map={call.cacheMap} />
                </ModalSection>
              )}

              {/* The provider's own usage report, unchanged, one block per model turn. */}
              <ModalSection title={t.adminLlmCallRawUsage}>
              {call.rawUsage && call.rawUsage.length > 0 ? (
                call.rawUsage.map((block, i) => (
                  <div key={i} className="llm-pane-full">
                    {call.rawUsage!.length > 1 && (
                      <span className="muted">
                        {t.adminLlmCallRawUsageTurn} {i + 1}
                      </span>
                    )}
                    <CallPane tone="schema" text={JSON.stringify(block, null, 2)} ltr mono copyTitle={t.copyText} />
                  </div>
                ))
              ) : (
                <p className="muted">{t.adminLlmCallRawUsageNone}</p>
              )}
              </ModalSection>

              {/* The request body exactly as the provider received it, planner calls only (openspec `llm-call-modal-raw-payload`). */}
              {call.purpose === RAW_PAYLOAD_PURPOSE && (
                <ModalSection title={t.adminLlmCallPayload}>
                  <RawPayloadSection key={call.id} callId={call.id} />
                </ModalSection>
              )}

              {call.request?.systemInstruction && (
                // The prompt files are markdown: render it, keep the raw text behind the copy button of the title row.
                <ModalSection title={t.adminLlmCallSystemInstruction} action={<CopyButton text={call.request.systemInstruction} title={t.copyText} />}>
                  <div className="llm-pane-wrap">
                    <MarkdownPane tone="system" text={call.request.systemInstruction} />
                  </div>
                </ModalSection>
              )}

              {history.length > 0 && (
                <ModalSection title={t.adminLlmCallHistory}>
                  {history.map((turn, i) => (
                    <div key={i} className="llm-history-turn">
                      <span className="badge badge-neutral mono">{turn.role}</span>
                      <QueryPane text={turn.text} />
                    </div>
                  ))}
                </ModalSection>
              )}

              {/* A call of several turns shows the prompt as the query of turn 1, below. */}
              {!byTurn && (
                <ModalSection title={t.adminLlmCallQuery} defaultOpen>
                  <QueryPane text={query} />
                </ModalSection>
              )}

              {schema !== undefined && (
                <ModalSection title={sentLabel ? t.adminLlmCallSchemaSentTo(sentLabel) : t.adminLlmCallSchema}>
                  {!sent && <p className="muted llm-sent-note">{t.adminLlmCallSentNotRecorded}</p>}
                  {sentNote && <p className="muted llm-sent-note">{sentNote}</p>}
                  <CallPane tone="schema" text={JSON.stringify(schema, null, 2)} ltr mono copyTitle={t.copyText} />
                  {schemaDiffers && (
                    <details className="llm-declared">
                      <summary className="muted" style={{ cursor: 'pointer' }}>
                        {t.adminLlmCallDeclared}
                      </summary>
                      <CallPane tone="schema" text={JSON.stringify(declaredSchema, null, 2)} ltr mono copyTitle={t.copyText} />
                    </details>
                  )}
                </ModalSection>
              )}
              {tools.length > 0 && (
                <ModalSection title={`${sentLabel ? t.adminLlmCallToolsSentTo(sentLabel) : t.adminLlmCallTools} (${tools.length})`}>
                  {!sent && <p className="muted llm-sent-note">{t.adminLlmCallSentNotRecorded}</p>}
                  {sentNote && <p className="muted llm-sent-note">{sentNote}</p>}
                  {continuation && (
                    <p className="muted llm-stage-continuation">{t.llmStageContinuation(continuation.terminalTools.join(', '), continuation.maxTurns)}</p>
                  )}
                  {tools.map((tool) => (
                    <div key={tool.name} className="llm-stage-tool">
                      <div dir="ltr" style={{ textAlign: 'left' }}>
                        <span className="badge badge-neutral mono">{tool.name}</span>
                        {tool.strict && <span className="badge badge-neutral mono" style={{ marginInlineStart: 6 }}>strict</span>}
                        <span className="muted" style={{ marginInlineStart: 8 }}>
                          {tool.description}
                        </span>
                      </div>
                      <CallPane tone="schema" text={JSON.stringify(tool.parameters, null, 2)} ltr mono copyTitle={t.copyText} />
                    </div>
                  ))}
                  {toolsDiffer && (
                    <details className="llm-declared">
                      <summary className="muted" style={{ cursor: 'pointer' }}>
                        {t.adminLlmCallDeclared}
                      </summary>
                      {declaredTools.map((tool) => (
                        <div key={tool.name} className="llm-stage-tool">
                          <div dir="ltr" style={{ textAlign: 'left' }}>
                            <span className="badge badge-neutral mono">{tool.name}</span>
                          </div>
                          <CallPane tone="schema" text={JSON.stringify(tool.parameters, null, 2)} ltr mono copyTitle={t.copyText} />
                        </div>
                      ))}
                    </details>
                  )}
                </ModalSection>
              )}

              <ModalSection
                defaultOpen
                title={
                  <>
                    {toolCalls ? t.adminLlmCallToolCalls : t.adminLlmCallResponse}
                    {turnCount > 1 && <span className="muted"> · {t.adminLlmCallTurns(turnCount)}</span>}
                  </>
                }
              >
              {response === null ? (
                <p className="muted">{t.adminLlmCallNoResponse}</p>
              ) : byTurn ? (
                turns.map((turn) => (
                  <section key={turn.turn} className="llm-turn">
                    <h4 className="llm-turn-head">{t.adminLlmCallTurn(turn.turn, turnCount)}</h4>
                    {/* What this turn received on top of everything above it. */}
                    <span className="llm-turn-part">{t.adminLlmCallTurnQuery}</span>
                    {turn.turn > 1 && <p className="muted llm-sent-note">{t.adminLlmCallTurnAlsoAbove}</p>}
                    {turn.query.kind === 'prompt' ? (
                      <QueryPane text={turn.query.text} />
                    ) : turn.query.kind === 'results' ? (
                      turn.query.results.map((r, i) => (
                        <div key={i} className="llm-stage-tool">
                          <div dir="ltr" style={{ textAlign: 'left' }}>
                            <span className="badge badge-neutral mono">{r.name}</span>
                            <span className="muted" style={{ marginInlineStart: 8 }}>
                              {t.adminLlmCallResult}
                            </span>
                          </div>
                          {r.text !== null ? <CallPane tone="input" text={r.text} copyTitle={t.copyText} /> : <p className="muted">{t.adminLlmCallResultNotRecorded}</p>}
                        </div>
                      ))
                    ) : turn.query.text !== null ? (
                      <div className="llm-stage-tool">
                        <span className="muted">{t.adminLlmCallNote}</span>
                        <CallPane tone="input" text={turn.query.text} ltr copyTitle={t.copyText} />
                      </div>
                    ) : (
                      <p className="muted">{t.adminLlmCallNoteNotRecorded}</p>
                    )}
                    <span className="llm-turn-part">{t.adminLlmCallTurnAnswer}</span>
                    {turn.answer.length === 0 ? (
                      <p className="muted">{t.adminLlmCallTurnNoAnswer}</p>
                    ) : (
                      turn.answer.map((tc, i) => renderItem(tc, i, turn.resultsSent ? 'none' : 'unsent'))
                    )}
                  </section>
                ))
              ) : toolCalls ? (
                toolCalls.map((tc, i) => renderItem(tc, i, 'sent'))
              ) : (
                <CallPane tone="response" text={response.text} ltr={response.isJson} copyTitle={t.copyText} />
              )}
              </ModalSection>
            </Fragment>
          )}
          <div className="btn-row modal-actions">
            <button className="btn btn-ghost" type="button" onClick={onClose}>
              {t.cancel}
            </button>
          </div>
        </div>
        {twoPane && <DocumentPane doc={doc} viewUrl={api.adminCallFileViewUrl(callId)} downloadUrl={api.adminCallFileDownloadUrl(callId)} />}
      </div>
    </div>,
    document.body,
  );
}

/**
 * The per-call LLM log (#/llm-calls): every call's tokens, call-time cost and
 * status, filterable by agent / client / purpose, with a drill-down into the
 * exact input the model saw — the debugging surface for prompt work.
 *
 * The drill-down is URL-driven (#/llm-calls/:callId, `viewingCallId` /
 * `onViewCall`) so every call has a shareable permalink and back/forward
 * close/reopen the modal.
 */
export function AdminLlmCalls({
  accountants,
  viewingCallId,
  onViewCall,
}: {
  accountants: Accountant[];
  viewingCallId: string | null;
  onViewCall: (callId: string | null) => void;
}) {
  const { t } = useT();
  const [instanceFilter, setInstanceFilter] = useState('all');
  const [clientFilter, setClientFilter] = useState('all');
  const [purposeFilter, setPurposeFilter] = useState('all');
  const [calls, setCalls] = useState<LlmCallSummary[] | null>(null);
  const [nextBefore, setNextBefore] = useState<string | null>(null);
  const [instanceClients, setInstanceClients] = useState<AdminClient[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const instanceOptions = useMemo(() => {
    const options = [{ value: 'all', label: t.adminLlmCallsFilterAll }];
    for (const a of accountants) {
      for (const agent of a.agents) {
        options.push({ value: agent.id, label: `${agent.name ?? agent.agentType} — ${a.name ?? a.email}` });
      }
    }
    return options;
  }, [accountants, t]);

  // The client filter is scoped to the picked instance (a platform-wide client list would not scale).
  useEffect(() => {
    setInstanceClients(null);
    setClientFilter('all');
    if (instanceFilter === 'all') return;
    api
      .adminListInstanceClients(instanceFilter)
      .then(({ clients }) => setInstanceClients(clients))
      .catch(() => {});
  }, [instanceFilter]);

  const filters = useCallback(
    (before?: string) => ({
      ...(instanceFilter !== 'all' ? { agentInstanceId: instanceFilter } : {}),
      ...(clientFilter !== 'all' ? { clientId: clientFilter } : {}),
      ...(purposeFilter !== 'all' ? { purpose: purposeFilter } : {}),
      ...(before ? { before } : {}),
      limit: PAGE_SIZE,
    }),
    [instanceFilter, clientFilter, purposeFilter],
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setCalls(null);
    api
      .adminListLlmCalls(filters())
      .then((d) => {
        if (cancelled) return;
        setCalls(d.calls);
        setNextBefore(d.nextBefore);
        setError(null);
      })
      .catch(() => {
        if (!cancelled) setError(t.adminLlmCallsLoadFailed);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);

  const loadMore = async () => {
    if (!nextBefore) return;
    setLoading(true);
    try {
      const d = await api.adminListLlmCalls(filters(nextBefore));
      setCalls((prev) => [...(prev ?? []), ...d.calls]);
      setNextBefore(d.nextBefore);
    } catch {
      setError(t.adminLlmCallsLoadFailed);
    } finally {
      setLoading(false);
    }
  };

  const purposeOptions = [
    { value: 'all', label: t.adminLlmCallsFilterAll },
    ...Object.entries(t.llmPurposeLabels).map(([value, label]) => ({ value, label })),
  ];
  const clientOptions = [
    { value: 'all', label: t.adminLlmCallsFilterAll },
    ...(instanceClients ?? []).map((c) => ({ value: c.id, label: displayClientName(c.name) })),
  ];

  return (
    <>
      <section className="card">
        <h2>{t.adminLlmCallsTitle}</h2>
        <p className="muted">{t.adminLlmCallsLead}</p>
        {error && <div className="error-banner">{error}</div>}
        <div className="btn-row" style={{ flexWrap: 'wrap', gap: 12 }}>
          <label className="muted">
            {t.adminLlmCallsFilterAgent}{' '}
            <span className="tax-year-dropdown" style={{ minWidth: 220 }}>
              <Dropdown value={instanceFilter} options={instanceOptions} onChange={setInstanceFilter} />
            </span>
          </label>
          {instanceFilter !== 'all' && (
            <label className="muted">
              {t.adminLlmCallsFilterClient}{' '}
              <span className="tax-year-dropdown" style={{ minWidth: 180 }}>
                <Dropdown value={clientFilter} options={clientOptions} onChange={setClientFilter} />
              </span>
            </label>
          )}
          <label className="muted">
            {t.adminLlmCallsFilterPurpose}{' '}
            <span className="tax-year-dropdown" style={{ minWidth: 160 }}>
              <Dropdown value={purposeFilter} options={purposeOptions} onChange={setPurposeFilter} />
            </span>
          </label>
        </div>
      </section>

      <section className="card">
        {calls === null && !error && <p className="muted">{t.loading}</p>}
        {calls !== null && calls.length === 0 && <p className="muted">{t.adminLlmCallsEmpty}</p>}
        {calls !== null && calls.length > 0 && (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{t.adminLlmCallsColWhen}</th>
                  <th>{t.adminLlmCallsColClient}</th>
                  <th>{t.adminLlmCallsColPurpose}</th>
                  <th>{t.adminLlmCallsColModel}</th>
                  <th>{t.adminLlmCallsColTokens}</th>
                  <th>{t.adminLlmCallsColCost}</th>
                  <th>{t.adminLlmCallsColDuration}</th>
                </tr>
              </thead>
              <tbody>
                {calls.map((c) => (
                  <tr key={c.id} onClick={() => onViewCall(c.id)} style={{ cursor: 'pointer' }}>
                    <td dir="auto">{formatTimestamp(c.createdAt)}</td>
                    <td className="admin-table-name">{c.clientName ? displayClientName(c.clientName) : '—'}</td>
                    <td>
                      {t.llmPurposeLabels[c.purpose] ?? humanizePurpose(c.purpose)}
                      {c.status === 'error' && <span className="badge badge-danger">{t.adminLlmCallsStatusError}</span>}
                    </td>
                    <td>{MODEL_LABELS[c.model] ?? c.model}</td>
                    <td dir="ltr">{tokensCell(c)}</td>
                    <td dir="ltr">{c.cost !== null ? formatUsd(c.cost) : '—'}</td>
                    <td dir="ltr">{c.durationMs !== null ? `${(c.durationMs / 1000).toFixed(1)}s` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {nextBefore && (
          <div className="btn-row">
            <button className="btn btn-ghost btn-small" disabled={loading} onClick={() => void loadMore()}>
              {t.adminLlmCallsLoadMore}
            </button>
          </div>
        )}
      </section>

      {viewingCallId && <CallDetailModal callId={viewingCallId} onClose={() => onViewCall(null)} />}
    </>
  );
}
