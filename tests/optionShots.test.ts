import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_OPTION_ROWS, liftStyle, optionRowsToShow } from '../src/browserRunner/optionShots.js';

// The number of rows a plain list shows for its step picture (openspec
// `fetch-step-evidence`: "A list the browser draws outside the page is shown
// inside the page for its picture").
describe('option picture rows', () => {
  it('shows one row per option', () => {
    assert.equal(optionRowsToShow(7), 7); // the section list of Harel
    assert.equal(optionRowsToShow(12), 12); // the report type list of Migdal
  });

  it('shows the first 40 options of a longer list', () => {
    assert.equal(MAX_OPTION_ROWS, 40);
    assert.equal(optionRowsToShow(40), 40);
    assert.equal(optionRowsToShow(41), 40);
    assert.equal(optionRowsToShow(500), 40);
  });

  it('never goes under two rows: a size of 1 is drawn as a closed list', () => {
    assert.equal(optionRowsToShow(2), 2);
    assert.equal(optionRowsToShow(1), 2);
    assert.equal(optionRowsToShow(0), 2);
    assert.equal(optionRowsToShow(-3), 2);
  });

  it('takes a count that is not a whole number', () => {
    assert.equal(optionRowsToShow(7.9), 7);
    assert.equal(optionRowsToShow(Number.NaN), 2);
    assert.equal(optionRowsToShow(Number.POSITIVE_INFINITY), 2);
  });
});

describe('option picture style', () => {
  it('fixes the open list at the place of the closed one, above the page', () => {
    const style = liftStyle({ top: 76.4, left: 927.5, width: 260 });
    assert.match(style, /position:fixed !important/);
    assert.match(style, /top:76px !important/);
    assert.match(style, /left:928px !important/);
    assert.match(style, /width:260px !important/);
    assert.match(style, /height:auto !important/);
  });

  it('every rule wins over a rule of the site', () => {
    for (const rule of liftStyle({ top: 0, left: 0, width: 0 }).split(';')) assert.match(rule, / !important$/);
  });
});
