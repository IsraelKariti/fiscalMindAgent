import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { api, ApiError, type PermissionCatalog, type Person, type PersonKind } from '../../api';
import { useViewer } from '../../agents/ApiContext';
import { getAgentUI } from '../../agents/registry';
import { useT } from '../../i18n';

interface Props {
  /** The signed-in admin: his own card is marked. */
  currentUserId: string | null;
  /** Opens the page of one person, where his access is changed. */
  onOpenPerson: (userId: string) => void;
  /** Opens the page of an accountant, where his agent types are changed. Absent when the viewer may not open that screen. */
  onOpenAccountant?: (email: string) => void;
  /** A person was added with an accountant account: the roster of the other screens reloads. */
  onChanged: () => void;
}

/** The admin access a new person starts with; every row is then chosen on his page. */
const START_ACCESS = ['none', 'preset', 'full'] as const;
type StartAccess = (typeof START_ACCESS)[number];
const KINDS: PersonKind[] = ['full', 'limited', 'accountant', 'staff', 'none'];
const PAGE = 50;

/**
 * The permissions screen (openspec `granular-permissions`, capability
 * `user-permissions`): one card per person the platform knows, with a line per
 * kind of access he holds. A card opens the page of the person, where a full
 * admin changes his access (AdminPerson). A full admin also adds a person by
 * email here. A limited admin who holds this screen sees every card and no
 * control. Agent types and staff lists are changed on their own screens: the
 * card links there.
 */
export function AdminPermissions({ currentUserId, onOpenPerson, onOpenAccountant, onChanged }: Props) {
  const { t } = useT();
  const { limited } = useViewer();
  // The names of the rows, for the line of a limited admin.
  const [catalog, setCatalog] = useState<PermissionCatalog | null>(null);
  const [people, setPeople] = useState<Person[] | null>(null);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<PersonKind | 'all'>('all');
  const [error, setError] = useState<string | null>(null);
  const [addEmail, setAddEmail] = useState('');
  const [addName, setAddName] = useState('');
  const [addAccess, setAddAccess] = useState<StartAccess>('none');
  const [addAccountant, setAddAccountant] = useState(false);
  // "Own accountant account only" always comes with the account, a full admin never has one,
  // and between the two the box decides.
  const addsAccountant = addAccess === 'none' ? true : addAccess === 'full' ? false : addAccountant;
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    api.adminPermissionCatalog().then(setCatalog).catch(() => {});
  }, []);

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

  const shownName = (p: Person): string => p.hebrewName ?? p.name ?? p.email;

  /** What a limited admin may do, in plain words: the screens he sees, whether he enters accountants' workspaces, whether he changes anything. */
  const limitedLine = (p: Person): string => {
    const rows = (catalog?.permissions ?? []).filter((row) => p.permissions.includes(row.key));
    const screens = rows.filter((row) => row.group === 'screen').map((row) => row.nameHe);
    const changes = rows.some((row) => row.group === 'workspace' || row.group === 'action');
    return [
      screens.length > 0 ? t.permissionsLineLimitedScreens(screens.join(', ')) : t.permissionsLineLimitedNoScreens,
      p.permissions.includes('view_as.start') ? t.permissionsLineLimitedViewAs : t.permissionsLineLimitedNoViewAs,
      changes ? t.permissionsLineLimitedChanges : t.permissionsLineLimitedNoChanges,
    ].join(' ');
  };

  const addPerson = async () => {
    const email = addEmail.trim();
    if (!email) return;
    setAdding(true);
    setError(null);
    try {
      const accountant = addsAccountant;
      const added = await api.adminAddPerson({
        email,
        ...(addName.trim() ? { name: addName.trim() } : {}),
        fullAdmin: addAccess === 'full',
        permissions: addAccess === 'preset' ? (catalog?.preset ?? []) : [],
        accountant,
      });
      if (accountant) onChanged();
      // Each row is chosen on the page of the new person.
      onOpenPerson(added.userId);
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

      {!limited && (
        <div className="card">
          <h3>{t.permissionsAddTitle}</h3>
          <p className="muted">
            {t.permissionsAddDesc} {t.permissionsAddAfterHint}
          </p>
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
            <StartAccessSwitch label={t.permissionsAddAccess} value={addAccess} disabled={adding || !catalog} onChange={setAddAccess} />
            <label className="permission-add-check">
              <input
                type="checkbox"
                checked={addsAccountant}
                disabled={adding || addAccess !== 'preset'}
                onChange={(e) => setAddAccountant(e.target.checked)}
              />
              <span>{t.permissionsAddAccountant}</span>
            </label>
            <button
              className="btn btn-primary"
              disabled={adding || !catalog || !addEmail.trim()}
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
          const names = agentNames(p);
          const noAccess = p.adminLevel === 'none' && !p.accountant && !p.staffOf;
          // A staff address that never signed in has no page of its own.
          const personId = p.userId;
          return (
            <article key={p.key} className="card permission-card">
              <header className="permission-card-head">
                <div>
                  <h3>
                    {personId ? (
                      <button className="link-button permission-card-open" title={t.permissionsOpenPerson} onClick={() => onOpenPerson(personId)}>
                        {shownName(p)}
                      </button>
                    ) : (
                      shownName(p)
                    )}
                  </h3>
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
                {p.adminLevel === 'limited' && (
                  <li>
                    <span className="permission-line-kind">{t.permissionsKind['limited']}</span>
                    {limitedLine(p)}
                  </li>
                )}
                {p.accountant && (
                  <li>
                    <span className="permission-line-kind">{t.permissionsKind['accountant']}</span>
                    {names ? t.permissionsLineAccountant(names) : t.permissionsLineAccountantNoAgents}{' '}
                    {onOpenAccountant && (
                      <button className="link-button" onClick={() => onOpenAccountant(p.email)}>
                        {t.permissionsOpenAccountant}
                      </button>
                    )}
                  </li>
                )}
                {p.staffOf && (
                  <li>
                    <span className="permission-line-kind">{t.permissionsKind['staff']}</span>
                    {t.permissionsLineStaff(p.staffOf.name ?? p.staffOf.email)}{' '}
                    {onOpenAccountant && (
                      <button className="link-button" onClick={() => p.staffOf && onOpenAccountant(p.staffOf.email)}>
                        {t.permissionsOpenStaffAccountant}
                      </button>
                    )}
                  </li>
                )}
                {noAccess && <li className="muted">{t.permissionsLineNone}</li>}
              </ul>

              {personId && (
                <div className="permission-controls">
                  <button className="btn btn-small" onClick={() => onOpenPerson(personId)}>
                    {t.permissionsOpenPerson}
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>

      {people !== null && people.length < total && (
        <button className="btn btn-ghost permission-more" onClick={() => void showMore()}>
          {t.permissionsShowMore}
        </button>
      )}

    </section>
  );
}

/** The admin access a new person starts with, as one switch; the chosen one is the pressed button. */
function StartAccessSwitch({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: StartAccess;
  disabled: boolean;
  onChange: (access: StartAccess) => void;
}) {
  const { t } = useT();
  return (
    <div
      className="seg-control permission-level"
      role="group"
      aria-label={label}
      style={{ '--seg-i': START_ACCESS.indexOf(value), '--seg-n': START_ACCESS.length } as CSSProperties}
    >
      <span className="seg-thumb" aria-hidden="true" />
      {START_ACCESS.map((access) => (
        <button
          key={access}
          type="button"
          className={`seg-option ${value === access ? 'seg-active' : ''}`}
          aria-pressed={value === access}
          disabled={disabled || value === access}
          onClick={() => onChange(access)}
        >
          {t.permissionsAddAccessOption[access]}
        </button>
      ))}
    </div>
  );
}
