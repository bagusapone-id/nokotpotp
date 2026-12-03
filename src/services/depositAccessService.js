'use strict';

const { db } = require('../config/firebase');

const SUCCESSFUL_DEPOSIT_REQUIRED_MESSAGE =
  'Fitur ini tersedia setelah minimal satu deposit berapa pun berhasil dibayar.';

async function hasSuccessfulDeposit(uid) {
  return hasSuccessfulDepositMatching(uid, () => true, null);
}

async function hasSuccessfulDepositAtOrAbove(uid, minimumAmount, excludeDepositId = null) {
  return hasSuccessfulDepositMatching(
    uid,
    deposit => Number.isSafeInteger(deposit.amount) && deposit.amount >= minimumAmount,
    excludeDepositId
  );
}

async function hasSuccessfulDepositMatching(uid, matches, excludeDepositId) {
  const depositsSnap = await db.ref('deposits')
    .orderByChild('user_id')
    .equalTo(uid)
    .once('value');

  return Object.entries(depositsSnap.val() || {})
    .some(([depositId, deposit]) =>
      depositId !== excludeDepositId && deposit && deposit.status === 'SUCCESS' && matches(deposit));
}

module.exports = {
  SUCCESSFUL_DEPOSIT_REQUIRED_MESSAGE,
  hasSuccessfulDeposit,
  hasSuccessfulDepositAtOrAbove,
};
