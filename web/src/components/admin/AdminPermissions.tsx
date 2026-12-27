import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { api, ApiError, type AdminLevel, type Person, type PersonKind } from '../../api';
import { useViewer } from '../../agents/ApiContext';
import { getAgentUI } from '../../agents/registry';
import { useT } from '../../i18n';
import { ConfirmModal } from '../ConfirmModal';

interface Props {
  /** The signed-in admin: his own card has no level control (nobody changes his own admin access). */
  currentUserId: string | null;
  /** Opens the page of an accountant, where his agent types are changed. */
  onOpenAccountant: (email: string) => void;
  /** An accountant account was activated or deactivated: the roster of the other screens reloads. */
  onChanged: () => void;
}

const LEVELS: AdminLevel[] = ['none', 'viewer', 'full'];
const KINDS: PersonKind[] = ['full', 'viewer', 'accountant', 'staff', 'none'];
const PAGE = 50;

interface Pending {
  note: string;
  danger: boolean;
  run: () => Promise<unknown>;
}

/**
 * The permissions screen (openspec `admin-viewer-permissions`, capability
 * `user-permissions`): one card per person the platform knows, with a line per
 * kind of access he holds. A full admin sets the admin level and activates or
 * deactivates the accountant account on the card, and adds a person by email.
 * A read-only admin sees every card and no control. Agent types and staff
 * lists are changed on their own screens: the card links there.
 */
export function AdminPermissions({ currentUserId, onOpenAccountant, onChanged }: Props) {
  const { t } = useT();
  const { viewOnly } = useViewer();
  const [people, setPeople] = useState<Person[] | null>(null);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<PersonKind | 'all'>('all');
  const [error, setError] = useState<string | null>(null);
  /** The card whose change is on its way. */
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);

  const [addEmail, setAddEmail] = useState('');
  const [addName, setAddName] = useState('');
  const [addLevel, setAddLevel] = useState<AdminLevel>('viewer');
  const [addAccountant, setAddAccountant] = useState(false);
  const [adding, setAdding] = useState(false);

  // The filter of the request in flight: a slower, older answer never replaces a newer one.
  const requestRef = useRef(0);
  const load = useCallback(
    async (count: number) => {
      const request = ++requestRef.current;
      try {
        const reply = await api.adminListPeople({
          q: query.trim() || undefined,
          kind: kind === 'all' ? undefined : kind,
          limit: Math.min(200, Math.max(PAGE, count)),
        });
        if (request !== requestRef.current) return;
        setPeople(reply.people);
        setTotal(reply.total);
      } catch (err) {
        if (request !== requestRef.current) return;
        setPeople((current) => current ?? []);
        setError(err instanceof ApiError && err.message ? err.message : t.permissionsLoadFailed);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [query, kind],
  );

  // Typing waits a moment before it asks the server.
  useEffect(() => {
    const timer = window.setTimeout(() => void load(PAGE), 250);
    return () => clearTimeout(timer);
  }, [load]);

  const showMore = async () => {
    if (!people) return;
    try {
      const reply = await api.adminListPeople({
        q: query.trim() || undefined,
        kind: kind === 'all' ? undefined : kind,
        offset: people.length,
        limit: PAGE,
      });
      setPeople([...people, ...reply.people]);
      setTotal(reply.total);
    } catch (err) {
      setError(err instanceof ApiError && err.message ? err.message : t.permissionsLoadFailed);
    }
  };

  const refusalText = (err: unknown): string => {
    if (err instanceof ApiError) return (err.code && t.permissionsRefusal[err.code]) || err.message || t.permissionsSaveFailed;
    return t.permissionsSaveFailed;
  };

  /** Runs one change of a card, then reloads the cards that are on the screen. */
  const change = async (key: string, run: () => Promise<unknown>, accountantChanged: boolean) => {
    setBusyKey(key);
    setError(null);
    try {
      await run();
      await load(people?.length ?? PAGE);
      if (accountantChanged) onChanged();
    } catch (err) {
      setError(refusalText(err));
    } finally {
      setBusyKey(null);
    }
  };

  const shownName = (p: Person): string => p.hebrewName ?? p.name ?? p.email;

  const setLevel = (p: Person, to: AdminLevel) => {
    if (!p.userId || to === p.adminLevel) return;
    const userId = p.userId;
    const run = () => change(p.key, () => api.adminSetAdminAccess(userId, to), false);
    const lowers = LEVELS.indexOf(to) < LEVELS.indexOf(p.adminLevel);
    // Lowering a person, and giving the full level, ask first. Giving the read-only level does not.
    if (!lowers && to !== 'full') {
      void run();
      return;
    }
    const question = t.permissionsConfirmLevel(p.email, t.permissionsLevel[p.adminLevel] ?? '', t.permissionsLevel[to] ?? '');
    setPending({ note: to === 'full' ? `${question} ${t.permissionsConfirmFullNote}` : question, danger: lowers, run });
  };

  const activate = (p: Person) =>
    void change(p.key, () => api.adminAddToWhitelist(p.email, p.name ?? undefined, p.hebrewName ?? undefined), true);

  const deactivate = (p: Person) =>
    setPending({
      note: t.permissionsConfirmDeactivate(p.email),
      danger: true,
      run: () => change(p.key, () => api.adminRemoveFromWhitelist(p.email), true),
    });

  const addPerson = async () => {
    const email = addEmail.trim();
    if (!email) return;
    setAdding(true);
    setError(null);
    try {
      await api.adminAddPerson({
        email,
        ...(addName.trim() ? { name: addName.trim() } : {}),
        level: addLevel,
        accountant: addLevel === 'full' ? false : addAccountant,
      });
      setAddEmail('');
      setAddName('');
      setAddAccountant(false);
      await load(people?.length ?? PAGE);
      onChanged();
    } catch (err) {
      setError(refusalText(err));
    } finally {
      setAdding(false);
    }
  };

  const agentNames = (p: Person): string =>
    p.agents
      .filter((a) => a.enabled)
      .map((a) => t[getAgentUI(a.agentType).nameKey])
      .join(', ');

  return (
    <section className="permissions-screen">
      <div className="card">
        <div className="card-header">
          <div className="card-title-row">
            <h2>{t.permissionsTab}</h2>
          </div>
        </div>
        <p className="muted">{t.permissionsLead}</p>
        <div className="admin-toolbar">
          <input
            type="search"
            className="admin-search"
            placeholder={t.permissionsSearchPlaceholder}
            aria-label={t.permissionsSearchPlaceholder}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select aria-label={t.permissionsFilterLabel} value={kind} onChange={(e) => setKind(e.target.value as PersonKind | 'all')}>
            <option value="all">{t.permissionsFilterAll}</option>
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {t.permissionsKind[k]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {!viewOnly && (
        <div className="card">
          <h3>{t.permissionsAddTitle}</h3>
          <p className="muted">{t.permissionsAddDesc}</p>
          <div className="permission-add-form">
            <input
              type="email"
              dir="ltr"
              value={addEmail}
              placeholder={t.permissionsAddEmail}
              aria-label={t.permissionsAddEmail}
              disabled={adding}
              onChange={(e) => setAddEmail(e.target.value)}
            />
            <input
              type="text"
              value={addName}
              placeholder={t.permissionsAddName}
              aria-label={t.permissionsAddName}
              disabled={adding}
              onChange={(e) => setAddName(e.target.value)}
            />
            <LevelSwitch label={t.permissionsLevelLabel} value={addLevel} disabled={adding} onChange={setAddLevel} />
            <label className="permission-add-check">
              <input
                type="checkbox"
                checked={addLevel !== 'full' && addAccountant}
                disabled={adding || addLevel === 'full'}
                onChange={(e) => setAddAccountant(e.target.checked)}
              />
              <span>{t.permissionsAddAccountant}</span>
            </label>
            <button
              className="btn btn-primary"
              disabled={adding || !addEmail.trim() || (addLevel === 'none' && !addAccountant)}
              onClick={() => void addPerson()}
            >
              {adding ? t.saving : t.permissionsAddButton}
            </button>
          </div>
        </div>
      )}

      {error && <div className="error-banner">{error}</div>}
      {people === null && <div className="muted">{t.loading}</div>}
      {people !== null && people.length === 0 && <div className="muted">{t.permissionsEmpty}</div>}

      <div className="permission-list">
        {(people ?? []).map((p) => {
          const isSelf = currentUserId !== null && p.userId === currentUserId;
          const busy = busyKey === p.key;
          const names = agentNames(p);
          const noAccess = p.adminLevel === 'none' && !p.accountant && !p.staffOf;
          // A staff member's access is changed on his accountant's staff list, never here.
          const editable = !viewOnly && p.userId !== null && !p.staffOf;
          return (
            <article key={p.key} className="card permission-card">
              <header className="permission-card-head">
                <div>
                  <h3>{shownName(p)}</h3>
                  {shownName(p) !== p.email && (
                    <span className="muted" dir="ltr">
                      {p.email}
                    </span>
                  )}
                </div>
                <div className="permission-card-badges">
                  {isSelf && <span className="badge badge-neutral">{t.permissionsYou}</span>}
                  {!p.signedIn && <span className="badge badge-warning">{t.permissionsNotSignedIn}</span>}
                </div>
              </header>

              <ul className="permission-lines">
                {p.adminLevel === 'full' && (
                  <li>
                    <span className="permission-line-kind">{t.permissionsKind['full']}</span>
                    {t.permissionsLineFull}
                  </li>
                )}
                {p.adminLevel === 'viewer' && (
                  <li>
                    <span className="permission-line-kind">{t.permissionsKind['viewer']}</span>
                    {t.permissionsLineViewer}
                  </li>
                )}
                {p.accountant && (
                  <li>
                    <span className="permission-line-kind">{t.permissionsKind['accountant']}</span>
                    {names ? t.permissionsLineAccountant(names) : t.permissionsLineAccountantNoAgents}{' '}
                    <button className="link-button" onClick={() => onOpenAccountant(p.email)}>
                      {t.permissionsOpenAccountant}
                    </button>
                  </li>
                )}
                {p.staffOf && (
                  <li>
                    <span className="permission-line-kind">{t.permissionsKind['staff']}</span>
                    {t.permissionsLineStaff(p.staffOf.name ?? p.staffOf.email)}{' '}
                    <button className="link-button" onClick={() => p.staffOf && onOpenAccountant(p.staffOf.email)}>
                      {t.permissionsOpenStaffAccountant}
                    </button>
                  </li>
                )}
                {noAccess && <li className="muted">{t.permissionsLineNone}</li>}
              </ul>

              {editable && (
                <div className="permission-controls">
                  <span className="microlabel">{t.permissionsLevelLabel}</span>
                  <LevelSwitch
                    label={`${t.permissionsLevelLabel}: ${p.email}`}
                    value={p.adminLevel}
                    disabled={busy || isSelf}
                    title={isSelf ? t.permissionsOwnLevelHint : undefined}
                    onChange={(to) => setLevel(p, to)}
                  />
                  {p.accountant ? (
                    <button className="btn btn-ghost btn-small" disabled={busy} onClick={() => deactivate(p)}>
                      {t.permissionsDeactivate}
                    </button>
                  ) : (
                    p.adminLevel !== 'full' && (
                      <button className="btn btn-small" disabled={busy} onClick={() => activate(p)}>
                        {t.permissionsActivate}
                      </button>
                    )
                  )}
                </div>
              )}
              {!viewOnly && p.accountant && <p className="muted permission-hint">{t.permissionsAgentsHint}</p>}
              {!viewOnly && p.staffOf && <p className="muted permission-hint">{t.permissionsStaffHint}</p>}
            </article>
          );
        })}
      </div>

      {people !== null && people.length < total && (
        <button className="btn btn-ghost permission-more" onClick={() => void showMore()}>
          {t.permissionsShowMore}
        </button>
      )}

      {pending && (
        <ConfirmModal
          title={t.permissionsConfirmTitle}
          note={pending.note}
          confirmLabel={t.permissionsConfirm}
          danger={pending.danger}
          onConfirm={() => void pending.run()}
          onClose={() => setPending(null)}
        />
      )}
    </section>
  );
}

/** The three admin levels as one switch; the chosen level is the pressed button. */
function LevelSwitch({
  label,
  value,
  disabled,
  title,
  onChange,
}: {
  label: string;
  value: AdminLevel;
  disabled: boolean;
  title?: string;
  onChange: (level: AdminLevel) => void;
}) {
  const { t } = useT();
  return (
    <div
      className="seg-control permission-level"
      role="group"
      aria-label={label}
      title={title}
      style={{ '--seg-i': LEVELS.indexOf(value), '--seg-n': LEVELS.length } as CSSProperties}
    >
      <span className="seg-thumb" aria-hidden="true" />
      {LEVELS.map((level) => (
        <button
          key={level}
          type="button"
          className={`seg-option ${value === level ? 'seg-active' : ''}`}
          aria-pressed={value === level}
          disabled={disabled || value === level}
          onClick={() => onChange(level)}
        >
          {t.permissionsLevel[level]}
        </button>
      ))}
    </div>
  );
}
