import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  fundKindOf,
  fundProductOfItemName,
  fundProductOfWords,
  kindKeyOf,
} from '../src/agents/declarationOfCapital/documentFetch/fundProduct.js';

// The one word rule of the fund products (openspec `altshuler-file-split-by-fund`):
// the offer, the filing, the created item names and the file check all read
// a product through these functions.

describe('fundProductOfWords', () => {
  it('the product words of the titles the real Altshuler files print', () => {
    assert.equal(fundProductOfWords('קרן השתלמות'), 'study_fund');
    assert.equal(fundProductOfWords('קופת הגמל להשקעה'), 'investment_provident_fund');
    assert.equal(fundProductOfWords('קופת גמל להשקעה'), 'investment_provident_fund');
    assert.equal(fundProductOfWords('קופת הגמל'), 'provident_fund');
    assert.equal(fundProductOfWords('קופת גמל'), 'provident_fund');
    assert.equal(fundProductOfWords('קרן הפנסיה החדשה'), 'pension_fund');
    assert.equal(fundProductOfWords('קרן פנסיה חדשה'), 'pension_fund');
  });

  it('words that name no product', () => {
    assert.equal(fundProductOfWords('ביטוח מנהלים'), null);
    assert.equal(fundProductOfWords(''), null);
  });
});

describe('fundProductOfItemName', () => {
  it('a provident fund item', () => {
    assert.equal(fundProductOfItemName('קופת גמל באלטשולר שחם'), 'provident_fund');
  });

  it('a pension fund item', () => {
    assert.equal(fundProductOfItemName('אישור מס להצהרת הון — קרן פנסיה אלטשולר שחם ליום 31.12.2025'), 'pension_fund');
  });

  it('an investment provident fund item', () => {
    assert.equal(fundProductOfItemName('אישור יתרת קופת גמל להשקעה ליום 31.12.2025 — אלטשולר שחם'), 'investment_provident_fund');
  });

  it('a study fund item', () => {
    assert.equal(fundProductOfItemName('אישור יתרת קרן השתלמות ליום 31.12.2025 — אלטשולר שחם'), 'study_fund');
  });

  it('the catalog name holds both fund words: a general item', () => {
    assert.equal(fundProductOfItemName('אישור יתרות קופות גמל ופנסיה ליום 31.12.2025 — אלטשולר שחם'), 'general');
  });

  it('a name with no fund word', () => {
    assert.equal(fundProductOfItemName('אישור יתרות בנק לאומי'), null);
  });
});

describe('kinds', () => {
  it('the file check judges three kinds: the two provident products are one', () => {
    assert.equal(fundKindOf('study_fund'), 'study');
    assert.equal(fundKindOf('pension_fund'), 'pension');
    assert.equal(fundKindOf('provident_fund'), 'provident');
    assert.equal(fundKindOf('investment_provident_fund'), 'provident');
  });

  it('a product is delivered under one of the two kind keys of the fund sites', () => {
    assert.equal(kindKeyOf('study_fund'), 'study_fund_annual');
    assert.equal(kindKeyOf('provident_fund'), 'pension_annual');
    assert.equal(kindKeyOf('investment_provident_fund'), 'pension_annual');
    assert.equal(kindKeyOf('pension_fund'), 'pension_annual');
  });
});
