import type { AccountantKeyState, DedicatedKey, KeyScopedKind } from './outageRules.js';

/**
 * The attempt loop of one provider request (openspec `accountant-anthropic-key`,
 * `llm-model-settings`): the retries with back-off that every call has, and,
 * for an accountant with dedicated Anthropic keys, the walk over those keys.
 * Pure of I/O: the request, the back-off sleep and the set-aside are injected,
 * so the rules are testable without a provider or a database.
 *
 * The rule that cannot bend: a call of an accountant with dedicated keys is
 * sent on one of those keys or not at all. `send` gets `null` (the generic
 * key) only for a `dedicated: false` state.
 *
 * - A rejection of the key (`rejectionOf` → `now`) sets the key aside and the
 *   same request goes on the accountant's other usable key at once: the
 *   change is not a retry (no back-off, a fresh attempt count on the new key).
 * - A rate limit (`after_retries`) is retried on the same key; when the
 *   attempts on that key are used up it is set aside and the other key takes
 *   over the same way.
 * - With no usable key left, the result is the `heldError` of the caller, so
 *   the stage holds its work instead of failing it.
 * - Anything else is today's retry: `maxAttempts` on the key in use.
 */
export interface AttemptDeps<T> {
  /** Sends the request. `key` is the dedicated key to use, or null for the generic key. */
  send(key: DedicatedKey | null): Promise<T>;
  keys: AccountantKeyState;
  /** Attempts per key, the first included. */
  maxAttempts: number;
  /** A transient failure worth another attempt (rate limit, server error, timeout, network). */
  isRetryable(err: unknown): boolean;
  /** What a failure on a dedicated key says about that key (outageRules.ts · dedicatedKeyRejectionOf). */
  rejectionOf(err: unknown): { when: 'now' | 'after_retries'; kind: KeyScopedKind } | null;
  /** Records the key as set aside; must not throw. */
  setAside(key: DedicatedKey, kind: KeyScopedKind, message: string): Promise<void>;
  /** The call moved from one of the accountant's keys to the other. */
  onKeyChange?(from: DedicatedKey, to: DedicatedKey, kind: KeyScopedKind, message: string): void;
  /** Waits before the next attempt on the same key (and logs it). `attempt` is 0-based. */
  backoff(attempt: number, err: unknown): Promise<void>;
  /** The error a call gets when its accountant has no usable key (a ProviderHeldError in the app). */
  heldError(kind: KeyScopedKind | null, message: string): unknown;
}

export type AttemptResult<T> =
  | { ok: true; value: T; attempts: number; key: DedicatedKey | null }
  | { ok: false; error: unknown; attempts: number; key: DedicatedKey | null };

export async function runAttempts<T>(deps: AttemptDeps<T>): Promise<AttemptResult<T>> {
  const dedicated = deps.keys.dedicated;
  let usable: DedicatedKey[] = deps.keys.dedicated ? [...deps.keys.usable] : [];
  if (dedicated && usable.length === 0) {
    return { ok: false, error: deps.heldError(null, 'no usable dedicated Anthropic key'), attempts: 0, key: null };
  }
  let key: DedicatedKey | null = dedicated ? usable[0]! : null;
  let attempts = 0;
  let attemptOnKey = 0;
  for (;;) {
    attempts += 1;
    try {
      const value = await deps.send(key);
      return { ok: true, value, attempts, key };
    } catch (err) {
      const exhausted = attemptOnKey >= deps.maxAttempts - 1;
      const rejection = key ? deps.rejectionOf(err) : null;
      if (key && rejection && (rejection.when === 'now' || exhausted)) {
        const message = err instanceof Error ? err.message : String(err);
        await deps.setAside(key, rejection.kind, message);
        const from = key;
        usable = usable.filter((k) => k !== from);
        const next = usable[0];
        if (!next) return { ok: false, error: deps.heldError(rejection.kind, message), attempts, key: from };
        deps.onKeyChange?.(from, next, rejection.kind, message);
        key = next;
        attemptOnKey = 0;
        continue;
      }
      if (!deps.isRetryable(err) || exhausted) return { ok: false, error: err, attempts, key };
      await deps.backoff(attemptOnKey, err);
      attemptOnKey += 1;
    }
  }
}
