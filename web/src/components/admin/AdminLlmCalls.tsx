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
import { useViewer } from '../../agents/ApiContext';
import { displayClientName, formatTimestamp, formatUsd, humanizePurpose, LOCALE } from '../../format';
import { useT } from '../../i18n';
import { CopyButton } from '../CopyButton';
import { callDetailsText, callLinkOf } from '../callLink';
import { answerItemsOf, callTurnsOf, type AnswerItem } from '../callTurns';
import { DocumentPane, isTwoPane, useDocumentOf } from '../DocumentPane';
import { Dropdown } from '../Dropdown';
import { MarkdownPane } from '../MarkdownPane';
import { matchedItemOf } from '../matchedItem';
import { payloadLinesOf, payloadRunsOf, payloadSummaryOf, type PayloadMark } from '../sentPayload';
import { querySectionsOf, sectionItemCountOf, sectionPartsOf, type SectionPart } from '../querySections';
import { fullPriceInputTokens } from '../tokens';
import { AnswerItemView, BidiText, CallPane, TokenTiles, turnCost } from './CallAnswer';
import { MODEL_LABELS } from './shared';

const PAGE_SIZE = 50;

/** Input (full price only) / output / thinking / cached / cache-write: every part that has its own price. */
function tokensCell(c: LlmCallSummary): string {
  const f = (n: number) => n.toLocaleString(LOCALE);
  return `${f(fullPriceInputTokens(c))} / ${f(c.outputTokens)} / ${f(c.thinkingTokens)} / ${f(c.cachedTokens)} / ${f(c.cacheWriteTokens ?? 0)}`;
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

/** The loop rule a logged request carried (`request.continuation`): the terminal tools, the turn cap and (newer rows) the corrective note sent after a turn without calls; older rows name the closing tool (`untilTool`). */
function continuationOf(value: unknown): { terminalTools: string[]; maxTurns: number; correctiveNote: string | null } | null {
  const c = value as { untilTool?: unknown; terminalTools?: unknown; maxTurns?: unknown; correctiveNote?: unknown } | null | undefined;
  if (!c || typeof c !== 'object' || typeof c.maxTurns !== 'number') return null;
  const correctiveNote = typeof c.correctiveNote === 'string' ? c.correctiveNote : null;
  if (Array.isArray(c.terminalTools)) return { terminalTools: c.terminalTools.map(String), maxTurns: c.maxTurns, correctiveNote };
  if (typeof c.untilTool === 'string') return { terminalTools: [c.untilTool], maxTurns: c.maxTurns, correctiveNote };
  return null;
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
function ModalSection({ title, action, children }: { title: ReactNode; action?: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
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
  // It is a client's file: the calls screen and the model testing screen show it, and a workspace only to a viewer who may open files there.
  const canOpenFile = useViewer().canAny('screen.llm_calls', 'screen.model_testing', 'see.files');
  const doc = useDocumentOf(call?.clientFileId && canOpenFile ? call.id : null, api.adminGetCallFile);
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
  // A file_classification call: the item of the client's list that its answer names by id, read from the call's own request; its name is the item's name today.
  const matchedItem = call ? matchedItemOf(call.purpose, call.request?.systemInstruction, call.response, call.names?.documents) : null;
  // A tool loop (every turn's calls answered with their results, until a terminal call): the rule in the request, the turn on every item.
  const continuation = continuationOf(call?.request?.continuation);
  // A call of several turns is shown turn by turn: what each turn received, then its answer (openspec `planner-answer-tools`). The prompt of turn 1 is drawn in the query box, not in the turn.
  const turns = answerItems ? callTurnsOf(query, answerItems, continuation?.correctiveNote ?? null, call?.turnUsage?.length ?? 0) : [];
  const turnCount = answerItems ? turns.length : 0;
  const byTurn = turnCount > 1;

  // One item of a tool-call answer (`AnswerItemView`, shared with the model comparison screen).
  const renderItem = (tc: AnswerItem, key: number, result: 'sent' | 'unsent' | 'none') => (
    <AnswerItemView key={key} item={tc} turnCount={turnCount} names={call?.names} result={result} fold />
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
                {call.clientFileName && (
                  <span className="badge badge-neutral" dir="auto" title={t.adminLlmCallFile}>
                    {call.clientFileName}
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

              {/* The request body exactly as the provider received it, planner calls only (openspec `llm-call-modal-raw-payload`). */}
              {call.purpose === RAW_PAYLOAD_PURPOSE && (
                <ModalSection title={t.adminLlmCallPayload}>
                  <RawPayloadSection key={call.id} callId={call.id} />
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

              {/* Every call has its query box, a call of several turns too: turn 1 of the answer points here (openspec `llm-call-modal-own-query-section`). */}
              <ModalSection title={t.adminLlmCallQuery}>
                <QueryPane text={query} />
              </ModalSection>

              {/* The forced answer schema comes after the query: told, asked, then the form of the answer. */}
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

              {/* Which parts of the first turn were read from the prompt cache (openspec `planner-cache-block-map`). */}
              {call.cacheMap && (
                <ModalSection title={t.cacheMapTitle}>
                  <CacheMapSection map={call.cacheMap} />
                </ModalSection>
              )}

              <ModalSection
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
                    {/* What this turn received on top of everything above it. Turn 1 received the prompt, which has its own box above the answer: it shows no query part. */}
                    {turn.query.kind !== 'prompt' && <span className="llm-turn-part">{t.adminLlmCallTurnQuery}</span>}
                    {turn.query.kind !== 'prompt' && turn.turn > 1 && <p className="muted llm-sent-note">{t.adminLlmCallTurnAlsoAbove}</p>}
                    {turn.query.kind === 'prompt' ? null : turn.query.kind === 'results' ? (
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

              {/* The item the answer of a file_classification call matched: its name, and the line the request sent behind a toggle (openspec `conversation-trace`). */}
              {matchedItem && (
                <ModalSection title={t.adminLlmCallMatchedItem}>
                  {matchedItem.kind === 'none' ? (
                    <p className="muted">{t.adminLlmCallMatchedItemNone}</p>
                  ) : (
                    <>
                      <div className="llm-matched-item-id">
                        <span className="muted">{t.adminLlmCallMatchedItemId}</span>
                        <span className="mono" dir="ltr">
                          {matchedItem.id}
                        </span>
                        <CopyButton text={matchedItem.id} title={t.copyText} />
                      </div>
                      {matchedItem.kind === 'item' && matchedItem.name !== null ? (
                        <>
                          <div className="llm-matched-item-id">
                            <span className="muted">{t.adminLlmCallMatchedItemName}</span>
                            <strong dir="auto">{matchedItem.name}</strong>
                          </div>
                          {/* The line starts with the name the model received: another name means the item was renamed since. */}
                          {!matchedItem.nameAsSent && <p className="muted llm-sent-note">{t.adminLlmCallMatchedItemRenamed}</p>}
                          <details className="llm-declared">
                            <summary className="muted" style={{ cursor: 'pointer' }}>
                              {t.adminLlmCallMatchedItemLine}
                            </summary>
                            <CallPane tone="input" text={matchedItem.line} copyTitle={t.copyText} />
                          </details>
                        </>
                      ) : matchedItem.kind === 'item' ? (
                        // No name known (the item no longer exists): the whole line, in view.
                        <>
                          <span className="muted">{t.adminLlmCallMatchedItemLine}</span>
                          <CallPane tone="input" text={matchedItem.line} copyTitle={t.copyText} />
                        </>
                      ) : (
                        <p className="muted">{t.adminLlmCallMatchedItemUnknown}</p>
                      )}
                    </>
                  )}
                </ModalSection>
              )}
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
  // The client list of an agent belongs to the accountants screen: the client filter is shown, and its list asked for, only with that screen.
  const canListClients = useViewer().can('screen.accountants');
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
    if (instanceFilter === 'all' || !canListClients) return;
    api
      .adminListInstanceClients(instanceFilter)
      .then(({ clients }) => setInstanceClients(clients))
      .catch(() => {});
  }, [instanceFilter, canListClients]);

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
          {instanceFilter !== 'all' && canListClients && (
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
