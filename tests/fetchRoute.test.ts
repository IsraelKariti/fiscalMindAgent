import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { defaultRoute } from '../src/browserRunner/protocol.js';
import { documentFetchProxyHosts } from '../src/config/env.js';
import { ACCESS_CATALOG, builtSites, type AccessEntry } from '../src/agents/declarationOfCapital/documentFetch/accessCatalog.js';
import {
  PROXY_HOSTS_SETTING_KEY,
  buildSiteRoutes,
  parseProxyHosts,
  routeChangeRefusal,
  routeFor,
  routeSettingKey,
} from '../src/agents/declarationOfCapital/documentFetch/fetchRouteRules.js';

// Outbound route of a website fetch (openspec `admin-fetch-proxy-toggle`): the
// admin's stored choice per site, the default that keeps today's behavior, and
// the cards of the site-access screen.

describe('the route of a provider', () => {
  it('default: through the proxy only with a variable of its own', () => {
    assert.equal(defaultRoute(true), 'proxy');
    assert.equal(defaultRoute(false), 'direct');
  });

  it('a stored choice wins over the default, both ways', () => {
    assert.equal(routeFor('proxy', false), 'proxy'); // Harel switched to the shared proxy
    assert.equal(routeFor('direct', true), 'direct'); // Phoenix switched to direct
    assert.equal(routeFor('proxy', true), 'proxy');
    assert.equal(routeFor('direct', false), 'direct');
  });

  it('no stored choice, or a stored value that is not a route, gives the default', () => {
    for (const stored of [null, undefined, '', 'PROXY', 'yes', '{"route":"proxy"}']) {
      assert.equal(routeFor(stored, true), 'proxy', String(stored));
      assert.equal(routeFor(stored, false), 'direct', String(stored));
    }
  });

  it('one settings key per provider', () => {
    assert.equal(routeSettingKey('harel'), 'document_fetch_route.harel');
    assert.equal(routeSettingKey('menora_mivtachim'), 'document_fetch_route.menora_mivtachim');
    assert.notEqual(routeSettingKey('harel'), PROXY_HOSTS_SETTING_KEY);
  });
});

describe('the published proxy hosts, read back by the web app', () => {
  const env = {
    DOCUMENT_FETCH_PROXY: 'http://su:sp@brd.superproxy.io:33335',
    DOCUMENT_FETCH_PROXY_PHOENIX: 'http://pu:pp@brd.superproxy.io:44445',
    DOCUMENT_FETCH_PROXY_BROKEN: 'not a url',
  };

  it('survives the trip through the settings table unchanged', () => {
    const published = documentFetchProxyHosts(env);
    assert.deepEqual(parseProxyHosts(JSON.stringify(published)), published);
  });

  it('anything unreadable counts as no proxy known', () => {
    const none = { shared: null, sharedSet: false, providers: {} };
    for (const raw of [null, undefined, '', 'not json', '42', 'null', '[]']) assert.deepEqual(parseProxyHosts(raw), none, String(raw));
    assert.deepEqual(parseProxyHosts('{"shared":7,"sharedSet":"yes","providers":{"Phoenix":5,"harel":"h:1"}}'), {
      shared: null,
      sharedSet: false,
      providers: { phoenix: null, harel: 'h:1' },
    });
  });
});

describe('the route cards of the site-access screen', () => {
  const sites = [
    { provider: 'phoenix', nameHe: 'הפניקס' },
    { provider: 'harel', nameHe: 'הראל' },
    { provider: 'migdal', nameHe: 'מגדל' },
  ];
  const ownOnly = { shared: null, sharedSet: false, providers: { phoenix: 'brd.superproxy.io:44445' } };
  const withShared = { ...ownOnly, shared: 'brd.superproxy.io:33335', sharedSet: true };
  const cardOf = (cards: ReturnType<typeof buildSiteRoutes>, provider: string) => {
    const card = cards.find((c) => c.provider === provider);
    assert.ok(card, provider);
    return card;
  };

  it('today, nobody chose: own variable → proxy, every other site direct with the switch disabled', () => {
    const cards = buildSiteRoutes(sites, ownOnly, {});
    assert.deepEqual(cards, [
      { provider: 'phoenix', nameHe: 'הפניקס', proxyAvailable: true, proxyHost: 'brd.superproxy.io:44445', route: 'proxy' },
      { provider: 'harel', nameHe: 'הראל', proxyAvailable: false, proxyHost: null, route: 'direct' },
      { provider: 'migdal', nameHe: 'מגדל', proxyAvailable: false, proxyHost: null, route: 'direct' },
    ]);
  });

  it('adding the shared proxy changes no route, and makes every switch usable', () => {
    const cards = buildSiteRoutes(sites, withShared, {});
    assert.deepEqual(
      cards.map((c) => [c.provider, c.route, c.proxyAvailable, c.proxyHost]),
      [
        ['phoenix', 'proxy', true, 'brd.superproxy.io:44445'], // its own proxy wins over the shared one
        ['harel', 'direct', true, 'brd.superproxy.io:33335'],
        ['migdal', 'direct', true, 'brd.superproxy.io:33335'],
      ],
    );
  });

  it('a stored choice is what the card marks', () => {
    const cards = buildSiteRoutes(sites, withShared, { harel: 'proxy', phoenix: 'direct', migdal: null });
    assert.equal(cardOf(cards, 'harel').route, 'proxy');
    assert.equal(cardOf(cards, 'phoenix').route, 'direct');
    assert.equal(cardOf(cards, 'migdal').route, 'direct');
  });

  it('a malformed own variable still counts as a proxy, with no host to show', () => {
    const card = cardOf(buildSiteRoutes(sites, { ...withShared, providers: { phoenix: null } }, {}), 'phoenix');
    assert.deepEqual([card.proxyAvailable, card.proxyHost, card.route], [true, null, 'proxy']);
  });

  it('a stored "proxy" that outlived the variables is shown as it is: the next login would fail, not go direct', () => {
    const card = cardOf(buildSiteRoutes(sites, ownOnly, { harel: 'proxy' }), 'harel');
    assert.deepEqual([card.proxyAvailable, card.route], [false, 'proxy']);
  });

  it('a change is refused for an unknown site, and for "proxy" with no proxy at all', () => {
    const cards = buildSiteRoutes(sites, ownOnly, {});
    assert.equal(routeChangeRefusal(undefined, 'direct'), 'unknown_provider');
    assert.equal(routeChangeRefusal(cardOf(cards, 'harel'), 'proxy'), 'no_proxy');
    assert.equal(routeChangeRefusal(cardOf(cards, 'harel'), 'direct'), null);
    assert.equal(routeChangeRefusal(cardOf(cards, 'phoenix'), 'direct'), null);
    assert.equal(routeChangeRefusal(cardOf(cards, 'phoenix'), 'proxy'), null);
    assert.equal(routeChangeRefusal(cardOf(buildSiteRoutes(sites, withShared, {}), 'harel'), 'proxy'), null);
  });
});

describe('the sites that get a route card', () => {
  const catalog: AccessEntry[] = [
    { group: 'pension', site: 'harel', product: 'pension_annual', nameHe: 'הראל' },
    { group: 'pension', site: 'clal', product: 'pension_annual', nameHe: 'כלל' },
    { group: 'study_fund', site: 'harel', product: 'study_fund_annual', nameHe: 'הראל' },
    { group: 'study_fund', site: 'meitav', product: 'study_fund_annual', nameHe: 'מיטב' },
  ];

  it('one card per built site whatever the number of products, in catalog order; none for a site that is not built', () => {
    const built = (e: AccessEntry) => e.site !== 'clal';
    assert.deepEqual(builtSites(catalog, built), [
      { provider: 'harel', nameHe: 'הראל' },
      { provider: 'meitav', nameHe: 'מיטב' },
    ]);
  });

  it('a site built for only its second product still gets its card', () => {
    const built = (e: AccessEntry) => e.site === 'harel' && e.product === 'study_fund_annual';
    assert.deepEqual(builtSites(catalog, built), [{ provider: 'harel', nameHe: 'הראל' }]);
  });

  it('the real catalog: every built site once', () => {
    const sites = builtSites();
    assert.equal(new Set(sites.map((s) => s.provider)).size, sites.length);
    assert.ok(sites.some((s) => s.provider === 'harel'));
    assert.ok(sites.every((s) => ACCESS_CATALOG.some((e) => e.site === s.provider)));
  });
});
