'use strict';

const FIRST_DEPOSIT_BONUS_MINIMUM = 10000;
const DOUBLE_BONUS_MINIMUM = 25000;

function calculateFirstDepositBonus(amount) {
  if (!Number.isSafeInteger(amount) || amount < FIRST_DEPOSIT_BONUS_MINIMUM) return 0;
  return amount < DOUBLE_BONUS_MINIMUM ? Math.floor(amount * 0.5) : amount;
}

function hasUsedFirstDepositBonus(user, hasPriorBonusEligibleDeposit = false) {
  if (hasPriorBonusEligibleDeposit) return true;
  if (!user || typeof user !== 'object' || Array.isArray(user)) return false;
  if (user.deposit_bonus_used === true ||
      (user.events && user.events.deposit_double_used === true)) {
    return true;
  }
  const credits = user.deposit_credits;
  return Boolean(credits && typeof credits === 'object' && !Array.isArray(credits) &&
    Object.values(credits).some(credit => credit &&
      (credit.first_deposit_bonus_applied === true ||
        Number(credit.first_deposit_bonus) > 0)));
}

module.exports = {
  FIRST_DEPOSIT_BONUS_MINIMUM,
  DOUBLE_BONUS_MINIMUM,
  calculateFirstDepositBonus,
  hasUsedFirstDepositBonus,
};
