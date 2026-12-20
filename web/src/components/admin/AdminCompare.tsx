import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { api, ApiError, type LlmCallDetail, type LlmCallRerun, type RerunCall, type RerunOptions } from '../../api';
import { displayClientName, formatTimestamp } from '../../format';
import { useT } from '../../i18n';
import { callIdOfText, callLinkOf, initialTurnOf } from '../callLink';
import { answerItemsOf, callTurnsOf, type AnswerItem } from '../callTurns';
import { Dropdown } from '../Dropdown';
import { CallDetailModal } from './AdminLlmCalls';
import { AnswerItemView, CallPane, TokenTiles, turnCost, type TilePrices } from './CallAnswer';
import { MODEL_LABELS } from './shared';

/**
 * The model comparison screen (#/compare, openspec `admin-model-comparison`):
 * the admin loads one planner call by its link, sends the stored request of
 * one of its turns again to another model, and reads the original answer (the
 * physical left) and the new answer (the physical right) side by side. Every
 * answered rerun is saved on the server; with no call loaded the screen lists
 * the calls that have saved runs.
 *
 * The call in the address is the loaded call: loading a link only changes the
 * address, and the address loads the call, so refresh and back/forward work.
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

export function AdminCompare({ callId, onOpenCall }: { callId: string | null; onOpenCall: (callId: string | null) => void }) {
  const { t } = useT();
  const [linkText, setLinkText] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [turn, setTurn] = useState(1);
  const [model, setModel] = useState('');
  const [shownRunId, setShownRunId] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  // Clicking "load" on the call that is already loaded reads it again.
  const [reload, setReload] = useState(0);
  // The call on screen now: an answer that arrives for another call is not shown (it is saved all the same).
  const shownCall = useRef<string | null>(null);

  useEffect(() => {
    shownCall.current = callId;
    setLoaded(null);
    setRunError(null);
    setRunning(false);
    setModel('');
    setShownRunId(null);
    setModalOpen(false);
    // The field names the call on screen: a call opened from the list, by the address or by back/forward
    // replaces the text; a link the admin pasted for this very call stays as pasted.
    setLinkText((text) => (callIdOfText(text) === callId ? text : callId ? callLinkOf(callId, window.location.origin) : ''));
    if (!callId) return;
    let cancelled = false;
    setLinkError(null);
    Promise.all([api.adminGetLlmCall(callId), api.adminGetRerunOptions(callId), api.adminListCallReruns(callId)])
      .then(([{ call }, options, { runs }]) => {
        if (cancelled) return;
        setLoaded({ call, options, runs });
        setTurn(options.rerunnable ? Math.min(initialTurnOf(runs), options.turns) : 1);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        // A link from another environment names a call this database does not hold.
        setLinkError(err instanceof ApiError && (err.status === 404 || err.status === 400) ? t.adminCompareNotHere : t.adminCompareLoadFailed);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callId, reload]);

  const submitLink = (e: FormEvent) => {
    e.preventDefault();
    const id = callIdOfText(linkText);
    if (!id) {
      setLinkError(t.adminCompareNoId);
      return;
    }
    setLinkError(null);
    if (id === callId) setReload((n) => n + 1);
    else onOpenCall(id);
  };

  const pickTurn = (next: number) => {
    setTurn(next);
    setShownRunId(null);
    setRunError(null);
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
        setShownRunId(saved.id);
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
        <button className="btn btn-primary" type="submit">
          {t.adminCompareLoad}
        </button>
      </form>
      {linkError && <div className="error-banner">{linkError}</div>}

      {!callId && <SavedComparisons onOpenCall={onOpenCall} />}
      {callId && !loaded && !linkError && <p className="muted">{t.loading}</p>}

      {loaded && (
        <LoadedCall
          loaded={loaded}
          turn={turn}
          onPickTurn={pickTurn}
          model={model}
          onPickModel={setModel}
          shownRunId={shownRunId}
          onShowRun={setShownRunId}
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

/** The loaded call: the turn picker of a call of several turns, then the original on the physical left and the rerun on the physical right. */
function LoadedCall({
  loaded,
  turn,
  onPickTurn,
  model,
  onPickModel,
  shownRunId,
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
  shownRunId: string | null;
  onShowRun: (id: string) => void;
  running: boolean;
  runError: string | null;
  onRun: () => void;
  onOpenModal: () => void;
}) {
  const { t } = useT();
  const { call, options, runs } = loaded;
  // A call is compared turn by turn only when it can be rerun: the stored requests are what defines its turns.
  const turns = options.rerunnable ? options.turns : 1;
  const byTurn = turns > 1;

  const original = useMemo(() => originalAnswerOf(call, options.rerunnable ? { turn, turns } : null), [call, options.rerunnable, turn, turns]);
  const turnUsage = byTurn ? (call.turnUsage?.[turn - 1] ?? null) : null;

  const runsOfTurn = runs.filter((r) => r.turn === turn);
  const shown = runsOfTurn.find((r) => r.id === shownRunId) ?? runsOfTurn[0] ?? null;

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
                          <span dir="ltr">{modelLabel(r.model)}</span>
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

/** The list of the empty screen: one card per call that has saved runs, by its newest run, newest first. Left out when nothing is saved. */
function SavedComparisons({ onOpenCall }: { onOpenCall: (callId: string) => void }) {
  const { t } = useT();
  const [calls, setCalls] = useState<RerunCall[] | null>(null);
  const [nextBefore, setNextBefore] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .adminListRerunCalls()
      .then((page) => {
        if (cancelled) return;
        setCalls(page.calls);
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
      .adminListRerunCalls(nextBefore)
      .then((page) => {
        setCalls((now) => [...(now ?? []), ...page.calls]);
        setNextBefore(page.nextBefore);
      })
      .catch(() => setError(t.adminCompareListFailed))
      .finally(() => setLoadingMore(false));
  };

  if (error) return <div className="error-banner">{error}</div>;
  if (!calls) return <p className="muted">{t.loading}</p>;
  // Nothing saved yet: no title, no empty area.
  if (calls.length === 0) return null;
  return (
    <section className="compare-saved">
      <h3>{t.adminCompareSavedTitle}</h3>
      <div className="compare-saved-list">
        {calls.map((c) => (
          <button key={c.callId} type="button" className="card compare-saved-card" onClick={() => onOpenCall(c.callId)}>
            <span className="compare-saved-title">
              {c.clientName && <span>{displayClientName(c.clientName)}</span>}
              <span className="badge badge-neutral mono" dir="ltr">
                {modelLabel(c.fromModel)}
              </span>
            </span>
            <span className="compare-saved-meta muted">
              <span>
                {t.adminCompareCallDate} {formatTimestamp(c.callCreatedAt)}
              </span>
              <span>
                {t.adminCompareLastRun} {formatTimestamp(c.lastRunAt)}
              </span>
            </span>
            <span className="compare-saved-models">
              <span className="muted">{t.adminCompareRerunOn}</span>
              {c.models.map((m) => (
                <span key={m} className="badge badge-neutral mono" dir="ltr">
                  {modelLabel(m)}
                </span>
              ))}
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
