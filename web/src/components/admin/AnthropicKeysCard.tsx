import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, ApiError, type AnthropicKeySlot, type AnthropicKeyView, type AnthropicKeysState } from '../../api';
import { useViewer } from '../../agents/ApiContext';
import { Gate } from '../../agents/Gate';
import { formatTimestamp, formatUsd } from '../../format';
import { useT } from '../../i18n';
import { ConfirmModal } from '../ConfirmModal';

/**
 * The dedicated Anthropic keys of one accountant (openspec
 * `accountant-anthropic-key`): a main key and an optional backup key. An
 * accountant with a dedicated key never uses the generic key, so the card
 * also shows the check number of that rule. A key is typed once and never
 * shown again: the page gets its last 4 characters, the dates and the
 * set-aside state. Rendered only where dedicated keys are available (the
 * deployment can call Anthropic; the account is an accountant).
 */
export function AnthropicKeysCard({ userId }: { userId: string }) {
  const { t } = useT();
  const [state, setState] = useState<AnthropicKeysState | null>(null);

  const load = useCallback(() => api.adminGetAnthropicKeys(userId).then(setState), [userId]);
  useEffect(() => {
    setState(null);
    load().catch(() => {});
  }, [load]);

  if (!state || !state.available) return null;
  const hasKey = state.main !== null || state.backup !== null;
  const usable = [state.main, state.backup].filter((k) => k !== null && k.setAside === null).length;

  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h2>{t.anthropicKeysTitle}</h2>
          <p className="muted">{t.anthropicKeysDesc}</p>
        </div>
      </div>
      {hasKey && usable === 0 && (
        <div className="error-banner" role="alert">
          {t.anthropicKeysWaiting(state.waitingClients)}
        </div>
      )}
      {hasKey && (
        <p className="anthropic-keys-totals">
          <span>{t.anthropicKeysTotals(state.totals.calls, formatUsd(state.totals.cost))}</span>
          <span className={state.genericCallsSince === 0 ? 'badge badge-success' : 'badge badge-danger'} title={t.anthropicKeysGenericCheckTitle}>
            {t.anthropicKeysGenericCheck(state.genericCallsSince)}
          </span>
        </p>
      )}
      <ul className="doc-list">
        <KeyRow userId={userId} slot="main" view={state.main} otherSet={state.backup !== null} onState={setState} />
        <KeyRow userId={userId} slot="backup" view={state.backup} otherSet={state.main !== null} onState={setState} />
      </ul>
      {!hasKey && <p className="muted">{t.anthropicKeysGeneric}</p>}
      {state.main && !state.backup && <p className="muted">{t.anthropicKeysNoBackup}</p>}
    </section>
  );
}

interface KeyRowProps {
  userId: string;
  slot: AnthropicKeySlot;
  view: AnthropicKeyView | null;
  /** Whether the other slot holds a key: the backup needs a main key; the main key cannot be removed while a backup is stored. */
  otherSet: boolean;
  onState: (state: AnthropicKeysState) => void;
}

function KeyRow({ userId, slot, view, otherSet, onState }: KeyRowProps) {
  const { t } = useT();
  const { can } = useViewer();
  const canEdit = can('anthropic_keys.edit');
  const canCheck = can('anthropic_keys.check');
  const [value, setValue] = useState('');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<'save' | 'check' | 'remove' | null>(null);
  const [error, setError] = useState<{ text: string; detail?: string } | null>(null);
  const [checkOk, setCheckOk] = useState<boolean | null>(null);
  const [confirmingRemove, setConfirmingRemove] = useState(false);

  const describe = (err: unknown, fallback: string): { text: string; detail?: string } => {
    if (!(err instanceof ApiError)) return { text: fallback };
    const data = (err.data ?? {}) as { kind?: string | null; detail?: string };
    const reason = data.kind ? ` — ${t.outageKindLabels[data.kind] ?? data.kind}` : '';
    return { text: `${(err.code && t.anthropicKeyErrors[err.code]) ?? err.message}${reason}`, detail: data.detail };
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy('save');
    setError(null);
    setCheckOk(null);
    try {
      onState(await api.adminSaveAnthropicKey(userId, slot, value.trim()));
      setEditing(false);
    } catch (err) {
      setError(describe(err, t.anthropicKeySaveFailed));
    } finally {
      // The typed key never stays on the page, whatever the outcome.
      setValue('');
      setBusy(null);
    }
  };

  const check = async () => {
    setBusy('check');
    setError(null);
    setCheckOk(null);
    try {
      const result = await api.adminCheckAnthropicKey(userId, slot);
      onState(result);
      setCheckOk(result.check.ok);
      if (!result.check.ok && result.check.error) setError({ text: t.anthropicKeyCheckFailed, detail: result.check.error });
    } catch (err) {
      setError(describe(err, t.anthropicKeyCheckFailed));
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    setBusy('remove');
    setError(null);
    setCheckOk(null);
    try {
      onState(await api.adminRemoveAnthropicKey(userId, slot));
    } catch (err) {
      setError(describe(err, t.anthropicKeyRemoveFailed));
    } finally {
      setBusy(null);
    }
  };

  const needsMain = slot === 'backup' && !otherSet;
  const showField = !view || editing;
  const rejection = view?.setAside ?? null;
  const rejectionLabel = rejection ? (rejection.kind === 'unreadable' ? t.anthropicKeyUnreadable : (t.outageKindLabels[rejection.kind ?? ''] ?? rejection.kind ?? '')) : '';

  return (
    <li className="doc-row anthropic-key-row">
      <span className="doc-text">
        <span className="doc-name">
          {t.anthropicKeySlotLabels[slot]}{' '}
          {view && !rejection && <span className="badge badge-success">{t.activeBadge}</span>}
          {rejection && <span className="badge badge-danger">{t.anthropicKeySetAsideBadge}</span>}
        </span>
        {view && (
          <span className="doc-desc muted">
            {t.anthropicKeySet(view.hint, formatTimestamp(view.setAt))} · {t.anthropicKeyUsage(view.calls, formatUsd(view.cost))}
          </span>
        )}
        {!view && needsMain && <span className="doc-desc muted">{t.anthropicKeyErrors.main_first}</span>}
        {rejection && (
          <span className="doc-desc anthropic-key-rejection">
            {t.anthropicKeySetAside(rejectionLabel, formatTimestamp(rejection.at))}
            {rejection.lastCheckedAt && <span className="muted"> ({t.outageLastProbe(formatTimestamp(rejection.lastCheckedAt))})</span>}
            {rejection.error && (
              <details className="outage-bar-error">
                <summary>{t.outageErrorDetails}</summary>
                <code dir="ltr">{rejection.error}</code>
              </details>
            )}
          </span>
        )}
        {showField && !needsMain && (<Gate permission="anthropic_keys.edit">
          <form className="anthropic-key-form" onSubmit={save}>
            <input
              type="password"
              dir="ltr"
              autoComplete="off"
              spellCheck={false}
              placeholder="sk-ant-…"
              aria-label={t.anthropicKeySlotLabels[slot]}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              maxLength={400}
              disabled={busy !== null}
              required
            />
            <button className="btn btn-primary btn-small" type="submit" disabled={busy !== null || value.trim() === ''}>
              {busy === 'save' ? t.anthropicKeySaving : t.anthropicKeySave}
            </button>
            {view && (
              <button
                className="btn btn-ghost btn-small"
                type="button"
                disabled={busy !== null}
                onClick={() => {
                  setEditing(false);
                  setValue('');
                  setError(null);
                }}
              >
                {t.cancel}
              </button>
            )}
          </form>
        </Gate>)}
        {checkOk === true && <span className="doc-desc anthropic-key-ok">{t.anthropicKeyCheckOk}</span>}
        {error && (
          <span className="doc-desc anthropic-key-rejection" role="alert">
            {error.text}
            {error.detail && (
              <code dir="ltr" className="anthropic-key-detail">
                {error.detail}
              </code>
            )}
          </span>
        )}
      </span>
      {view && !editing && (canEdit || canCheck) && (
        <span className="btn-row admin-row-actions">
          <Gate permission="anthropic_keys.check">
            <button className="btn btn-ghost btn-small" disabled={busy !== null} onClick={check}>
              {busy === 'check' ? t.outageProbing : t.anthropicKeyCheckAgain}
            </button>
          </Gate>
          <Gate permission="anthropic_keys.edit">
            <button
              className="btn btn-ghost btn-small"
              disabled={busy !== null}
              onClick={() => {
                setEditing(true);
                setError(null);
                setCheckOk(null);
              }}
            >
              {t.anthropicKeyReplace}
            </button>
          </Gate>
          <Gate permission="anthropic_keys.edit">
            <button
              className="btn btn-ghost btn-small danger-action"
              disabled={busy !== null || (slot === 'main' && otherSet)}
              title={slot === 'main' && otherSet ? t.anthropicKeyErrors.remove_backup_first : undefined}
              onClick={() => setConfirmingRemove(true)}
            >
              {t.anthropicKeyRemove}
            </button>
          </Gate>
        </span>
      )}
      {confirmingRemove && view && (
        <ConfirmModal
          title={t.anthropicKeyRemoveTitle}
          note={otherSet ? t.anthropicKeyRemoveConfirm(t.anthropicKeySlotLabels[slot] ?? slot, view.hint) : t.anthropicKeyRemoveLastConfirm(view.hint)}
          confirmLabel={t.anthropicKeyRemove}
          danger
          onConfirm={remove}
          onClose={() => setConfirmingRemove(false)}
        />
      )}
    </li>
  );
}
