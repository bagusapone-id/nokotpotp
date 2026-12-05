'use strict';

const USERNAME_PATTERN = /^[\p{L}\p{N} ]+$/u;

function isValidUsernameFormat(username) {
  if (typeof username !== 'string') return false;
  return USERNAME_PATTERN.test(username.trim().normalize('NFC'));
}

module.exports = { isValidUsernameFormat };
