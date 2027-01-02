import { useMemo, useState } from 'react';
import { useViewer } from '../../agents/ApiContext';
import { Gate } from '../../agents/Gate';
import { getAgentUI } from '../../agents/registry';
import { adminAgentName } from '../../agents/groups';
import { useT } from '../../i18n';
import { AddAccountantModal } from '../AddAccountantModal';
import { StatusBadge, matchingStaff, rowStatus, type AccountantRow, type RowStatus } from './shared';

interface Props {
  rows: AccountantRow[];
  onOpen: (email: string) => void;
  onChanged: () => void;
}

/** The accountant roster: a searchable, filterable full-width table; a row opens the accountant's page. */
export function AccountantsTable({ rows, onOpen, onChanged }: Props) {
  const { t } = useT();
  const { can } = useViewer();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<RowStatus | 'all'>('all');
  const [adding, setAdding] = useState(false);

  // Each visible row with the team member the search found it through — null
  // when the accountant's own name or email matched (or there is no search).
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const found: { row: AccountantRow; viaStaff: ReturnType<typeof matchingStaff> }[] = [];
    for (const row of rows) {
      if (statusFilter !== 'all' && rowStatus(row) !== statusFilter) continue;
      const own =
        !q ||
        row.email.includes(q) ||
        (row.name ?? '').toLowerCase().includes(q) ||
        (row.hebrewName ?? '').toLowerCase().includes(q);
      const viaStaff = own ? null : matchingStaff(row, q);
      if (own || viaStaff) found.push({ row, viaStaff });
    }
    return found;
  }, [rows, query, statusFilter]);

  return (
    <section className="card admin-roster">
      <div className="card-header">
        <div className="card-title-row">
          <h2>{t.accountantsLabel}</h2>
          <span className="badge badge-neutral">{rows.length === 1 ? t.oneAccount : t.nAccounts(rows.length)}</span>
        </div>
        <Gate permission="accountants.add">
          <button className="btn btn-primary" onClick={() => setAdding(true)}>
            {t.addShort}
          </button>
        </Gate>
      </div>

      {rows.length === 0 ? (
        <div className="muted">{t.noAccountantsYet}</div>
      ) : (
        <>
          <div className="admin-toolbar">
            <input
              type="search"
              className="admin-search"
              placeholder={t.adminSearchPlaceholder}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <select
              aria-label={t.adminStatusLabel}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as RowStatus | 'all')}
            >
              <option value="all">{t.filterAll}</option>
              <option value="active">{t.activeBadge}</option>
              <option value="invited">{t.invitedBadge}</option>
              <option value="none">{t.noAccessBadge}</option>
            </select>
          </div>

          {visible.length === 0 ? (
            <div className="muted">{t.adminNoMatches}</div>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th className="admin-col-name">{t.nameLabel}</th>
                    <th className="admin-col-email">{t.emailLabel}</th>
                    <th>{t.adminStatusLabel}</th>
                    <th>{t.adminAgentsTitle}</th>
                    <th>{t.adminTeamTitle}</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map(({ row, viaStaff }) => (
                    <tr
                      key={row.email}
                      className="admin-table-row"
                      tabIndex={0}
                      onClick={() => onOpen(row.email)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') onOpen(row.email);
                      }}
                    >
                      <td className="admin-table-name">
                        {row.hebrewName ?? row.name ?? <span className="muted">—</span>}
                        {viaStaff && (
                          <div className="admin-table-note muted">
                            {t.adminTeamMatch} <bdi>{viaStaff.name ?? viaStaff.email}</bdi>
                          </div>
                        )}
                      </td>
                      <td>
                        <span dir="ltr">{row.email}</span>
                      </td>
                      <td>
                        <StatusBadge row={row} />
                      </td>
                      <td>
                        {row.user && row.user.agents.some((a) => a.enabled) ? (
                          // Every turned-on agent by the name the accountant sees, with its flavour: the admin reads here what each accountant has (openspec `agent-type-groups`).
                          <span className="admin-agent-names">
                            {row.user.agents
                              .filter((a) => a.enabled)
                              .map((a) => (
                                <span key={a.id}>{adminAgentName(a.name, getAgentUI(a.agentType), t)}</span>
                              ))}
                          </span>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td>
                        {row.user && row.user.staff.length > 0 ? (
                          row.user.staff.length
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {adding && (
        <AddAccountantModal
          onClose={() => setAdding(false)}
          onAdded={() => {
            setAdding(false);
            onChanged();
          }}
        />
      )}
    </section>
  );
}
