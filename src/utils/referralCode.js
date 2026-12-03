'use strict';

const CODE_PREFIX = 'RATU';
const CODE_PATTERN = new RegExp(`^${CODE_PREFIX}[A-HJ-NP-Z2-9]{5}$`);

module.exports = { CODE_PREFIX, CODE_PATTERN };
