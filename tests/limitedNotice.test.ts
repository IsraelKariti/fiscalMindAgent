import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { hideLimitedNotice, isLimitedNoticeHidden } from '../web/src/components/limitedNotice.js';

// openspec `dismiss-limited-access-notice`: the choice "understood, don't show
// again" of a limited admin is kept in the browser, per person.

function memoryStorage(): Pick<Storage, 'getItem' | 'setItem'> & { values: Map<string, string> } {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
  };
}

const broken: Pick<Storage, 'getItem' | 'setItem'> = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
};

describe('the hidden "limited access" notice', () => {
  it('is shown at first and hidden after the press', () => {
    const storage = memoryStorage();
    assert.equal(isLimitedNoticeHidden('friend@x.co', storage), false);
    hideLimitedNotice('friend@x.co', storage);
    assert.equal(isLimitedNoticeHidden('friend@x.co', storage), true);
  });

  it('is kept for the same person in any casing of his email', () => {
    const storage = memoryStorage();
    hideLimitedNotice('Friend@X.co', storage);
    assert.equal(isLimitedNoticeHidden('friend@x.co', storage), true);
    assert.equal(isLimitedNoticeHidden(' FRIEND@X.CO ', storage), true);
    assert.equal(storage.values.size, 1);
  });

  it('is still shown to another person on the same browser', () => {
    const storage = memoryStorage();
    hideLimitedNotice('friend@x.co', storage);
    assert.equal(isLimitedNoticeHidden('other@x.co', storage), false);
  });

  it('is shown, and nothing is stored, while the person is not known', () => {
    const storage = memoryStorage();
    hideLimitedNotice(null, storage);
    hideLimitedNotice('  ', storage);
    assert.equal(storage.values.size, 0);
    assert.equal(isLimitedNoticeHidden(null, storage), false);
    assert.equal(isLimitedNoticeHidden(undefined, storage), false);
  });

  it('is shown when the browser has no storage or the storage throws', () => {
    assert.equal(isLimitedNoticeHidden('friend@x.co', null), false);
    assert.doesNotThrow(() => hideLimitedNotice('friend@x.co', null));
    assert.equal(isLimitedNoticeHidden('friend@x.co', broken), false);
    assert.doesNotThrow(() => hideLimitedNotice('friend@x.co', broken));
  });
});
