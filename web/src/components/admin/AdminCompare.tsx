import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { api, ApiError, type LlmCallDetail, type LlmCallRerun, type RerunJudgment, type RerunOptions, type RerunSummaryPair, type SavedRun } from '../../api';
import { displayClientName, formatTimestamp } from '../../format';
import { useT } from '../../i18n';
import { compareTargetOfText, initialShownOf, runNumbersOf } from '../callLink';
import { answerItemsOf, callTurnsOf, type AnswerItem } from '../callTurns';
import { Dropdown } from '../Dropdown';
import { CallDetailModal } from './AdminLlmCalls';
import { AnswerItemView, CallPane, TokenTiles, turnCost, type TilePrices } from './CallAnswer';
import { MODEL_LABELS } from './shared';

/**
 * The model comparison tab (openspec `admin-model-comparison`), two screens:
 *
 * - the main screen (#/compare, `CompareMain`): the link field, the summary
 *   of the judgments per pair of models, and the list of every saved rerun
 *   with its judgment — nothing of one call;
 * - the inner screen (#/compare/<callId> and #/compare/<callId>/<runId>,
 *   `CompareDetail`): one call only — the admin sends the stored request of
 *   one of its turns again to another model and reads the original answer (the
 *   physical left) and the new answer (the physical right) side by side, with
 *   the judgment of the shown run above them.
 *
 * Every answered rerun is saved on the server. A saved run can carry a
 * judgment ("equal enough" / "not equal" with a reason): the screens only show
 * it — a Claude Code session writes it through the admin judgment route.
 *
 * The call and the run in the address are what is shown: loading a link, a
 * click on a list card or a saved run, and a new rerun only change the
 * address, so refresh, back/forward and a pasted comparison link work. Each
 * screen reads its data when it opens, so going back to the main screen shows
 * the runs and the judgments saved meanwhile.
 */

const modelLabel = (model: string) => MODEL_LABELS[model] ?? model;
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

/** Everything the screen holds about the loaded call. */
interface Loaded {
  call: LlmCallDetail;
  options: RerunOptions;
  /** Every saved run of the call, all its turns, newest first. */
  runs: LlmCallRerun[];
}

export function AdminCompare({
  callId,
  runId,
  onOpenCall,
}: {
  callId: string | null;
  /** The saved run the address names; null when it names the call only (the newest run of the turn is shown). */
  runId: string | null;
  onOpenCall: (callId: string | null, runId?: string | null) => void;
}) {
  return callId ? <CompareDetail callId={callId} runId={runId} onOpenCall={onOpenCall} /> : <CompareMain onOpenCall={onOpenCall} />;
}

/** The main screen: the link field, the summary and the list. A loaded link and a clicked card open the inner screen. */
function CompareMain({ onOpenCall }: { onOpenCall: (callId: string | null, runId?: string | null) => void }) {
  const { t } = useT();
  const [linkText, setLinkText] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const submitLink = (e: FormEvent) => {
    e.preventDefault();
    if (checking) return;
    const target = compareTargetOfText(linkText);
    if (!target) {
      setLinkError(t.adminCompareNoId);
      return;
    }
    setLinkError(null);
    setChecking(true);
    // Ask for the call before leaving: a link from another environment names a call this database does not hold,
    // and its error belongs under the field the admin has to fix.
    api
      .adminGetRerunOptions(target.callId)
      .then(() => onOpenCall(target.callId, target.runId))
      .catch((err: unknown) => {
        setLinkError(err instanceof ApiError && (err.status === 404 || err.status === 400) ? t.adminCompareNotHere : t.adminCompareLoadFailed);
        setChecking(false);
      });
  };

  return (
    <div className="compare-page">
      <p className="muted compare-lead">{t.adminCompareLead}</p>
      <form className="compare-link" onSubmit={submitLink}>
        <input
          type="text"
          dir="ltr"
          value={linkText}
          placeholder={t.adminCompareLinkLabel}
          aria-label={t.adminCompareLinkLabel}
          onChange={(e) => setLinkText(e.target.value)}
        />
        <button className="btn btn-primary" type="submit" disabled={checking}>
          {t.adminCompareLoad}
        </button>
      </form>
      {linkError && <div className="error-banner">{linkError}</div>}
      <JudgmentSummary />
      <SavedComparisons onOpenRun={(run) => onOpenCall(run.callId, run.id)} />
    </div>
  );
}

/**
 * The inner screen: one call, and of its saved runs the one the address names
 * (or the newest of the chosen turn). No link field, no summary and no list —
 * the link back opens the main screen.
 */
function CompareDetail({ callId, runId, onOpenCall }: { callId: string; runId: string | null; onOpenCall: (callId: string | null, runId?: string | null) => void }) {
  const { t } = useT();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [turn, setTurn] = useState(1);
  const [model, setModel] = useState('');
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  // The call on screen now: an answer that arrives for another call is not shown (it is saved all the same).
  const shownCall = useRef<string | null>(null);
  // The run of the address when the call's data arrives (the load does not start again when only the run changes).
  const addressRun = useRef<string | null>(runId);
  addressRun.current = runId;

  useEffect(() => {
    shownCall.current = callId;
    setLoaded(null);
    setLoadError(null);
    setRunError(null);
    setRunning(false);
    setModel('');
    setModalOpen(false);
    // The screen opens at its top, wherever the list it was opened from was scrolled to.
    window.scrollTo({ top: 0 });
    let cancelled = false;
    Promise.all([api.adminGetLlmCall(callId), api.adminGetRerunOptions(callId), api.adminListCallReruns(callId)])
      .then(([{ call }, options, { runs }]) => {
        if (cancelled) return;
        setLoaded({ call, options, runs });
        setTurn(options.rerunnable ? Math.min(initialShownOf(runs, addressRun.current).turn, options.turns) : 1);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        // A link from another environment names a call this database does not hold.
        setLoadError(err instanceof ApiError && (err.status === 404 || err.status === 400) ? t.adminCompareNotHere : t.adminCompareLoadFailed);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callId]);

  // The address moved to another saved run of the loaded call (back/forward, a pasted address): show that run's turn.
  useEffect(() => {
    if (!loaded || !loaded.options.rerunnable) return;
    const named = initialShownOf(loaded.runs, runId);
    if (named.runId) setTurn(Math.min(named.turn, loaded.options.turns));
  }, [runId, loaded]);

  const runsOfTurn = loaded ? loaded.runs.filter((r) => r.turn === turn) : [];
  const shown = runsOfTurn.find((r) => r.id === runId) ?? runsOfTurn[0] ?? null;
  // "Run 2 of 3" for the runs of one turn on one model; a run saved in this visit is numbered at once.
  const numbers = useMemo(() => runNumbersOf(loaded?.runs ?? []), [loaded]);
  const shownNumber = shown ? numbers.get(shown.id) : undefined;

  const pickTurn = (next: number) => {
    setTurn(next);
    setRunError(null);
    // The address names a run of the turn that is left: back to the call's own address, which shows the new turn's newest run.
    if (runId) onOpenCall(callId, null);
  };

  const run = () => {
    if (!loaded || !model || running) return;
    const forCall = loaded.call.id;
    setRunning(true);
    setRunError(null);
    api
      .adminRerunLlmCall(forCall, { model, turn })
      .then(({ run: saved }) => {
        if (shownCall.current !== forCall) return;
        setLoaded((now) => (now && now.call.id === forCall ? { ...now, runs: [saved, ...now.runs] } : now));
        onOpenCall(forCall, saved.id);
      })
      .catch((err: unknown) => {
        if (shownCall.current !== forCall) return;
        setRunError(err instanceof Error && err.message ? err.message : String(err));
      })
      .finally(() => {
        if (shownCall.current === forCall) setRunning(false);
      });
  };

  return (
    <div className="compare-page">
      <div className="compare-detail-head">
        <button className="btn btn-ghost btn-small" type="button" onClick={() => onOpenCall(null)}>
          <span aria-hidden="true">→</span> {t.adminCompareBack}
        </button>
        {loaded && (
          <>
            {loaded.call.clientName && <span className="compare-detail-title">{displayClientName(loaded.call.clientName)}</span>}
            {shown ? (
              <ModelPair fromModel={loaded.call.model} model={shown.model} />
            ) : (
              <span className="badge badge-neutral mono" dir="ltr">
                {modelLabel(loaded.call.model)}
              </span>
            )}
            {shownNumber && shownNumber.total > 1 && <span className="compare-run-number">{t.adminCompareRunNumber(shownNumber.number, shownNumber.total)}</span>}
          </>
        )}
      </div>
      {loadError && <div className="error-banner">{loadError}</div>}
      {!loaded && !loadError && <p className="muted">{t.loading}</p>}

      {loaded && (
        <LoadedCall
          loaded={loaded}
          turn={turn}
          onPickTurn={pickTurn}
          model={model}
          onPickModel={setModel}
          runsOfTurn={runsOfTurn}
          shown={shown}
          numbers={numbers}
          onShowRun={(id) => onOpenCall(loaded.call.id, id)}
          running={running}
          runError={runError}
          onRun={run}
          onOpenModal={() => setModalOpen(true)}
        />
      )}
      {loaded && modalOpen && <CallDetailModal callId={loaded.call.id} onClose={() => setModalOpen(false)} />}
    </div>
  );
}

/** The state of a run's judgment: one of the two verdicts, or 'none' while it is not judged yet. One name per state, so every place colors it the same. */
function judgmentState(judgment: RerunJudgment | null): 'equal' | 'different' | 'none' {
  return judgment?.verdict ?? 'none';
}

/** The verdict of a judgment as a colored badge: green "equal enough", red "not equal", amber "not judged yet". */
function VerdictBadge({ judgment }: { judgment: RerunJudgment | null }) {
  const { t } = useT();
  const tone = { equal: 'badge-success', different: 'badge-danger', none: 'badge-pending' }[judgmentState(judgment)];
  return <span className={`badge ${tone} compare-verdict`}>{judgment ? t.adminCompareVerdict[judgment.verdict] : t.adminCompareNotJudged}</span>;
}

/** The same three states as a small colored dot, for a saved-run button; the text is the dot's name. */
function VerdictDot({ judgment }: { judgment: RerunJudgment | null }) {
  const { t } = useT();
  const label = judgment ? t.adminCompareVerdict[judgment.verdict] : t.adminCompareNotJudged;
  return <span className={`compare-verdict-dot compare-verdict-${judgmentState(judgment)}`} role="img" aria-label={label} title={label} />;
}

/** The original model and the rerun model of a comparison, the original first in reading order. */
function ModelPair({ fromModel, model }: { fromModel: string; model: string }) {
  return (
    <span className="compare-pair">
      <span className="badge badge-neutral mono" dir="ltr">
        {modelLabel(fromModel)}
      </span>
      <span aria-hidden="true">←</span>
      <span className="badge badge-neutral mono" dir="ltr">
        {modelLabel(model)}
      </span>
    </span>
  );
}

/**
 * The judgment of the shown run, across the full width above the two answers:
 * the verdict, the reason as it was written and when it was written, or "not
 * judged yet". Outside the two halves, so their lined-up parts are untouched.
 */
function RunJudgment({ run }: { run: LlmCallRerun }) {
  const { t } = useT();
  return (
    <section className="card compare-judgment" aria-label={t.adminCompareJudgment}>
      <div className="compare-judgment-head">
        <h3>{t.adminCompareJudgment}</h3>
        <VerdictBadge judgment={run.judgment} />
        {run.judgment && (
          <span className="muted compare-judgment-time">
            {t.adminCompareJudgedAt} {formatTimestamp(run.judgment.judgedAt)}
          </span>
        )}
      </div>
      {run.judgment && (
        <p className="compare-judgment-reason" dir="auto">
          {run.judgment.reason}
        </p>
      )}
    </section>
  );
}

/** The loaded call: the turn picker of a call of several turns, the judgment of the shown run, then the original on the physical left and the rerun on the physical right. */
function LoadedCall({
  loaded,
  turn,
  onPickTurn,
  model,
  onPickModel,
  runsOfTurn,
  shown,
  numbers,
  onShowRun,
  running,
  runError,
  onRun,
  onOpenModal,
}: {
  loaded: Loaded;
  turn: number;
  onPickTurn: (turn: number) => void;
  model: string;
  onPickModel: (model: string) => void;
  /** The saved runs of the chosen turn, newest first, and the one of them that is shown. */
  runsOfTurn: LlmCallRerun[];
  shown: LlmCallRerun | null;
  /** Each run's number among the runs of its turn and model. */
  numbers: Map<string, { number: number; total: number }>;
  onShowRun: (id: string) => void;
  running: boolean;
  runError: string | null;
  onRun: () => void;
  onOpenModal: () => void;
}) {
  const { t } = useT();
  const { call, options } = loaded;
  // A call is compared turn by turn only when it can be rerun: the stored requests are what defines its turns.
  const turns = options.rerunnable ? options.turns : 1;
  const byTurn = turns > 1;

  const original = useMemo(() => originalAnswerOf(call, options.rerunnable ? { turn, turns } : null), [call, options.rerunnable, turn, turns]);
  const turnUsage = byTurn ? (call.turnUsage?.[turn - 1] ?? null) : null;

  return (
    <>
      {byTurn && (
        <div className="compare-turns">
          <div className="admin-toolbar" role="group" aria-label={t.adminCompareTurnPicker}>
            <span className="stat-label">{t.adminCompareTurnPicker}</span>
            {Array.from({ length: turns }, (_, i) => i + 1).map((n) => (
              <button key={n} type="button" className={`btn btn-small ${turn === n ? 'btn-primary' : 'btn-ghost'}`} aria-pressed={turn === n} onClick={() => onPickTurn(n)}>
                {t.adminLlmCallTurn(n, turns)}
              </button>
            ))}
          </div>
          <p className="muted compare-turn-note">{t.adminCompareTurnNote}</p>
        </div>
      )}

      {shown && <RunJudgment run={shown} />}

      {/* Fixed left-to-right: the original is on the physical left and the rerun on the physical right, whatever the app's reading direction. */}
      <div className="compare-halves" dir="ltr">
        <section className="card compare-half compare-original" dir="rtl">
          <div className="compare-part compare-top">
            <div className="compare-half-head">
              <h3>{t.adminCompareOriginal}</h3>
              <span className="badge badge-neutral mono" dir="ltr">
                {modelLabel(call.model)}
              </span>
            </div>
            <div className="compare-meta muted">
              <span>{formatTimestamp(call.createdAt)}</span>
              {call.clientName && <span>{displayClientName(call.clientName)}</span>}
              <button className="btn btn-ghost btn-small" type="button" onClick={onOpenModal}>
                {t.adminCompareOpenCall}
              </button>
            </div>
          </div>
          <div className="compare-part compare-body">
            <Answer answer={original} names={call.names} emptyText={t.adminLlmCallNoResponse} />
          </div>
          <div className="compare-part compare-foot">
            {turnUsage ? (
              <TokenTiles counts={turnUsage} prices={call} cost={turnCost(turnUsage, call)} costLabel={t.adminLlmCallTurnCost} small />
            ) : (
              <TokenTiles counts={call} prices={call} cost={call.cost} costLabel={t.totalCost} small />
            )}
          </div>
        </section>

        <section className="card compare-half compare-rerun" dir="rtl">
          <div className="compare-part compare-top">
            <div className="compare-half-head">
              <h3>{t.adminCompareNew}</h3>
              {shown && (
                <span className="badge badge-neutral mono" dir="ltr">
                  {modelLabel(shown.model)}
                </span>
              )}
            </div>
            {!options.rerunnable ? (
              <p className="muted">{t.adminCompareRefusal[options.reason]}</p>
            ) : (
              <>
                <div className="compare-run-row">
                  <Dropdown
                    value={model}
                    placeholder={t.adminComparePickModel}
                    title={t.adminComparePickModel}
                    listMinWidth={260}
                    options={options.models.map((m) => ({ value: m, label: m === call.model ? `${modelLabel(m)} ${t.adminCompareOriginalMark}` : modelLabel(m) }))}
                    onChange={onPickModel}
                  />
                  <button className="btn btn-primary" type="button" disabled={!model || running} onClick={onRun}>
                    {t.adminCompareRun}
                  </button>
                  <span className="muted compare-paid-note">{t.adminComparePaidNote}</span>
                </div>
                {running && <p className="compare-running">{t.adminCompareRunning}</p>}
                {runError && (
                  <div className="error-banner compare-run-error">
                    <span>{t.adminCompareRunFailed}</span>
                    <pre dir="ltr">{runError}</pre>
                  </div>
                )}
                {runsOfTurn.length > 0 && (
                  <div className="compare-saved-runs" role="group" aria-label={t.adminCompareSavedRuns}>
                    <span className="stat-label">{t.adminCompareSavedRuns}</span>
                    <div className="compare-run-chips">
                      {runsOfTurn.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          className={`chip compare-run-chip ${shown?.id === r.id ? 'chip-selected' : ''}`}
                          aria-pressed={shown?.id === r.id}
                          onClick={() => onShowRun(r.id)}
                        >
                          <VerdictDot judgment={r.judgment} />
                          <span dir="ltr">{modelLabel(r.model)}</span>
                          {(numbers.get(r.id)?.total ?? 1) > 1 && <span className="compare-run-number">{t.adminCompareRunNumber(numbers.get(r.id)!.number, numbers.get(r.id)!.total)}</span>}
                          <span className="muted">{formatTimestamp(r.createdAt)}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {shown && <RunMeta run={shown} />}
              </>
            )}
          </div>
          {/* The same three parts as the left side, so the two answers start on one line and the two token rows on one line. */}
          <div className="compare-part compare-body">{shown && <RunAnswer run={shown} names={call.names} />}</div>
          <div className="compare-part compare-foot">{shown && <RunTiles run={shown} />}</div>
        </section>
      </div>
    </>
  );
}

/** A saved run, top part: when it ran and how long it took. */
function RunMeta({ run }: { run: LlmCallRerun }) {
  const { t } = useT();
  return (
    <div className="compare-meta muted">
      <span>
        {t.adminCompareRanAt} {formatTimestamp(run.createdAt)}
      </span>
      <span>
        {t.adminCompareDuration} <span dir="ltr">{seconds(run.durationMs)}</span>
      </span>
    </div>
  );
}

/** A saved run, middle part: the answer the model gave. */
function RunAnswer({ run, names }: { run: LlmCallRerun; names: LlmCallDetail['names'] }) {
  const { t } = useT();
  const items = useMemo(() => answerItemsOf(run.response, { textOnly: true }), [run.response]);
  return <Answer answer={items ? { kind: 'items', items, turnCount: 1 } : { kind: 'none' }} names={names} emptyText={t.adminCompareNoAnswer} />;
}

/** A saved run, bottom part: its tokens and cost, at the prices of the run's time. */
function RunTiles({ run }: { run: LlmCallRerun }) {
  const { t } = useT();
  const prices: TilePrices = {
    inputPricePerToken: run.inputPricePerToken,
    outputPricePerToken: run.outputPricePerToken,
    thinkingPricePerToken: run.thinkingPricePerToken,
    cachedPricePerToken: run.cachedPricePerToken,
    // The tile's rate when nothing was written; written tokens show a line per lifetime with its own rate.
    cacheWritePricePerToken: run.cacheWrite5mPricePerToken,
    cacheWrite5mPricePerToken: run.cacheWrite5mPricePerToken,
    cacheWrite1hPricePerToken: run.cacheWrite1hPricePerToken,
    cacheTtl: null,
  };
  return (
    <>
      <TokenTiles counts={run} prices={prices} cost={run.cost} costLabel={t.totalCost} costNote={t.adminLlmCallPricesTitle} small />
      {run.cost === null && <p className="muted compare-cost-unknown">{t.adminCompareCostUnknown}</p>}
    </>
  );
}

/** An answer as one side shows it: tool-call and text items, plain text (a call of another stage), or nothing. */
type ShownAnswer = { kind: 'items'; items: AnswerItem[]; turnCount: number } | { kind: 'text'; text: string; isJson: boolean } | { kind: 'none' };

/**
 * The original call's answer for the left side. A call that is compared turn
 * by turn shows the items of the chosen turn only; any other call shows its
 * whole answer — the items of all its turns, or its text when it is not a
 * tool-call answer.
 */
function originalAnswerOf(call: LlmCallDetail, byTurn: { turn: number; turns: number } | null): ShownAnswer {
  const response = call.response != null && call.response.trim() !== '' ? call.response : null;
  if (response === null) return { kind: 'none' };
  const items = answerItemsOf(response);
  if (!items) {
    try {
      return { kind: 'text', text: JSON.stringify(JSON.parse(response), null, 2), isJson: true };
    } catch {
      return { kind: 'text', text: response, isJson: false };
    }
  }
  if (!byTurn) return { kind: 'items', items, turnCount: Math.max(1, ...items.map((i) => i.turn ?? 1)) };
  const ofTurn = callTurnsOf('', items, null, byTurn.turns)[byTurn.turn - 1]?.answer ?? [];
  return ofTurn.length > 0 ? { kind: 'items', items: ofTurn, turnCount: 1 } : { kind: 'none' };
}

/**
 * One side's answer. Tool results are left out on both sides: a rerun runs no
 * tool, so only what the model itself wrote is compared (the call detail modal
 * shows the original's results).
 */
function Answer({ answer, names, emptyText }: { answer: ShownAnswer; names: LlmCallDetail['names']; emptyText: string }) {
  const { t } = useT();
  if (answer.kind === 'none') return <p className="muted">{emptyText}</p>;
  if (answer.kind === 'text') return <CallPane tone="response" text={answer.text} ltr={answer.isJson} copyTitle={t.copyText} />;
  return (
    <div className="compare-answer">
      {answer.items.map((item, i) => (
        <AnswerItemView key={i} item={item} turnCount={answer.turnCount} names={names} result="none" />
      ))}
    </div>
  );
}

/**
 * The summary under the link field: one card per pair of original model and
 * rerun model, with how many of the pair's judged runs are "equal enough" and
 * how many runs are not judged yet. Counted by the server over every saved
 * run, not over the cards the list has loaded. Read when the main screen
 * opens. Left out when nothing is saved.
 */
function JudgmentSummary() {
  const { t } = useT();
  const [pairs, setPairs] = useState<RerunSummaryPair[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .adminGetRerunSummary()
      .then((summary) => {
        if (cancelled) return;
        setPairs(summary.pairs);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (failed) return <div className="error-banner">{t.adminCompareSummaryFailed}</div>;
  if (!pairs || pairs.length === 0) return null;
  return (
    <section className="compare-summary" aria-label={t.adminCompareSummaryTitle}>
      <h3>{t.adminCompareSummaryTitle}</h3>
      <div className="compare-summary-cards">
        {pairs.map((pair) => {
          const judged = pair.equal + pair.different;
          const waiting = pair.total - judged;
          return (
            <div key={`${pair.fromModel}>${pair.model}`} className="card compare-summary-card">
              <ModelPair fromModel={pair.fromModel} model={pair.model} />
              {judged > 0 && <span className="compare-summary-equal">{t.adminCompareSummaryEqual(pair.equal, judged)}</span>}
              {waiting > 0 && <span className="compare-summary-waiting">{t.adminCompareSummaryWaiting(waiting)}</span>}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/**
 * The list of the main screen: one card per saved run, newest first, with its
 * judgment and, when its call's turn was run more than once on the model, its
 * number. The card's edge and verdict mark carry the color of its state, so
 * the runs that wait for a judgment stand out. A click opens the inner screen
 * of that run. Read when the main screen opens. Left out when nothing is saved.
 */
function SavedComparisons({ onOpenRun }: { onOpenRun: (run: SavedRun) => void }) {
  const { t } = useT();
  const [runs, setRuns] = useState<SavedRun[] | null>(null);
  const [nextBefore, setNextBefore] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .adminListSavedRuns()
      .then((page) => {
        if (cancelled) return;
        setRuns(page.runs);
        setNextBefore(page.nextBefore);
      })
      .catch(() => {
        if (!cancelled) setError(t.adminCompareListFailed);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadMore = () => {
    if (!nextBefore || loadingMore) return;
    setLoadingMore(true);
    api
      .adminListSavedRuns(nextBefore)
      .then((page) => {
        setRuns((now) => [...(now ?? []), ...page.runs]);
        setNextBefore(page.nextBefore);
      })
      .catch(() => setError(t.adminCompareListFailed))
      .finally(() => setLoadingMore(false));
  };

  if (error) return <div className="error-banner">{error}</div>;
  if (!runs) return <p className="muted">{t.loading}</p>;
  // Nothing saved yet: no title, no empty area.
  if (runs.length === 0) return null;
  return (
    <section className="compare-saved">
      <h3>{t.adminCompareSavedTitle}</h3>
      <div className="compare-saved-list">
        {runs.map((r) => (
          <button
            key={r.id}
            type="button"
            className={`card compare-saved-card compare-state-${judgmentState(r.judgment)}`}
            onClick={() => onOpenRun(r)}
          >
            <span className="compare-saved-title">
              {r.clientName && <span>{displayClientName(r.clientName)}</span>}
              <ModelPair fromModel={r.fromModel} model={r.model} />
              {r.runsOnModel > 1 && <span className="compare-run-number">{t.adminCompareRunNumber(r.runNumber, r.runsOnModel)}</span>}
            </span>
            <span className="compare-saved-meta muted">
              <span>
                {t.adminCompareCallDate} {formatTimestamp(r.callCreatedAt)}
              </span>
              <span>
                {t.adminCompareRunDate} {formatTimestamp(r.createdAt)}
              </span>
              {r.callTurns > 1 && <span>{t.adminLlmCallTurn(r.turn, r.callTurns)}</span>}
            </span>
            <span className="compare-saved-judgment">
              <VerdictBadge judgment={r.judgment} />
              {r.judgment && (
                <span className="compare-saved-reason" dir="auto">
                  {r.judgment.reason}
                </span>
              )}
            </span>
          </button>
        ))}
      </div>
      {nextBefore && (
        <button className="btn btn-ghost" type="button" disabled={loadingMore} onClick={loadMore}>
          {t.adminCompareLoadMore}
        </button>
      )}
    </section>
  );
}
