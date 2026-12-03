'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { isValidUsernameFormat } = require('../src/utils/usernameValidation');

test('allows letters, numbers, and spaces in usernames', () => {
  assert.equal(isValidUsernameFormat('Ratu Nokos 123'), true);
  assert.equal(isValidUsernameFormat('Dewi Álvarez'), true);
  assert.equal(isValidUsernameFormat('  Budi  '), true);
});

test('rejects symbols and non-string usernames', () => {
  assert.equal(isValidUsernameFormat('Ratu_Nokos'), false);
  assert.equal(isValidUsernameFormat('Ratu!'), false);
  assert.equal(isValidUsernameFormat('Ratu🙂'), false);
  assert.equal(isValidUsernameFormat(123), false);
});
