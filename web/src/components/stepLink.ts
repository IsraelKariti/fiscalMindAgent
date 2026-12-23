/**
 * The step link: every audited code step has its own address,
 * `<origin>/#/steps/<audit row id>`, independent of client / agent /
 * accountant. Pure (no React, no window) so it is unit-tested from the root
 * test suite; callers pass `window.location.origin`.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The fields of a step the "copy details" text carries (`discarded` is a timeline-only flag). */
export interface StepLinkStep {
  id: string;
  occurredAt: string;
  actorType: string;
  action: string;
  targetType: string | null;
  targetId: string | null;
  severity: string;
  suspectedInjection: boolean;
  detail: Record<string, unknown>;
}

export function stepLinkOf(stepId: string, origin: string): string {
  return `${origin}/#/steps/${encodeURIComponent(stepId)}`;
}

/** A platform email to the accountant, sent or refused (openspec `conversation-trace`): its modal shows the email and its delivery status. */
export function isAccountantEmailStep(step: Pick<StepLinkStep, 'action'>): boolean {
  return step.action === 'email.accountant_sent' || step.action === 'email.accountant_failed';
}

/**
 * The received file a step is about, or null: the step's target is a
 * received file, or its target is a list item and its detail names the one
 * file it checked (`fileId` — the verification steps). Mirrors the server's
 * `stepFileIdOf` (src/api/stepFile.ts); keep the two rules in step. The
 * timeline's file blocks (fileBlocks.ts) group the trace rows by this id.
 */
export function stepFileIdOf(step: Pick<StepLinkStep, 'targetType' | 'targetId' | 'detail'>): string | null {
  if (step.targetType === 'document_file') return step.targetId !== null && UUID.test(step.targetId) ? step.targetId : null;
  if (step.targetType === 'client_document') {
    const fileId = step.detail['fileId'];
    return typeof fileId === 'string' && UUID.test(fileId) ? fileId : null;
  }
  return null;
}

/** True when a step is about one received file, so the step detail modal asks the server for its document (by step id). */
export function isFileStep(step: Pick<StepLinkStep, 'targetType' | 'targetId' | 'detail'>): boolean {
  return stepFileIdOf(step) !== null;
}

/** True when the hash is in the step-link namespace, whatever follows it. */
export function isStepHash(hash: string): boolean {
  return /^#\/steps(\/|$)/.test(hash);
}

/** The step id of a `#/steps/<uuid>` hash (trailing slash tolerated), or null for any other or malformed hash. */
export function parseStepHash(hash: string): string | null {
  const match = /^#\/steps\/([^/]+)\/?$/.exec(hash);
  if (!match) return null;
  let id: string;
  try {
    id = decodeURIComponent(match[1]!);
  } catch {
    // A stray "%" makes decodeURIComponent throw.
    return null;
  }
  return UUID.test(id) ? id : null;
}

/**
 * What "copy details" puts on the clipboard: the link on the first line, then
 * the step's complete recorded data as JSON. Self-contained on purpose — the
 * reader (Claude, given a step from production) may have no access to the
 * site or its database.
 */
export function stepDetailsText(step: StepLinkStep, origin: string): string {
  const data = {
    id: step.id,
    occurredAt: step.occurredAt,
    action: step.action,
    actorType: step.actorType,
    severity: step.severity,
    targetType: step.targetType,
    targetId: step.targetId,
    suspectedInjection: step.suspectedInjection,
    detail: step.detail,
  };
  return `${stepLinkOf(step.id, origin)}\n\n${JSON.stringify(data, null, 2)}`;
}
