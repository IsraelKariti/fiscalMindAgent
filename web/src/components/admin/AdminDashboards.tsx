import { useEffect, useState } from 'react';
import { api, type DashboardCard } from '../../api';
import { Gate } from '../../agents/Gate';
import { formatTimestamp } from '../../format';
import { useT } from '../../i18n';
import { CopyButton } from '../CopyButton';
import { routeHash } from './routePaths';

/**
 * The dashboards tab (#/dashboards, openspec `admin-dashboards`): one card per
 * dashboard the admins pushed, the one that changed last first. A card shows
 * the name, the description, the two dates and the original creator; a press
 * on it opens the dashboard.
 *
 * A dashboard is not made here. An admin builds its file with Claude Code on
 * his own machine and pushes it; the copy control only puts a request line with
 * this screen's address on the clipboard, for that session.
 */
export function AdminDashboards({ onOpen }: { onOpen: (id: string) => void }) {
  const { t } = useT();
  const [cards, setCards] = useState<DashboardCard[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .adminListDashboards()
      .then((reply) => {
        if (!cancelled) setCards(reply.dashboards);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // The address of this tab on this site: what a Claude Code session is given.
  const address = `${window.location.origin}${window.location.pathname}${routeHash({ screen: 'dashboards' })}`;

  return (
    <div className="dashboards-page">
      <section className="card dashboards-head">
        <div className="dashboards-head-text">
          <h2>{t.dashboardsTitle}</h2>
          <p className="muted">{t.dashboardsIntro}</p>
        </div>
        <Gate permission="dashboards.create">
          <CopyButton text={`Make a new FiscalMind dashboard with the fiscalmind-dashboards skill, and push it to this site: ${address}`} label={t.dashboardsCopyNew} />
        </Gate>
      </section>

      {failed ? (
        <div className="error-banner">{t.dashboardsLoadFailed}</div>
      ) : cards === null ? (
        <p className="muted">{t.loading}</p>
      ) : cards.length === 0 ? (
        <section className="card">
          <p className="muted">{t.dashboardsEmpty}</p>
        </section>
      ) : (
        <div className="dashboards-grid">
          {cards.map((card) => (
            <button key={card.id} type="button" className="card dashboard-card" onClick={() => onOpen(card.id)}>
              <span className="dashboard-card-title">{card.name}</span>
              {card.description && <span className="muted dashboard-card-description">{card.description}</span>}
              <DashboardFacts card={card} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** The small data of a dashboard, on its card and above its page: the original creator and the two dates. */
export function DashboardFacts({ card }: { card: DashboardCard }) {
  const { t } = useT();
  return (
    <span className="dashboard-facts">
      <span className="dashboard-fact">
        <span className="muted">{t.dashboardCreatedBy}</span>
        <span>{card.createdBy}</span>
      </span>
      <span className="dashboard-fact">
        <span className="muted">{t.dashboardCreatedAt}</span>
        <span>{formatTimestamp(card.createdAt)}</span>
      </span>
      <span className="dashboard-fact">
        <span className="muted">{t.dashboardUpdatedAt}</span>
        <span>{formatTimestamp(card.updatedAt)}</span>
      </span>
    </span>
  );
}
