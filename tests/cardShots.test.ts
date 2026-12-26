import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { boxesInWindow, boxesOutsidePicture, nextBoxToShow } from '../src/browserRunner/cardShots.js';

// openspec `fetch-step-evidence`, "Every card of a reports page is in a step
// picture": the picture of the whole page holds a box only when the box ends
// inside the height of the page. A page that scrolls inside a frame of its own
// is as high as the window, so its lower boxes need a picture of their own.
describe('boxesOutsidePicture — the boxes the picture of the whole page does not hold', () => {
  it('holds every box of a long page', () => {
    const boxes = [
      { top: 300, bottom: 900 },
      { top: 950, bottom: 1550 },
      { top: 1600, bottom: 2200 },
    ];
    assert.deepEqual(boxesOutsidePicture(boxes, 2400), []);
  });

  it('names the boxes below the height of a page that scrolls inside a frame', () => {
    const boxes = [
      { top: 300, bottom: 700 },
      { top: 750, bottom: 1350 },
      { top: 1400, bottom: 2000 },
    ];
    assert.deepEqual(boxesOutsidePicture(boxes, 720), [1, 2]);
  });

  it('allows two pixels of rounding, and no more', () => {
    assert.deepEqual(boxesOutsidePicture([{ top: 0, bottom: 722 }], 720), []);
    assert.deepEqual(boxesOutsidePicture([{ top: 0, bottom: 723 }], 720), [0]);
  });

  it('answers nothing for a page with no box', () => {
    assert.deepEqual(boxesOutsidePicture([], 720), []);
  });
});

describe('boxesInWindow — the boxes that are whole inside the window', () => {
  it('names the boxes between the top and the bottom of the window', () => {
    const boxes = [
      { top: -400, bottom: -20 },
      { top: 10, bottom: 600 },
      { top: 300, bottom: 700 },
      { top: 650, bottom: 1250 },
    ];
    assert.deepEqual(boxesInWindow(boxes, 720), [1, 2]);
  });

  it('does not name a box that is cut at the top', () => {
    assert.deepEqual(boxesInWindow([{ top: -30, bottom: 400 }], 720), []);
  });
});

describe('nextBoxToShow — which box the code scrolls to next', () => {
  it('is the first box outside every picture so far', () => {
    assert.equal(nextBoxToShow([2, 3, 4, 5], new Set()), 2);
    // Two cards stand side by side: the picture of card 2 also holds card 3.
    assert.equal(nextBoxToShow([2, 3, 4, 5], new Set([2, 3])), 4);
  });

  it('is nothing when every box is in a picture', () => {
    assert.equal(nextBoxToShow([2, 3], new Set([2, 3])), null);
    assert.equal(nextBoxToShow([], new Set()), null);
  });
});
