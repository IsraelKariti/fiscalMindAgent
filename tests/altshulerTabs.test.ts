import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { noDocumentsMessage, type TabOutcome } from '../src/browserRunner/altshulerTabs.js';

// A tab of the Altshuler Shaham reports page that gives no report for the tax
// year is skipped; only a download in which no tab gave a file ends with the
// "no documents on the site" outcome (openspec `altshuler-fetch`).
describe('noDocumentsMessage', () => {
  const pension = (skipped: TabOutcome['skipped']): TabOutcome => ({ key: 'pension_annual', tab: 'פנסיה', skipped });
  const gemel = (skipped: TabOutcome['skipped']): TabOutcome => ({ key: 'study_fund_annual', tab: 'גמל', skipped });

  it('both tabs gave a file: the download succeeds', () => {
    assert.equal(noDocumentsMessage([pension(null), gemel(null)], '2025'), null);
  });

  it('a general item, a pension fund only at the site: the empty "גמל" tab does not fail the download', () => {
    assert.equal(noDocumentsMessage([pension(null), gemel('no_report')], '2025'), null);
    assert.equal(noDocumentsMessage([pension(null), gemel('tab_not_shown')], '2025'), null);
    assert.equal(noDocumentsMessage([pension('year_not_offered'), gemel(null)], '2025'), null);
  });

  it('no tab gave a file: the message names the year and the reason of each tab', () => {
    const message = noDocumentsMessage([pension('no_report'), gemel('tab_not_shown')], '2025');
    assert.ok(message);
    assert.match(message!, /2025/);
    assert.match(message!, /פנסיה: the tab lists no report for the tax year/);
    assert.match(message!, /גמל: the tab is not shown/);
  });

  it('one tab only, and it is empty', () => {
    assert.match(noDocumentsMessage([gemel('year_not_offered')], '2025')!, /does not offer the tax year/);
  });
});
