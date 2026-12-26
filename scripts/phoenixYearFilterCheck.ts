/**
 * Local check of the Phoenix reports-page code (openspec `phoenix-fetch`, the
 * year filter) on a SYNTHETIC page: no real account, no login, no network.
 *
 *   npx tsx scripts/phoenixYearFilterCheck.ts [case-name]
 *
 * The page copies the structure of the real reports page as it was saved in
 * the production download of 2026-12-24: three `app-mail-filter` groups whose
 * choices are `button[role=radio]` (the chosen one has aria-checked="true"),
 * the older years behind the link "הצגת שנים נוספות", rows as `[role=row]`
 * with `[role=cell]` cells, 8 rows per page, and a page bar inside
 * `app-paginator` whose current page is a bold inner span. A year choice
 * carries the same text class as a page button, as on the real page.
 *
 * It proves the code against that structure, not against the live site: the
 * live check stays a task of the owner.
 */
import { chromium, type Browser } from 'playwright';
import { attachCollector } from '../src/browserRunner/launch.js';
import { downloadFromReportsPage } from '../src/browserRunner/phoenix.js';
import { NoDocumentsOnSiteError, siteListsOf } from '../src/browserRunner/providerTypes.js';

interface Row {
  id: string;
  date: string;
  name: string;
  sector: string;
  /** The year the site's year filter shows the row under. */
  filterYear: number;
}

interface PageConfig {
  rows: Row[];
  /** The years the year group shows at first, and the ones behind the link. */
  shownYears: number[];
  olderYears: number[];
  hasYearGroup: boolean;
  /** A year whose click does nothing. */
  stuckYear: number | null;
  /** A click on a year leaves no choice marked, and a click on "every year" does nothing. */
  brokenFilter: boolean;
  /** The bar shows only the current page and the last one, so the next page is reached by the arrow. */
  narrowBar: boolean;
}

const GEMEL = 'גמל והשתלמות';
const PENSION = 'חיים/פנסיה';

/**
 * A list like the real one, newest first: per publishing year, the quarterly
 * reports of that year and the annual documents of the year before it.
 * `filterBy` says which year the site's filter shows a row under.
 */
function buildRows(filterBy: 'report' | 'publish', publishYears: number[], withoutAnnualOf: number | null = null): Row[] {
  const rows: Row[] = [];
  let n = 0;
  const add = (publishYear: number, reportYear: number, date: string, name: string, sector: string): void => {
    rows.push({ id: `row-${++n}`, date, name, sector, filterYear: filterBy === 'report' ? reportYear : publishYear });
  };
  for (const year of [...publishYears].sort((a, b) => b - a)) {
    add(year, year, `15.11.${year}`, `דוח רבעוני שלישי ${year}`, GEMEL);
    add(year, year, `30.09.${year}`, `דוח רבעון שלישי לשנת ${year}`, PENSION);
    add(year, year, `15.08.${year}`, `דוח רבעוני שני ${year}`, GEMEL);
    add(year, year, `30.06.${year}`, `דוח רבעון שני לשנת ${year}`, PENSION);
    add(year, year, `15.05.${year}`, `דוח רבעוני ראשון ${year}`, GEMEL);
    add(year, year, `31.03.${year}`, `דוח רבעון ראשון לשנת ${year}`, PENSION);
    const before = year - 1;
    if (before === withoutAnnualOf) continue;
    // Two policies with the same report name: both are documents.
    add(year, before, `15.03.${year}`, `דוח שנתי מקוצר ואישור מס ${before}`, GEMEL);
    add(year, before, `15.03.${year}`, `דוח שנתי מקוצר ואישור מס ${before}`, GEMEL);
    add(year, before, `15.03.${year}`, `דוח שנתי מלא ${before}`, GEMEL);
    add(year, before, `01.03.${year}`, `דוח מקוצר לשנת ${before}`, PENSION);
    add(year, before, `01.03.${year}`, `דוח מפורט לשנת ${before}`, PENSION);
    add(year, before, `01.03.${year}`, `אישור מס פנסיה לשנת ${before}`, PENSION);
  }
  return rows;
}

/** The ids of the rows the download must take for a tax year: the name carries the year, no quarterly and no detailed report. */
function expectedIds(rows: Row[], taxYear: number): string[] {
  return rows
    .filter((r) => r.name.includes(String(taxYear)) && !r.name.includes('רבעו') && !/מפורט|מלא/.test(r.name))
    .map((r) => r.id);
}

/** The page: plain DOM built by a small script, with the element names, roles and classes of the real page. */
function pageHtml(config: PageConfig): string {
  return `<!doctype html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8">
<title>הפניקס | דוחות</title>
<style>
  body { font-family: sans-serif; font-weight: 400; margin: 12px; }
  .caption-1-bold, .caption-2-bold { font-weight: 700; }
  app-mail-filter, app-paginator, app-mail-show-item { display: block; }
  button { background: #fff; border: 0 solid #ccc; padding: 4px 8px; cursor: pointer; }
  .border-2 { border-width: 2px; width: 32px; height: 32px; }
  app-icon[role=button] { display: inline-block; width: 16px; height: 16px; background: #36c; cursor: pointer; }
  [role=row] { border-bottom: 1px solid #ddd; padding: 4px 0; }
  [role=cell], [role=columnheader] { display: inline-block; min-width: 150px; }
  .underline { text-decoration: underline; cursor: pointer; }
  #panel { display: flex; gap: 24px; }
</style>
</head>
<body>
<div id="panel"></div>
<div role="table"><div role="rowgroup" id="rows"></div></div>
<div id="bar"></div>
<script>
const CONFIG = ${JSON.stringify(config)};
const PAGE_SIZE = 8;
const state = { year: null, page: 1, more: false, noneChosen: false };

const el = (tag, attrs, children) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) node.setAttribute(k, v);
  for (const child of children || []) node.append(child);
  return node;
};

const group = (title, choices, link) => {
  const box = el('div', { class: 'w-full md:w-48 ml-8 md:mt-0 mt-1' });
  for (const choice of choices) {
    const span = el('span', { class: choice.chosen ? 'py-5 caption-1-bold text-prime-orange' : 'py-5 text-dark-gray caption-1' }, [choice.label]);
    const button = el('button', {
      type: 'button',
      role: 'radio',
      class: 'ctr cursor-pointer flex justify-between item-center w-full p-0 criterion-div',
      'aria-checked': String(choice.chosen),
    }, [span]);
    button.addEventListener('click', choice.onClick);
    box.append(el('div', { class: 'md:pt-2 pr-1 crtWidth' }, [button]));
  }
  if (link) {
    const more = el('div', { class: 'md:mr-4 mt-4 caption-1 text-prime-blue underline c' }, [link.label]);
    more.addEventListener('click', link.onClick);
    box.append(more);
  }
  const title_ = el('div', { class: 'flex justify-between items-center' }, [el('span', { class: 'caption-2-bold text-med-gray opacity-80 mb-2 pr-3' }, [title])]);
  return el('app-mail-filter', { class: 'pt-6 pl-6 block' }, [el('div', { id: 'dialogFilter', class: 'mail-filter-dialog flex flex-col relative' }, [title_, box])]);
};

const still = (labels) => labels.map((label, i) => ({ label, chosen: i === 0, onClick: () => {} }));

const listed = () => CONFIG.rows.filter((row) => state.year === null || row.filterYear === state.year);

const render = () => {
  const panel = document.getElementById('panel');
  panel.replaceChildren(
    group('תחום', still(['כל התחומים', 'חיים/פנסיה', 'ביטוח בריאות', 'גמל והשתלמות'])),
    group('סוג', still(['כל הסוגים', 'דוחות', 'אישורי מס'])),
  );
  if (CONFIG.hasYearGroup) {
    const years = state.more ? [...CONFIG.shownYears, ...CONFIG.olderYears] : CONFIG.shownYears;
    const choices = [{
      label: 'כל השנים',
      chosen: state.year === null && !state.noneChosen,
      onClick: () => { if (CONFIG.brokenFilter) return; state.year = null; state.noneChosen = false; state.page = 1; render(); },
    }];
    for (const year of years) {
      choices.push({
        label: String(year),
        chosen: state.year === year && !state.noneChosen,
        onClick: () => {
          if (CONFIG.stuckYear === year) return;
          if (CONFIG.brokenFilter) { state.noneChosen = true; render(); return; }
          state.year = year; state.page = 1; render();
        },
      });
    }
    const link = !state.more && CONFIG.olderYears.length > 0
      ? { label: 'הצגת שנים נוספות', onClick: () => { state.more = true; render(); } }
      : null;
    panel.append(group('שנה', choices, link));
  }

  const rows = listed();
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const box = document.getElementById('rows');
  box.replaceChildren(el('div', { role: 'row' }, [
    el('div', { role: 'columnheader' }, ['תאריך']),
    el('div', { role: 'columnheader' }, ['שם הדוח']),
    el('div', { role: 'columnheader' }, ['תחום']),
  ]));
  for (const row of rows.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE)) {
    const download = el('app-icon', { role: 'button', 'aria-label': 'לחץ להורדת קובץ' + row.name });
    download.addEventListener('click', () => {
      const blob = new Blob(['%PDF-1.4\\n% ' + row.id + '\\n%%EOF\\n'], { type: 'application/pdf' });
      const a = el('a', { href: URL.createObjectURL(blob), download: row.name + '.pdf' });
      document.body.append(a);
      a.click();
      a.remove();
    });
    const view = el('button', { class: 'btn-small w-124px flex items-center justify-center', 'aria-label': 'לחץ לצפיה בקובץ' + row.name }, ['לצפייה']);
    const inner = el('div', { class: 'flex flex-col md:flex-row h-full px-4' }, [
      el('div', { role: 'cell', class: 'flex w-full justify-between md:w-15-p' }, [row.date]),
      el('div', { role: 'cell', class: 'flex justify-start items-center w-full pr-2' }, [el('h3', { class: 'truncate caption-1 max-w-464px mt-1 ml-0.5' }, [row.name])]),
      el('div', { role: 'cell', class: 'flex justify-start md:m-2' }, [row.sector]),
      el('div', { role: 'cell', class: 'flex items-center justify-end' }, [el('div', {}, [el('div', {}, [download]), view])]),
    ]);
    box.append(el('div', { role: 'row' }, [el('app-mail-show-item', {}, [el('div', { class: 'px-3.5 bg-white' }, [inner])])]));
  }

  const bar = document.getElementById('bar');
  bar.replaceChildren();
  if (pages > 1) {
    const go = (page) => () => { state.page = Math.min(pages, Math.max(1, page)); render(); };
    const arrow = (icon, onClick) => {
      const button = el('button', { class: 'w-8 h-8 cursor-pointer border-2 border-blue-white-300' }, [el('app-icon', { class: 'h-4 w-4' }, [el('span', { class: 'app-icon ' + icon })])]);
      button.addEventListener('click', onClick);
      return button;
    };
    const number = (page) => {
      const span = el('span', { class: page === state.page ? 'w-8 mx-4 caption-1-bold text-prime-blue' : 'w-8 mx-4' }, [String(page)]);
      const button = el('button', { class: 'cursor-pointer mt-1.5 md:mx-1 caption-1 text-med-gray p-0' }, [span]);
      button.addEventListener('click', go(page));
      return button;
    };
    const shown = new Set(CONFIG.narrowBar ? [state.page, pages] : [1, state.page - 1, state.page, state.page + 1, state.page === 1 ? 3 : 0, pages]);
    const numbers = [...shown].filter((p) => p >= 1 && p <= pages).sort((a, b) => a - b);
    const parts = [arrow('icon-16-chevron-right' + (state.page === 1 ? ' gray' : ''), go(state.page - 1))];
    numbers.forEach((page, i) => {
      if (i > 0 && page - numbers[i - 1] > 1) parts.push(el('span', { class: 'mt-2.5 md:mx-1 caption-1 text-med-gray p-0' }, ['...']));
      parts.push(number(page));
    });
    parts.push(arrow('icon-16-chevron-left', go(state.page + 1)));
    bar.append(el('app-paginator', {}, [el('div', { class: 'png-container flex md:justify-start justify-between' }, parts)]));
  }
};
render();
</script>
</body>
</html>`;
}

interface Case {
  name: string;
  what: string;
  taxYear: number;
  config: PageConfig;
  expect:
    | { outcome: 'documents'; ids: string[]; steps: string[] }
    | { outcome: 'no_documents'; message: RegExp; steps: string[] }
    | { outcome: 'error'; message: RegExp };
}

const YEARS = [2026, 2025, 2024, 2023];
const base = (rows: Row[], over: Partial<PageConfig> = {}): PageConfig => ({
  rows,
  shownYears: [2026, 2025, 2024],
  olderYears: [2023, 2022],
  hasYearGroup: true,
  stuckYear: null,
  brokenFilter: false,
  narrowBar: false,
  ...over,
});
const fullWalk = (pages: number): string[] => Array.from({ length: pages }, (_, i) => `phoenix-07-page-${i + 1}-done`);
const yearWalk = (year: number, pages: number): string[] => [
  `phoenix-06b-year-${year}`,
  ...Array.from({ length: pages }, (_, i) => `phoenix-07-year-${year}-page-${i + 1}-done`),
];

function cases(): Case[] {
  const byReport = buildRows('report', YEARS);
  const byPublish = buildRows('publish', YEARS);
  // 4 publishing years × 12 rows = 48 rows = 6 pages of the full list.
  return [
    {
      name: 'a-year-shown',
      what: 'the tax year is shown and its list holds the reports, on two pages',
      taxYear: 2025,
      config: base(byReport),
      expect: { outcome: 'documents', ids: expectedIds(byReport, 2025), steps: yearWalk(2025, 2) },
    },
    {
      name: 'b-year-behind-link',
      what: 'the tax year is behind the link "הצגת שנים נוספות"',
      taxYear: 2023,
      config: base(byReport),
      expect: { outcome: 'documents', ids: expectedIds(byReport, 2023), steps: yearWalk(2023, 2) },
    },
    {
      name: 'c-no-year-group',
      what: 'the page has no year group, so the full list of six pages is walked',
      taxYear: 2025,
      config: base(byReport, { hasYearGroup: false }),
      expect: { outcome: 'documents', ids: expectedIds(byReport, 2025), steps: fullWalk(6) },
    },
    {
      name: 'd-year-not-offered',
      what: 'the filter does not offer the tax year, so the full list is walked',
      taxYear: 2025,
      config: base(byReport, { shownYears: [2026, 2024], olderYears: [2023] }),
      expect: { outcome: 'documents', ids: expectedIds(byReport, 2025), steps: fullWalk(6) },
    },
    {
      name: 'e-choice-does-not-take',
      what: 'the click on the tax year is not marked as chosen, so the full list is walked and each row is taken once',
      taxYear: 2025,
      config: base(byReport, { stuckYear: 2025 }),
      expect: { outcome: 'documents', ids: expectedIds(byReport, 2025), steps: fullWalk(6) },
    },
    {
      name: 'f-filter-by-publishing-date',
      what: 'the filter goes by the publishing date: the list of the tax year gives nothing, and the full walk finds the reports',
      taxYear: 2025,
      config: base(byPublish),
      expect: { outcome: 'documents', ids: expectedIds(byPublish, 2025), steps: [...yearWalk(2025, 2), ...fullWalk(6)] },
    },
    {
      name: 'g-filter-cannot-be-put-back',
      what: 'the click on the tax year leaves no choice marked and "כל השנים" cannot be chosen again: the download fails',
      taxYear: 2025,
      config: base(byReport, { brokenFilter: true }),
      expect: { outcome: 'error', message: /could not be put back/ },
    },
    {
      name: 'h-next-page-by-arrow',
      what: 'the bar shows only the current and the last page, so the next page is reached by the arrow',
      taxYear: 2025,
      config: base(byReport, { hasYearGroup: false, narrowBar: true }),
      expect: { outcome: 'documents', ids: expectedIds(byReport, 2025), steps: fullWalk(6) },
    },
    {
      name: 'i-nothing-of-the-year',
      what: 'the site holds no annual document of the tax year: its list and then the full list are walked, and the outcome is "no documents"',
      taxYear: 2025,
      config: base(buildRows('report', YEARS, 2025)),
      expect: {
        outcome: 'no_documents',
        message: /the list of 2025 in the year filter was walked, and then every page of the full list/,
        // 2025 holds its six quarterly rows only: one page with no bar, named by the walk's own count.
        steps: [...yearWalk(2025, 1), ...fullWalk(6)],
      },
    },
    {
      name: 'j-year-never-listed',
      what: 'the filter does not offer the tax year and no row carries it: "no documents", and the error says the filter was not used',
      taxYear: 2019,
      config: base(byReport),
      expect: { outcome: 'no_documents', message: /the year filter was not used: the year filter does not offer 2019/, steps: fullWalk(6) },
    },
  ];
}

const noPause = async (): Promise<void> => undefined;

async function runCase(browser: Browser, c: Case): Promise<string[]> {
  const problems: string[] = [];
  const context = await browser.newContext({ locale: 'he-IL', acceptDownloads: true });
  const page = await context.newPage();
  const collector = attachCollector(page);
  try {
    await page.setContent(pageHtml(c.config), { waitUntil: 'load' });
    let ids: string[] | null = null;
    let lists: string[] = [];
    let failure: unknown = null;
    try {
      const docs = await downloadFromReportsPage(page, { taxYear: c.taxYear, documentKeys: ['pension_annual', 'study_fund_annual', 'other'] }, noPause);
      ids = docs.map((d) => /% (row-\d+)/.exec(d.buffer.toString('latin1'))?.[1] ?? '?');
      lists = siteListsOf(docs).map((l) => `${l.list}: ${l.options.join(', ')}`);
    } catch (err) {
      failure = err;
    }
    const steps = collector.items.map((item) => item.record.name).filter((name) => /^phoenix-0(6b|7)/.test(name));
    const message = failure instanceof Error ? failure.message : failure === null ? '' : String(failure);
    console.log(`   taken: ${ids ? ids.join(', ') || '(none)' : `— ${failure instanceof NoDocumentsOnSiteError ? 'no documents' : 'error'}: ${message}`}`);
    console.log(`   steps: ${steps.join(', ')}`);

    if (c.expect.outcome === 'documents') {
      if (!ids) problems.push(`expected documents, got: ${message}`);
      else if (ids.join(',') !== c.expect.ids.join(',')) problems.push(`taken rows differ: expected ${c.expect.ids.join(', ')}`);
      if (ids && c.config.hasYearGroup) {
        const year = lists.find((l) => l.startsWith('שנה: '));
        const allYears = [...c.config.shownYears, ...c.config.olderYears].map(String);
        if (lists.length !== 3 || !year || !allYears.every((y) => year.includes(y))) problems.push(`site lists differ: ${JSON.stringify(lists)}`);
      }
    } else if (c.expect.outcome === 'no_documents') {
      if (!(failure instanceof NoDocumentsOnSiteError)) problems.push(`expected "no documents", got: ${ids ? 'documents' : message}`);
      else if (!c.expect.message.test(message)) problems.push(`the error text differs: ${message}`);
    } else {
      if (failure === null || failure instanceof NoDocumentsOnSiteError) problems.push(`expected an error, got: ${ids ? 'documents' : message}`);
      else if (!c.expect.message.test(message)) problems.push(`the error text differs: ${message}`);
    }
    if (c.expect.outcome !== 'error' && steps.join(',') !== c.expect.steps.join(',')) {
      problems.push(`step names differ: expected ${c.expect.steps.join(', ')}`);
    }
  } finally {
    await context.close().catch(() => undefined);
  }
  return problems;
}

async function main(): Promise<void> {
  const only = process.argv[2];
  const browser = await chromium.launch({ channel: 'chrome', headless: true }).catch(() => chromium.launch({ headless: true }));
  let failed = 0;
  try {
    for (const c of cases()) {
      if (only && c.name !== only) continue;
      console.log(`${c.name} — ${c.what}`);
      const problems = await runCase(browser, c);
      if (problems.length === 0) console.log('   PASS');
      else {
        failed += 1;
        for (const problem of problems) console.log(`   FAIL: ${problem}`);
      }
    }
  } finally {
    await browser.close().catch(() => undefined);
  }
  if (failed > 0) {
    console.error(`${failed} case(s) failed`);
    process.exit(1);
  }
  console.log('all cases passed');
}

main().catch((err) => {
  console.error('the check failed to run:', err);
  process.exit(1);
});
