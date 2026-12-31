import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api, type AdminConversationStep, type StepEmailStatus } from '../api';
import { formatTimestamp, humanizePurpose } from '../format';
import { useT } from '../i18n';
import { CopyButton } from './CopyButton';
import { DocumentPane, isTwoPane, useDocumentOf } from './DocumentPane';
import { EvidencePane, hasEvidence, useFetchEvidence } from './EvidencePane';
import { useViewer } from '../agents/ApiContext';
import { isAccountantEmailStep, isFileStep, stepDetailsText, stepLinkOf } from './stepLink';
import { isIsoDateTime, stepSummaryOf } from './stepSummary';
import { CallPane } from './admin/CallAnswer';
import { toolCallArgsText } from './callLink';
import { reasonShownBelow, toolStepCallCopyText, toolStepViewOf } from './toolStepView';

/** One code check of a gate, as the audit row records it (`detail.checks`). */
export interface GateCheckView {
  key: string;
  /** true / false for a check that ran; null for a check the gate skipped (its note says why). */
  passed: boolean | null;
  note: string | null;
  /** The value the check inspected; null on rows recorded before values were kept. */
  observed: string | null;
  /** What the value was compared with, when the check has a reference. */
  expected: string | null;
}

const optionalText = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null);

/** True for a well-formed `detail.checks` list; anything else means "no checks recorded". */
export function isGateCheckList(value: unknown): value is GateCheckView[] {
  return (
    Array.isArray(value) &&
    value.every(
      (c) =>
        typeof c === 'object' &&
        c !== null &&
        typeof (c as { key?: unknown }).key === 'string' &&
        (typeof (c as { passed?: unknown }).passed === 'boolean' || (c as { passed?: unknown }).passed === null),
    )
  );
}

/** The step's check list, or null when the row carries none (old rows, apply_* steps). */
export function gateChecksOf(step: AdminConversationStep): GateCheckView[] | null {
  const checks = step.detail['checks'];
  if (!isGateCheckList(checks)) return null;
  return checks.map((c) => ({
    key: c.key,
    passed: c.passed,
    note: optionalText(c.note),
    observed: optionalText((c as { observed?: unknown }).observed),
    expected: optionalText((c as { expected?: unknown }).expected),
  }));
}

/** The step's overall result badge value, or null when the row has none. */
export function gateResultOf(step: AdminConversationStep): boolean | null {
  return typeof step.detail['result'] === 'boolean' ? (step.detail['result'] as boolean) : null;
}

/** The step's general reason line, or null. */
export function gateReasonOf(step: AdminConversationStep): string | null {
  const reason = step.detail['reason'];
  return typeof reason === 'string' && reason !== '' ? reason : null;
}

/** Human label of a step action: gate labels, then the step labels, then a title-cased fallback. */
export function stepActionLabel(labels: { gate: Record<string, string>; step: Record<string, string> }, action: string): string {
  return labels.gate[action] ?? labels.step[action] ?? humanizePurpose(action.replace(/\./g, '_'));
}

/**
 * The delivery status of an accountant-email step (openspec `conversation-trace`),
 * asked of the provider once when the modal opens. A failed row asks nothing:
 * it was never sent. Any other step gets null and shows no badge.
 */
type EmailStatusView = StepEmailStatus | 'loading' | 'not_sent';

function useEmailStatusOf(step: AdminConversationStep): EmailStatusView | null {
  const wanted: EmailStatusView | null = isAccountantEmailStep(step) ? (step.action === 'email.accountant_failed' ? 'not_sent' : 'loading') : null;
  const [status, setStatus] = useState<EmailStatusView | null>(wanted);
  useEffect(() => {
    if (wanted !== 'loading') return;
    let cancelled = false;
    api
      .adminGetStepEmailStatus(step.id)
      .then((s) => {
        if (!cancelled) setStatus(s);
      })
      .catch(() => {
        if (!cancelled) setStatus({ status: 'unavailable' });
      });
    return () => {
      cancelled = true;
    };
  }, [step.id, wanted]);
  return status;
}

/** The badge of one delivery status: colour class and Hebrew label; the provider's event word is shown beside it. */
function EmailStatusBadge({ status }: { status: EmailStatusView }) {
  const { t } = useT();
  if (status === 'loading') return <span className="badge badge-neutral">{t.stepEmailStatusLoading}</span>;
  if (status === 'not_sent') return <span className="badge badge-danger">{t.stepEmailStatusNotSent}</span>;
  const view =
    status.status === 'delivered'
      ? { cls: 'badge-success', label: t.stepEmailStatusDelivered }
      : status.status === 'pending'
        ? { cls: 'badge-neutral', label: t.stepEmailStatusPending }
        : status.status === 'failed'
          ? { cls: 'badge-danger', label: t.stepEmailStatusFailed }
          : status.status === 'blocked'
            ? { cls: 'badge-neutral', label: t.stepEmailStatusBlocked }
            : { cls: 'badge-neutral', label: t.stepEmailStatusUnavailable };
  return (
    <span className="gate-modal-email-status-badge">
      <span className={`badge ${view.cls}`}>{view.label}</span>
      {'event' in status && (
        <span className="mono muted" dir="ltr">
          {status.event}
        </span>
      )}
    </span>
  );
}

/** True for a step whose recorded target is a website-fetch session (login started, code submitted, failed). */
export function isFetchSessionStep(step: Pick<AdminConversationStep, 'targetType' | 'targetId'>): boolean {
  // 'tax_fetch_session': rows recorded before the rename (2026-11-25).
  return (step.targetType === 'document_fetch_session' || step.targetType === 'tax_fetch_session') && typeof step.targetId === 'string' && step.targetId !== '';
}

/**
 * Read-only drill-down of one audited code step: what the step did (its
 * detail as labelled rows), and, for a gate row, which checks ran, which
 * passed (✓), which failed (✗) with the failure note, and which the gate
 * skipped (–) with the skip reason. Rendered only where
 * the admin trace itself is rendered. The copy buttons (link, details) sit at
 * the top beside the title; there is no close button — it closes on the
 * backdrop and Escape.
 *
 * A step about a received file (target `document_file`) shows that document
 * beside the details, in a second pane: the checks and the page they read are
 * in view together. The document is requested only here, on open.
 */
export function StepDetailModal({ step, onClose }: { step: AdminConversationStep; onClose: () => void }) {
  const { t } = useT();
  const checks = gateChecksOf(step);
  const skippedCount = checks?.filter((c) => c.passed === null).length ?? 0;
  const result = gateResultOf(step);
  const reason = gateReasonOf(step);
  const summary = stepSummaryOf(step.action, step.detail);
  // A tool-call step shows the call, the answer and the refusal in parts of their own (openspec `conversation-trace`).
  const toolStep = toolStepViewOf(step);
  const label = stepActionLabel({ gate: t.codeGateLabels, step: t.stepActionLabels }, step.action);
  const titleId = `gate-modal-title-${step.id}`;
  const fieldLabel = (key: string) => t.stepFieldLabels[key] ?? humanizePurpose(key);
  const valueText = (value: string) => (isIsoDateTime(value) ? formatTimestamp(value) : value);

  const dialogRef = useRef<HTMLDivElement>(null);

  const { isAdmin, can, canAny } = useViewer();
  // A file step asks for its document (by step id) on open; any other step asks for nothing.
  // A limited admin (openspec `granular-permissions`) who opens the step by an admin screen
  // sees its document; one who opens it by the code steps of a workspace needs the files
  // permission too (the same rule as the server's filesRowWhenBySee). Without it nothing is asked.
  const canDocument = canAny('screen.audit', 'screen.review', 'screen.llm_calls') || can('see.files');
  const doc = useDocumentOf(isFileStep(step) && canDocument ? step.id : null, api.adminGetStepFile);
  const emailStatus = useEmailStatusOf(step);
  // A fetch-session step asks an admin's session for the step evidence gallery
  // (openspec `fetch-step-evidence`); an accountant's view never asks, and a
  // limited admin asks only with the site access screen or the evidence permission.
  const canEvidence = canAny('screen.site_access', 'see.fetch_evidence');
  const evidenceSessionId = isAdmin && canEvidence && isFetchSessionStep(step) ? step.targetId : null;
  const evidence = useFetchEvidence(evidenceSessionId);
  const evidencePane = evidence === 'loading' || hasEvidence(evidence);
  const twoPane = isTwoPane(doc) || evidencePane;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Focus the dialog itself (no close button to take it) so Escape and Tab
  // start inside the modal; preventScroll keeps the title in view.
  useEffect(() => {
    dialogRef.current?.focus({ preventScroll: true });
  }, []);

  // Portaled to <body>: ancestor cards have backdrop-filter/animated transforms,
  // which re-anchor position:fixed to the card instead of the viewport.
  return createPortal(
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className={`card modal gate-modal${twoPane ? ' gate-modal-with-doc' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        ref={dialogRef}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="gate-modal-details">
          <div className="gate-modal-head">
            <h2 id={titleId}>
              {label}
              {toolStep?.refusal && (
                <span className="badge badge-danger tool-step-refused-mark" title={t.toolStepRefusedTitle} dir="ltr">
                  refused
                </span>
              )}
            </h2>
            <div className="btn-row gate-modal-copy">
              <CopyButton text={stepLinkOf(step.id, window.location.origin)} label={t.stepCopyLink} />
              <CopyButton text={stepDetailsText(step, window.location.origin)} label={t.stepCopyDetails} />
            </div>
          </div>
          <div className="gate-modal-meta" dir="ltr">
            <span className="mono">{step.action}</span>
            <span className="muted">{formatTimestamp(step.occurredAt)}</span>
            {result !== null && <span className={`badge ${result ? 'badge-success' : 'badge-danger'}`}>result: {String(result)}</span>}
          </div>
          {reason && !reasonShownBelow(toolStep, reason) && (
            <p className="muted gate-modal-reason">
              <span>{t.gateModalReason}</span> <span dir="auto">{reason}</span>
            </p>
          )}
          {doc === 'missing' && <p className="muted gate-modal-doc-missing">{t.stepDocMissing}</p>}
          {evidenceSessionId && !evidencePane && (
            <p className="muted gate-modal-doc-missing">{evidence === 'failed' ? t.fetchEvidenceLoadFailed : t.fetchEvidenceNone}</p>
          )}
          {emailStatus !== null && (
            <p className="gate-modal-email-status">
              <span className="muted">{t.stepEmailStatusLabel}</span> <EmailStatusBadge status={emailStatus} />
            </p>
          )}
          {toolStep?.refusal && (
            <div className="tool-step-refusal" data-tool-step-refusal>
              <h3 className="gate-modal-section">{t.toolStepWhyRefused}</h3>
              {toolStep.refusal.check ? (
                <>
                  <p className="tool-step-refusal-name">
                    {/* The page of the check is an admin page; it opens beside the modal. */}
                    {isAdmin && toolStep.refusal.check.href ? (
                      <a href={toolStep.refusal.check.href} target="_blank" rel="noreferrer" title={t.toolStepRefusedCheckLink}>
                        {toolStep.refusal.check.nameHe ?? toolStep.refusal.check.id}
                      </a>
                    ) : (
                      <span>{toolStep.refusal.check.nameHe ?? toolStep.refusal.check.id}</span>
                    )}
                    <span className="mono muted gate-check-key" dir="ltr">
                      {toolStep.refusal.check.id}
                    </span>
                  </p>
                  {toolStep.refusal.check.checksHe && <p className="tool-step-refusal-line">{toolStep.refusal.check.checksHe}</p>}
                </>
              ) : (
                <p className="tool-step-refusal-line">{t.toolStepRefusedNoCheck}</p>
              )}
              {toolStep.refusal.subjects.map((subject) => (
                <p key={subject.kind} className="tool-step-refusal-subject">
                  <span className="muted">{t.toolStepSubjectLabels[subject.kind]}</span> <span dir="auto">{subject.name}</span>
                </p>
              ))}
            </div>
          )}
          {toolStep?.call && (
            <>
              <h3 className="gate-modal-section">{t.toolStepSent}</h3>
              <div className="tool-step-call" dir="ltr" data-tool-step-call>
                <div className="tool-step-call-head">
                  <span className="mono tool-step-call-name">{toolStep.call.name}</span>
                  <CopyButton text={toolStepCallCopyText(toolStep.call)} title={t.adminLlmCallFoldCopy} />
                </div>
                <CallPane tone="response" text={toolCallArgsText(toolStep.call.args, undefined)} ltr copyTitle={t.copyText} noCopy />
              </div>
            </>
          )}
          {toolStep?.answer && (
            <>
              <h3 className="gate-modal-section">{t.toolStepAnswer}</h3>
              <div className={`tool-step-answer${toolStep.refusal ? ' tool-step-answer-refused' : ''}`} data-tool-step-answer>
                <CallPane tone="input" text={toolStep.answer} ltr copyTitle={t.copyText} />
              </div>
            </>
          )}
          <h3 className="gate-modal-section">{t.gateModalSummary}</h3>
          {summary.length === 0 ? (
            <p className="muted gate-summary-empty">{t.gateModalSummaryEmpty}</p>
          ) : (
            <dl className="gate-summary-list">
              {summary.map((row) => (
                <div key={row.key} className="gate-summary-row">
                  <dt>
                    {fieldLabel(row.key)}
                    <span className="mono muted gate-check-key" dir="ltr">
                      {row.key}
                    </span>
                  </dt>
                  <dd>
                    {'items' in row ? (
                      <ul className="gate-summary-items">
                        {row.items.map((item, i) => (
                          <li key={i} dir="auto">
                            {valueText(item)}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span dir="auto" className={row.key === 'body' ? 'gate-summary-prewrap' : undefined}>
                        {valueText(row.value)}
                      </span>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          )}
          {checks && (
            <>
              <h3 className="gate-modal-section">
                {t.gateModalChecks}
                {skippedCount > 0 && (
                  <span className="muted gate-modal-section-count">{t.gateChecksCount(checks.length - skippedCount, skippedCount)}</span>
                )}
              </h3>
              <ul className="gate-check-list">
                {checks.map((c, i) => (
                  <li
                    key={`${c.key}-${i}`}
                    className={`gate-check ${c.passed === null ? 'gate-check-skip' : c.passed ? 'gate-check-pass' : 'gate-check-fail'}`}
                  >
                    <span className="gate-check-glyph" aria-hidden="true">
                      {c.passed === null ? '–' : c.passed ? '✓' : '✗'}
                    </span>
                    <span className="gate-check-body">
                      <span className="gate-check-label">
                        {t.gateCheckLabels[c.key] ?? humanizePurpose(c.key)}
                        <span className="mono muted gate-check-key" dir="ltr">
                          {c.key}
                        </span>
                        {c.passed === null ? (
                          <span className="gate-check-skip-word">{t.gateCheckSkipped}</span>
                        ) : (
                          <span className="gate-sr-only">{c.passed ? t.gateCheckPassed : t.gateCheckFailed}</span>
                        )}
                      </span>
                      {(c.observed || c.expected) && (
                        <span className="gate-check-value">
                          {c.observed && (
                            <span>
                              <span className="muted">{t.gateCheckValueLabels[c.key]?.observed ?? t.gateCheckObserved}</span>{' '}
                              <span dir="auto">{c.observed}</span>
                            </span>
                          )}
                          {c.expected && (
                            <span>
                              <span className="muted">{t.gateCheckValueLabels[c.key]?.expected ?? t.gateCheckExpected}</span>{' '}
                              <span dir="auto">{c.expected}</span>
                            </span>
                          )}
                        </span>
                      )}
                      {c.passed === false && c.note && (
                        <span className="gate-check-note" dir="auto">
                          {c.note}
                        </span>
                      )}
                      {/* A passed or a skipped check may carry a note too: why it was skipped, or what a passed judge found. */}
                      {c.passed !== false && c.note && (
                        <span className="gate-check-skip-note muted" dir="auto">
                          {c.note}
                        </span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <details className="gate-modal-raw">
            <summary className="muted">{t.gateModalRawDetail}</summary>
            <pre className="mono" dir="ltr">
              {JSON.stringify(step.detail, null, 2)}
            </pre>
          </details>
        </div>
        {isTwoPane(doc) && <DocumentPane doc={doc} viewUrl={api.adminStepFileViewUrl(step.id)} downloadUrl={api.adminStepFileDownloadUrl(step.id)} />}
        {evidenceSessionId && evidencePane && <EvidencePane sessionId={evidenceSessionId} state={evidence} />}
      </div>
    </div>,
    document.body,
  );
}
