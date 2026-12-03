'use strict';

const { db } = require('../config/firebase');

function getWithdrawalIndexKey(uid, withdrawalId) {
  return `${uid}_${withdrawalId}`;
}

function toWithdrawalIndexEntry(uid, withdrawalId, request) {
  return {
    ...request,
    user_id: uid,
    withdrawal_id: withdrawalId,
    username: request.username || uid,
    amount: Number(request.amount || 0),
    net_amount: Number(request.net_amount || 0),
    bank: request.bank || '',
    status: request.status || 'PROCESSING',
    created_at: Number(request.created_at || 0),
  };
}

async function createWithdrawalRequest(uid, withdrawalId, request) {
  const indexKey = getWithdrawalIndexKey(uid, withdrawalId);
  await db.ref('/').update({
    [`withdrawal_requests/${uid}/${withdrawalId}`]: request,
    [`withdrawal_admin_index/${indexKey}`]: toWithdrawalIndexEntry(uid, withdrawalId, request),
  });
}

async function setWithdrawalIndex(uid, withdrawalId, request) {
  await db.ref(`withdrawal_admin_index/${getWithdrawalIndexKey(uid, withdrawalId)}`)
    .set(toWithdrawalIndexEntry(uid, withdrawalId, request));
}

module.exports = {
  createWithdrawalRequest,
  getWithdrawalIndexKey,
  setWithdrawalIndex,
  toWithdrawalIndexEntry,
};
