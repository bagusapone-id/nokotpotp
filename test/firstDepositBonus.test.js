'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  calculateFirstDepositBonus,
  hasUsedFirstDepositBonus,
} = require('../src/utils/firstDepositBonus');

test('calculates no bonus below Rp10,000, 50% below Rp25,000, and 100% from Rp25,000', () => {
  assert.equal(calculateFirstDepositBonus(5000), 0);
  assert.equal(calculateFirstDepositBonus(9999), 0);
  assert.equal(calculateFirstDepositBonus(10000), 5000);
  assert.equal(calculateFirstDepositBonus(24000), 12000);
  assert.equal(calculateFirstDepositBonus(24999), 12499);
  assert.equal(calculateFirstDepositBonus(25000), 25000);
  assert.equal(calculateFirstDepositBonus(100000), 100000);
});

test('only users without a qualifying prior deposit or legacy bonus marker are eligible', () => {
  assert.equal(hasUsedFirstDepositBonus({}), false);
  assert.equal(hasUsedFirstDepositBonus({ deposit_bonus_used: true }), true);
  assert.equal(hasUsedFirstDepositBonus({
    deposit_credits: { old: { credited: 5000, first_deposit_bonus_applied: false } },
  }), false);
  assert.equal(hasUsedFirstDepositBonus({
    deposit_credits: { old: { first_deposit_bonus_applied: true } },
  }), true);
  assert.equal(hasUsedFirstDepositBonus({ events: { deposit_double_used: true } }), true);
  assert.equal(hasUsedFirstDepositBonus({}, true), true);
});
