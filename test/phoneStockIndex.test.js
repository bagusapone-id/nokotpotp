'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizePhoneNumber, phoneNumberIndexKey } = require('../src/utils/phoneStockIndex');

test('phone number index normalizes spacing consistently', () => {
  assert.equal(normalizePhoneNumber(' +62 812 345 '), '+62812345');
  assert.equal(
    phoneNumberIndexKey(' +62 812 345 '),
    phoneNumberIndexKey('+62812345')
  );
});
