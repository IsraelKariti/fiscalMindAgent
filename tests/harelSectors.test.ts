import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isHarelFullReport, resolveHarelSectors } from '../src/browserRunner/harel.js';

// Harel reports app: one filter round per kind, the תחום option picked by its
// visible label (openspec `harel-fetch`). The labels are the site's own:
// "גמל והשתלמות" (verified live 2026-07-27), "פנסיה" (owner confirmed 2026-11-24).
const OPTIONS = ['בחר', ' ביטוח חיים ', 'גמל והשתלמות', 'פנסיה', 'בריאות'];

describe('harel sector resolution', () => {
  it('maps both kinds to their option labels, study fund first', () => {
    assert.deepEqual(resolveHarelSectors(OPTIONS, ['pension_annual', 'study_fund_annual']), [
      { kind: 'study_fund_annual', label: 'גמל והשתלמות' },
      { kind: 'pension_annual', label: 'פנסיה' },
    ]);
  });

  it('runs only the requested kinds and ignores keys it does not fetch', () => {
    assert.deepEqual(resolveHarelSectors(OPTIONS, ['study_fund_annual', 'form106']), [
      { kind: 'study_fund_annual', label: 'גמל והשתלמות' },
    ]);
  });

  it('fails loudly, listing the labels, when the pension option is missing', () => {
    assert.throws(
      () => resolveHarelSectors(['בחר', 'גמל והשתלמות', 'ביטוח'], ['study_fund_annual', 'pension_annual']),
      (err: Error) => /pension_annual/.test(err.message) && /גמל והשתלמות \| ביטוח/.test(err.message),
    );
  });
});

// Three searches by section name (openspec `harel-fetch`, "Harel documents are
// taken in three searches, one per named section"; owner, 2026-12-26). The
// section list is the one seen on the site on 2026-12-20.
const SECTIONS_SEEN = ['הכל', 'שיניים', 'גמל והשתלמות', 'פוליסות בריאות', 'פוליסות חיים', 'פנסיה', 'פוליסות בריאות קבוצתיות'];
const ALL_KEYS = ['pension_annual', 'study_fund_annual', 'life_insurance_annual', 'other'];

describe('harel three searches', () => {
  it('gives three rounds in order for the section list seen on the site', () => {
    assert.deepEqual(resolveHarelSectors(SECTIONS_SEEN, ALL_KEYS), [
      { kind: 'study_fund_annual', label: 'גמל והשתלמות' },
      { kind: 'pension_annual', label: 'פנסיה' },
      { kind: 'other', label: 'פוליסות חיים' },
    ]);
  });

  it('never searches the health and dental sections or the "all sections" choice', () => {
    const labels = resolveHarelSectors(SECTIONS_SEEN, ALL_KEYS).map((r) => r.label);
    for (const never of ['הכל', 'שיניים', 'פוליסות בריאות', 'פוליסות בריאות קבוצתיות']) assert.equal(labels.includes(never), false, never);
  });

  it('gives two rounds and no error when the list has no life policies option', () => {
    assert.deepEqual(resolveHarelSectors(['הכל', 'גמל והשתלמות', 'פנסיה', 'פוליסות בריאות'], ALL_KEYS), [
      { kind: 'study_fund_annual', label: 'גמל והשתלמות' },
      { kind: 'pension_annual', label: 'פנסיה' },
    ]);
  });

  it('still fails, listing the labels, when the pension option is missing', () => {
    assert.throws(
      () => resolveHarelSectors(['הכל', 'גמל והשתלמות', 'פוליסות חיים'], ALL_KEYS),
      (err: Error) => /pension_annual/.test(err.message) && /הכל \| גמל והשתלמות \| פוליסות חיים/.test(err.message),
    );
  });

  it('gives no round of its own to the managers insurance key', () => {
    assert.deepEqual(resolveHarelSectors(SECTIONS_SEEN, ['life_insurance_annual']), []);
  });

  it('drops the full report and keeps every other report type, in every round', () => {
    // The same test runs on the rows of each of the three searches.
    assert.equal(isHarelFullReport('דוחות תקופתיים'), true);
    assert.equal(isHarelFullReport('דוח תקופתי מקוצר'), false);
    assert.equal(isHarelFullReport('אישור מס דוח שנתי מקוצר'), false);
    assert.equal(isHarelFullReport('דוח שנתי למבוטח בביטוח חיים'), false);
  });
});

// The full annual report of an account is never downloaded (openspec
// `harel-fetch`). The report types are the site's own (verified live
// 2026-07-27); the owner confirmed 2026-12-20 that "דוחות תקופתיים" is the
// detailed report.
describe('harel full report', () => {
  it('skips the full annual report, whatever its whitespace', () => {
    assert.equal(isHarelFullReport('דוחות תקופתיים'), true);
    assert.equal(isHarelFullReport('דוחות  תקופתיים'), true);
    assert.equal(isHarelFullReport(' דוחות תקופתיים '), true);
  });

  it('skips a type that names a detailed report', () => {
    assert.equal(isHarelFullReport('דוח שנתי מפורט'), true);
    assert.equal(isHarelFullReport('דוח שנתי מלא'), true);
  });

  it('keeps the short report, the tax certificate and a type worded in any other way', () => {
    assert.equal(isHarelFullReport('דוח תקופתי מקוצר'), false);
    assert.equal(isHarelFullReport('אישור מס דוח שנתי מקוצר'), false);
    assert.equal(isHarelFullReport('דוחות תקופתיים מקוצרים'), false);
    assert.equal(isHarelFullReport('דוח שנתי למבוטח'), false);
    assert.equal(isHarelFullReport(''), false);
  });
});
