import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { useViewer } from '../../agents/ApiContext';
import { Gate } from '../../agents/Gate';
import {
  api,
  ApiError,
  type AnswerCheckEntry,
  type AnswerChecks,
  type AnswerGrade,
  type CheckResult,
  type ComparisonChecks,
  type FailedAnswer,
  type GradedAnswer,
  type GradedCall,
  type LlmCallDetail,
  type LlmCallRerun,
  type ModelCheck,
  type ModelChecks,
  type ModelScore,
  type ModelScoreCard,
  type RerunOptions,
} from '../../api';
import { displayClientName, formatTimestamp } from '../../format';
import { useT } from '../../i18n';
import { compareTargetOfText, initialShownOf, runNumbersOf } from '../callLink';
import { answerItemsOf, callTurnsOf, type AnswerItem } from '../callTurns';
import { ConfirmModal } from '../ConfirmModal';
import { CopyButton } from '../CopyButton';
import { Dropdown } from '../Dropdown';
import { CallDetailModal } from './AdminLlmCalls';
import { AnswerItemView, CallPane, TokenTiles, turnCost, type TilePrices } from './CallAnswer';
import { routeHash } from './routePaths';
import { MODEL_LABELS } from './shared';

/**
 * The model testing tab (openspec `admin-model-comparison` and
 * `model-comparison-checks`), three screens:
 *
 * - the main screen (#/compare, `CompareMain`): the link field, one score card
 *   per model, and the list of the calls — one row of one line per call,
 *   with one colored dot per answer of the call;
 * - the inner screen (#/compare/<callId> and #/compare/<callId>/<runId>,
 *   `CompareDetail`): one call only — the admin sends the stored request of
 *   one of its turns again to another model. The original answer (the physical
 *   left) and the new answer (the physical right) are shown side by side
 *   because the rerun is made here; each half carries the grade and the check
 *   results of its own answer only, and the two cards of one check stand on
 *   one line;
 * - the checks screen of a model (#/compare/checks/<model>, `CompareChecks`):
 *   per rule check, how many of the model's answers failed it, and the answers
 *   that failed.
 *
 * No screen sets two answers, or two models, against each other: there is no
 * "equal / not equal" mark. Every answer has a grade of its own (passed,
 * failed, waits for a check), and every model a score over the answers it gave.
 *
 * Every answered rerun is saved on the server. The screens only show the saved
 * check results and the admin's marks on them: a Claude Code session writes
 * the results through an admin route, and no control here runs a check.
 *
 * The call and the run in the address are what is shown: loading a link, a
 * click on a list card or a saved run, and a new rerun only change the
 * address, so refresh, back/forward and a pasted link work. Each screen reads
 * its data when it opens, so going back to the main screen shows the answers
 * and the grades saved meanwhile.
 */

const modelLabel = (model: string) => MODEL_LABELS[model] ?? model;
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

/** The model of a checks screen, with its open check. */
type ChecksTarget = { model: string; check?: string };
type OpenCall = (callId: string | null, runId?: string | null) => void;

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
  checks,
  onOpenCall,
  onOpenChecks,
}: {
  callId: string | null;
  /** The saved run the address names; null when it names the call only (the newest run of the turn is shown). */
  runId: string | null;
  /** The model of the checks screen the address names; null on the two other screens. */
  checks: ChecksTarget | null;
  onOpenCall: OpenCall;
  onOpenChecks: (checks: ChecksTarget) => void;
}) {
  if (checks) return <CompareChecks target={checks} onOpenCall={onOpenCall} onOpenChecks={onOpenChecks} />;
  return callId ? <CompareDetail callId={callId} runId={runId} onOpenCall={onOpenCall} /> : <CompareMain onOpenCall={onOpenCall} onOpenChecks={onOpenChecks} />;
}

/** The main screen: the link field, the score cards and the list of calls. A loaded link and a clicked card open the inner screen. */
function CompareMain({ onOpenCall, onOpenChecks }: { onOpenCall: OpenCall; onOpenChecks: (checks: ChecksTarget) => void }) {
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
      <ModelScores onOpenChecks={onOpenChecks} />
      <CallList onOpenCall={onOpenCall} />
    </div>
  );
}

/**
 * The inner screen: one call, and of its saved runs the one the address names
 * (or the newest of the chosen turn). No link field, no score card and no list
 * — the link back opens the main screen.
 */
function CompareDetail({ callId, runId, onOpenCall }: { callId: string; runId: string | null; onOpenCall: OpenCall }) {
  const { t } = useT();
  const canRemove = useViewer().can('model_testing.remove');
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [turn, setTurn] = useState(1);
  const [model, setModel] = useState('');
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  // Taking the call out of the test set: the confirmation, the request in flight, its failure.
  const [removeOpen, setRemoveOpen] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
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
    setRemoveOpen(false);
    setRemoving(false);
    setRemoveError(null);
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

  /** Takes the call out of the test set — all its saved runs are deleted — and returns to the main screen. */
  const removeFromTesting = () => {
    const forCall = callId;
    setRemoving(true);
    setRemoveError(null);
    api
      .adminRemoveCallFromTesting(forCall)
      .then(() => {
        if (shownCall.current === forCall) onOpenCall(null);
      })
      .catch(() => {
        if (shownCall.current !== forCall) return;
        setRemoving(false);
        setRemoveError(t.adminCompareRemoveFailed);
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
            {shownNumber && shownNumber.total > 1 && <span className="compare-run-number">{t.adminCompareRunNumber(shownNumber.number, shownNumber.total)}</span>}
            {/* Only a call that is in the test set — it has a saved run — can leave it. */}
            {loaded.runs.length > 0 && (<Gate permission="model_testing.remove">
              <button className="btn btn-ghost btn-small compare-remove" type="button" disabled={removing || running} onClick={() => setRemoveOpen(true)}>
                {t.adminCompareRemove}
              </button>
            </Gate>)}
          </>
        )}
      </div>
      {removeError && <div className="error-banner">{removeError}</div>}
      {removeOpen && loaded && (
        <ConfirmModal
          title={t.adminCompareRemoveTitle}
          note={t.adminCompareRemoveNote(loaded.runs.length)}
          confirmLabel={t.adminCompareRemoveConfirm}
          danger
          onConfirm={removeFromTesting}
          onClose={() => setRemoveOpen(false)}
        />
      )}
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

/** One model's name, shown as it is. */
function ModelBadge({ model }: { model: string }) {
  return (
    <span className="badge badge-neutral mono" dir="ltr">
      {modelLabel(model)}
    </span>
  );
}

const GRADE_TONE: Record<AnswerGrade, string> = { passed: 'badge-success', failed: 'badge-danger', waiting: 'badge-pending' };

/** The grade of one answer as a colored badge: green "passed all checks", red "failed N checks", amber "waits for a check". */
function GradeBadge({ grade, failed }: { grade: AnswerGrade; failed: number }) {
  const { t } = useT();
  const text = grade === 'passed' ? t.adminGradePassed : grade === 'failed' ? t.adminGradeFailed(failed) : t.adminGradeWaiting;
  return <span className={`badge ${GRADE_TONE[grade]} compare-grade`}>{text}</span>;
}

/** The same three grades as a small colored dot, for a saved-run button and a call's row; the text is the dot's name (`label` replaces the short grade word). */
function GradeDot({ grade, label: given }: { grade: AnswerGrade; label?: string }) {
  const { t } = useT();
  const label = given ?? t.adminGradeShort[grade];
  return <span className={`compare-grade-dot compare-grade-${grade}`} role="img" aria-label={label} title={label} />;
}

/** Who decides a check, as a small picture: a gear for a check that code computes, a robot for a check that a judge (an LLM) answers. */
const CHECK_KIND_EMOJI: Record<'code' | 'judge', string> = { code: '⚙️', judge: '🤖' };

/** The share of answers that passed a check, in whole percent. A check with a failed answer never says 100. */
function passPercent(passed: number, decided: number): number {
  const percent = Math.round((passed / decided) * 100);
  return passed < decided && percent === 100 ? 99 : percent;
}

/** A check's result as a colored badge: green passed, red failed, grey "does not apply" and "not decided". */
function ResultBadge({ result }: { result: CheckResult }) {
  const { t } = useT();
  const tone = { passed: 'badge-success', failed: 'badge-danger', not_applicable: 'badge-neutral', undecided: 'badge-neutral' }[result];
  return <span className={`badge ${tone} compare-check-result`}>{t.adminChecksResult[result]}</span>;
}

type Side = 'original' | 'rerun';

/**
 * The saved check results of the two answers of the shown turn — the original
 * answer and the shown run — read every time a run is shown, and the admin's
 * mark on one of them. The two results stay apart: each half shows its own.
 */
function useTurnChecks(runId: string | null) {
  const [checks, setChecks] = useState<ComparisonChecks | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reviewFailed, setReviewFailed] = useState(false);

  useEffect(() => {
    setChecks(null);
    setLoadFailed(false);
    setReviewFailed(false);
    if (!runId) return;
    let cancelled = false;
    api
      .adminGetComparisonChecks(runId)
      .then((answer) => {
        if (!cancelled) setChecks(answer.checks);
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [runId]);

  const review = (side: Side, saved: AnswerChecks, entry: AnswerCheckEntry, right: boolean) => {
    setReviewFailed(false);
    api
      // A click on the mark that is already set takes it back.
      .adminReviewAnswerCheck(saved.id, entry.key, entry.review?.right === right ? null : right)
      .then((answer) => setChecks((now) => (now ? { ...now, [side]: answer.checks } : now)))
      .catch(() => setReviewFailed(true));
  };

  return { checks, loadFailed, reviewFailed, review };
}

/** A check as the two halves name it. */
type ShownCheck = { key: string; name: string };

/**
 * Which checks both halves show as cards, and which they only name, in the
 * order of the list. A check is a card in BOTH halves when it needs one in
 * either answer — it failed, was not decided, or carries the admin's mark —
 * or when all checks are shown. So the two halves always hold the same cards,
 * and the two cards of one check can stand on one line.
 */
function shownChecksOf(checks: ComparisonChecks | null, showAll: boolean): { carded: ShownCheck[]; quiet: ShownCheck[] } {
  const sides = [checks?.original, checks?.rerun].filter((side): side is AnswerChecks => !!side);
  const all: ShownCheck[] = [];
  for (const side of sides) for (const entry of side.results) if (!all.some((check) => check.key === entry.key)) all.push({ key: entry.key, name: entry.name });
  const needsCard = (key: string) =>
    showAll ||
    sides.some((side) => {
      const entry = side.results.find((e) => e.key === key);
      return !!entry && (entry.result === 'failed' || entry.result === 'undecided' || entry.review !== null);
    });
  return { carded: all.filter((check) => needsCard(check.key)), quiet: all.filter((check) => !needsCard(check.key)) };
}

/** How many rows the check part of a half takes: the line of the judge, one row per card, the line of the other checks. */
const checkRowsOf = (shown: { carded: ShownCheck[]; quiet: ShownCheck[] }) => 1 + shown.carded.length + (shown.quiet.length > 0 ? 1 : 0);

/**
 * The check results of ONE answer, under that answer, as the cells of its
 * half's check part: the line of the judge, one card per shown check with
 * this answer's own result, and one line that names the other checks, with
 * the control that turns every check into a card in both halves. Each cell is
 * one row of the grid the two halves share, so the same check starts on the
 * same line on both sides. An answer with no result says, over all the rows,
 * that it waits for a Claude Code session — nothing here runs a check.
 */
function AnswerCheckCells({
  saved,
  carded,
  quiet,
  onShowAll,
  onReview,
}: {
  saved: AnswerChecks | null;
  carded: ShownCheck[];
  quiet: ShownCheck[];
  onShowAll: () => void;
  onReview: (saved: AnswerChecks, entry: AnswerCheckEntry, right: boolean) => void;
}) {
  const { t } = useT();
  const canReview = useViewer().can('model_testing.judge');

  if (!saved)
    return (
      <div className="compare-checks-whole">
        <span className="stat-label">{t.adminChecksTitle}</span>
        <p className="muted compare-checks-note">{t.adminChecksWaitingNote}</p>
      </div>
    );

  return (
    <>
      <div className="compare-checks-facts muted">
        <span className="stat-label">{t.adminChecksTitle}</span>
        <span>
          {t.adminChecksJudge} <span dir="ltr">{saved.judge}</span>
        </span>
        <span>
          {t.adminChecksWrittenAt} {formatTimestamp(saved.createdAt)}
        </span>
        {saved.outdated && (
          <span className="badge badge-neutral" title={t.adminChecksOutdatedTitle}>
            {t.adminChecksOutdated}
          </span>
        )}
      </div>
      {carded.map((check) => {
        const entry = saved.results.find((e) => e.key === check.key);
        // A result of another list version may not hold this check: its row stays free.
        if (!entry) return <div key={check.key} aria-hidden="true" />;
        const reviewable = entry.kind === 'judge' && (entry.result === 'passed' || entry.result === 'failed') && !saved.outdated;
        return (
          <div key={entry.key} className={`card compare-check-card compare-check-${entry.result}`}>
            <div className="compare-check-row">
              <span className="compare-check-name">{entry.name}</span>
              <ResultBadge result={entry.result} />
              {reviewable && (<Gate permission="model_testing.judge" shownAlways>
                <span className="compare-check-review" role="group" title={canReview ? undefined : t.limitedAccessMarkTitle}>
                  <button type="button" className={`btn btn-small ${entry.review?.right === true ? 'btn-primary' : 'btn-ghost'}`} aria-pressed={entry.review?.right === true} disabled={!canReview} onClick={() => onReview(saved, entry, true)}>
                    {t.adminChecksReviewRight}
                  </button>
                  <button type="button" className={`btn btn-small ${entry.review?.right === false ? 'btn-primary' : 'btn-ghost'}`} aria-pressed={entry.review?.right === false} disabled={!canReview} onClick={() => onReview(saved, entry, false)}>
                    {t.adminChecksReviewWrong}
                  </button>
                </span>
              </Gate>)}
            </div>
            {entry.review?.right === false && <span className="compare-check-flipped">{t.adminChecksReviewWrongNote}</span>}
            {entry.note && (
              <p className="compare-check-note" dir="auto">
                {entry.note}
              </p>
            )}
            {entry.evidence && (
              <blockquote className="compare-check-quote" dir="auto" aria-label={t.adminChecksQuote}>
                {entry.evidence}
              </blockquote>
            )}
          </div>
        );
      })}
      {quiet.length > 0 && (
        <p className="muted compare-checks-quiet">
          {t.adminChecksNotFailed} {quiet.map((check) => check.name).join(' · ')}{' '}
          <button type="button" className="btn btn-ghost btn-small" onClick={onShowAll}>
            {t.adminChecksShowAll}
          </button>
        </p>
      )}
    </>
  );
}

/** The loaded call: the turn picker of a call of several turns, then the original on the physical left and the rerun on the physical right, each with its own grade and its own check results; the same check stands on one line in both halves. */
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
  const canRerun = useViewer().can('model_testing.rerun');
  const { call, options } = loaded;
  // A call is shown turn by turn only when it can be rerun: the stored requests are what defines its turns.
  const turns = options.rerunnable ? options.turns : 1;
  const byTurn = turns > 1;

  const original = useMemo(() => originalAnswerOf(call, options.rerunnable ? { turn, turns } : null), [call, options.rerunnable, turn, turns]);
  const turnUsage = byTurn ? (call.turnUsage?.[turn - 1] ?? null) : null;
  // An original answer is in the test set only when its turn has a saved run: with no run shown, neither half has a grade.
  const { checks, loadFailed, reviewFailed, review } = useTurnChecks(shown?.id ?? null);
  const gradeOfSide = (side: Side) => (checks ? <GradeBadge grade={checks[side]?.grade ?? 'waiting'} failed={checks[side]?.failedChecks.length ?? 0} /> : null);
  // One list of shown checks for both halves, and one "show all" for both; another run starts with the short list again.
  const [showAll, setShowAll] = useState(false);
  const shownId = shown?.id ?? null;
  useEffect(() => setShowAll(false), [shownId]);
  const shownChecks = useMemo(() => shownChecksOf(checks, showAll), [checks, showAll]);
  const checkRows = shown && checks ? checkRowsOf(shownChecks) : 1;
  const checksOfSide = (side: Side) => {
    if (!shown) return null;
    if (loadFailed) return <div className="error-banner compare-checks-whole">{t.adminChecksLoadFailed}</div>;
    if (!checks) return <p className="muted compare-checks-whole">{t.loading}</p>;
    return <AnswerCheckCells saved={checks[side]} carded={shownChecks.carded} quiet={shownChecks.quiet} onShowAll={() => setShowAll(true)} onReview={(saved, entry, right) => review(side, saved, entry, right)} />;
  };
  // The check part is rows of the grid the halves share: one per line of the part, so the same check starts on one line on both sides.
  const rows = { '--check-rows': checkRows, '--half-rows': checkRows + 3 } as CSSProperties;
  // The dot of the shown run follows a mark the admin just set; the other dots are as the call was read.
  const gradeOfRun = (r: LlmCallRerun): AnswerGrade => (r.id === shown?.id && checks ? (checks.rerun?.grade ?? 'waiting') : r.grade);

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

      {reviewFailed && <div className="error-banner">{t.adminChecksReviewFailed}</div>}

      {/* Fixed left-to-right: the original is on the physical left and the rerun on the physical right, whatever the app's reading direction. */}
      <div className="compare-halves" dir="ltr" style={rows}>
        <section className="card compare-half compare-original" dir="rtl">
          <div className="compare-part compare-top">
            <div className="compare-half-head">
              <h3>{t.adminCompareOriginal}</h3>
              <ModelBadge model={call.model} />
              {shown && gradeOfSide('original')}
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
          <div className="compare-part compare-checks-part">{checksOfSide('original')}</div>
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
              {shown && <ModelBadge model={shown.model} />}
              {shown && gradeOfSide('rerun')}
            </div>
            {!options.rerunnable ? (
              <p className="muted">{t.adminCompareRefusal[options.reason]}</p>
            ) : (
              <>
                <Gate permission="model_testing.rerun">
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
                </Gate>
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
                          <GradeDot grade={gradeOfRun(r)} />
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
          {/* The same parts as the left side, so the two answers, the two cards of each check and the two token rows each start on one line. */}
          <div className="compare-part compare-body">{shown && <RunAnswer run={shown} names={call.names} />}</div>
          <div className="compare-part compare-checks-part">{checksOfSide('rerun')}</div>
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
 * The original call's answer for the left side. A call that is shown turn by
 * turn shows the items of the chosen turn only; any other call shows its whole
 * answer — the items of all its turns, or its text when it is not a tool-call
 * answer.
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
 * tool, so only what the model itself wrote is shown (the call detail modal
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

/** "26 of 40 answers passed every check (65%)": a model's score over its judged answers. */
function ScoreLine({ score }: { score: ModelScore }) {
  const { t } = useT();
  return (
    <span className="compare-score">
      {t.adminScoreLine(score.passed, score.judged)} <span dir="ltr">({Math.round((score.passed / score.judged) * 100)}%)</span>
    </span>
  );
}

/**
 * The score cards under the link field: one card per model, with how many of
 * its judged answers passed every check, how many of its answers wait, and one
 * row per check: how many of its answers passed THAT check, out of the answers
 * the check was decided for — green when all passed, red when one failed. A
 * click on a row opens the model's checks screen on that check, where the
 * failed answers are. A card names ONE model — an answer belongs to the model
 * that gave it, whether it is an original answer or a rerun. Counted by the server over every
 * answer, not over the cards the list has loaded. Read when the main screen
 * opens. Left out when nothing is saved.
 */
function ModelScores({ onOpenChecks }: { onOpenChecks: (checks: ChecksTarget) => void }) {
  const { t } = useT();
  const [scores, setScores] = useState<ModelScoreCard[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .adminListModelScores()
      .then((answer) => {
        if (!cancelled) setScores(answer.models);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (failed) return <div className="error-banner">{t.adminScoresFailed}</div>;
  if (!scores || scores.length === 0) return null;
  return (
    <section className="compare-summary" aria-label={t.adminScoresTitle}>
      <h3>{t.adminScoresTitle}</h3>
      <div className="compare-summary-cards">
        {scores.map((score) => (
          <div key={score.model} className="card compare-summary-card">
            <ModelBadge model={score.model} />
            {score.judged > 0 && <ScoreLine score={score} />}
            {score.waiting > 0 && <span className="compare-summary-waiting">{t.adminScoreWaiting(score.waiting)}</span>}
            {score.checks.length > 0 && (
              <div className="compare-score-checks" role="group" aria-label={t.adminScoreChecksTitle}>
                <span className="stat-label">{t.adminScoreChecksTitle}</span>
                {score.checks.map((check) => (
                  <button
                    key={check.key}
                    type="button"
                    className="compare-score-check"
                    aria-describedby={`check-tip-${score.model}-${check.key}`}
                    onClick={() => onOpenChecks({ model: score.model, check: check.key })}
                  >
                    <span className="compare-score-check-label">
                      <span className="compare-score-check-kind" role="img" aria-label={t.adminScoreCheckKind[check.kind]}>
                        {CHECK_KIND_EMOJI[check.kind]}
                      </span>
                      <span className="compare-score-check-name">{check.name}</span>
                    </span>
                    <span id={`check-tip-${score.model}-${check.key}`} role="tooltip" className="compare-score-check-tip">
                      <strong>
                        {CHECK_KIND_EMOJI[check.kind]} {t.adminScoreCheckKind[check.kind]}
                      </strong>
                      {check.explain}
                    </span>
                    <span className={check.passed === check.decided ? 'compare-count-clean' : 'compare-count-failed'}>
                      {t.adminChecksPassedShort(check.passed, check.decided)} <span dir="ltr">({passPercent(check.passed, check.decided)}%)</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
            <button className="btn btn-ghost btn-small compare-summary-link" type="button" onClick={() => onOpenChecks({ model: score.model })}>
              {t.adminChecksOpen}
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}

/** What names an answer on a card: whether it is the original answer or a rerun, the turn of a call of several turns, and the run's number. */
function AnswerMarks({ answer, callTurns }: { answer: Pick<GradedAnswer, 'kind' | 'turn' | 'runNumber' | 'runsOnModel'>; callTurns: number }) {
  const { t } = useT();
  return (
    <>
      <span className="badge badge-neutral">{t.adminAnswerKind[answer.kind]}</span>
      {callTurns > 1 && <span>{t.adminLlmCallTurn(answer.turn, callTurns)}</span>}
      {answer.runNumber !== null && (answer.runsOnModel ?? 1) > 1 && <span className="compare-run-number">{t.adminCompareRunNumber(answer.runNumber, answer.runsOnModel ?? 1)}</span>}
    </>
  );
}

/**
 * The list of the main screen: one row per call that has a saved run, the
 * call with the newest run first. A call comes ONCE, however many models
 * answered it. A row is ONE line, and its values stand in columns that are
 * shared by all the rows (the list is one grid, a row is a subgrid of it), so
 * hundreds of rows can be read down a column: the client's name, the first
 * words of the call's original answer, one dot per answer of the call that is
 * in the test set — the answer's own grade by color, its model, kind and
 * failed checks on hover — and the time of the call. In the right-to-left
 * screen the name is on the right and the time on the left. The row has no
 * grade of its own: a call is not graded, its answers are. A click anywhere
 * on the row opens the call on its newest run. Read when the main screen
 * opens. Left out when nothing is saved.
 */
function CallList({ onOpenCall }: { onOpenCall: OpenCall }) {
  const { t } = useT();
  const [calls, setCalls] = useState<GradedCall[] | null>(null);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .adminListGradedCalls()
      .then((page) => {
        if (cancelled) return;
        setCalls(page.calls);
        setNextOffset(page.nextOffset);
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
    if (nextOffset === null || loadingMore) return;
    setLoadingMore(true);
    api
      .adminListGradedCalls(nextOffset)
      .then((page) => {
        // A run saved since the first page moves its call up: a call that is already listed is not listed twice.
        setCalls((now) => [...(now ?? []), ...page.calls.filter((call) => !(now ?? []).some((listed) => listed.callId === call.callId))]);
        setNextOffset(page.nextOffset);
      })
      .catch(() => setError(t.adminCompareListFailed))
      .finally(() => setLoadingMore(false));
  };

  /** What a dot says on hover: the model, the kind of answer, its grade and the checks it failed. */
  const dotLabel = (answer: GradedAnswer) => {
    const grade = answer.grade === 'passed' ? t.adminGradePassed : answer.grade === 'failed' ? t.adminGradeFailed(answer.failedChecks.length) : t.adminGradeWaiting;
    const failed = answer.failedChecks.map((check) => check.name).join(' · ');
    return [modelLabel(answer.model), t.adminAnswerKind[answer.kind], failed ? `${grade}: ${failed}` : grade].join(' — ');
  };

  if (error) return <div className="error-banner">{error}</div>;
  if (!calls) return <p className="muted">{t.loading}</p>;
  // Nothing saved yet: no title, no empty area.
  if (calls.length === 0) return null;
  return (
    <section className="compare-saved">
      <h3>{t.adminCallsTitle}</h3>
      <div className="compare-call-list">
        {calls.map((call) => (
          <button key={call.callId} type="button" className="compare-call-row" onClick={() => onOpenCall(call.callId, call.openRunId)}>
            <span className="compare-call-name">{call.clientName ? displayClientName(call.clientName) : ''}</span>
            <span className="compare-call-preview">
              <bdi>{call.preview}</bdi>
            </span>
            <span className="compare-call-dots">
              {call.answers.map((answer) => (
                <GradeDot key={`${answer.turn}-${answer.runId ?? 'original'}`} grade={answer.grade} label={dotLabel(answer)} />
              ))}
            </span>
            <span className="compare-call-date muted">{formatTimestamp(call.callCreatedAt)}</span>
          </button>
        ))}
      </div>
      {nextOffset !== null && (
        <button className="btn btn-ghost" type="button" disabled={loadingMore} onClick={loadMore}>
          {t.adminCompareLoadMore}
        </button>
      )}
    </section>
  );
}

/**
 * The checks screen of one model (openspec `model-comparison-checks`): its
 * score, how many of its answers wait, then one card per rule check with how
 * many of the model's answers passed it. A click on a card's top opens, inside
 * the card, the answers that failed that check; the open check is part of the
 * address, so refresh and the back button return to it. Answers that wait are
 * judged by a Claude Code session: the copy control only puts a request line
 * with this screen's address on the clipboard. The screen names no second
 * model. Read every time it opens.
 */
function CompareChecks({ target, onOpenCall, onOpenChecks }: { target: ChecksTarget; onOpenCall: OpenCall; onOpenChecks: (checks: ChecksTarget) => void }) {
  const { t } = useT();
  const { model } = target;
  const [data, setData] = useState<ModelChecks | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setFailed(false);
    api
      .adminGetModelChecks(model)
      .then((answer) => {
        if (!cancelled) setData(answer);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [model]);

  // The screen's own address, without an open check: what a session is given.
  const address = `${window.location.origin}${window.location.pathname}${routeHash({ screen: 'compare', checks: { model } })}`;
  // A check that was decided for no answer of the model has nothing to show.
  const cards = data ? data.checks.filter((check) => check.decided > 0) : [];

  return (
    <div className="compare-page">
      <div className="compare-detail-head">
        <button className="btn btn-ghost btn-small" type="button" onClick={() => onOpenCall(null)}>
          <span aria-hidden="true">→</span> {t.adminCompareBack}
        </button>
        <span className="compare-detail-title">{t.adminChecksTitle}</span>
        <ModelBadge model={model} />
      </div>
      {failed && <div className="error-banner">{t.adminChecksLoadFailed}</div>}
      {!data && !failed && <p className="muted">{t.loading}</p>}
      {data && (
        <>
          {data.judged > 0 && <ScoreLine score={data} />}
          <div className="compare-checks-facts muted">
            <span>{t.adminChecksVersion(data.version)}</span>
            {data.judges.length > 0 && (
              <span>
                {t.adminChecksJudges}: <span dir="ltr">{data.judges.join(', ')}</span>
              </span>
            )}
          </div>
          {data.waiting > 0 && (
            <section className="card compare-checks-waiting">
              <span className="compare-checks-waiting-count">{t.adminScoreWaiting(data.waiting)}</span>
              <span className="muted">{t.adminChecksSessionNote}</span>
              <CopyButton text={`Judge the waiting answers of this model (rule checks): ${address}`} label={t.adminChecksCopyRequest} />
            </section>
          )}
          <div className="compare-check-list">
            {cards.map((check) => (
              <CheckCard
                key={check.key}
                check={check}
                model={model}
                open={target.check === check.key}
                onToggle={() => onOpenChecks(target.check === check.key ? { model } : { model, check: check.key })}
                onOpenCall={onOpenCall}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** One rule check of a model: its name, kind and question, how many of the model's answers passed it, and — when open — the answers that failed it. */
function CheckCard({ check, model, open, onToggle, onOpenCall }: { check: ModelCheck; model: string; open: boolean; onToggle: () => void; onOpenCall: OpenCall }) {
  const { t } = useT();
  const card = useRef<HTMLElement | null>(null);
  // A card that is open when the screen opens (refresh, back from an answer) is brought into view once.
  useEffect(() => {
    if (open) card.current?.scrollIntoView({ block: 'nearest' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section ref={card} className={`card compare-check-model-card ${check.failed > 0 ? 'compare-state-failed' : 'compare-state-passed'}`}>
      <button type="button" className="compare-check-top" aria-expanded={open} onClick={onToggle}>
        <span className="compare-check-top-title">
          <span className="compare-check-name">{check.name}</span>
          <span className="badge badge-neutral">{t.adminChecksKind[check.kind]}</span>
        </span>
        <span className="muted compare-check-question">{check.question}</span>
        <span className={check.failed > 0 ? 'compare-count-failed' : 'compare-count-clean'}>{t.adminChecksPassedCount(check.passed, check.decided)}</span>
        {check.review && check.review.reviewed > 0 && <span className="muted compare-check-agreement">{t.adminChecksAgreement(check.review.agreed, check.review.reviewed)}</span>}
      </button>
      {open && <FailedAnswers model={model} check={check.key} onOpenCall={onOpenCall} />}
    </section>
  );
}

/** The answers of one model that failed one check; a click on an answer opens its call on its turn. Read when its card opens. */
function FailedAnswers({ model, check, onOpenCall }: { model: string; check: string; onOpenCall: OpenCall }) {
  const { t } = useT();
  const [answers, setAnswers] = useState<FailedAnswer[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .adminListFailedAnswers(model, check)
      .then((answer) => {
        if (!cancelled) setAnswers(answer.answers);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [model, check]);

  if (failed) return <div className="error-banner">{t.adminChecksFailedLoadFailed}</div>;
  if (!answers) return <p className="muted">{t.loading}</p>;
  return (
    <div className="compare-failed">
      <span className="stat-label">{t.adminChecksFailedOf}</span>
      {answers.length === 0 && <span className="muted">{t.adminChecksNoFailed}</span>}
      {answers.map((answer) => (
        <button key={`${answer.callId}-${answer.turn}-${answer.runId ?? 'original'}`} type="button" className="card compare-saved-card compare-state-failed" onClick={() => onOpenCall(answer.callId, answer.openRunId)}>
          <span className="compare-saved-title">{answer.clientName && <span>{displayClientName(answer.clientName)}</span>}</span>
          <span className="compare-saved-meta muted">
            <AnswerMarks answer={answer} callTurns={answer.callTurns} />
            <span>
              {t.adminCompareCallDate} {formatTimestamp(answer.callCreatedAt)}
            </span>
          </span>
          {answer.note && (
            <span className="compare-saved-reason" dir="auto">
              {answer.note}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
