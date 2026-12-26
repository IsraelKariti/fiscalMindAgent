import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isDetailedReportName, isHealthSectionName, isPartYearReportName } from '../src/browserRunner/reportNames.js';

// The shared drop rules of a site's list (openspec `document-fetch`): a row is
// left out only for a listed reason. A report of a part of a year and a place
// of health or dental insurance are two of them; any other name is downloaded.
describe('isPartYearReportName', () => {
  it('quarterly and monthly names are part-year', () => {
    for (const name of ['דוח רבעון 1', 'דוח רבעון שלישי לשנת 2025', 'דוח רבעוני ספטמבר 2026', 'דוח רבעוני', 'דוח חודשי 03/2025']) {
      assert.equal(isPartYearReportName(name), true, name);
    }
  });

  it('an annual report, short or detailed, and a tax certificate are not', () => {
    for (const name of ['דוח שנתי מקוצר', 'דוח שנתי מקוצר ואישורי מס', 'דוח שנתי מפורט', 'אישור מס', 'הצהרת הון', 'דוח תקופתי מקוצר']) {
      assert.equal(isPartYearReportName(name), false, name);
    }
  });

  it('a detailed report is its own reason, not a part-year one', () => {
    assert.equal(isDetailedReportName('דוח שנתי מפורט דצמבר 2025'), true);
    assert.equal(isPartYearReportName('דוח שנתי מפורט דצמבר 2025'), false);
  });
});

describe('isHealthSectionName', () => {
  it('health and dental places are health', () => {
    for (const name of ['פוליסות בריאות', 'שיניים', 'ביטוח בריאות', 'בריאות', 'פוליסות בריאות קבוצתיות', 'ביטוח שיניים']) {
      assert.equal(isHealthSectionName(name), true, name);
    }
  });

  it('life insurance, pension and general insurance places are not', () => {
    for (const name of ['פוליסות חיים', 'פנסיה', 'קרן פנסיה כללית', 'ביטוח כללי', 'גמל והשתלמות', 'ביטוח חיים', 'חיים/פנסיה', 'כל המוצרים']) {
      assert.equal(isHealthSectionName(name), false, name);
    }
  });
});
