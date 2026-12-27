import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, ApiError, type PermissionCatalog, type PermissionRow, type Person } from '../../api';
import { useViewer } from '../../agents/ApiContext';
import { getAgentUI } from '../../agents/registry';
import { useT } from '../../i18n';
import { ConfirmModal } from '../ConfirmModal';
import { changedRows, inListOrder, switchOff, switchOn } from './permissionSwitches';

interface Props {
  userId: string;
  /** The signed-in admin: nobody changes his own access. */
  currentUserId: string | null;
  onBack: () => void;
  /** Opens the page of an accountant, where his agent types are changed. Absent when the viewer may not open that screen. */
  onOpenAccountant?: (email: string) => void;
  /** An accountant account was activated or deactivated: the roster of the other screens reloads. */
  onChanged: () => void;
}

/** What a save would send, shown in the confirmation dialog. */
interface PendingSave {
  added: string[];
  removed: string[];
  toFull: boolean;
  fromFull: boolean;
}

/**
 * The page of one person (openspec `granular-permissions`, capability
 * `user-permissions`): the full admin level, the accountant account, and every
 * admin permission as a row of its own, a card per group. A full admin switches
 * each row on its own; a row switches on the rows it needs and switches off the
 * rows that need it. Nothing is sent until "save", and one save sends the whole
 * set. A person who only holds the permissions screen sees every row with its
 * state and no control.
 */
export function AdminPerson({ userId, currentUserId, onBack, onOpenAccountant, onChanged }: Props) {
  const { t } = useT();
  const { limited } = useViewer();
  const [catalog, setCatalog] = useState<PermissionCatalog | null>(null);
  /** undefined = loading, null = no such person. */
  const [person, setPerson] = useState<Person | null | undefined>(undefined);
  const [fullAdmin, setFullAdmin] = useState(false);
  const [held, setHeld] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pendingSave, setPendingSave] = useState<PendingSave | null>(null);
  const [confirmingDeactivate, setConfirmingDeactivate] = useState(false);

  /** Shows the stored access of the person on the switches. */
  const show = useCallback((p: Person | null) => {
    setPerson(p);
    setFullAdmin(p?.adminLevel === 'full');
    setHeld(new Set(p?.permissions ?? []));
  }, []);

  useEffect(() => {
    let cancelled = false;
    setPerson(undefined);
    setError(null);
    setSaved(false);
    Promise.all([api.adminPermissionCatalog(), api.adminGetPerson(userId)])
      .then(([list, p]) => {
        if (cancelled) return;
        setCatalog(list);
        show(p);
      })
      .catch((err) => {
        if (cancelled) return;
        setPerson(null);
        setError(err instanceof ApiError && err.message ? err.message : t.personLoadFailed);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, show]);

  const rows = useMemo<PermissionRow[]>(() => catalog?.permissions ?? [], [catalog]);
  const nameOf = useMemo(() => new Map(rows.map((row) => [row.key, row.nameHe])), [rows]);

  if (person === undefined && !error) return <div className="muted">{t.loading}</div>;
  if (!person || !catalog)
    return (
      <section className="permissions-screen">
        <button className="link-button person-back" onClick={onBack}>
          {t.personBack}
        </button>
        <div className="error-banner">{error ?? t.personNotFound}</div>
      </section>
    );

  const isSelf = currentUserId !== null && person.userId === currentUserId;
  const wasFull = person.adminLevel === 'full';
  const storedRows = new Set(person.permissions);
  // Only a full admin changes access; nobody changes his own; a staff address holds no admin access.
  const editable = !limited && !isSelf && !person.staffOf;
  const shownName = person.hebrewName ?? person.name ?? person.email;
  const agentNames = person.agents
    .filter((a) => a.enabled)
    .map((a) => t[getAgentUI(a.agentType).nameKey])
    .join(', ');

  const change = wasFull && fullAdmin ? { added: [], removed: [] } : changedRows(rows, wasFull ? new Set() : storedRows, fullAdmin ? new Set() : held);
  const dirty = fullAdmin !== wasFull || (!fullAdmin && (change.added.length > 0 || change.removed.length > 0));

  const refusalText = (err: unknown): string => {
    if (err instanceof ApiError) return (err.code && t.permissionsRefusal[err.code]) || err.message || t.permissionsSaveFailed;
    return t.permissionsSaveFailed;
  };

  const reload = async () => show(await api.adminGetPerson(userId));

  const toggle = (key: string) => {
    setSaved(false);
    setHeld((current) => (current.has(key) ? switchOff(rows, current, key) : switchOn(rows, current, key)));
  };

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.adminSetPermissions(userId, { fullAdmin, permissions: fullAdmin ? [] : inListOrder(rows, held) });
      await reload();
      setSaved(true);
    } catch (err) {
      setError(refusalText(err));
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    if (!dirty) return;
    const toFull = fullAdmin && !wasFull;
    const fromFull = !fullAdmin && wasFull;
    // A save that takes a row away, and every change of the full level, asks first. Only giving rows does not.
    if (change.removed.length > 0 || toFull || fromFull) setPendingSave({ ...change, toFull, fromFull });
    else void send();
  };

  /** Activates or deactivates the accountant account: saved at once, like on the accountants screen. */
  const setAccountant = async (run: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await run();
      // The switches the admin has not saved yet stay as he left them.
      setPerson(await api.adminGetPerson(userId));
      onChanged();
    } catch (err) {
      setError(refusalText(err));
    } finally {
      setBusy(false);
    }
  };

  // The dialog draws its note inside one paragraph, so the lines are spans.
  const rowNames = (keys: string[]) => (
    <span className="person-confirm-rows">
      {keys.map((key) => (
        <span key={key}>{nameOf.get(key) ?? key}</span>
      ))}
    </span>
  );

  return (
    <section className="permissions-screen person-page">
      <button className="link-button person-back" onClick={onBack}>
        {t.personBack}
      </button>

      <div className="card permission-card">
        <header className="permission-card-head">
          <div>
            <h2>{shownName}</h2>
            {shownName !== person.email && (
              <span className="muted" dir="ltr">
                {person.email}
              </span>
            )}
          </div>
          <div className="permission-card-badges">
            {isSelf && <span className="badge badge-neutral">{t.permissionsYou}</span>}
            {!person.signedIn && <span className="badge badge-warning">{t.permissionsNotSignedIn}</span>}
          </div>
        </header>
        {limited && <p className="muted permission-hint">{t.personViewOnlyHint}</p>}
        {!limited && isSelf && <p className="muted permission-hint">{t.personOwnHint}</p>}
        {person.staffOf && (
          <p className="muted permission-hint">
            {t.permissionsLineStaff(person.staffOf.name ?? person.staffOf.email)} {t.personStaffHint}{' '}
            {onOpenAccountant && (
              <button className="link-button" onClick={() => person.staffOf && onOpenAccountant(person.staffOf.email)}>
                {t.permissionsOpenStaffAccountant}
              </button>
            )}
          </p>
        )}
      </div>

      {error && <div className="error-banner">{error}</div>}

      <div className="card permission-card">
        <PermissionSwitchRow
          name={t.personFullTitle}
          does={t.personFullDesc}
          on={fullAdmin}
          disabled={!editable || busy || (person.accountant && !fullAdmin)}
          onToggle={() => {
            setSaved(false);
            setFullAdmin((current) => !current);
          }}
        />
        {editable && person.accountant && !fullAdmin && <p className="muted permission-hint">{t.personFullBlockedByAccountant}</p>}
      </div>

      <div className="card permission-card">
        <h3>{t.personAccountantTitle}</h3>
        <p className="person-row-does">
          {person.accountant ? (agentNames ? t.personAccountantOn(agentNames) : t.personAccountantOnNoAgents) : t.personAccountantOff}{' '}
          {person.accountant && onOpenAccountant && (
            <button className="link-button" onClick={() => onOpenAccountant(person.email)}>
              {t.permissionsOpenAccountant}
            </button>
          )}
        </p>
        {editable && (
          <div className="permission-controls">
            {person.accountant ? (
              <button className="btn btn-ghost btn-small" disabled={busy} onClick={() => setConfirmingDeactivate(true)}>
                {t.permissionsDeactivate}
              </button>
            ) : (
              <button
                className="btn btn-small"
                disabled={busy || wasFull || fullAdmin}
                title={wasFull || fullAdmin ? t.personAccountantBlockedByFull : undefined}
                onClick={() => void setAccountant(() => api.adminAddToWhitelist(person.email, person.name ?? undefined, person.hebrewName ?? undefined))}
              >
                {t.permissionsActivate}
              </button>
            )}
            {person.accountant && <span className="muted permission-hint">{t.permissionsAgentsHint}</span>}
          </div>
        )}
      </div>

      {editable && (
        <div className="card permission-card">
          <h3>{t.personShortcutsTitle}</h3>
          <p className="muted permission-hint">{t.personShortcutsDesc}</p>
          <div className="permission-controls">
            <button
              className="btn btn-small"
              disabled={busy || fullAdmin}
              onClick={() => {
                setSaved(false);
                setHeld(new Set(catalog.preset));
              }}
            >
              {t.personShortcutSeesAll}
            </button>
            <button
              className="btn btn-ghost btn-small"
              disabled={busy || fullAdmin}
              onClick={() => {
                setSaved(false);
                setHeld(new Set());
              }}
            >
              {t.personShortcutNone}
            </button>
          </div>
        </div>
      )}

      {fullAdmin && <p className="muted permission-hint">{t.personFullRowsHint}</p>}

      {catalog.sections.map((section) => {
        const sectionRows = rows.filter((row) => row.section === section.id);
        if (sectionRows.length === 0) return null;
        return (
          <div key={section.id} className="card permission-card">
            <h3>{section.titleHe}</h3>
            <div className="person-rows">
              {sectionRows.map((row) => (
                <PermissionSwitchRow
                  key={row.key}
                  name={row.nameHe}
                  does={row.doesHe}
                  on={fullAdmin || held.has(row.key)}
                  disabled={!editable || busy || fullAdmin}
                  onToggle={() => toggle(row.key)}
                />
              ))}
            </div>
          </div>
        );
      })}

      {editable && (
        <div className="card person-save-bar">
          <span className={dirty ? 'person-save-note' : 'muted'} role="status">
            {saved && !dirty ? t.personSaved : dirty ? t.personUnsaved : t.personNoChanges}
          </span>
          <div className="person-save-actions">
            <button className="btn btn-ghost" disabled={busy || !dirty} onClick={() => show(person)}>
              {t.personDiscard}
            </button>
            <button className="btn btn-primary" disabled={busy || !dirty} onClick={save}>
              {busy ? t.saving : t.save}
            </button>
          </div>
        </div>
      )}

      {pendingSave && (
        <ConfirmModal
          title={t.permissionsConfirmTitle}
          note={
            <>
              <span className="person-confirm-line">{t.personConfirmIntro(person.email)}</span>
              {pendingSave.toFull && <span className="person-confirm-line">{t.personConfirmToFull}</span>}
              {pendingSave.fromFull && <span className="person-confirm-line">{t.personConfirmFromFull}</span>}
              {pendingSave.added.length > 0 && (
                <>
                  <span className="person-confirm-line">{t.personConfirmAdded}</span>
                  {rowNames(pendingSave.added)}
                </>
              )}
              {pendingSave.removed.length > 0 && (
                <>
                  <span className="person-confirm-line">{t.personConfirmRemoved}</span>
                  {rowNames(pendingSave.removed)}
                </>
              )}
            </>
          }
          confirmLabel={t.permissionsConfirm}
          danger={pendingSave.removed.length > 0 || pendingSave.fromFull}
          onConfirm={() => void send()}
          onClose={() => setPendingSave(null)}
        />
      )}

      {confirmingDeactivate && (
        <ConfirmModal
          title={t.permissionsConfirmTitle}
          note={t.permissionsConfirmDeactivate(person.email)}
          confirmLabel={t.permissionsConfirm}
          danger
          onConfirm={() => void setAccountant(() => api.adminRemoveFromWhitelist(person.email))}
          onClose={() => setConfirmingDeactivate(false)}
        />
      )}
    </section>
  );
}

/** One permission: its name, one sentence on what it allows, and its switch. */
function PermissionSwitchRow({ name, does, on, disabled, onToggle }: { name: string; does: string; on: boolean; disabled: boolean; onToggle: () => void }) {
  const { t } = useT();
  return (
    <div className="person-row">
      <div className="person-row-text">
        <span className="person-row-name">{name}</span>
        <span className="person-row-does">{does}</span>
      </div>
      <button
        type="button"
        role="switch"
        className={`perm-switch ${on ? 'perm-switch-on' : ''}`}
        aria-checked={on}
        aria-label={t.personSwitchLabel(name)}
        title={on ? t.personRowOn : t.personRowOff}
        disabled={disabled}
        onClick={onToggle}
      >
        <span className="perm-switch-thumb" aria-hidden="true" />
      </button>
    </div>
  );
}
