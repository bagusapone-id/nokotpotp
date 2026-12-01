'use strict';

let withdrawalUser = null;
let currentBalance = 0;
let selectedBank = '';
let userRecordRef = null;
let withdrawalRequestsRef = null;
let withdrawalAccessPollTimer = null;
let liveWithdrawalHistory = [];
let hasSuccessfulDeposit = false;
let withdrawalAccessGranted = false;
let withdrawalAccessChecked = false;
let withdrawalHistoryLoading = false;
const withdrawalRealtimeRefs = new Map();
let lastAccessAttemptFingerprint = '';

const MINIMUM_BALANCE_TO_WITHDRAW = 15000;

document.querySelectorAll('.bank-option').forEach(button => {
  button.addEventListener('click', () => selectBank(button.dataset.bank));
});

document.querySelectorAll('.amount-preset').forEach(button => {
  button.addEventListener('click', () => {
    const amountInput = document.getElementById('withdrawal-amount');
    amountInput.value = button.dataset.amount;
    document.querySelectorAll('.amount-preset').forEach(preset => {
      preset.classList.toggle('active', preset === button);
    });
  });
});

document.getElementById('withdrawal-amount').addEventListener('input', () => {
  const value = document.getElementById('withdrawal-amount').value;
  document.querySelectorAll('.amount-preset').forEach(button => {
    button.classList.toggle('active', button.dataset.amount === value);
  });
});

function selectBank(bank) {
  selectedBank = bank;
  document.querySelectorAll('.bank-option').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.bank === bank));
  });
}

function showWithdrawalAccess(state, message) {
  document.getElementById('withdrawal-loading').hidden = state !== 'loading';
  document.getElementById('withdrawal-locked').hidden = state !== 'locked';
  document.getElementById('withdrawal-page').hidden = state !== 'available';
  document.getElementById('withdrawal-nav').hidden = state !== 'available';
  if (message) document.getElementById('withdrawal-locked-message').textContent = message;
}

firebase.auth().onAuthStateChanged(user => {
  if (!user) {
    stopWithdrawalListeners();
    window.location.replace('/');
    return;
  }
  withdrawalUser = user;
  loadWithdrawalHistory();
});

function stopWithdrawalListeners() {
  if (withdrawalAccessPollTimer) {
    clearInterval(withdrawalAccessPollTimer);
    withdrawalAccessPollTimer = null;
  }
  withdrawalRealtimeRefs.forEach(ref => ref.off());
  withdrawalRealtimeRefs.clear();
}

function updateWithdrawalLiveView() {
  if (document.getElementById('withdrawal-page').hidden) return;
  document.getElementById('available-balance').textContent = formatRupiah(currentBalance);
  renderHistory(liveWithdrawalHistory);
}

function syncWithdrawalAccess() {
  if (!withdrawalAccessChecked) return;
  const accessFingerprint = [
    hasSuccessfulDeposit,
    currentBalance,
    liveWithdrawalHistory.length,
  ].join(':');
  const allowed = hasSuccessfulDeposit && (
    currentBalance >= MINIMUM_BALANCE_TO_WITHDRAW || liveWithdrawalHistory.length > 0
  );
  if (!allowed) {
    withdrawalAccessGranted = false;
    startWithdrawalAccessPolling();
    showWithdrawalAccess(
      'locked',
      hasSuccessfulDeposit
        ? `Saldo utama harus minimal Rp ${MINIMUM_BALANCE_TO_WITHDRAW.toLocaleString('id-ID')} dan minimal penarikan Rp 1.000. Saldo komisi undang teman bisa di tarik.`
        : 'Fitur ini tersedia setelah minimal satu deposit berapa pun berhasil dibayar.'
    );
    return;
  }
  if (!withdrawalAccessGranted && !withdrawalHistoryLoading &&
      accessFingerprint !== lastAccessAttemptFingerprint) {
    lastAccessAttemptFingerprint = accessFingerprint;
    loadWithdrawalHistory();
  }
}

function startWithdrawalAccessPolling() {
  // Intentionally no timer. The page refreshes data only on focus/visibility return.
}

function refreshWithdrawalOnReturn() {
  if (withdrawalUser && document.visibilityState === 'visible') loadWithdrawalHistory();
}

window.addEventListener('focus', refreshWithdrawalOnReturn);
document.addEventListener('visibilitychange', refreshWithdrawalOnReturn);

function showWithdrawalRealtimeError(error) {
  console.error('[withdrawal] realtime listener error:', error.message);
  showMessage('Pembaruan data realtime gagal. Periksa koneksi dan muat ulang halaman.', true);
}

document.getElementById('withdrawal-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (!withdrawalUser) return;

  const amount = Number(document.getElementById('withdrawal-amount').value);
  const bank = selectedBank;
  const accountNumber = document.getElementById('withdrawal-account').value.trim();
  const accountName = document.getElementById('withdrawal-account-name').value.trim();
  const button = document.getElementById('withdrawal-submit');
  if (!selectedAccountId || !bank) {
    showMessage('Pilih rekening tujuan terlebih dahulu.', true);
    const list = document.getElementById('saved-accounts-list');
    if (list) list.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  if (!Number.isSafeInteger(amount) || amount < 1000) {
    showMessage('Minimal penarikan adalah Rp 1.000.', true);
    return;
  }
  if (amount > currentBalance) {
    showMessage('Saldo tersedia tidak mencukupi.', true);
    return;
  }
  if (!/^[0-9]{8,20}$/.test(accountNumber)) {
    showMessage('Nomor rekening harus terdiri dari 8 sampai 20 digit.', true);
    return;
  }
  if (!accountName || accountName.length < 2) {
    showMessage('Nama pemilik akun harus diisi.', true);
    return;
  }

  button.disabled = true;
  button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Mengirim...';
  try {
    const response = await withdrawalFetch('/api/withdrawals', {
      method: 'POST',
      body: JSON.stringify({ amount, bank, account_number: accountNumber, account_name: accountName }),
    });
    const data = await parseWithdrawalResponse(response);

    showMessage(data.message || 'Permintaan penarikan berhasil dikirim.');
    event.target.reset();
    selectBank('');
    document.querySelectorAll('.amount-preset').forEach(preset => preset.classList.remove('active'));
    await loadWithdrawalHistory();
  } catch (error) {
    if (['MINIMUM_BALANCE_REQUIRED', 'NO_TRANSACTIONS', 'SUCCESSFUL_DEPOSIT_REQUIRED'].includes(error.code)) {
      showMessage(error.message, true);
      return;
    }
    showMessage(error.message || 'Terjadi kesalahan saat mengirim permintaan.', true);
  } finally {
    button.disabled = false;
    button.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Kirim Permintaan';
  }
});

async function loadWithdrawalHistory() {
  if (!withdrawalUser || withdrawalHistoryLoading) return;
  withdrawalHistoryLoading = true;
  let recheckAccess = false;
  const historyEl = document.getElementById('withdrawal-history');
  try {
    const response = await withdrawalFetch('/api/withdrawals');
    const data = await parseWithdrawalResponse(response);

    withdrawalAccessChecked = true;
    withdrawalAccessGranted = true;
    lastAccessAttemptFingerprint = '';
    hasSuccessfulDeposit = true;
    if (withdrawalAccessPollTimer) {
      clearInterval(withdrawalAccessPollTimer);
      withdrawalAccessPollTimer = null;
    }
    showWithdrawalAccess('available');
    currentBalance = Number(data.balance) || 0;
    document.getElementById('available-balance').textContent = formatRupiah(currentBalance);
    liveWithdrawalHistory = Array.isArray(data.withdrawals) ? data.withdrawals : [];
    renderHistory(liveWithdrawalHistory);
    syncWithdrawalRealtime();
    loadSavedAccounts();
  } catch (error) {
    if (['MINIMUM_BALANCE_REQUIRED', 'NO_TRANSACTIONS', 'SUCCESSFUL_DEPOSIT_REQUIRED'].includes(error.code)) {
      withdrawalAccessChecked = true;
      withdrawalAccessGranted = false;
      hasSuccessfulDeposit = error.code !== 'SUCCESSFUL_DEPOSIT_REQUIRED';
      startWithdrawalAccessPolling();
      showWithdrawalAccess('locked', error.message);
      recheckAccess = true;
      return;
    }
    withdrawalAccessChecked = true;
    showWithdrawalAccess('available');
    historyEl.textContent = error.message || 'Riwayat penarikan tidak dapat dimuat.';
    document.getElementById('available-balance').textContent = 'Tidak tersedia';
  } finally {
    withdrawalHistoryLoading = false;
    if (recheckAccess) syncWithdrawalAccess();
  }
}

function syncWithdrawalRealtime() {
  if (!withdrawalUser) return;

  const activeStatuses = new Set(['PROCESSING', 'PENDING', 'REJECTING']);
  const activeIds = new Set(
    liveWithdrawalHistory
      .filter(item => activeStatuses.has(item.status))
      .map(item => item.withdrawal_id)
      .filter(Boolean)
  );

  // Detach listeners for requests no longer active on this page.
  withdrawalRealtimeRefs.forEach((ref, id) => {
    if (!activeIds.has(id)) {
      ref.off();
      withdrawalRealtimeRefs.delete(id);
    }
  });

  // Subscribe only to each user's pending withdrawal records, never the whole database.
  activeIds.forEach(id => {
    if (withdrawalRealtimeRefs.has(id)) return;
    const ref = firebase.database().ref(`withdrawal_requests/${withdrawalUser.uid}/${id}`);
    withdrawalRealtimeRefs.set(id, ref);
    ref.on('value', snapshot => {
      if (!snapshot.exists()) return;
      const updated = snapshot.val();
      const index = liveWithdrawalHistory.findIndex(item => item.withdrawal_id === id);
      if (index >= 0) {
        liveWithdrawalHistory[index] = { withdrawal_id: id, ...updated };
      } else {
        liveWithdrawalHistory.unshift({ withdrawal_id: id, ...updated });
      }
      renderHistory(liveWithdrawalHistory);

      if (['COMPLETED', 'REJECTED'].includes(updated.status)) {
        ref.off();
        withdrawalRealtimeRefs.delete(id);
        // A rejection may return funds; refresh the balance once after final status.
        if (updated.status === 'REJECTED') loadWithdrawalHistory();
      }
    }, error => {
      console.warn('[withdrawal] realtime status unavailable:', error.message);
      ref.off();
      withdrawalRealtimeRefs.delete(id);
    });
  });
}

async function withdrawalFetch(url, options = {}) {
  const token = await withdrawalUser.getIdToken();
  return fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });
}

async function parseWithdrawalResponse(response) {
  const body = await response.text();
  if (!body.trim()) {
    throw new Error(`Server mengirim respons kosong (HTTP ${response.status}).`);
  }

  let data;
  try {
    data = JSON.parse(body);
  } catch {
    throw new Error(`Respons server tidak valid (HTTP ${response.status}).`);
  }
  if (!response.ok) {
    const error = new Error(data.message || `Permintaan gagal (HTTP ${response.status}).`);
    error.code = data.error;
    throw error;
  }
  return data;
}

function renderHistory(withdrawals) {
  const container = document.getElementById('withdrawal-history');
  if (!withdrawals.length) {
    container.innerHTML = '<div class="empty-state"><i class="fa-regular fa-folder-open"></i>Belum ada aktivitas penarikan.</div>';
    return;
  }

  const statusLabels = {
    PROCESSING: ['Memproses', 'status-processing'],
    PENDING: ['Menunggu', 'status-pending'],
    COMPLETED: ['Selesai', 'status-completed'],
    REJECTING: ['Mengembalikan saldo', 'status-rejecting'],
    REJECTED: ['Ditolak', 'status-rejected'],
  };
  container.replaceChildren(...withdrawals.map(withdrawal => {
    const item = document.createElement('div');
    item.className = 'history-item';

    const heading = document.createElement('div');
    heading.className = 'history-row';
    const amount = document.createElement('strong');
    amount.className = 'history-amount';
    amount.textContent = formatRupiah(withdrawal.amount);
    const [statusText, statusClass] = statusLabels[withdrawal.status] || ['Status tidak diketahui', 'status-pending'];
    const status = document.createElement('span');
    status.className = `history-status ${statusClass}`;
    status.textContent = statusText;
    heading.append(amount, status);

    const destination = document.createElement('div');
    destination.className = 'history-meta';
    destination.textContent = `${withdrawal.bank || '-'} · ${maskAccountNumber(withdrawal.account_number)}`;
    const fee = document.createElement('div');
    fee.className = 'history-meta';
    const nameLine = withdrawal.account_name ? ` · a/n ${withdrawal.account_name}` : '';
    fee.textContent = `Biaya gratis · ${formatDate(withdrawal.created_at)}${nameLine}`;
    item.append(heading, destination, fee);

    // Tampilkan alasan penolakan jika ada
    if (withdrawal.status === 'REJECTED' && withdrawal.rejection_reason) {
      const reason = document.createElement('div');
      reason.className = 'history-meta';
      reason.style.cssText = 'margin-top:5px;padding:6px 9px;border-radius:7px;background:var(--rose-dim);border:1px solid var(--rose-bdr);color:#ffa198';
      reason.innerHTML = '<i class="fa-solid fa-circle-info" style="font-size:10px;margin-right:5px"></i>Alasan: ' + escapeHtml(withdrawal.rejection_reason);
      item.append(reason);
    }
    return item;
  }));
}

function maskAccountNumber(value) {
  const number = String(value || '');
  return number.length > 4 ? `${'•'.repeat(number.length - 4)}${number.slice(-4)}` : number;
}

function showMessage(message, isError = false) {
  const element = document.getElementById('withdrawal-message');
  element.textContent = message;
  element.classList.toggle('error', isError);
  element.style.display = 'block';
}

function formatRupiah(value) {
  return `Rp ${Number(value || 0).toLocaleString('id-ID')}`;
}

function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function formatDate(timestamp) {
  const date = new Date(Number(timestamp));
  return Number.isNaN(date.getTime()) ? '-' : date.toLocaleString('id-ID');
}

// ── Rekening tersimpan ───────────────────────────────────────────────────────
let savedAccounts = [];
let selectedAccountId = null;
let addBankSelected = '';

async function loadSavedAccounts() {
  const container = document.getElementById('saved-accounts-list');
  if (!container || !withdrawalUser) return;
  try {
    const res = await withdrawalFetch('/api/user/bank-accounts');
    const data = await parseWithdrawalResponse(res);
    savedAccounts = data.accounts || [];
    renderSavedAccounts();
  } catch {
    container.innerHTML = '<div style="font-size:.75rem;color:var(--text3);padding:8px 0">Gagal memuat rekening.</div>';
  }
}

function renderSavedAccounts() {
  const container = document.getElementById('saved-accounts-list');
  if (!container) return;
  if (!savedAccounts.length) {
    container.innerHTML = '<div style="font-size:.75rem;color:var(--text3);padding:4px 0 8px">Belum ada rekening. Tambahkan di bawah.</div>';
    return;
  }
  container.innerHTML = savedAccounts.map(a => {
    const isSelected = a.id === selectedAccountId;
    return '<div class="saved-account' + (isSelected ? ' selected' : '') + '" data-account-id="' + escapeHtml(a.id) + '">' +
      '<div style="min-width:0;flex:1;pointer-events:none">' +
        '<div class="saved-account-name">' + escapeHtml(a.bank) + ' · ' + escapeHtml(a.account_number) + '</div>' +
        '<div style="font-size:.625rem;color:var(--text3);margin-top:2px">a/n ' + escapeHtml(a.account_name) + '</div>' +
      '</div>' +
      (isSelected
        ? '<i class="fa-solid fa-circle-check" style="color:var(--g-text);font-size:15px;flex-shrink:0;margin-right:4px;pointer-events:none"></i>'
        : '<i class="fa-regular fa-circle" style="color:var(--text3);font-size:15px;flex-shrink:0;margin-right:4px;pointer-events:none"></i>') +
      '<button type="button" data-delete-id="' + escapeHtml(a.id) + '" title="Hapus rekening" style="background:none;border:none;cursor:pointer;color:var(--text3);font-size:13px;padding:4px 6px;flex-shrink:0;border-radius:6px;line-height:1;display:flex;align-items:center;width:auto;height:auto;min-width:0"><i class="fa-solid fa-trash-can" style="pointer-events:none"></i></button>' +
    '</div>';
  }).join('');

  // Event delegation — satu listener di container
  container.onclick = function(e) {
    // Hapus
    const delBtn = e.target.closest('[data-delete-id]');
    if (delBtn) {
      e.stopPropagation();
      deleteSavedAccount(delBtn.dataset.deleteId);
      return;
    }
    // Pilih
    const card = e.target.closest('[data-account-id]');
    if (card) selectSavedAccount(card.dataset.accountId);
  };

  // Sembunyikan tombol tambah jika semua bank sudah ada
  const usedBanks = new Set(savedAccounts.map(a => a.bank));
  const allBanks = ['DANA', 'GoPay', 'SeaBank'];
  const addBtn = document.getElementById('add-account-btn');
  if (addBtn) addBtn.style.display = (savedAccounts.length >= 3 || allBanks.every(b => usedBanks.has(b))) ? 'none' : 'flex';
}

window.selectSavedAccount = function(id) {
  const acc = savedAccounts.find(a => a.id === id);
  if (!acc) return;
  selectedAccountId = id;
  renderSavedAccounts();
  // Isi hidden fields
  const bankKey = Object.entries({ dana:'DANA', gopay:'GoPay', seabank:'SeaBank' })
    .find(([,v]) => v === acc.bank)?.[0];
  if (bankKey) selectBank(bankKey);
  document.getElementById('withdrawal-account').value = acc.account_number;
  document.getElementById('withdrawal-account-name').value = acc.account_name;
  // Tampilkan panel rekening terpilih
  const disp = document.getElementById('selected-account-display');
  if (disp) disp.style.display = 'block';
  const txt = document.getElementById('selected-account-text');
  const sub = document.getElementById('selected-account-sub');
  if (txt) txt.textContent = acc.bank + ' · ' + acc.account_number;
  if (sub) sub.textContent = 'a/n ' + acc.account_name;
};

window.clearSelectedAccount = function() {
  selectedAccountId = null;
  renderSavedAccounts();
  selectBank('');
  document.getElementById('withdrawal-account').value = '';
  document.getElementById('withdrawal-account-name').value = '';
  const disp = document.getElementById('selected-account-display');
  if (disp) disp.style.display = 'none';
};

window.deleteSavedAccount = async function(id) {
  const acc = savedAccounts.find(a => a.id === id);
  const label = acc ? acc.bank + ' · ' + maskAccountNumber(acc.account_number) : 'rekening ini';
  const ok = await Dialog.confirmDanger('Hapus rekening?', 'Rekening <strong style="color:var(--text)">' + escapeHtml(label) + '</strong> akan dihapus permanen.', 'Ya, Hapus');
  if (!ok) return;
  try {
    const res = await withdrawalFetch('/api/user/bank-accounts/' + encodeURIComponent(id), { method: 'DELETE' });
    await parseWithdrawalResponse(res);
    if (selectedAccountId === id) clearSelectedAccount();
    await loadSavedAccounts();
  } catch (err) {
    await Dialog.alert('error', 'Gagal', err.message || 'Gagal menghapus rekening.');
  }
};

window.openAddAccountModal = function() {
  // Cek bank yang sudah ada
  const usedBanks = new Set(savedAccounts.map(a => a.bank));
  const allBanks = ['DANA', 'GoPay', 'SeaBank'];
  const available = allBanks.filter(b => !usedBanks.has(b));

  if (savedAccounts.length >= 3 || available.length === 0) {
    showMessage('Masing-masing bank hanya boleh 1 rekening. Semua bank sudah terdaftar.', true);
    return;
  }

  // Reset form
  addBankSelected = '';
  document.getElementById('add-account-number').value = '';
  document.getElementById('add-account-name').value = '';
  const msgEl = document.getElementById('add-account-msg');
  if (msgEl) msgEl.style.display = 'none';

  // Sembunyikan bank yang sudah ada
  document.querySelectorAll('#add-bank-grid .bank-option').forEach(b => {
    const bankName = { dana:'DANA', gopay:'GoPay', seabank:'SeaBank' }[b.dataset.bank];
    b.style.display = usedBanks.has(bankName) ? 'none' : '';
    b.setAttribute('aria-pressed', 'false');
    b.onclick = () => {
      addBankSelected = b.dataset.bank;
      document.querySelectorAll('#add-bank-grid .bank-option')
        .forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    };
  });

  const modal = document.getElementById('add-account-modal');
  modal.style.display = 'flex';
};

window.closeAddAccountModal = function() {
  document.getElementById('add-account-modal').style.display = 'none';
};

window.saveNewAccount = async function() {
  const number = document.getElementById('add-account-number').value.trim();
  const name   = document.getElementById('add-account-name').value.trim();
  const msgEl  = document.getElementById('add-account-msg');
  const showMsg = (txt, isErr) => {
    msgEl.textContent = txt;
    msgEl.style.display = 'block';
    msgEl.style.background = isErr ? 'var(--rose-dim)' : 'var(--g-dim)';
    msgEl.style.border = '1px solid ' + (isErr ? 'var(--rose-bdr)' : 'var(--g-bdr)');
    msgEl.style.color = isErr ? 'var(--rose)' : 'var(--g-text)';
  };
  if (!addBankSelected) return showMsg('Pilih bank dulu.', true);
  if (!/^[0-9]{8,20}$/.test(number)) return showMsg('Nomor rekening harus 8–20 digit.', true);
  if (!name || name.length < 2) return showMsg('Nama pemilik harus diisi.', true);
  try {
    const res = await withdrawalFetch('/api/user/bank-accounts', {
      method: 'POST',
      body: JSON.stringify({ bank: addBankSelected, account_number: number, account_name: name }),
    });
    const data = await parseWithdrawalResponse(res);
    showMsg('Tersimpan!', false);
    await loadSavedAccounts();
    if (data.id) selectSavedAccount(data.id);
    setTimeout(() => closeAddAccountModal(), 600);
  } catch (err) {
    showMsg(err.message || 'Gagal menyimpan rekening.', true);
  }
};
