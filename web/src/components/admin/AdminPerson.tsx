import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiError, type PermissionCatalog, type PermissionRow, type Person } from '../../api';
import { useViewer } from '../../agents/ApiContext';
import { useT } from '../../i18n';
import { undrawnRows } from '../../sample/drawnPermissions';
import { useSample } from '../../sample/sampleContext';
import { UNDRAWN_ADDRESSES } from '../../sample/undrawnAddresses';
import { ConfirmModal } from '../ConfirmModal';
import { PermissionSample } from './PermissionSample';
import { ACCESS_LEVELS, changedRows, inListOrder, levelOf, switchOff, switchOn, type AccessLevel } from './permissionSwitches';

interface Props {
  userId: string;
  /** The signed-in admin: nobody changes his own access. */
  currentUserId: string | null;
  onBack: () => void;
  /** Opens the page of an accountant (the link of a staff address). Absent when the viewer may not open that screen. */
  onOpenAccountant?: (email: string) => void;
}

/** The admin access of a person as the page shows it. A person who is not an admin holds no rows, and neither does a full admin. */
interface Access {
  /** A full admin made this person an admin (openspec `explicit-admin-mark`); false = the page shows the "make admin" button only. */
  admin: boolean;
  fullAdmin: boolean;
  held: ReadonlySet<string>;
}

/** A change that waits for a yes in the dialog. */
interface PendingChange {
  to: Access;
  /** "Make admin" or "remove admin", when that button was pressed. */
  role?: 'make' | 'remove';
  /** The access level button that was pressed, or null for the other changes. */
  level: AccessLevel | null;
  /** The rows the person loses, named in the dialog. */
  removed: string[];
  fromFull: boolean;
}

const NO_ACCESS: Access = { admin: false, fullAdmin: false, held: new Set() };

/**
 * The page of one person (openspec `granular-permissions`, capability
 * `user-permissions`; openspec `access-level-buttons`, `explicit-admin-mark`).
 *
 * A person is an admin only when a full admin made him one. For a person who
 * is not an admin the page shows one button, "make admin", and no permission.
 * For an admin it shows three access level buttons, each of which sets every
 * permission at once and none of which is shown as chosen; a sample of the app
 * with fictional data, on which a permission is given and taken by pressing
 * the thing it opens (openspec `visual-permissions`, `PermissionSample`); one
 * box that opens and closes (closed at first) with a row for every permission
 * the sample does not draw; and the "remove admin" button, which takes every
 * permission with it. The page holds permissions only: an accountant account
 * is activated and deactivated on the accountants screen.
 *
 * Every change is saved at once, and each save sends the whole set: there is no
 * "save" button. A permission switches on the permissions it needs and
 * switches off the permissions that need it. "Make admin", "remove admin", an
 * access level button, and a permission whose switching off takes others with
 * it, ask first in a dialog. A person who only holds the permissions screen
 * sees what is held, and no press of his changes anything.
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
  /** Whether the box of the permissions with no picture is open. It starts closed; a save does not close it. */
  const [boxOpen, setBoxOpen] = useState(false);
  // Inside the sample of the app this page is itself a fictional screen: it shows every permission as a row and no second sample.
  const inSample = useSample() !== null;
  // The same as `view`, readable by a click that comes before the next render.
  const viewRef = useRef<Access>(NO_ACCESS);
  // Saves go out one after the other, in the order of the clicks; the last one decides.
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const turnRef = useRef(0);
  const shownUserRef = useRef(userId);
  shownUserRef.current = userId;

  /** Shows the stored access of the person on the switches. */
  const show = useCallback((p: Person | null) => {
    const access: Access = {
      admin: p != null && p.adminLevel !== 'none',
      fullAdmin: p?.adminLevel === 'full',
      held: new Set(p?.adminLevel === 'limited' ? p.permissions : []),
    };
    viewRef.current = access;
    setPerson(p);
    setView(access);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setPerson(undefined);
    setError(null);
    setPending(null);
    setBoxOpen(false);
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
  // The rows of the box: every permission the sample does not draw (the analysis data permissions, and a new permission until its screen is drawn).
  const boxRows = useMemo<PermissionRow[]>(() => (inSample ? rows : undrawnRows(rows)), [rows, inSample]);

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
  const { admin, fullAdmin, held } = view;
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
        const stored = await api.adminSetPermissions(forUser, {
          admin: to.admin,
          fullAdmin: to.admin && to.fullAdmin,
          permissions: to.admin && !to.fullAdmin ? inListOrder(rows, to.held) : [],
        });
        if (shownUserRef.current !== forUser) return;
        setPerson((current) =>
          current ? { ...current, adminLevel: stored.fullAdmin ? 'full' : stored.admin ? 'limited' : 'none', permissions: stored.permissions } : current,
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
    // Only an admin holds rows, and a full admin holds all of them.
    if (!now.admin || now.fullAdmin) return;
    const next = now.held.has(key) ? switchOff(rows, now.held, key) : switchOn(rows, now.held, key);
    const to: Access = { admin: true, fullAdmin: false, held: next };
    const { removed } = changedRows(rows, now.held, next);
    // Switching one row on or off is saved at once. When other rows go off with it, the dialog names them first.
    if (removed.length > 1) setPending({ to, level: null, removed, fromFull: false });
    else apply(to);
  };

  /** An access level button replaces every row at once, so it always asks first. */
  const chooseLevel = (chosen: AccessLevel) => {
    const now = viewRef.current;
    const to: Access =
      chosen === 'full' ? { admin: true, fullAdmin: true, held: new Set() } : { admin: true, fullAdmin: false, held: new Set(chosen === 'preset' ? catalog.preset : []) };
    const removed = chosen === 'preset' && !now.fullAdmin ? changedRows(rows, now.held, to.held).removed : [];
    setPending({ to, level: chosen, removed, fromFull: now.fullAdmin && chosen !== 'full' });
  };

  /** "Make admin": the person becomes an admin with no permission yet. It changes where he lands at sign-in, so it asks first. */
  const makeAdmin = () => setPending({ to: { admin: true, fullAdmin: false, held: new Set() }, role: 'make', level: null, removed: [], fromFull: false });

  /** "Remove admin": the person stops being an admin and loses every row. The dialog names the rows. */
  const removeAdmin = () => {
    const now = viewRef.current;
    setPending({ to: NO_ACCESS, role: 'remove', level: null, removed: inListOrder(rows, now.held), fromFull: now.fullAdmin });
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

      {!admin && (
        <div className="card permission-card">
          <h3>{t.personNotAdmin}</h3>
          <p className="muted permission-hint">{t.personMakeAdminHint}</p>
          <div className="person-level">
            <button
              type="button"
              className="btn btn-primary"
              disabled={!editable}
              title={person.staffOf ? t.permissionsRefusal['staff_address'] : undefined}
              onClick={makeAdmin}
            >
              {t.personMakeAdmin}
            </button>
          </div>
        </div>
      )}

      {admin && (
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
      )}

      {/* The permissions the sample does not draw are the third view of the sample card: rows with switches. */}
      {admin && !inSample && (
        <PermissionSample
          rows={rows}
          catalog={catalog}
          held={held}
          fullAdmin={fullAdmin}
          editable={editable}
          onToggle={toggle}
          rowsPane={
            boxRows.length > 0 ? (
              <div className="perm-sample-rows">
                {/* Two groups: the analysis data (tables a person or his AI assistant reads from the server), then the rest. Each row says in plain words what it reveals or allows. */}
                {(['data', 'other'] as const).map((group) => {
                  const groupRows = boxRows.filter((row) => (row.key.startsWith('data.') ? 'data' : 'other') === group);
                  if (groupRows.length === 0) return null;
                  return (
                    <section key={group} className={`person-rows perm-sample-rows-group perm-sample-rows-${group}`}>
                      <h4>{group === 'data' ? t.personUndrawn.dataTitle : t.personUndrawn.otherTitle}</h4>
                      <p className="muted permission-hint">{group === 'data' ? t.personUndrawn.dataIntro : t.personUndrawn.otherIntro}</p>
                      {group === 'data' && <p className="permission-hint perm-sample-rows-warning">{t.personUndrawn.dataWarning}</p>}
                      {groupRows.map((row) => (
                        <PermissionSwitchRow
                          key={row.key}
                          name={row.nameHe}
                          does={row.doesHe}
                          note={t.personUndrawn.notes[row.key]}
                          addresses={UNDRAWN_ADDRESSES[row.key]}
                          on={fullAdmin || held.has(row.key)}
                          disabled={!editable || fullAdmin}
                          onToggle={() => toggle(row.key)}
                        />
                      ))}
                    </section>
                  );
                })}
              </div>
            ) : null
          }
        />
      )}

      {/* Inside the sample of the app this page draws no sample of its own: every permission is a row of one box. */}
      {admin && inSample && boxRows.length > 0 && (() => {
        const onRows = fullAdmin ? boxRows.length : boxRows.filter((row) => held.has(row.key)).length;
        return (
          <div className={`card permission-card person-section ${boxOpen ? 'open' : ''}`}>
            <button type="button" className="person-section-top" aria-expanded={boxOpen} onClick={() => setBoxOpen((open) => !open)}>
              <h3>{t.personBoxTitle}</h3>
              {/* Whether rows of the closed box are on, in words: the admin screens show no counts. */}
              <span className={`person-section-state ${onRows > 0 ? 'person-section-state-on' : 'muted'}`}>
                {onRows === 0 ? t.personSectionNone : onRows === boxRows.length ? t.personSectionAll : t.personSectionSome}
              </span>
              <svg className="person-section-chevron" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M6 9l6 6 6-6" />
              </svg>
            </button>
            {boxOpen && (
              <div className="person-rows">
                {boxRows.map((row) => (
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
      })()}

      {admin && (
        <div className="card permission-card">
          <h3>{t.personRemoveAdminTitle}</h3>
          <p className="muted permission-hint">{t.personRemoveAdminHint}</p>
          <div className="person-level">
            <button type="button" className="btn btn-danger" disabled={!editable} onClick={removeAdmin}>
              {t.personRemoveAdmin}
            </button>
          </div>
        </div>
      )}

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
              {pending.role === 'make' && <span className="person-confirm-line">{t.personMakeAdminConfirm}</span>}
              {pending.role === 'remove' && <span className="person-confirm-line">{t.personRemoveAdminConfirm}</span>}
              {pending.level && <span className="person-confirm-line">{t.personConfirmLevel[pending.level]}</span>}
              {pending.fromFull && <span className="person-confirm-line">{t.personConfirmFromFull}</span>}
              {pending.removed.length > 0 && (
                <>
                  <span className="person-confirm-line">{pending.level || pending.role ? t.personConfirmRemoved : t.personConfirmRemovedWith}</span>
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
          danger={pending.role !== 'make' && (pending.level !== 'preset' || pending.removed.length > 0 || pending.fromFull)}
          onConfirm={() => apply(pending.to)}
          onClose={() => setPending(null)}
        />
      )}
    </section>
  );
}

/** One permission: its name, one sentence on what it allows, and its switch. */
function PermissionSwitchRow({
  name,
  does,
  note,
  addresses,
  on,
  disabled,
  onToggle,
}: {
  name: string;
  does: string;
  /** In plain words what the permission reveals or allows, for a row with no picture in the sample. */
  note?: { shows?: string; hides?: string; allows?: string; why?: string };
  /** The server addresses the permission opens, each as "METHOD /path". */
  addresses?: readonly string[];
  on: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  const { t } = useT();
  const noteLines = note ? (['shows', 'hides', 'allows', 'why'] as const).filter((kind) => note[kind]) : [];
  return (
    <div className="person-row">
      <div className="person-row-text">
        <span className="person-row-name">{name}</span>
        {/* With a note the short sentence of the list is left out: the note says the same in more words. */}
        {noteLines.length === 0 && <span className="person-row-does">{does}</span>}
        {noteLines.map((kind) => (
          <span key={kind} className={`person-row-note person-row-note-${kind}`}>
            <strong>{t.personUndrawn.labels[kind]}:</strong> {note![kind]}
          </span>
        ))}
        {addresses && addresses.length > 0 && (
          <span className="person-row-note person-row-addresses">
            <strong>{t.personUndrawn.addressLabel(addresses.length)}:</strong>
            {/* An address is English and reads left to right, also inside the Hebrew line. */}
            {addresses.map((address) => (
              <code key={address} dir="ltr">
                {address}
              </code>
            ))}
          </span>
        )}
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
