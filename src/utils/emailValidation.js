'use strict';

const GMAIL_ADDRESS_PATTERN = /^[^\s@]+@gmail\.com$/i;

function isGmailAddress(email) {
  return typeof email === 'string' && GMAIL_ADDRESS_PATTERN.test(email.trim());
}

module.exports = { isGmailAddress };
