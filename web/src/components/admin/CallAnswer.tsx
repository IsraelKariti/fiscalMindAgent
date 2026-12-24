import { useMemo, useState } from 'react';
import type { LlmCallSummary } from '../../api';
import { formatUsd, LOCALE } from '../../format';
import { useT } from '../../i18n';
import { CopyButton } from '../CopyButton';
import { toolCallArgsText, toolCallCopyText, type CallNames } from '../callLink';
import type { AnswerItem } from '../callTurns';
import { directedLinesOf } from '../textDirection';
import { cacheWriteCost, cacheWriteLines, fullPriceInputTokens, type CacheWriteLine } from '../tokens';

/**
 * The pieces that show an LLM call's answer and its tokens: the token tiles,
 * the text pane and one item of a tool-call answer. Shared by the call detail
 * modal (AdminLlmCalls.tsx) and the model comparison screen (AdminCompare.tsx,
 * openspec `admin-model-comparison`), so both read the same.
 */

/** USD per 1M tokens, from the stored per-single-token rate. */
function perMillion(rate: number | null): string {
  return rate === null ? '—' : `$${(rate * 1_000_000).toFixed(3)}`;
}

/** Token counts of a call or of one of its turns; inputTokens is the whole prompt. */
export type TileCounts = {
  inputTokens: number;
  outputTokens: number;
  thinkingTokens: number;
  cachedTokens: number;
  cacheWriteTokens?: number | null;
  cacheWrite5mTokens?: number | null;
  cacheWrite1hTokens?: number | null;
};
export type TilePrices = Pick<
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
export function turnCost(counts: TileCounts, prices: TilePrices): number | null {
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
export function TokenTiles({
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
 * One scrollable text pane of the drill-down (input / schema / response /
 * system instruction): tinted background per field so boundaries are obvious,
 * its own scrollbar, and a copy button pinned to the corner the text doesn't
 * start in.
 */
export function CallPane({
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
export function BidiText({ text }: { text: string }) {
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

/**
 * One item of a tool-call answer: a tool call with its arguments, or the text
 * the model wrote in a turn. `result`: under the call as the text the model was
 * answered with ('sent', the one-turn layout), marked as never sent back (the
 * last turn of several), or left out ('none': the next turn's query shows it,
 * or the call never ran).
 *
 * `fold` (the call detail modal, openspec `planner-answer-tools`): a tool call
 * is one closed box named by its tool, opened by a click on the name, and no
 * item carries a turn badge — the heading of the turn says the turn.
 */
export function AnswerItemView({
  item: tc,
  turnCount,
  names,
  result,
  fold,
}: {
  item: AnswerItem;
  /** The number of turns of the call: the turn badge shows only on a call of several. */
  turnCount: number;
  names: CallNames | undefined;
  result: 'sent' | 'unsent' | 'none';
  fold?: boolean;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  // The result the model was answered with (openspec `planner-answer-tools`); older rows have none.
  const resultBlock = tc.kind === 'call' && result !== 'none' && tc.result !== undefined && (
    <div className="llm-call-result">
      <span className="muted">{result === 'sent' ? t.adminLlmCallResult : t.adminLlmCallResultUnsent}</span>
      <CallPane tone="input" text={tc.result} copyTitle={t.copyText} />
    </div>
  );
  if (fold && tc.kind === 'call') {
    return (
      <details className="llm-call-fold" open={open} dir="ltr">
        {/* The open state lives in React, like the other boxes of the modal: the native toggle is cancelled. */}
        <summary
          title={open ? t.adminLlmCallFoldClose : t.adminLlmCallFoldOpen}
          onClick={(e) => {
            e.preventDefault();
            setOpen((prev) => !prev);
          }}
        >
          <span className="llm-call-fold-name mono">{tc.name}</span>
          {/* Copies the tool name and its parameters, open or closed; the click does not open the box. */}
          <span className="llm-call-fold-copy" onClick={(e) => e.stopPropagation()}>
            <CopyButton text={toolCallCopyText(tc.name, tc.args, names)} title={t.adminLlmCallFoldCopy} />
          </span>
        </summary>
        {open && (
          <div className="llm-call-fold-body">
            <CallPane tone="response" text={toolCallArgsText(tc.args, names)} ltr copyTitle={t.copyText} noCopy />
            {resultBlock}
          </div>
        )}
      </details>
    );
  }
  return (
    <div className="llm-stage-tool">
      <div dir="ltr" style={{ textAlign: 'left' }}>
        <span className="badge badge-neutral mono">{tc.kind === 'call' ? tc.name : t.adminLlmCallTextTurn}</span>
        {!fold && turnCount > 1 && tc.turn !== undefined && (
          <span className="badge badge-neutral llm-call-turn" style={{ marginInlineStart: 8 }}>
            {t.adminLlmCallTurn(tc.turn, turnCount)}
          </span>
        )}
      </div>
      {tc.kind === 'call' ? (
        <>
          {/* Names beside the ids (openspec `conversation-trace`): `document_name` after `document_id`, the ids untouched. */}
          <CallPane tone="response" text={toolCallArgsText(tc.args, names)} ltr copyTitle={t.copyText} />
          {resultBlock}
        </>
      ) : (
        <CallPane tone="response" text={tc.text} copyTitle={t.copyText} />
      )}
    </div>
  );
}
