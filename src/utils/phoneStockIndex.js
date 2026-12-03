'use strict';

const crypto = require('crypto');

function normalizePhoneNumber(number) {
  return String(number || '').trim().replace(/\s/g, '');
}

function phoneNumberIndexKey(number) {
  return crypto.createHash('sha256').update(normalizePhoneNumber(number)).digest('hex');
}

module.exports = { normalizePhoneNumber, phoneNumberIndexKey };
