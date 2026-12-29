import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiError, type PermissionCatalog, type PermissionRow, type Person } from '../../api';
import { useViewer } from '../../agents/ApiContext';
import { useT } from '../../i18n';
import { ConfirmModal } from '../ConfirmModal';
import { ACCESS_LEVELS, changedRows, inListOrder, levelOf, switchOff, switchOn, type AccessLevel } from './permissionSwitches';

interface Props {
  userId: string;
  /** The signed-in admin: nobody changes his own access. */
  currentUserId: string | null;
  onBack: () => void;
  /** Opens the page of an accountant (the link of a staff address). Absent when the viewer may not open that screen. */
  onOpenAccountant?: (email: string) => void;
}

/** The admin access of a person as the switches show it. A full admin holds no rows. */
interface Access {
  fullAdmin: boolean;
  held: ReadonlySet<string>;
}

/** A change that waits for a yes in the dialog. */
interface PendingChange {
  to: Access;
  /** The access level button that was pressed, or null for one row whose switching off takes other rows with it. */
  level: AccessLevel | null;
  /** The rows the person loses, named in the dialog. */
  removed: string[];
  fromFull: boolean;
}

const NO_ACCESS: Access = { fullAdmin: false, held: new Set() };

/**
 * The page of one person (openspec `granular-permissions`, capability
 * `user-permissions`; openspec `access-level-buttons`): three access level
 * buttons, each of which sets every row at once and none of which is shown as
 * chosen, and every admin permission as a row of its own, in a box per group
 * that opens and closes (closed at first). The page holds
 * permissions only: an accountant account is activated and deactivated on the
 * accountants screen.
 *
 * Every change is saved at once, and each save sends the whole set: there is no
 * "save" button. A row switches on the rows it needs and switches off the rows
 * that need it. An access level button, and a row whose switching off takes
 * other rows with it, ask first in a dialog. A person who only holds the
 * permissions screen sees every row with its state and no control.
 */
export function AdminPerson({ userId, currentUserId, onBack, onOpenAccountant }: Props) {
  const { t } = useT();
  const { limited } = useViewer();
  const [catalog, setCatalog] = useState<PermissionCatalog | null>(null);
  /** undefined = loading, null = no such person. */
  const [person, setPerson] = useState<Person | null | undefined>(undefined);
  /** What the switches show: the stored access, or the last change on its way to the server. */
  const [view, setView] = useState<Access>(NO_ACCESS);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingChange | null>(null);
  /** The groups that are open. Every group starts closed; a save does not close one. */
  const [openSections, setOpenSections] = useState<ReadonlySet<string>>(new Set());
  // The same as `view`, readable by a click that comes before the next render.
  const viewRef = useRef<Access>(NO_ACCESS);
  // Saves go out one after the other, in the order of the clicks; the last one decides.
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const turnRef = useRef(0);
  const shownUserRef = useRef(userId);
  shownUserRef.current = userId;

  /** Shows the stored access of the person on the switches. */
  const show = useCallback((p: Person | null) => {
    const access: Access = { fullAdmin: p?.adminLevel === 'full', held: new Set(p?.adminLevel === 'full' ? [] : (p?.permissions ?? [])) };
    viewRef.current = access;
    setPerson(p);
    setView(access);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setPerson(undefined);
    setError(null);
    setPending(null);
    setOpenSections(new Set());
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
  // Only a full admin changes access; nobody changes his own; a staff address holds no admin access.
  const editable = !limited && !isSelf && !person.staffOf;
  const shownName = person.hebrewName ?? person.name ?? person.email;
  const { fullAdmin, held } = view;
  // Which of the three buttons would change nothing: the access the person holds now, when it is one of them.
  const level = levelOf(fullAdmin, held, catalog.preset);

  const refusalText = (err: unknown): string => {
    if (err instanceof ApiError) return (err.code && t.permissionsRefusal[err.code]) || err.message || t.permissionsSaveFailed;
    return t.permissionsSaveFailed;
  };

  /** Shows a change on the switches and saves it. The whole set goes in one request. */
  const apply = (to: Access) => {
    viewRef.current = to;
    setView(to);
    setError(null);
    const turn = ++turnRef.current;
    const forUser = userId;
    queueRef.current = queueRef.current.then(async () => {
      try {
        const stored = await api.adminSetPermissions(forUser, { fullAdmin: to.fullAdmin, permissions: to.fullAdmin ? [] : inListOrder(rows, to.held) });
        if (shownUserRef.current !== forUser) return;
        setPerson((current) =>
          current ? { ...current, adminLevel: stored.fullAdmin ? 'full' : stored.permissions.length > 0 ? 'limited' : 'none', permissions: stored.permissions } : current,
        );
      } catch (err) {
        if (shownUserRef.current !== forUser) return;
        setError(refusalText(err));
        // The switches go back to what is stored, unless a later click is still on its way.
        if (turn === turnRef.current) await api.adminGetPerson(forUser).then(show, () => {});
      }
    });
  };

  const toggle = (key: string) => {
    const now = viewRef.current;
    if (now.fullAdmin) return;
    const next = now.held.has(key) ? switchOff(rows, now.held, key) : switchOn(rows, now.held, key);
    const to: Access = { fullAdmin: false, held: next };
    const { removed } = changedRows(rows, now.held, next);
    // Switching one row on or off is saved at once. When other rows go off with it, the dialog names them first.
    if (removed.length > 1) setPending({ to, level: null, removed, fromFull: false });
    else apply(to);
  };

  /** An access level button replaces every row at once, so it always asks first. */
  const chooseLevel = (chosen: AccessLevel) => {
    const now = viewRef.current;
    const to: Access = chosen === 'full' ? { fullAdmin: true, held: new Set() } : { fullAdmin: false, held: new Set(chosen === 'preset' ? catalog.preset : []) };
    const removed = chosen === 'preset' && !now.fullAdmin ? changedRows(rows, now.held, to.held).removed : [];
    setPending({ to, level: chosen, removed, fromFull: now.fullAdmin && chosen !== 'full' });
  };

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

      <div className="card permission-card">
        <h3>{t.personLevelTitle}</h3>
        <p className="muted permission-hint">{t.personLevelDesc}</p>
        {/* Three actions, not a state: no button is drawn as chosen. */}
        <div className="person-level" role="group" aria-label={t.personLevelTitle}>
          {ACCESS_LEVELS.map((key) => {
            // A full admin cannot be an accountant.
            const blocked = key === 'full' && person.accountant;
            const changesNothing = key === level;
            return (
              <button
                key={key}
                type="button"
                className="btn btn-ghost"
                disabled={!editable || blocked || changesNothing}
                title={!editable ? undefined : blocked ? t.personFullBlockedByAccountant : changesNothing ? t.personLevelNoChange : undefined}
                onClick={() => chooseLevel(key)}
              >
                {t.personLevelOption[key]}
              </button>
            );
          })}
        </div>
        {fullAdmin && <p className="muted permission-hint">{t.personFullRowsHint}</p>}
        {editable && person.accountant && !fullAdmin && <p className="muted permission-hint">{t.personFullBlockedByAccountant}</p>}
        {editable && !fullAdmin && <p className="muted permission-hint">{t.personRowsSaveHint}</p>}
      </div>

      {catalog.sections.map((section) => {
        const sectionRows = rows.filter((row) => row.section === section.id);
        if (sectionRows.length === 0) return null;
        const open = openSections.has(section.id);
        const onRows = fullAdmin ? sectionRows.length : sectionRows.filter((row) => held.has(row.key)).length;
        return (
          <div key={section.id} className={`card permission-card person-section ${open ? 'open' : ''}`}>
            <button
              type="button"
              className="person-section-top"
              aria-expanded={open}
              onClick={() =>
                setOpenSections((current) => {
                  const next = new Set(current);
                  if (!next.delete(section.id)) next.add(section.id);
                  return next;
                })
              }
            >
              <h3>{section.titleHe}</h3>
              {/* Whether rows of the closed box are on, in words: the admin screens show no counts. */}
              <span className={`person-section-state ${onRows > 0 ? 'person-section-state-on' : 'muted'}`}>
                {onRows === 0 ? t.personSectionNone : onRows === sectionRows.length ? t.personSectionAll : t.personSectionSome}
              </span>
              <svg className="person-section-chevron" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M6 9l6 6 6-6" />
              </svg>
            </button>
            {open && (
              <div className="person-rows">
                {sectionRows.map((row) => (
                  <PermissionSwitchRow
                    key={row.key}
                    name={row.nameHe}
                    does={row.doesHe}
                    on={fullAdmin || held.has(row.key)}
                    disabled={!editable || fullAdmin}
                    onToggle={() => toggle(row.key)}
                  />
                ))}
              </div>
            )}
          </div>
        );
      })}

      {error && (
        <div className="card person-error-bar" role="alert">
          <span>{error}</span>
          <button className="btn btn-ghost btn-small" onClick={() => setError(null)}>
            {t.close}
          </button>
        </div>
      )}

      {pending && (
        <ConfirmModal
          title={t.permissionsConfirmTitle}
          note={
            <>
              <span className="person-confirm-line">{t.personConfirmIntro(person.email)}</span>
              {pending.level && <span className="person-confirm-line">{t.personConfirmLevel[pending.level]}</span>}
              {pending.fromFull && <span className="person-confirm-line">{t.personConfirmFromFull}</span>}
              {pending.removed.length > 0 && (
                <>
                  <span className="person-confirm-line">{pending.level ? t.personConfirmRemoved : t.personConfirmRemovedWith}</span>
                  {/* The dialog draws its note inside one paragraph, so the lines are spans. */}
                  <span className="person-confirm-rows">
                    {pending.removed.map((key) => (
                      <span key={key}>{nameOf.get(key) ?? key}</span>
                    ))}
                  </span>
                </>
              )}
            </>
          }
          confirmLabel={t.permissionsConfirm}
          warning
          danger={pending.level !== 'preset' || pending.removed.length > 0 || pending.fromFull}
          onConfirm={() => apply(pending.to)}
          onClose={() => setPending(null)}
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
