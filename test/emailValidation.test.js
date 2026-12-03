'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { isGmailAddress } = require('../src/utils/emailValidation');

test('allows Gmail addresses regardless of domain casing', () => {
  assert.equal(isGmailAddress('user@gmail.com'), true);
  assert.equal(isGmailAddress('user.name+tag@GMAIL.COM'), true);
  assert.equal(isGmailAddress('  user@gmail.com  '), true);
});

test('rejects non-Gmail or malformed addresses', () => {
  assert.equal(isGmailAddress('user@yahoo.com'), false);
  assert.equal(isGmailAddress('user@gmail.com.example'), false);
  assert.equal(isGmailAddress('@gmail.com'), false);
  assert.equal(isGmailAddress('user @gmail.com'), false);
  assert.equal(isGmailAddress(null), false);
});
