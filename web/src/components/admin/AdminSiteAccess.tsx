import { useEffect, useState, type CSSProperties } from 'react';
import { useViewer } from '../../agents/ApiContext';
import { Gate } from '../../agents/Gate';
import {
  api,
  type FetchRoute,
  type SiteAccessEntry,
  type SiteAccessGroup,
  type SiteAccessReply,
  type SiteHealth,
  type SiteRoute,
} from '../../api';
import { formatTimestamp, LOCALE } from '../../format';
import { useT } from '../../i18n';

/**
 * Site access monitor (openspec `admin-site-access`): three sections (pension
 * funds, study funds, other sites), one card per site × product with a built
 * badge, a health badge, four access counts and the last access, loaded when
 * the screen opens. Above them, the outbound route of each built site
 * (openspec `admin-fetch-proxy-toggle`): through the proxy or directly — the
 * one thing on this screen an admin can change.
 */
export function AdminSiteAccess() {
  const { t } = useT();
  const [data, setData] = useState<SiteAccessReply | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  /** The site whose route is being saved; its switch is disabled meanwhile. */
  const [saving, setSaving] = useState<string | null>(null);

  // The card shows the stored route until the save answers, so a failed save
  // leaves it where it was.
  const changeRoute = (provider: string, route: FetchRoute) => {
    setSaving(provider);
    setSaveError(null);
    api
      .adminSetSiteRoute(provider, route)
      .then(({ routes }) => setData((d) => (d ? { ...d, routes } : d)))
      .catch(() => setSaveError(t.siteAccessRouteSaveFailed))
      .finally(() => setSaving(null));
  };

  useEffect(() => {
    let cancelled = false;
    api
      .adminSiteAccess()
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch(() => {
        if (!cancelled) setError(t.siteAccessLoadFailed);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="site-access-page">
      <p className="muted site-access-intro">{t.siteAccessIntro}</p>
      {(error || saveError) && <div className="error-banner">{error ?? saveError}</div>}
      {!error && !data && <p className="muted">{t.loading}</p>}
      {data && data.routes.length > 0 && <RouteGroup routes={data.routes} saving={saving} onChange={changeRoute} />}
      {data && data.groups.map((g) => <SiteGroup key={g.key} group={g} />)}
    </div>
  );
}

const ROUTE_OPTIONS: readonly FetchRoute[] = ['proxy', 'direct'];

function RouteGroup({
  routes,
  saving,
  onChange,
}: {
  routes: SiteRoute[];
  saving: string | null;
  onChange: (provider: string, route: FetchRoute) => void;
}) {
  const { t } = useT();
  return (
    <section className="site-access-group">
      <div className="site-access-group-head">
        <h3 className="site-access-group-title">{t.siteAccessRouteGroup}</h3>
        <span className="muted site-access-group-meta">{t.siteAccessRouteNote}</span>
      </div>
      <div className="site-access-grid">
        {routes.map((r) => (
          <RouteCard key={r.provider} route={r} saving={saving === r.provider} onChange={(next) => onChange(r.provider, next)} />
        ))}
      </div>
    </section>
  );
}

/**
 * One site's route: a two-way switch that saves on press (no dialog). "Through
 * the proxy" can be pressed only when a proxy exists for the site; "directly"
 * always can, so a site left on a proxy that no longer exists can be put back.
 */
function RouteCard({ route: r, saving, onChange }: { route: SiteRoute; saving: boolean; onChange: (next: FetchRoute) => void }) {
  const { t } = useT();
  const canChange = useViewer().can('site_access.route');
  const labels: Record<FetchRoute, string> = { proxy: t.siteAccessRouteProxy, direct: t.siteAccessRouteDirect };
  return (
    <div className="card site-access-card">
      <div className="site-access-card-head">
        <span className="site-access-card-title">{r.nameHe}</span>
      </div>
      <Gate permission="site_access.route" shownAlways>
      <div
        className="seg-control site-route-switch"
        role="group"
        aria-label={t.siteAccessRouteLabel(r.nameHe)}
        title={canChange ? undefined : t.limitedAccessMarkTitle}
        style={{ '--seg-i': ROUTE_OPTIONS.indexOf(r.route), '--seg-n': ROUTE_OPTIONS.length } as CSSProperties}
      >
        <span className="seg-thumb" aria-hidden="true" />
        {ROUTE_OPTIONS.map((option) => (
          <button
            key={option}
            type="button"
            className={`seg-option ${r.route === option ? 'seg-active' : ''}`}
            aria-pressed={r.route === option}
            disabled={!canChange || saving || r.route === option || (option === 'proxy' && !r.proxyAvailable)}
            onClick={() => onChange(option)}
          >
            {labels[option]}
          </button>
        ))}
      </div>
      </Gate>
      <div className="muted site-route-host">
        {!r.proxyAvailable ? (
          <span>{t.siteAccessRouteNoProxy}</span>
        ) : r.proxyHost ? (
          <>
            <span>{t.siteAccessRouteHost}:</span>
            <span className="mono" dir="ltr">
              {r.proxyHost}
            </span>
          </>
        ) : (
          <span>{t.siteAccessRouteHostInvalid}</span>
        )}
      </div>
    </div>
  );
}

function SiteGroup({ group }: { group: SiteAccessGroup }) {
  const { t } = useT();
  return (
    <section className="site-access-group">
      <div className="site-access-group-head">
        <h3 className="site-access-group-title">{t.siteAccessGroup[group.key]}</h3>
        <span className="muted site-access-group-meta">
          <span>{t.siteAccessBuiltOf(group.builtCount, group.size)}</span>
          <span>{t.siteAccessGroupTotal(group.totalAccesses)}</span>
        </span>
      </div>
      <div className="site-access-grid">
        {group.entries.map((e) => (
          <SiteCard key={`${e.site}/${e.product}`} entry={e} />
        ))}
      </div>
    </section>
  );
}

const HEALTH_BADGE: Record<SiteHealth, string> = {
  no_data: 'badge-neutral',
  healthy: 'badge-success',
  warning: 'badge-warning',
  failing: 'badge-danger',
};

function SiteCard({ entry: e }: { entry: SiteAccessEntry }) {
  const { t } = useT();
  const n = (v: number) => v.toLocaleString(LOCALE);
  return (
    <div className={`card site-access-card ${e.built ? '' : 'site-access-card-unbuilt'}`}>
      <div className="site-access-card-head">
        <span className="site-access-card-title">{e.nameHe}</span>
        <span className="site-access-badges">
          <span className={`badge ${e.built ? 'badge-success' : 'badge-neutral'}`}>{e.built ? t.siteAccessBuilt : t.siteAccessNotBuilt}</span>
          {e.built && <span className={`badge ${HEALTH_BADGE[e.health]}`}>{t.siteAccessHealth[e.health]}</span>}
        </span>
      </div>
      <div className="stat-row site-access-stats">
        <Stat label={t.siteAccessCountTotal} value={n(e.counts.total)} />
        <Stat label={t.siteAccessCountToday} value={n(e.counts.today)} />
        <Stat label={t.siteAccessCount7} value={n(e.counts.last7)} />
        <Stat label={t.siteAccessCount30} value={n(e.counts.last30)} />
      </div>
      {e.built && (
        <div className="muted site-access-last">
          {e.last ? (
            <>
              <span>
                {t.siteAccessLast}:{' '}
                <a className="site-access-last-link" href={`#/site-access/sessions/${encodeURIComponent(e.last.sessionId)}`} title={t.fetchEvidenceOpen}>
                  {formatTimestamp(e.last.at)} · {t.siteAccessOutcome[e.last.outcome]}
                </a>
              </span>
              {e.last.outcome === 'failed' && e.last.error && (
                <span className="site-access-error mono" dir="ltr">
                  {e.last.error}
                </span>
              )}
            </>
          ) : (
            <span>{t.siteAccessNoAccessYet}</span>
          )}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="site-access-stat">
      <span className="stat-label">{label}</span>
      <span className="stat-value" dir="ltr">
        {value}
      </span>
    </div>
  );
}
