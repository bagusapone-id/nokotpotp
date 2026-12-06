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

  // Kalau ada reset_at, abaikan bonus usage sebelum timestamp reset
  const resetAt = Number(user.deposit_bonus_reset_at || 0);

  if (user.deposit_bonus_used === true ||
      (user.events && user.events.deposit_double_used === true)) {
    // Kalau reset pernah dilakukan, cek apakah ada deposit_credits SETELAH reset
    if (resetAt > 0) {
      // Kalau ada credit setelah reset → bonus sudah dipakai lagi
      const credits = user.deposit_credits;
      const usedAfterReset = credits && typeof credits === 'object' && !Array.isArray(credits) &&
        Object.values(credits).some(credit => credit &&
          (credit.first_deposit_bonus_applied === true || Number(credit.first_deposit_bonus) > 0) &&
          Number(credit.created_at || 0) > resetAt
        );
      if (usedAfterReset) return true;
      // Tidak ada credit setelah reset → bonus tersedia lagi
      return false;
    }
    return true;
  }

  const credits = user.deposit_credits;
  if (!credits || typeof credits !== 'object' || Array.isArray(credits)) return false;

  return Object.values(credits).some(credit => {
    if (!credit) return false;
    if (!(credit.first_deposit_bonus_applied === true || Number(credit.first_deposit_bonus) > 0)) return false;
    // Kalau ada reset, abaikan credit sebelum reset
    if (resetAt > 0 && Number(credit.created_at || 0) <= resetAt) return false;
    return true;
  });
}

module.exports = {
  FIRST_DEPOSIT_BONUS_MINIMUM,
  DOUBLE_BONUS_MINIMUM,
  calculateFirstDepositBonus,
  hasUsedFirstDepositBonus,
};
