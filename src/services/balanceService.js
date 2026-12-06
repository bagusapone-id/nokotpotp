'use strict';

function getBalanceBuckets(user) {
  if (!user || typeof user !== 'object' || Array.isArray(user)) {
    throw new Error('User balance record is invalid.');
  }

  const balance = Number(user.balance || 0);
  const withdrawableBalance = user.withdrawable_balance === undefined || user.withdrawable_balance === null
    ? balance
    : Number(user.withdrawable_balance);
  const referralBalance = Number(user.referral_balance || 0);

  if (!Number.isSafeInteger(balance) || balance < 0 ||
      !Number.isSafeInteger(withdrawableBalance) || withdrawableBalance < 0 ||
      withdrawableBalance > balance ||
      !Number.isSafeInteger(referralBalance) || referralBalance < 0) {
    throw new Error('User balance buckets are invalid.');
  }

  // bonus deposit = total - withdrawable - referral
  const bonusBalance = Math.max(0, balance - withdrawableBalance - referralBalance);

  return {
    balance,
    withdrawableBalance,
    referralBalance,
    bonusBalance,
  };
}

function setBalanceBuckets(user, balance, withdrawableBalance) {
  if (!Number.isSafeInteger(balance) || balance < 0 ||
      !Number.isSafeInteger(withdrawableBalance) || withdrawableBalance < 0 ||
      withdrawableBalance > balance) {
    throw new Error('Balance update would create an invalid balance state.');
  }
  user.balance = balance;
  user.withdrawable_balance = withdrawableBalance;
}

function addDepositCredit(user, principal, eventBonus) {
  if (!Number.isSafeInteger(principal) || principal < 0 ||
      !Number.isSafeInteger(eventBonus) || eventBonus < 0) {
    throw new Error('Deposit credit amounts are invalid.');
  }

  const current = getBalanceBuckets(user);
  setBalanceBuckets(
    user,
    current.balance + principal + eventBonus,
    current.withdrawableBalance + principal
  );
}

function addWithdrawableCredit(user, amount) {
  if (!Number.isSafeInteger(amount) || amount < 0) {
    throw new Error('Withdrawable credit amount is invalid.');
  }

  const current = getBalanceBuckets(user);
  setBalanceBuckets(user, current.balance + amount, current.withdrawableBalance + amount);
}

// Kredit komisi referral — masuk ke balance + referral_balance (TIDAK ke withdrawable_balance)
function addReferralCredit(user, amount) {
  if (!Number.isSafeInteger(amount) || amount < 0) {
    throw new Error('Referral credit amount is invalid.');
  }

  const current = getBalanceBuckets(user);
  // Tambah balance total tapi TIDAK tambah withdrawable_balance
  // referral_balance adalah bucket tersendiri
  setBalanceBuckets(user, current.balance + amount, current.withdrawableBalance);
  user.referral_balance = (current.referralBalance || 0) + amount;
}

function spendBalance(user, amount) {
  if (!Number.isSafeInteger(amount) || amount < 0) {
    throw new Error('Balance spend amount is invalid.');
  }

  const current = getBalanceBuckets(user);
  if (current.balance < amount) return null;

  // Urutan spend: bonus deposit dulu, lalu referral, lalu withdrawable utama
  let remaining = amount;

  const bonusSpent = Math.min(current.bonusBalance, remaining);
  remaining -= bonusSpent;

  const referralSpent = Math.min(current.referralBalance, remaining);
  remaining -= referralSpent;

  const withdrawableSpent = remaining;

  const newBalance = current.balance - amount;
  const newWithdrawable = current.withdrawableBalance - referralSpent - withdrawableSpent;
  setBalanceBuckets(user, newBalance, newWithdrawable);

  // Kurangi referral_balance
  if (referralSpent > 0) {
    user.referral_balance = Math.max(0, (current.referralBalance || 0) - referralSpent);
  }

  return { bonus_spent: bonusSpent, referral_spent: referralSpent, withdrawable_spent: withdrawableSpent };
}

function refundOrderBalance(user, orderId, order) {
  const amount = Number(order && order.price);
  if (!Number.isSafeInteger(amount) || amount < 0) {
    throw new Error('Order refund amount is invalid.');
  }

  const current = getBalanceBuckets(user);
  if (!user.order_refunds || typeof user.order_refunds !== 'object' || Array.isArray(user.order_refunds)) {
    user.order_refunds = {};
  }
  if (user.order_refunds[orderId]) return false;

  // Refund sesuai breakdown spend
  const withdrawableSpent = Number(order.withdrawable_spent || 0);
  const referralSpent = Number(order.referral_spent || 0);
  const bonusSpent = Number(order.bonus_spent || 0);

  const withdrawableRefund = withdrawableSpent + referralSpent;

  setBalanceBuckets(
    user,
    current.balance + amount,
    current.withdrawableBalance + withdrawableRefund
  );

  // Kembalikan referral_balance
  if (referralSpent > 0) {
    user.referral_balance = (current.referralBalance || 0) + referralSpent;
  }

  user.order_refunds[orderId] = Date.now();
  return true;
}

function adjustBalance(user, type, amount) {
  if (!Number.isSafeInteger(amount) || amount <= 0 ||
      !['add', 'subtract'].includes(type)) {
    throw new Error('Balance adjustment is invalid.');
  }

  const current = getBalanceBuckets(user);
  if (type === 'subtract' && current.balance < amount) return null;

  if (type === 'add') {
    // Add: masuk ke withdrawable
    setBalanceBuckets(user, current.balance + amount, current.withdrawableBalance + amount);
  } else {
    // Subtract: urutan bonus → referral → withdrawable
    let remaining = amount;
    const bonusDeducted = Math.min(current.bonusBalance, remaining);
    remaining -= bonusDeducted;
    const referralDeducted = Math.min(current.referralBalance, remaining);
    remaining -= referralDeducted;
    const withdrawableDeducted = remaining;

    const newBalance = current.balance - amount;
    const newWithdrawable = current.withdrawableBalance - referralDeducted - withdrawableDeducted;
    setBalanceBuckets(user, newBalance, newWithdrawable);

    if (referralDeducted > 0) {
      user.referral_balance = Math.max(0, (current.referralBalance || 0) - referralDeducted);
    }
  }

  const after = getBalanceBuckets(user);
  return {
    balance_before: current.balance,
    balance_after: after.balance,
    withdrawable_before: current.withdrawableBalance,
    withdrawable_after: after.withdrawableBalance,
    bonus_before: current.bonusBalance,
    bonus_after: after.bonusBalance,
  };
}

module.exports = {
  getBalanceBuckets,
  addDepositCredit,
  addWithdrawableCredit,
  addReferralCredit,
  spendBalance,
  refundOrderBalance,
  adjustBalance,
};
