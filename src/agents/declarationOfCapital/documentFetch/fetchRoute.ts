import * as appSettings from '../../../db/queries/appSettings.js';
import { documentFetchHasOwnProxy, documentFetchProxyHosts } from '../../../config/env.js';
import { builtSites } from './accessCatalog.js';
import {
  PROXY_HOSTS_SETTING_KEY,
  buildSiteRoutes,
  parseProxyHosts,
  routeChangeRefusal,
  routeFor,
  routeSettingKey,
  type FetchRoute,
  type SiteRouteReport,
} from './fetchRouteRules.js';

/**
 * The outbound route of website fetches, as the admin chose it (openspec
 * `admin-fetch-proxy-toggle`): the stored choice per provider lives in
 * `app_settings`, the proxy secrets stay in the worker's environment. The rules
 * are in fetchRouteRules.ts; this file is their database and environment side.
 */

/**
 * The route the session starting now gets. Read per login, so an admin's
 * change applies to the next session with no restart. Runs in the worker,
 * whose environment holds the proxy variables.
 */
export async function resolveFetchRoute(providerId: string): Promise<FetchRoute> {
  const stored = await appSettings.get(routeSettingKey(providerId));
  return routeFor(stored?.value, documentFetchHasOwnProxy(providerId));
}

/**
 * Publishes which proxies exist — host and port only, never credentials — so
 * the web app can draw the route switches without holding the secrets. Called
 * when the worker starts; Azure restarts the worker on every app-setting change.
 */
export async function publishProxyHosts(): Promise<void> {
  await appSettings.upsert(PROXY_HOSTS_SETTING_KEY, JSON.stringify(documentFetchProxyHosts()));
}

/** The route cards of the site-access screen: every built site with its proxy host and the route in force. */
export async function loadSiteRoutes(): Promise<SiteRouteReport[]> {
  const sites = builtSites();
  const [hostsRow, ...choiceRows] = await Promise.all([
    appSettings.get(PROXY_HOSTS_SETTING_KEY),
    ...sites.map((site) => appSettings.get(routeSettingKey(site.provider))),
  ]);
  const stored = Object.fromEntries(sites.map((site, i) => [site.provider, choiceRows[i]?.value ?? null]));
  return buildSiteRoutes(sites, parseProxyHosts(hostsRow?.value), stored);
}

export type SaveSiteRouteResult = { ok: true; routes: SiteRouteReport[] } | { ok: false; refusal: 'unknown_provider' | 'no_proxy' };

/** Saves the admin's choice for one site, or says why it is refused (the stored choice then stays as it was). */
export async function saveSiteRoute(providerId: string, route: FetchRoute): Promise<SaveSiteRouteResult> {
  const routes = await loadSiteRoutes();
  const refusal = routeChangeRefusal(
    routes.find((r) => r.provider === providerId),
    route,
  );
  if (refusal) return { ok: false, refusal };
  await appSettings.upsert(routeSettingKey(providerId), route);
  return { ok: true, routes: await loadSiteRoutes() };
}
