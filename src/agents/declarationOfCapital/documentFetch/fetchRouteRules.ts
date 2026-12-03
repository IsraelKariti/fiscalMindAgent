import { defaultRoute, type FetchRoute } from '../../../browserRunner/protocol.js';
import type { DocumentFetchProxyHosts } from '../../../config/env.js';

/**
 * The pure rules of a fetch session's outbound route (openspec
 * `admin-fetch-proxy-toggle`): which route a provider gets from the admin's
 * stored choice, and what the dashboard shows per site. No database, no
 * environment — fetchRoute.ts supplies both.
 */

export type { FetchRoute } from '../../../browserRunner/protocol.js';

/** The `app_settings` key holding the admin's route choice for one provider (`proxy` | `direct`). */
export function routeSettingKey(providerId: string): string {
  return `document_fetch_route.${providerId}`;
}

/** The `app_settings` key the worker publishes the proxy hosts under at start-up. */
export const PROXY_HOSTS_SETTING_KEY = 'document_fetch_proxy_hosts';

export function isFetchRoute(value: unknown): value is FetchRoute {
  return value === 'proxy' || value === 'direct';
}

/**
 * The route of a provider: the admin's stored choice when there is one,
 * otherwise the default (through the proxy only when the provider has a proxy
 * variable of its own — the shared proxy never moves the default). Anything
 * stored that is not a route counts as no choice.
 */
export function routeFor(storedChoice: string | null | undefined, hasOwnProxy: boolean): FetchRoute {
  return isFetchRoute(storedChoice) ? storedChoice : defaultRoute(hasOwnProxy);
}

const NO_PROXY_HOSTS: DocumentFetchProxyHosts = { shared: null, sharedSet: false, providers: {} };

/**
 * Reads the published proxy hosts back. The value crosses processes (worker →
 * web), so it is checked field by field; anything unreadable counts as "no
 * proxy known", which only disables the switches.
 */
export function parseProxyHosts(raw: string | null | undefined): DocumentFetchProxyHosts {
  if (!raw) return NO_PROXY_HOSTS;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return NO_PROXY_HOSTS;
  }
  if (typeof parsed !== 'object' || parsed === null) return NO_PROXY_HOSTS;
  const obj = parsed as { shared?: unknown; sharedSet?: unknown; providers?: unknown };
  const hostOrNull = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null);
  const providers =
    typeof obj.providers === 'object' && obj.providers !== null
      ? Object.fromEntries(Object.entries(obj.providers as Record<string, unknown>).map(([id, host]) => [id.toLowerCase(), hostOrNull(host)]))
      : {};
  return { shared: hostOrNull(obj.shared), sharedSet: obj.sharedSet === true, providers };
}

/** One site's card in the "outbound route" group of the site-access screen. */
export interface SiteRouteReport {
  provider: string;
  nameHe: string;
  /** A proxy exists for this site: its own variable, or the shared one. */
  proxyAvailable: boolean;
  /** host:port of the proxy the site would use; null when none, or when the variable is not a proxy URL. */
  proxyHost: string | null;
  /** The route the next login of this site gets. */
  route: FetchRoute;
}

/**
 * The route cards: one per built site, in the given order. `route` is the same
 * answer the worker gives at login (routeFor), so the screen never shows a
 * route the next session would not take — also when a stored "proxy" choice
 * outlived the proxy variables (proxyAvailable false, route proxy: that login
 * fails naming the variables, and the card lets the admin switch to direct).
 */
export function buildSiteRoutes(
  sites: ReadonlyArray<{ provider: string; nameHe: string }>,
  hosts: DocumentFetchProxyHosts,
  storedChoices: Readonly<Record<string, string | null | undefined>>,
): SiteRouteReport[] {
  return sites.map(({ provider, nameHe }) => {
    const hasOwn = Object.hasOwn(hosts.providers, provider);
    return {
      provider,
      nameHe,
      proxyAvailable: hasOwn || hosts.sharedSet,
      proxyHost: hasOwn ? (hosts.providers[provider] ?? null) : hosts.shared,
      route: routeFor(storedChoices[provider], hasOwn),
    };
  });
}

/** Why a route change is refused, or null when it may be saved. */
export function routeChangeRefusal(site: SiteRouteReport | undefined, route: FetchRoute): 'unknown_provider' | 'no_proxy' | null {
  if (!site) return 'unknown_provider';
  if (route === 'proxy' && !site.proxyAvailable) return 'no_proxy';
  return null;
}
