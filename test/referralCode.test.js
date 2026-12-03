'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { CODE_PREFIX, CODE_PATTERN } = require('../src/utils/referralCode');

test('referral codes use the RATU prefix and five supported characters', () => {
  assert.equal(CODE_PREFIX, 'RATU');
  assert.equal(CODE_PATTERN.test('RATUABCDE'), true);
  assert.equal(CODE_PATTERN.test('NOKOTPABCDE'), false);
  assert.equal(CODE_PATTERN.test('RATUABCDE1'), false);
});
