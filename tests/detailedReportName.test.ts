import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isDetailedReportName } from '../src/browserRunner/reportNames.js';

// The detailed (full) annual report is never downloaded from a fund site
// (openspec `document-fetch`). The names below are the sites' own.
describe('detailed report name', () => {
  it('recognises the detailed and the full report names', () => {
    assert.equal(isDetailedReportName('דוח מפורט לשנת 2024'), true);
    assert.equal(isDetailedReportName('דוח שנתי מלא 2024'), true);
    assert.equal(isDetailedReportName('דוח שנתי מפורט דצמבר 2023'), true);
    assert.equal(isDetailedReportName('מפורט'), true);
    assert.equal(isDetailedReportName('דוח שנתי (מלא) 2024'), true);
  });

  it('keeps the short report, the tax certificate and any other wording', () => {
    assert.equal(isDetailedReportName('דוח שנתי מקוצר ואישור מס 2024'), false);
    assert.equal(isDetailedReportName('דוח מקוצר לשנת 2023'), false);
    assert.equal(isDetailedReportName('דוח תקופתי מקוצר'), false);
    assert.equal(isDetailedReportName('אישור מס ביטוח חיים מקוצר לשנת 2023'), false);
    assert.equal(isDetailedReportName('דוח שנתי לעמית- מקפת אישית - לשנת 2024'), false);
    assert.equal(isDetailedReportName(''), false);
  });

  it('matches whole words only', () => {
    assert.equal(isDetailedReportName('דוח מלאי לשנת 2024'), false);
    assert.equal(isDetailedReportName('כיסוי מלאה 2024'), false);
  });
});
