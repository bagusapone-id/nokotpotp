// =============================================
// USER PANEL
// =============================================

let currentUser = null;
let idToken = null;
let activeOrderId = null;
let currentTab = "indo";
let timerInterval = null;
let resendCooldownInterval = null;
let orderListenerRef = null;
let balanceListenerRef = null;
let connectionListenerRef = null;
let countriesListenerRef = null;
let notificationsListenerRef = null;
let stockRefreshTimer = null;
let activeOrdersRefreshTimer = null;
let banListenerRef = null;
let depositStatusListenerRef = null;
let historyLoadPromise = null;
let profileLoadPromise = null;
let sectionTransitionId = 0;
const USER_SECTION_PATHS = {
  shop: "/beranda",
  history: "/riwayat",
  profile: "/profil",
  withdrawal: "/tarik",
  referral: "/referral",
};
const referralCodeFromLink = new URLSearchParams(window.location.search).get("ref");
let referralValidationStatus = "empty";
let referralValidationSequence = 0;
let referralValidationTimer = null;
let registrationInProgress = false;
const loginHumanCheck = document.getElementById("login-human-check");
const loginSubmitButton = document.getElementById("login-submit");
const registerHumanCheck = document.getElementById("register-human-check");
const mathChallengeModal = document.getElementById("math-challenge-modal");
const mathChallengeQuestion = document.getElementById("math-challenge-question");
const mathChallengeAnswerInput = document.getElementById("math-challenge-answer");
const mathChallengeError = document.getElementById("math-challenge-error");
let activeHumanCheck = null;
let expectedMathAnswer = 0;
let previousMathQuestion = "";
let depositBonusRequestSequence = 0;

function randomInteger(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function generateMathChallenge() {
  let question;
  let answer;
  do {
    const operation = randomInteger(0, 1);
    if (operation === 0) {
      const left = randomInteger(2, 20);
      const right = randomInteger(2, 20);
      question = `${left} + ${right} = ?`;
      answer = left + right;
    } else if (operation === 1) {
      const left = randomInteger(5, 30);
      const right = randomInteger(1, left);
      question = `${left} ΓêÆ ${right} = ?`;
      answer = left - right;
    }
  } while (question === previousMathQuestion);

  previousMathQuestion = question;
  expectedMathAnswer = answer;
  mathChallengeQuestion.textContent = question;
  mathChallengeAnswerInput.value = "";
  mathChallengeError.hidden = true;
  mathChallengeError.textContent = "";
}

function openMathChallenge(input) {
  activeHumanCheck = input;
  generateMathChallenge();
  mathChallengeModal.classList.remove("hidden");
  mathChallengeModal.setAttribute("aria-hidden", "false");
  mathChallengeAnswerInput.focus();
}

window.closeMathChallengeModal = function() {
  mathChallengeModal.classList.add("hidden");
  mathChallengeModal.setAttribute("aria-hidden", "true");
  const input = activeHumanCheck;
  activeHumanCheck = null;
  if (input) input.focus();
};

document.getElementById("math-challenge-form").addEventListener("submit", event => {
  event.preventDefault();
  const answer = mathChallengeAnswerInput.value.trim();
  if (!answer) {
    mathChallengeError.textContent = "Isi jawaban terlebih dahulu.";
    mathChallengeError.hidden = false;
    mathChallengeAnswerInput.focus();
    return;
  }

  if (!/^\d+$/.test(answer)) {
    generateMathChallenge();
    mathChallengeError.textContent = "Jawaban salah. Soal baru sudah dibuat.";
    mathChallengeError.hidden = false;
    mathChallengeAnswerInput.focus();
    return;
  }

  if (Number(answer) !== expectedMathAnswer) {
    generateMathChallenge();
    mathChallengeError.textContent = "Jawaban salah. Soal baru sudah dibuat.";
    mathChallengeError.hidden = false;
    mathChallengeAnswerInput.focus();
    return;
  }

  const input = activeHumanCheck;
  if (input) {
    const checkCard = input.closest(".human-check");
    checkCard.classList.add("is-verifying");
    window.closeMathChallengeModal();
    window.setTimeout(() => {
      checkCard.classList.remove("is-verifying");
      input.checked = true;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }, 700);
    return;
  }
  window.closeMathChallengeModal();
});

[loginHumanCheck, registerHumanCheck].forEach(input => {
  input.addEventListener("click", event => {
    if (input.closest(".human-check").classList.contains("is-verifying")) {
      event.preventDefault();
      return;
    }
    if (input.checked) {
      event.preventDefault();
      openMathChallenge(input);
    }
  });
});

function updateLoginSubmitState() {
  loginSubmitButton.disabled = !loginHumanCheck.checked;
  loginHumanCheck.closest(".human-check").classList.toggle("is-checked", loginHumanCheck.checked);
}

if (referralCodeFromLink) {
  document.getElementById("reg-referral-code").value = referralCodeFromLink.trim().toUpperCase();
}

function updateRegisterSubmitState() {
  const submitButton = document.getElementById("register-submit");
  const hasCode = Boolean(document.getElementById("reg-referral-code").value.trim());
  submitButton.disabled = registrationInProgress || !registerHumanCheck.checked ||
    (hasCode && referralValidationStatus !== "valid");
  registerHumanCheck.closest(".human-check").classList.toggle("is-checked", registerHumanCheck.checked);
}

loginHumanCheck.addEventListener("change", updateLoginSubmitState);
registerHumanCheck.addEventListener("change", updateRegisterSubmitState);
updateLoginSubmitState();
updateRegisterSubmitState();

window.validateReferralCodeInput = function() {
  const input = document.getElementById("reg-referral-code");
  const statusEl = document.getElementById("reg-referral-code-status");
  const code = input.value.trim().toUpperCase();
  input.value = code;
  const requestId = ++referralValidationSequence;
  clearTimeout(referralValidationTimer);

  if (!code) {
    referralValidationStatus = "empty";
    statusEl.style.display = "none";
    statusEl.textContent = "";
    updateRegisterSubmitState();
    return;
  }

  if (!/^RATU[A-HJ-NP-Z2-9]{5}$/.test(code)) {
    referralValidationStatus = "invalid";
    statusEl.textContent = "Format kode harus RATU + 5 karakter.";
    statusEl.style.color = "#fb7185";
    statusEl.style.display = "block";
    updateRegisterSubmitState();
    return;
  }

  referralValidationStatus = "checking";
  statusEl.textContent = "Memeriksa kode referral...";
  statusEl.style.color = "#fbbf24";
  statusEl.style.display = "block";
  updateRegisterSubmitState();

  referralValidationTimer = setTimeout(async () => {
    try {
      const response = await fetch("/api/register/validate-referral-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ referralCode: code }),
      });
      const data = await safeJson(response);
      if (requestId !== referralValidationSequence) return;
      if (!response.ok) throw new Error(data.message || "Gagal memeriksa kode referral.");

      referralValidationStatus = data.valid ? "valid" : "invalid";
      statusEl.textContent = data.message;
      statusEl.style.color = data.valid ? "#f472b6" : "#fb7185";
    } catch (error) {
      if (requestId !== referralValidationSequence) return;
      referralValidationStatus = "invalid";
      statusEl.textContent = error.message || "Gagal memeriksa kode. Coba lagi atau kosongkan kolom.";
      statusEl.style.color = "#fb7185";
    }
    statusEl.style.display = "block";
    updateRegisterSubmitState();
  }, 300);
};

// ---- Auth tab switch ----
window.showAuthTab = function(tab) {
  const loginForm = document.getElementById("login-form");
  const regForm   = document.getElementById("register-form");
  const loginBtn  = document.getElementById("tab-login-btn");
  const regBtn    = document.getElementById("tab-register-btn");
  const authPath = tab === "login" ? "/login" : "/register";
  if (window.location.pathname !== authPath) {
    window.history.replaceState(null, "", authPath + window.location.search + window.location.hash);
  }
  document.getElementById("auth-error").classList.add("hidden");
  document.getElementById("auth-success").classList.add("hidden");
  if (tab === "login") {
    loginForm.style.display = "flex";
    regForm.style.display   = "none";
    loginBtn.classList.add("active");
    regBtn.classList.remove("active");
  } else {
    loginForm.style.display = "none";
    regForm.style.display   = "flex";
    regBtn.classList.add("active");
    loginBtn.classList.remove("active");
  }
};

// ---- Login ----
document.getElementById("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email    = document.getElementById("login-email").value.trim();
  const password = document.getElementById("login-password").value;
  const errEl    = document.getElementById("auth-error");
  errEl.classList.add("hidden");
  if (!email || !password) {
    errEl.textContent = "Email dan password wajib diisi.";
    errEl.classList.remove("hidden");
    return;
  }
  if (!loginHumanCheck.checked) {
    errEl.textContent = "Centang verifikasi Saya bukan robot terlebih dahulu.";
    errEl.classList.remove("hidden");
    return;
  }
  try {
    await firebaseAuth.signInWithEmailAndPassword(email, password);
  } catch (err) {
    errEl.textContent = "Login gagal: " + mapAuthError(err.code);
    errEl.classList.remove("hidden");
    loginHumanCheck.checked = false;
    updateLoginSubmitState();
  }
});

// ---- Register ----
document.getElementById("register-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const username = document.getElementById("reg-username").value.trim().normalize("NFC");
  const referralCode = document.getElementById("reg-referral-code").value.trim().toUpperCase();
  const email = document.getElementById("reg-email").value.trim();
  const password = document.getElementById("reg-password").value;
  const errEl = document.getElementById("auth-error");
  const successEl = document.getElementById("auth-success");
  errEl.classList.add("hidden");
  successEl.classList.add("hidden");

  if (referralCode && referralValidationStatus !== "valid") {
    errEl.textContent = referralValidationStatus === "checking"
      ? "Tunggu sampai kode referral selesai diperiksa."
      : "Kode referral tidak valid. Hapus atau ganti kode untuk melanjutkan.";
    errEl.classList.remove("hidden");
    window.validateReferralCodeInput();
    return;
  }

  if (!username) {
    errEl.textContent = "Username tidak boleh kosong.";
    errEl.classList.remove("hidden");
    return;
  }
  if (username.length < 3) {
    errEl.textContent = "Username minimal 3 karakter.";
    errEl.classList.remove("hidden");
    return;
  }
  if (!/^[\p{L}\p{N} ]+$/u.test(username)) {
    errEl.textContent = "Username hanya boleh berisi huruf, angka, dan spasi.";
    errEl.classList.remove("hidden");
    return;
  }
  if (!/^[^\s@]+@gmail\.com$/i.test(email)) {
    errEl.textContent = "Gunakan alamat email dengan domain @gmail.com.";
    errEl.classList.remove("hidden");
    return;
  }
  if (!registerHumanCheck.checked) {
    errEl.textContent = "Centang verifikasi Saya bukan robot terlebih dahulu.";
    errEl.classList.remove("hidden");
    return;
  }

  const submitBtn = document.getElementById("register-submit");
  registrationInProgress = true;
  updateRegisterSubmitState();
  submitBtn.textContent = "Mendaftar...";

  try {
    // 1. Create Firebase Auth account
    const cred = await firebaseAuth.createUserWithEmailAndPassword(email, password);
    await cred.user.updateProfile({ displayName: username });

    // 2. Get ID token
    const token = await cred.user.getIdToken();

    // 3. Create user record via backend (bypasses DB rules)
    const res = await fetch("/api/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken: token, username: username, referralCode: referralCode }),
    });

    const data = await safeJson(res);
    if (!res.ok) {
      errEl.textContent = "Daftar gagal: " + (data.message || "Kesalahan server.");
      errEl.classList.remove("hidden");
      // Rollback: delete the auth account
      await cred.user.delete();
      return;
    }

    successEl.textContent = "Akun berhasil dibuat! Selamat datang, " + username + ".";
    successEl.classList.remove("hidden");
    // onAuthStateChanged will handle the app display
  } catch (err) {
    errEl.textContent = "Daftar gagal: " + mapAuthError(err.code);
    errEl.classList.remove("hidden");
  } finally {
    registrationInProgress = false;
    registerHumanCheck.checked = false;
    submitBtn.textContent = "Buat Akun";
    updateRegisterSubmitState();
  }
});

function mapAuthError(code) {
  const map = {
    "auth/email-already-in-use": "Email sudah terdaftar.",
    "auth/invalid-email": "Format email tidak valid.",
    "auth/weak-password": "Password terlalu lemah (min. 6 karakter).",
    "auth/user-not-found": "Email tidak ditemukan.",
    "auth/wrong-password": "Password salah.",
    "auth/invalid-credential": "Email atau password salah.",
    "auth/too-many-requests": "Terlalu banyak percobaan. Coba lagi nanti.",
  };
  return map[code] || "Terjadi kesalahan (" + code + ").";
}

// ---- Auth state ----
firebaseAuth.onAuthStateChanged(async (user) => {
  if (user) {
    currentUser = user;
    idToken = await user.getIdToken();
    showApp();
  } else {
    cleanupListeners();
    currentUser = null;
    idToken = null;
    showLoginScreen();
  }
});

firebaseAuth.onIdTokenChanged(async (user) => {
  if (user) idToken = await user.getIdToken();
});

document.getElementById("logout-btn").addEventListener("click", async () => {
  const ok = await Dialog.confirmDanger(
    "Keluar?",
    "Anda akan keluar dari akun ini.",
    "Ya, Keluar"
  );
  if (!ok) return;
  cleanupListeners();
  await firebaseAuth.signOut();
});

// ---- Screens ----
window.logoutBanned = async function() {
  cleanupListeners();
  await firebaseAuth.signOut();
};

window.submitAppeal = async function() {
  const btn = document.getElementById('appeal-btn');
  if (!btn || btn.disabled) return;
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin" style="font-size:11px"></i> Mengirim...';
  try {
    const res = await apiFetch('/api/user/appeal', { method: 'POST' });
    const data = await safeJson(res);
    if (res.ok) {
      btn.style.display = 'none';
      document.getElementById('appeal-sent-info').style.display = 'block';
    } else {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-flag" style="font-size:11px"></i> Ajukan Banding';
      showError(data.message || 'Gagal mengirim banding.');
    }
  } catch {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-flag" style="font-size:11px"></i> Ajukan Banding';
  }
};

function showSuccessModal(message) {
  document.getElementById("success-message").textContent = message;
  document.getElementById("success-modal").classList.remove("hidden");
}

function showLoginScreen() {
  window.showPageLoader?.();
  if (typeof window.closeFeaturePromoModal === "function") {
    window.closeFeaturePromoModal();
  }
  // Sembunyikan semua alert DULU
  document.getElementById("auth-error").classList.add("hidden");
  document.getElementById("auth-success").classList.add("hidden");
  // Reset form
  document.getElementById("login-form").reset();
  document.getElementById("register-form").reset();
  updateLoginSubmitState();
  if (referralCodeFromLink) {
    document.getElementById("reg-referral-code").value = referralCodeFromLink.trim().toUpperCase();
  }
  window.validateReferralCodeInput();
  showAuthTab(window.location.pathname === "/daftar" || window.location.pathname === "/register" || referralCodeFromLink ? "register" : "login");
  const ls = document.getElementById("login-screen");
  ls.classList.remove("hidden");
  ls.style.display = "flex";
  document.getElementById("app-screen").classList.add("hidden");
  document.getElementById("app-screen").style.display = "none";
  window.setTimeout(() => window.hidePageLoader?.(), 300);
}

function showApp() {
  window.showPageLoader?.();
  document.getElementById("login-screen").classList.add("hidden");
  document.getElementById("app-screen").classList.remove("hidden");
  const currentPath = window.location.pathname.replace(/\/+$/, "") || "/";
  const initialSection = getUserSectionFromPath(currentPath) ||
    (currentPath === "/" && window.location.hash === "#history" ? "history" :
      currentPath === "/" && window.location.hash === "#profile" ? "profile" : "shop");
  const canonicalPath = USER_SECTION_PATHS[initialSection];
  if (window.location.pathname !== canonicalPath || window.location.hash) {
    const search = currentPath === "/login" || currentPath === "/daftar" || currentPath === "/register"
      ? ""
      : window.location.search;
    window.history.replaceState(null, "", canonicalPath + search);
  }
  initApp();
  if (initialSection !== "shop") switchUserSection(initialSection, false);
  openFeaturePromoModal();
  window.setTimeout(() => window.hidePageLoader?.(), 300);
}

function openFeaturePromoModal() {
  const promoSeenKey = `ratuFeaturePromoSeen:${currentUser.uid}`;
  if (sessionStorage.getItem(promoSeenKey) === "true") return;
  sessionStorage.setItem(promoSeenKey, "true");

  const modal = document.getElementById("feature-promo-modal");
  modal.classList.remove("hidden");
  modal.setAttribute("aria-hidden", "false");
  document.getElementById("feature-promo-close").focus();
}

window.closeFeaturePromoModal = function() {
  const modal = document.getElementById("feature-promo-modal");
  if (modal.classList.contains("hidden")) return;
  modal.classList.add("hidden");
  modal.setAttribute("aria-hidden", "true");
  // Delay 400ms sebelum buka modal kedua biar tidak kaget
  setTimeout(openAccountPolicyModal, 400);
};

function openAccountPolicyModal() {
  const modal = document.getElementById("account-policy-modal");
  if (!modal) return;
  modal.classList.remove("hidden");
  modal.setAttribute("aria-hidden", "false");
}

window.closeAccountPolicyModal = function() {
  const modal = document.getElementById("account-policy-modal");
  if (!modal) return;
  modal.classList.add("hidden");
  modal.setAttribute("aria-hidden", "true");
};

document.addEventListener("keydown", event => {
  const modal = document.getElementById("feature-promo-modal");
  if (event.key === "Escape" && !modal.classList.contains("hidden")) {
    window.closeFeaturePromoModal();
  }
  const policyModal = document.getElementById("account-policy-modal");
  if (event.key === "Escape" && policyModal && !policyModal.classList.contains("hidden")) {
    window.closeAccountPolicyModal();
  }
  if (event.key === "Escape" && !mathChallengeModal.classList.contains("hidden")) {
    window.closeMathChallengeModal();
  }
});

function cleanupListeners() {
  [
    balanceListenerRef,
    connectionListenerRef,
    countriesListenerRef,
    tabsListenerRef,
    notificationsListenerRef,
    banListenerRef,
    depositStatusListenerRef,
  ].forEach(ref => {
    if (ref) ref.off();
  });
  balanceListenerRef = null;
  connectionListenerRef = null;
  countriesListenerRef = null;
  tabsListenerRef = null;
  notificationsListenerRef = null;
  banListenerRef = null;
  depositStatusListenerRef = null;
  if (stockRefreshTimer) { clearInterval(stockRefreshTimer); stockRefreshTimer = null; }
  if (activeOrdersRefreshTimer) { clearInterval(activeOrdersRefreshTimer); activeOrdersRefreshTimer = null; }
  if (depositCheckInterval) { clearInterval(depositCheckInterval); depositCheckInterval = null; }
  if (_notifTimer) { clearInterval(_notifTimer); _notifTimer = null; }
  currentDeposit = null;
  // Cleanup semua active orders
  Object.keys(orderStates).forEach(id => removeOrderCard(id));
  clearInterval(timerInterval);
  clearInterval(resendCooldownInterval);
  activeOrderId = null;
}

// ---- Init ----
function initApp() {
  setupConnectionListener();
  setupBalanceListener();
  setupCountriesAndStockListener();
  setupNotificationsListener();
  checkForActiveOrder();
  // Listen only to this user's ban flag; this is a tiny, security-scoped account event.
  if (currentUser) {
    banListenerRef = firebaseDB.ref('users/' + currentUser.uid + '/banned');
    banListenerRef.on('value', async snap => {
      if (snap.val() === true) {
        try {
          const reasonSnap = await firebaseDB.ref('users/' + currentUser.uid + '/ban_reason').once('value');
          if (!currentUser || currentUser.uid !== snap.ref.parent.key) return;
          document.getElementById('banned-reason').textContent = reasonSnap.val() || 'Pelanggaran kebijakan.';
          document.getElementById('banned-modal').style.display = 'flex';
        } catch (error) {
          console.warn('[account] ban reason load failed:', error.message);
        }
      } else {
        const modal = document.getElementById('banned-modal');
        if (modal) modal.style.display = 'none';
      }
    }, error => console.warn('[account] realtime restriction check failed:', error.message));
  }
}

// ---- Helpers ----
function formatRupiah(n) {
  return "Rp " + Number(n || 0).toLocaleString("id-ID");
}

function showError(msg) {
  const b = document.getElementById("error-banner");
  document.getElementById("error-banner-text").textContent = msg;
  b.classList.remove("hidden");
}

function hideError() {
  document.getElementById("error-banner").classList.add("hidden");
}

async function apiFetch(url, opts = {}) {
  if (currentUser) idToken = await currentUser.getIdToken();
  return fetch(url, {
    ...opts,
    headers: {
      "Content-Type": "application/json",
      "Authorization": "Bearer " + idToken,
      ...(opts.headers || {}),
    },
  });
}

// Safe JSON parse ∩┐╜ returns {} if body is empty or not valid JSON
async function safeJson(res) {
  const text = await res.text();
  if (!text || !text.trim()) return {};
  try { return JSON.parse(text); } catch { return {}; }
}

function formatHistoryTimestamp(value) {
  const timestamp = typeof value === "string" && !/^\d+$/.test(value)
    ? Date.parse(value)
    : Number(value);
  return Number.isFinite(timestamp)
    ? new Date(timestamp).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })
    : "Tanggal tidak tersedia";
}

function getHistoryStatus(status) {
  const normalized = String(status || "").toUpperCase();
  const labels = {
    COMPLETED: "Selesai",
    SUCCESS: "Berhasil",
    PAID: "Berhasil",
    WAITING_OTP: "Menunggu OTP",
    OTP_REQUESTED: "Menunggu OTP",
    PENDING: "Menunggu pembayaran",
    PROCESSING: "Diproses",
    FAILED: "Gagal",
    CANCELLED: "Dibatalkan",
    CANCELED: "Dibatalkan",
    EXPIRED: "Kedaluwarsa",
  };
  const tone = ["COMPLETED", "SUCCESS", "PAID"].includes(normalized)
    ? "success"
    : ["WAITING_OTP", "OTP_REQUESTED", "PENDING", "PROCESSING"].includes(normalized)
      ? "pending"
      : "";
  return {
    label: labels[normalized] || normalized.replace(/_/g, " ") || "Tidak diketahui",
    tone,
  };
}

function createHistoryEntry(title, details, amount, status) {
  const entry = document.createElement("article");
  entry.className = "history-entry";

  const top = document.createElement("div");
  top.className = "history-entry-top";
  const heading = document.createElement("div");
  heading.className = "history-entry-title";
  heading.textContent = title;
  const value = document.createElement("div");
  value.className = "history-entry-amount";
  value.textContent = amount;
  top.append(heading, value);

  const meta = document.createElement("div");
  meta.className = "history-entry-meta";
  meta.textContent = details;

  const badge = document.createElement("span");
  badge.className = "history-status" + (status.tone ? " " + status.tone : "");
  badge.textContent = status.label;
  entry.append(top, meta, badge);
  return entry;
}

function renderHistoryList(container, items, type) {
  container.textContent = "";
  if (!items.length) {
    const empty = document.createElement("div");
    empty.className = "history-empty";
    empty.textContent = type === "orders" ? "Belum ada riwayat order." : "Belum ada riwayat deposit.";
    container.appendChild(empty);
    return;
  }

  items.forEach(item => {
    const status = getHistoryStatus(item.status);
    if (type === "orders") {
      const country = item.country_name || item.country_code || "Order OTP";
      const phone = item.phone_number || "Nomor tidak tersedia";
      const details = [item.order_id, "Nomor " + phone, formatHistoryTimestamp(item.created_at)]
        .filter(Boolean)
        .join(" ┬╖ ");
      container.appendChild(createHistoryEntry(country, details, formatRupiah(item.price), status));
      return;
    }

    const method = item.gateway_payment_method_name || item.payment_method_name || item.payment_method || item.method || "Pembayaran";
    const total = Number(item.total_payment || item.total_amount);
    const totalLabel = Number.isFinite(total) && total > Number(item.amount)
      ? "Total bayar " + formatRupiah(total)
      : "";
    const details = [item.deposit_id, method, totalLabel, formatHistoryTimestamp(item.created_at)]
      .filter(Boolean)
      .join(" ┬╖ ");
    const entry = createHistoryEntry(
      "Deposit",
      details,
      formatRupiah(item.amount),
      status
    );
    if (String(item.status || "").toUpperCase() === "PENDING" && item.deposit_id) {
      const resumeButton = document.createElement("button");
      resumeButton.type = "button";
      resumeButton.className = "btn btn-primary btn-full";
      resumeButton.style.cssText = "height:36px;margin-top:9px;font-size:.75rem";
      const icon = document.createElement("i");
      icon.className = "fa-solid fa-arrow-right";
      icon.style.fontSize = "11px";
      resumeButton.append(icon, document.createTextNode(" Lanjutkan pembayaran"));
      resumeButton.addEventListener("click", () => {
        window.resumeDepositPayment(item.deposit_id, resumeButton);
      });
      entry.appendChild(resumeButton);
    }
    container.appendChild(entry);
  });
}

function loadUserHistory() {
  if (historyLoadPromise) return historyLoadPromise;
  historyLoadPromise = (async () => {
    const error = document.getElementById("history-error");
    const ordersList = document.getElementById("orders-history-list");
    const depositsList = document.getElementById("deposits-history-list");
    error.hidden = true;
    ordersList.innerHTML = '<div class="history-empty">Memuat riwayat order...</div>';
    depositsList.innerHTML = '<div class="history-empty">Memuat riwayat deposit...</div>';

    try {
      const responses = await Promise.all([
        apiFetch("/api/orders/history"),
        apiFetch("/api/deposit/history"),
      ]);
      const [ordersData, depositsData] = await Promise.all(responses.map(safeJson));
      if (!responses[0].ok || !responses[1].ok) {
        throw new Error(ordersData.message || depositsData.message || "Permintaan riwayat gagal.");
      }
      renderHistoryList(ordersList, Array.isArray(ordersData.orders) ? ordersData.orders : [], "orders");
      renderHistoryList(depositsList, Array.isArray(depositsData.deposits) ? depositsData.deposits : [], "deposits");
    } catch (loadError) {
      console.warn("[history] load failed:", loadError.message);
      error.textContent = "Riwayat gagal dimuat. Periksa koneksi lalu coba buka kembali halaman ini.";
      error.hidden = false;
      ordersList.innerHTML = '<div class="history-empty">Riwayat order tidak dapat dimuat.</div>';
      depositsList.innerHTML = '<div class="history-empty">Riwayat deposit tidak dapat dimuat.</div>';
    }
  })().finally(() => {
    historyLoadPromise = null;
  });
  return historyLoadPromise;
}

function loadUserProfile() {
  if (profileLoadPromise) return profileLoadPromise;
  profileLoadPromise = (async () => {
    const error = document.getElementById("profile-error");
    error.hidden = true;
    document.getElementById("profile-username").textContent = "Memuat profil...";

    try {
      const response = await apiFetch("/api/user/profile");
      const data = await safeJson(response);
      if (!response.ok || !data.profile) {
        throw new Error(data.message || "Permintaan profil gagal.");
      }
      const profile = data.profile;
      const username = profile.username || "Pengguna";
      document.getElementById("profile-username").textContent = username;
      document.getElementById("profile-email").textContent = profile.email || "Email tidak tersedia";
      document.getElementById("profile-avatar").textContent =
        (username || profile.email || "R").trim().charAt(0).toUpperCase() || "R";
      document.getElementById("profile-uid").textContent = profile.uid || "-";
      document.getElementById("profile-referral-code").textContent = profile.referral_code || "Belum tersedia";
      document.getElementById("profile-created-at").textContent = profile.created_at
        ? formatHistoryTimestamp(profile.created_at)
        : "Tidak tersedia";
    } catch (loadError) {
      console.warn("[profile] load failed:", loadError.message);
      error.textContent = "Profil gagal dimuat. Periksa koneksi lalu coba buka kembali halaman ini.";
      error.hidden = false;
      document.getElementById("profile-username").textContent = "Profil tidak tersedia";
    }
  })().finally(() => {
    profileLoadPromise = null;
  });
  return profileLoadPromise;
}

function getUserSectionFromPath(pathname) {
  return Object.keys(USER_SECTION_PATHS)
    .find(section => USER_SECTION_PATHS[section] === pathname);
}

function switchUserSection(section, updateUrl = true) {
  const sections = {
    shop: document.getElementById("shop-section"),
    history: document.getElementById("history-section"),
    profile: document.getElementById("profile-section"),
    withdrawal: document.getElementById("withdrawal-panel"),
    referral: document.getElementById("referral-panel"),
  };
  if (!sections[section]) return;
  const nextPath = USER_SECTION_PATHS[section];
  if (updateUrl && nextPath && window.location.pathname !== nextPath) {
    window.history.pushState(null, "", nextPath + window.location.search);
  }

  Object.keys(sections).forEach(key => {
    if (sections[key]) sections[key].hidden = key !== section;
  });
  document.querySelectorAll("[data-user-section]").forEach(link => {
    const active = link.dataset.userSection === section;
    link.classList.toggle("active", active);
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  const scrollArea = document.getElementById("app-scroll-area");
  if (scrollArea) scrollArea.scrollTop = 0;

  const transitionId = ++sectionTransitionId;
  const transitionStartedAt = Date.now();
  window.showPageLoader?.();
  const loading = section === "history"
    ? loadUserHistory()
    : section === "profile"
      ? loadUserProfile()
      : section === "withdrawal"
        ? idxLoadWithdrawalPanel()
        : section === "referral"
          ? idxLoadReferralPanel()
          : Promise.resolve();
  Promise.resolve(loading)
    .catch(error => console.error("[navigation] section load failed:", error.message))
    .then(() => new Promise(resolve => window.setTimeout(
      resolve,
      Math.max(0, 300 - (Date.now() - transitionStartedAt))
    )))
    .finally(() => {
      if (transitionId === sectionTransitionId) window.hidePageLoader?.();
    });
}

document.querySelectorAll("[data-user-section]").forEach(link => {
  link.addEventListener("click", event => {
    event.preventDefault();
    switchUserSection(link.dataset.userSection);
  });
});

window.addEventListener("popstate", () => {
  const section = getUserSectionFromPath(window.location.pathname) || "shop";
  switchUserSection(section, false);
});

document.querySelectorAll("[data-history-tab]").forEach(tab => {
  tab.addEventListener("click", () => {
    const selected = tab.dataset.historyTab;
    document.querySelectorAll("[data-history-tab]").forEach(button => {
      const active = button === tab;
      button.classList.toggle("active", active);
      button.setAttribute("aria-selected", String(active));
    });
    document.getElementById("orders-history-list").hidden = selected !== "orders";
    document.getElementById("deposits-history-list").hidden = selected !== "deposits";
  });
});

const ERROR_MAP = {
  INSUFFICIENT_BALANCE: "Saldo tidak mencukupi.",
  OUT_OF_STOCK: "Stok habis untuk negara ini.",
  INVALID_COUNTRY: "Negara tidak valid.",
  TRANSACTION_FAILED: "Transaksi gagal, coba lagi.",
  SERVER_ERROR: "Kesalahan server, coba lagi.",
  CANCEL_FAILED: "Pembatalan gagal, hubungi admin.",
  BANNED: "Akun Anda telah diblokir. Hubungi admin.",
  COUNTRY_OFFLINE: "Stok sedang tidak tersedia.",
};

// ---- Connection ----
function setupConnectionListener() {
  const banner = document.getElementById("connection-banner");
  const update = () => banner?.classList.toggle("hidden", navigator.onLine);
  window.addEventListener("online", update);
  window.addEventListener("offline", update);
  update();
}

// ---- Balance ----
// ---- Balance ----
async function setupBalanceListener() {
  if (!currentUser) return;
  const refreshBalance = async () => {
    if (document.visibilityState === "hidden") return;
    try {
      const snap = await firebaseDB.ref("users/" + currentUser.uid + "/balance").once("value");
      document.getElementById("balance-display").textContent = Number(snap.val() || 0).toLocaleString("id-ID");
      document.getElementById("balance-stale").classList.add("hidden");
    } catch (error) {
      document.getElementById("balance-stale").classList.remove("hidden");
      console.warn("[balance] refresh failed:", error.message);
    }
  };
  await refreshBalance();
  if (!window.__nokotpBalanceFocusBound) {
    window.__nokotpBalanceFocusBound = true;
    window.addEventListener("focus", () => {
      if (currentUser) refreshBalance();
    });
  }
}

// ---- Countries + Stock ----
// ---- Countries + Stock ----
let countriesData = {};
let tabsData = {};
let tabsListenerRef = null;
let stockCounts = {};
let countrySearchQuery = "";
let stockSummaryLoadInProgress = false;
let stockSummaryLastError = "";

async function setupCountriesAndStockListener() {
  try {
    const [tabsSnap, countriesSnap] = await Promise.all([
      firebaseDB.ref("tabs").once("value"),
      firebaseDB.ref("countries").once("value"),
    ]);
    tabsData = tabsSnap.val() || {};
    if (!Object.keys(tabsData).length) {
      tabsData = {
        indo: { name: "Nokos Indo", emoji: "≡ƒç«≡ƒç⌐", order: 0 },
        luar: { name: "Nokos Luar", emoji: "≡ƒîì", order: 1 },
      };
    }
    countriesData = countriesSnap.val() || {};
    renderTabButtons();
    renderCountryList();
  } catch (error) {
    showError("Gagal memuat katalog: " + error.message);
  }
  await loadStockCounts();
  if (!stockRefreshTimer) {
    stockRefreshTimer = setInterval(() => {
      if (document.visibilityState !== "hidden") loadStockCounts();
    }, 600000);
  }
}

function renderTabButtons() {
  const container = document.getElementById("tab-container");
  if (!container) return;
  const entries = Object.entries(tabsData).sort((a, b) => Number(a[1].order || 0) - Number(b[1].order || 0));
  if (!entries.length) return;

  // If currentTab is not in the new tab list, default to first tab
  if (!tabsData[currentTab]) {
    currentTab = entries[0][0];
  }

  container.innerHTML = entries.map(([id, t]) => {
    const label = (t.emoji ? t.emoji + " " : "") + (t.name || id);
    const isActive = id === currentTab;
    return '<button id="tab-' + id + '" onclick="switchTab(\'' + id.replace(/'/g, "\\'") + '\')" class="seg-tab' + (isActive ? ' active' : '') + '">' + label + '</button>';
  }).join("");
}

async function loadStockCounts() {
  if (!currentUser || stockSummaryLoadInProgress) return;
  stockSummaryLoadInProgress = true;
  try {
    const response = await apiFetch("/api/user/stock-summary");
    const data = await safeJson(response);
    if (!response.ok) throw new Error(data.message || "Gagal memuat jumlah stok.");
    const nextCounts = data.available_counts || {};
    if (JSON.stringify(nextCounts) !== JSON.stringify(stockCounts)) {
      stockCounts = nextCounts;
      renderCountryList();
    }
    const errorText = document.getElementById("error-banner-text");
    if (stockSummaryLastError && errorText.textContent === stockSummaryLastError) hideError();
    stockSummaryLastError = "";
  } catch (error) {
    const message = "Gagal memperbarui jumlah stok: " + error.message;
    if (message !== stockSummaryLastError) showError(message);
    stockSummaryLastError = message;
  } finally {
    stockSummaryLoadInProgress = false;
  }
}

function getStockCount(countryKey) {
  return Number(stockCounts[countryKey]) || 0;
}

window.switchTab = function(tab) {
  currentTab = tab;
  // Update active state on dynamically generated buttons
  const container = document.getElementById("tab-container");
  if (container) {
    container.querySelectorAll(".seg-tab").forEach(btn => {
      btn.classList.toggle("active", btn.id === "tab-" + tab);
    });
  }
  countrySearchQuery = "";
  const searchInput = document.getElementById("country-search");
  if (searchInput) searchInput.value = "";
  renderCountryList();
  // Scroll ke country list setelah render
  requestAnimationFrame(() => {
    const list = document.getElementById("country-list");
    if (list) list.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
};

window.searchCountries = function(query) {
  countrySearchQuery = query.trim();
  renderCountryList();
};

function normalizeCountrySearch(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function renderCountryList() {
  const container = document.getElementById("country-list");
  const search = normalizeCountrySearch(countrySearchQuery);
  const entries = Object.entries(countriesData).filter(([key, c]) => {
    if (c.tab !== currentTab) return false;
    if (!search) return true;
    const searchable = normalizeCountrySearch([
      key,
      c.country_name,
      c.flag
    ].join(" "));
    return searchable.includes(search);
  });
  if (entries.length === 0) {
    container.innerHTML = search
      ? '<div style="text-align:center;padding:28px 12px;color:var(--text2);font-size:.8125rem"><i class="fa-solid fa-magnifying-glass" style="display:block;font-size:20px;margin-bottom:8px;color:var(--text3)"></i>Negara atau layanan tidak ditemukan.</div>'
      : '<div style="text-align:center;padding:28px 12px;color:var(--text2);font-size:.8125rem"><i class="fa-solid fa-box-open" style="display:block;font-size:20px;margin-bottom:8px;color:var(--text3)"></i>Belum ada layanan tersedia.</div>';
    return;
  }
  container.innerHTML = entries.map(([key, c]) => {
    const stock    = getStockCount(key);
    const disabled = stock === 0;
    const badge = stock === 0
      ? '<span class="badge badge-r">Habis</span>'
      : '<span class="badge badge-g">' + stock + '</span>';
    const btnStyle = disabled
      ? 'background:var(--s2);border:1px solid var(--line);color:var(--text3);cursor:not-allowed;border-radius:9px;height:32px;padding:0 12px;font-size:.75rem;font-weight:700;flex-shrink:0;display:inline-flex;align-items:center'
      : 'background:var(--g-text);color:#0d1117;border-radius:9px;height:32px;padding:0 12px;font-size:.75rem;font-weight:700;flex-shrink:0;display:inline-flex;align-items:center';
    const btnAttr  = disabled ? " disabled" : ' onclick="buyNokos(\'' + key + '\', \'' + c.country_name.replace(/'/g, "\\'") + '\', ' + c.price + ')"';
    const btnLabel = stock === 0 ? "Habis" : "Beli";
    return '<div class="card" style="padding:12px 14px;display:flex;align-items:center;gap:10px">' +
      '<span style="font-size:1.375rem;line-height:1;flex-shrink:0">' + (c.flag || "\uD83C\uDF0D") + '</span>' +
      '<div style="min-width:0;flex:1">' +
        '<div style="font-size:.875rem;font-weight:700;color:var(--text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + c.country_name + '</div>' +
        '<div style="display:flex;align-items:center;gap:6px;margin-top:2px">' +
          '<span class="tm" style="font-size:.8125rem;color:var(--ok)">' + formatRupiah(c.price) + '</span>' +
          badge +
        '</div>' +
      '</div>' +
      '<button style="' + btnStyle + '" class="btn"' + btnAttr + '>' + btnLabel + '</button>' +
    '</div>';
  }).join("");
}

// ---- Purchase ----
const pendingPurchaseRequestIds = {};

window.buyNokos = async function(countryKey, countryName, price) {
  hideError();
  const ok = await Dialog.confirm(
    "Konfirmasi Pembelian",
    "Beli <strong style='color:var(--text)'>" + countryName + "</strong> seharga <strong style='color:var(--ok)'>" + formatRupiah(price) + "</strong>?"
  );
  if (!ok) return;
  try {
    const requestId = pendingPurchaseRequestIds[countryKey] ||
      (Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 14));
    pendingPurchaseRequestIds[countryKey] = requestId;
    const res = await apiFetch("/api/purchase", {
      method: "POST",
      body: JSON.stringify({ country_key: countryKey, request_id: requestId }),
    });
    const data = await safeJson(res);
    if (!res.ok) {
      if (data.error !== 'PURCHASE_IN_PROGRESS') delete pendingPurchaseRequestIds[countryKey];
      if (data.error === 'COUNTRY_OFFLINE') {
        await Dialog.alert("error", "Stok Tidak Tersedia", data.message || "Stok sedang tidak tersedia sementara.");
      } else if (data.error === 'INSUFFICIENT_BALANCE') {
        await Dialog.alert("error", "Saldo Tidak Cukup", data.message || "Saldo kamu tidak mencukupi untuk pembelian ini. Silakan top-up terlebih dahulu.");
      } else {
        await Dialog.alert("error", "Pembelian Gagal", data.message || ERROR_MAP[data.error] || "Gagal membeli.");
      }
      return;
    }
    delete pendingPurchaseRequestIds[countryKey];
    addActiveOrderCard(data.order_id, data.phone_number, data.expires_at, countryName, undefined, price);
    setupBalanceListener();
  } catch (err) {
    showError("Koneksi bermasalah. Coba lagi.");
  }
};

// ---- Multi-Order State ----
// Map: orderId ? { listenerRef, timerInterval, cooldownInterval, autoOtpTimeout }
const orderStates = {};

function ensureActiveOrdersPolling() {
  if (activeOrdersRefreshTimer) return;
  activeOrdersRefreshTimer = setInterval(() => {
    if (document.visibilityState !== "hidden" && Object.keys(orderStates).length) loadActiveOrders();
  }, 60000);
}

function checkForActiveOrder() {
  if (!currentUser) return;
  // No background requests when there are no active orders.
  loadActiveOrders();
}

let activeOrdersLoadInProgress = false;

async function loadActiveOrders() {
  if (!currentUser || activeOrdersLoadInProgress) return;
  activeOrdersLoadInProgress = true;
  try {
    const response = await apiFetch("/api/orders/active");
    const data = await safeJson(response);
    if (!response.ok) throw new Error(data.message || "Gagal memuat order aktif.");
    const activeIds = new Set();
    Object.entries(data.orders || {}).forEach(([orderId, o]) => {
      if (["WAITING_OTP", "OTP_REQUESTED"].includes(o.status)) {
        activeIds.add(orderId);
        addActiveOrderCard(orderId, o.phone_number, o.expires_at, o.country_name, o.status, o.price);
        applyOrderSnapshot(orderId, o);
      } else {
        removeOrderCard(orderId);
      }
    });
    Object.keys(orderStates).forEach(id => {
      if (!activeIds.has(id)) removeOrderCard(id);
    });
    if (activeIds.size > 0) {
      ensureActiveOrdersPolling();
    } else if (activeOrdersRefreshTimer) {
      clearInterval(activeOrdersRefreshTimer);
      activeOrdersRefreshTimer = null;
    }
  } catch (error) {
    showError("Gagal memperbarui order aktif: " + error.message);
  } finally {
    activeOrdersLoadInProgress = false;
  }
}

function addActiveOrderCard(orderId, phoneNumber, expiresAt, countryName, initialStatus, price) {
  // Jangan duplikat
  if (document.getElementById("order-card-" + orderId)) return;
  const container = document.getElementById("active-orders-container");
  const card = document.createElement("div");
  card.id = "order-card-" + orderId;
  card.className = "card fu";
  card.style.cssText = "padding:14px;flex-shrink:0;width:calc(100vw - 72px);max-width:328px;scroll-snap-align:start";
  card.innerHTML =
    '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">' +
      '<div style="min-width:0;flex:1">' +
        '<div style="display:flex;align-items:center;gap:5px;margin-bottom:2px">' +
          '<span style="width:6px;height:6px;border-radius:50%;background:var(--ok);display:inline-block;flex-shrink:0"></span>' +
          '<span class="tl">Order Aktif</span>' +
          (price ? '<span style="font-size:.625rem;font-weight:600;color:var(--ok);background:var(--ok-dim);border:1px solid var(--ok-bdr);padding:1px 6px;border-radius:20px">' + formatRupiah(price) + '</span>' : '') +
        '</div>' +
        '<div style="font-family:\'Outfit\',sans-serif;font-size:.9375rem;font-weight:700;color:var(--text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + phoneNumber + '</div>' +
        '<div style="font-size:.625rem;color:var(--text3);margin-top:1px">' + (countryName || "") + '</div>' +
      '</div>' +
      '<div style="display:flex;align-items:center;gap:8px;flex-shrink:0">' +
        '<button onclick="copyOrderNumber(\'' + phoneNumber + '\')" class="btn btn-xs btn-sky"><i class="fa-regular fa-copy" style="font-size:10px"></i></button>' +
        '<div id="timer-pill-' + orderId + '" style="display:inline-flex;align-items:center;gap:4px;padding:4px 9px;border-radius:7px;background:var(--amber-dim);border:1px solid var(--amber-bdr)">' +
          '<i class="fa-regular fa-clock" style="font-size:9px;color:var(--amber)"></i>' +
          '<span id="timer-' + orderId + '" class="tm" style="font-size:.8rem;color:var(--amber)">05:00</span>' +
        '</div>' +
      '</div>' +
    '</div>' +
    // Kotak OTP ∩┐╜ selalu tampil, berubah saat OTP masuk
    '<div id="otp-display-' + orderId + '" style="background:var(--s2);border:1px solid var(--line);border-radius:8px;padding:7px 10px;margin-bottom:8px;display:flex;align-items:center;justify-content:space-between;gap:10px">' +
      '<span style="font-size:.5625rem;font-weight:700;color:var(--text3);text-transform:uppercase;letter-spacing:.06em;white-space:nowrap"><i class="fa-solid fa-key" style="margin-right:3px"></i>OTP</span>' +
      '<span id="otp-val-' + orderId + '" style="font-size:.8125rem;color:var(--text3);font-style:italic">' +
        '<i class="fa-solid fa-spinner fa-spin" style="font-size:10px;margin-right:4px"></i>Menunggu OTP...' +
      '</span>' +
    '</div>' +
    '<div style="display:flex;flex-direction:column;gap:7px">' +
      '<button id="req-btn-' + orderId + '" class="btn btn-sky btn-full" style="height:34px;font-size:.75rem" onclick="doRequestOtpFor(\'' + orderId + '\')">' +
        '<i class="fa-solid fa-paper-plane" style="font-size:11px"></i> Request OTP (30s)' +
      '</button>' +
      '<button id="resend-btn-' + orderId + '" class="btn btn-amber btn-full" style="display:none;height:38px;font-size:.75rem" onclick="doResendOtpFor(\'' + orderId + '\')">' +
        '<i class="fa-solid fa-rotate-right" style="font-size:11px"></i> ' +
        '<span id="resend-txt-' + orderId + '">Kirim Ulang OTP</span>' +
      '</button>' +
      '<button id="cancel-btn-' + orderId + '" class="btn btn-ghost btn-full" style="display:none;height:34px;font-size:.75rem;color:var(--err)" onclick="cancelOrderById(\'' + orderId + '\')">' +
        '<i class="fa-solid fa-rotate-left" style="font-size:10px"></i> Batalkan & Refund' +
      '</button>' +
    '</div>';
  container.appendChild(card);

  // Show wrapper + update counter
  const wrapper = document.getElementById("active-orders-wrapper");
  if (wrapper) wrapper.style.display = 'block';
  const counter = document.getElementById("active-orders-count");
  if (counter && container) counter.textContent = container.children.length;

  // Scroll ke card order yang baru
  setTimeout(() => card.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 100);

  // Init state
  orderStates[orderId] = {
    listenerRef: null,
    timerInterval: null,
    cooldownInterval: null,
    autoOtpTimeout: null,
    hasOtp: false,
    otpRequested: initialStatus === "OTP_REQUESTED",
    resendCount: 0,
  };

  startOrderTimer(orderId, expiresAt);
  ensureActiveOrdersPolling();

  // Realtime is limited to this user's own active order; Firebase rules enforce ownership.
  const orderRef = firebaseDB.ref("orders/" + orderId);
  orderStates[orderId].listenerRef = orderRef;
  orderRef.on("value", snapshot => {
    const latestOrder = snapshot.val();
    if (!latestOrder) {
      removeOrderCard(orderId);
      return;
    }
    applyOrderSnapshot(orderId, latestOrder);
  }, error => {
    console.warn("[orders] realtime update failed:", error.message);
  });

  if (initialStatus === "OTP_REQUESTED") {
    document.getElementById("req-btn-" + orderId).style.display = "none";
    document.getElementById("resend-btn-" + orderId).style.display = "flex";
    startResendCooldownFor(orderId, 300);
  } else {
    startAutoOtpCountdown(orderId);
  }
}

window.copyOrderNumber = function(num) {
  navigator.clipboard.writeText(num);
  showSuccessModal("Nomor " + num + " disalin!");
};

function removeOrderCard(orderId) {
  const s = orderStates[orderId];
  if (s) {
    if (s.listenerRef) s.listenerRef.off();
    if (s.timerInterval) clearInterval(s.timerInterval);
    if (s.cooldownInterval) clearInterval(s.cooldownInterval);
    if (s.autoOtpTimeout) clearTimeout(s.autoOtpTimeout);
    delete orderStates[orderId];
  }
  const card = document.getElementById("order-card-" + orderId);
  if (card) card.remove();
  // Sembunyikan wrapper jika tidak ada order lagi
  const container = document.getElementById("active-orders-container");
  const wrapper = document.getElementById("active-orders-wrapper");
  if (wrapper && container && container.children.length === 0) {
    wrapper.style.display = 'none';
  }
  const counter = document.getElementById("active-orders-count");
  if (counter && container) counter.textContent = container.children.length;
}

// ---- Timer per order ----
function startOrderTimer(orderId, expiresAt) {
  const s = orderStates[orderId];
  if (!s) return;
  if (s.timerInterval) clearInterval(s.timerInterval);
  function tick() {
    const rem = Math.max(0, Math.floor((expiresAt - Date.now()) / 1000));
    const m = String(Math.floor(rem / 60)).padStart(2, "0");
    const sec = String(rem % 60).padStart(2, "0");
    const el = document.getElementById("timer-" + orderId);
    const pill = document.getElementById("timer-pill-" + orderId);
    if (el) el.textContent = m + ":" + sec;
    if (rem <= 60 && el) {
      el.style.color = "#fb7185";
      if (pill) { pill.style.background = "rgba(244,63,94,.12)"; pill.style.borderColor = "rgba(244,63,94,.25)"; }
      // Tampilkan cancel kalau OTP belum masuk
      if (!s.hasOtp) {
        const cancelBtn = document.getElementById("cancel-btn-" + orderId);
        if (cancelBtn) cancelBtn.style.display = "flex";
      }
    }
    if (rem <= 0) {
      clearInterval(s.timerInterval);
      const card = document.getElementById("order-card-" + orderId);
      if (card) {
        card.querySelectorAll("button").forEach(b => {
          if (!b.id.startsWith("cancel-btn-")) b.disabled = true;
        });
      }
      // Tampilkan cancel kalau OTP belum masuk, tombol lebih menonjol
      const cancelBtn = document.getElementById("cancel-btn-" + orderId);
      if (cancelBtn && !s.hasOtp) {
        cancelBtn.style.display = "flex";
        cancelBtn.disabled = false;
        cancelBtn.innerHTML = '<i class="fa-solid fa-rotate-left" style="font-size:10px"></i> Waktu Habis ΓÇö Batalkan & Refund';
        cancelBtn.style.background = "rgba(244,63,94,.15)";
        cancelBtn.style.border = "1px solid rgba(244,63,94,.3)";
      } else if (cancelBtn && s.hasOtp) {
        // OTP sudah ada, tetap tampilkan cancel tapi label berbeda
        cancelBtn.style.display = "flex";
        cancelBtn.disabled = false;
        cancelBtn.innerHTML = '<i class="fa-solid fa-rotate-left" style="font-size:10px"></i> Batalkan & Refund';
      }
    }
  }
  tick();
  s.timerInterval = setInterval(tick, 1000);
}

// ---- Auto OTP countdown per order ----
function startAutoOtpCountdown(orderId) {
  const s = orderStates[orderId];
  if (!s) return;
  const btn = document.getElementById("req-btn-" + orderId);
  if (!btn) return;
  let cd = 30;
  btn.innerHTML = '<i class="fa-solid fa-paper-plane" style="font-size:11px"></i> Request OTP (' + cd + 's)';
  const cdInt = setInterval(() => {
    cd--;
    if (cd <= 0) { clearInterval(cdInt); btn.innerHTML = '<i class="fa-solid fa-paper-plane" style="font-size:11px"></i> Request OTP'; }
    else btn.innerHTML = '<i class="fa-solid fa-paper-plane" style="font-size:11px"></i> Request OTP (' + cd + 's)';
  }, 1000);
  btn.addEventListener("click", () => clearInterval(cdInt), { once: true });
  s.autoOtpTimeout = setTimeout(() => {
    clearInterval(cdInt);
    btn.innerHTML = '<i class="fa-solid fa-paper-plane" style="font-size:11px"></i> Request OTP';
    doRequestOtpFor(orderId);
  }, 30000);
}

// ---- Request OTP per order ----
window.doRequestOtpFor = async function(orderId) {
  const btn = document.getElementById("req-btn-" + orderId);
  const s = orderStates[orderId];
  if (!btn || btn.disabled) return;
  if (s && s.autoOtpTimeout) { clearTimeout(s.autoOtpTimeout); s.autoOtpTimeout = null; }
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin" style="font-size:11px"></i> Memproses...';
  try {
    const res = await apiFetch("/api/orders/" + orderId + "/request-otp", { method: "POST" });
    const data = await safeJson(res);
    if (!res.ok) {
      // 409 = sudah OTP_REQUESTED, switch ke resend mode tanpa error
      if (res.status === 409) {
        btn.style.display = "none";
        const resendBtn = document.getElementById("resend-btn-" + orderId);
        if (resendBtn) resendBtn.style.display = "flex";
        startResendCooldownFor(orderId, 300);
        return;
      }
      showError(data.message || "Gagal meminta OTP.");
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-paper-plane" style="font-size:11px"></i> Request OTP';
      return;
    }
    btn.style.display = "none";
    const resendBtn = document.getElementById("resend-btn-" + orderId);
    if (resendBtn) resendBtn.style.display = "flex";
    startResendCooldownFor(orderId, 300);
  } catch {
    showError("Koneksi bermasalah.");
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-paper-plane" style="font-size:11px"></i> Request OTP';
  }
};

// ---- Resend OTP per order ----
window.doResendOtpFor = async function(orderId) {
  const btn = document.getElementById("resend-btn-" + orderId);
  const s = orderStates[orderId];
  if (!btn || btn.disabled) return;
  // Maksimal 1x resend
  if (s && s.resendCount >= 1) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-ban" style="font-size:10px"></i> Batas kirim ulang tercapai';
    return;
  }
  btn.disabled = true;
  try {
    const res = await apiFetch("/api/orders/" + orderId + "/resend-otp", { method: "POST" });
    const data = await safeJson(res);
    if (!res.ok) { showError(data.message || "Gagal kirim ulang OTP."); btn.disabled = false; return; }
    if (s) s.resendCount = (s.resendCount || 0) + 1;
    // Setelah 1x resend, disable permanen setelah cooldown habis
    startResendCooldownFor(orderId, 300, true);
  } catch {
    showError("Koneksi bermasalah.");
    btn.disabled = false;
  }
};

// ---- Resend cooldown per order ----
function startResendCooldownFor(orderId, seconds, permanent = false) {
  const s = orderStates[orderId];
  const btn = document.getElementById("resend-btn-" + orderId);
  const sp  = document.getElementById("resend-txt-" + orderId);
  if (!btn) return;
  btn.disabled = true;
  if (s && s.cooldownInterval) clearInterval(s.cooldownInterval);
  let cd = seconds;
  function upd() {
    const m = String(Math.floor(cd / 60)).padStart(2, "0");
    const sec = String(cd % 60).padStart(2, "0");
    if (sp) sp.textContent = "Kirim Ulang OTP (" + m + ":" + sec + ")";
  }
  upd();
  const iv = setInterval(() => {
    cd--;
    if (cd <= 0) {
      clearInterval(iv);
      if (permanent) {
        // Sudah 1x resend, disable permanen
        btn.disabled = true;
        if (sp) sp.textContent = "Batas kirim ulang tercapai";
        btn.style.opacity = "0.4";
        btn.style.cursor = "not-allowed";
      } else {
        if (sp) sp.textContent = "Kirim Ulang OTP";
        btn.disabled = false;
      }
    } else upd();
  }, 1000);
  if (s) s.cooldownInterval = iv;
}

// ---- Listen order by ID ----
function applyOrderSnapshot(orderId, o) {
  if (!o) return;
  const state = orderStates[orderId];
  if (o.status === "OTP_REQUESTED" && state && !state.otpRequested) {
    state.otpRequested = true;
    if (state.autoOtpTimeout) {
      clearTimeout(state.autoOtpTimeout);
      state.autoOtpTimeout = null;
    }
    const requestButton = document.getElementById("req-btn-" + orderId);
    const resendButton = document.getElementById("resend-btn-" + orderId);
    if (requestButton) requestButton.style.display = "none";
    if (resendButton) {
      resendButton.style.display = "flex";
      startResendCooldownFor(orderId, 300);
    }
  }
  if (state && Number.isSafeInteger(Number(o.resend_count))) {
    state.resendCount = Math.max(state.resendCount, Number(o.resend_count));
  }
  if (o.otp_code) {
    const otpEl = document.getElementById("otp-display-" + orderId);
    const otpVal = document.getElementById("otp-val-" + orderId);
    if (otpEl) {
      otpEl.classList.add("has-otp");
      otpEl.style.borderColor = "var(--ok-bdr)";
      const otpLabel = otpEl.querySelector('.tl') || otpEl.querySelector('span');
      if (otpLabel) otpLabel.style.color = "var(--ok)";
    }
    if (otpVal) {
      otpVal.style.fontFamily = "var(--mono)";
      otpVal.style.fontSize = "1.375rem";
      otpVal.style.color = "#fbcfe8";
      otpVal.style.letterSpacing = ".18em";
      otpVal.style.fontStyle = "normal";
      otpVal.textContent = o.otp_code;
    }
    if (orderStates[orderId]) orderStates[orderId].hasOtp = true;
    const cancelBtn = document.getElementById("cancel-btn-" + orderId);
    if (cancelBtn) cancelBtn.style.display = "none";
  }
  if (o.status === "COMPLETED") {
    removeOrderCard(orderId);
    showSuccessModal("Nomor " + o.phone_number + " berhasil! Selamat menggunakan WhatsApp baru.");
    renderCountryList();
  }
  if (o.status === "EXPIRED" || o.status === "CANCELLED") {
    removeOrderCard(orderId);
    renderCountryList();
  }
}

// ---- Cancel ----
function startTimer() {} // stub ∩┐╜ tidak dipakai lagi
function listenOrder() {} // stub

// ---- Cancel per order ----
window.cancelOrderById = async function(orderId) {
  const ok = await Dialog.confirmDanger(
    "Batalkan Order?",
    "Order akan dibatalkan dan saldo akan di-refund penuh.",
    "Ya, Batalkan"
  );
  if (!ok) return;
  const btn = document.getElementById("cancel-btn-" + orderId);
  if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin" style="font-size:11px"></i>'; }
  try {
    const res = await apiFetch("/api/orders/" + orderId + "/cancel", { method: "POST" });
    const data = await safeJson(res);
    if (!res.ok) {
      if (data.error === 'OTP_RECEIVED') {
        // Sembunyikan tombol cancel karena OTP sudah masuk
        if (btn) btn.style.display = "none";
        await Dialog.alert("error", "Tidak Bisa Dibatalkan", "OTP sudah diterima. Pembatalan hanya bisa dilakukan oleh admin.");
        return;
      }
      showError(data.message || "Pembatalan gagal.");
      if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-rotate-left" style="font-size:11px"></i> Batal'; }
      return;
    }
    removeOrderCard(orderId);
    showSuccessModal("Pesanan dibatalkan. Refund " + formatRupiah(data.refunded_amount) + " dikembalikan ke saldo.");
    setupBalanceListener();
    renderCountryList();
  } catch {
    showError("Koneksi bermasalah.");
    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-rotate-left" style="font-size:11px"></i> Batal'; }
  }
};

// ---- Modals ----
window.closeSuccessModal = function() {
  document.getElementById("success-modal").classList.add("hidden");
};

window.copyPhoneNumber = function() {
  const num = document.getElementById("active-phone-number").textContent;
  navigator.clipboard.writeText(num).then(() => {
    const btn = document.getElementById("copy-btn");
    btn.innerHTML = "<i class=\"fa-solid fa-check\" style=\"font-size:11px\"></i> Disalin!";
    setTimeout(() => { btn.innerHTML = "<i class=\"fa-regular fa-copy\" style=\"font-size:12px\"></i> Salin"; }, 2000);
  });
};


// ------------------------------------------------------
// DEPOSIT SYSTEM
// ------------------------------------------------------

let currentDeposit = null;
let depositCheckInterval = null;
const MIN_DEPOSIT_AMOUNT = 5000;
const MAX_DEPOSIT_AMOUNT = 10000000;
const DELIVERY_DETAILS_THRESHOLD = 1000000;

function getJakartaDate() {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const date = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${date.year}-${date.month}-${date.day}`;
}

function formatJakartaDate(dateString) {
  const [year, month, day] = dateString.split('-');
  const monthDate = new Date(`${year}-${month}-01T00:00:00+07:00`);
  const monthName = new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    timeZone: 'Asia/Jakarta',
  }).format(monthDate);
  return `${Number(day)} ${monthName} ${year}`;
}

window.openDepositModal = function() {
  const requestSequence = ++depositBonusRequestSequence;
  document.getElementById('deposit-modal').classList.remove('hidden');
  document.getElementById('deposit-step-amount').style.display = 'block';
  document.getElementById('deposit-step-method').style.display = 'none';
  document.getElementById('deposit-step-payment').style.display = 'none';
  document.getElementById('deposit-amount-input').value = '';
  selectDepositAmount(null);
  updateDepositPreview(0);
  window._depositBonusEligible = null;
  window._depositBonusEligibilityError = false;
  updateDepositBonusIndicators();
  apiFetch('/api/deposit/bonus-eligibility')
    .then(async response => {
      const data = await safeJson(response);
      if (!response.ok) throw new Error(data.message || 'Gagal memeriksa bonus deposit.');
      if (requestSequence !== depositBonusRequestSequence) return;
      window._depositBonusEligible = data.eligible === true;
      updateDepositBonusIndicators();
      updateDepositPreview(parseInt(document.getElementById('deposit-amount-input').value) || 0);
    })
    .catch(error => {
      if (requestSequence !== depositBonusRequestSequence) return;
      window._depositBonusEligibilityError = true;
      updateDepositBonusIndicators();
      console.error('[deposit] bonus eligibility check failed:', error.message);
    });
};

window.closeDepositModal = function() {
  depositBonusRequestSequence++;
  document.getElementById('deposit-modal').classList.add('hidden');
  if (depositCheckInterval) {
    clearInterval(depositCheckInterval);
    depositCheckInterval = null;
  }
  if (depositStatusListenerRef) {
    depositStatusListenerRef.off();
    depositStatusListenerRef = null;
  }
  currentDeposit = null;
};

window.selectDepositAmount = function(amount) {
  const input = document.getElementById('deposit-amount-input');
  if (amount !== null) {
    input.value = amount;
  }
  // Highlight selected chip
  document.querySelectorAll('.deposit-chip').forEach(chip => {
    chip.classList.toggle('active', chip.dataset.amount == input.value);
  });
  updateDepositPreview(parseInt(input.value) || 0);
  updateDepositDeliveryTerms(parseInt(input.value) || 0);
};

window.onDepositAmountInput = function(val) {
  document.getElementById('deposit-amount-alert').style.display = 'none';
  document.querySelectorAll('.deposit-chip').forEach(chip => {
    chip.classList.toggle('active', chip.dataset.amount == val);
  });
  updateDepositPreview(parseInt(val) || 0);
  updateDepositDeliveryTerms(parseInt(val) || 0);
};

function updateDepositDeliveryTerms(amount) {
  const notice = document.getElementById('deposit-delivery-terms');
  if (!notice) return;
  if (amount > DELIVERY_DETAILS_THRESHOLD) {
    const date = getJakartaDate();
    notice.textContent = `Saldo masuk setelah pembayaran dikonfirmasi. Estimasi: ${formatJakartaDate(date)}.`;
    notice.style.display = 'block';
  } else {
    notice.style.display = 'none';
  }
}

function updateDepositPreview(amount) {
  const preview = document.getElementById('deposit-preview');
  const origEl  = document.getElementById('deposit-preview-orig');
  const finalEl = document.getElementById('deposit-preview-final');
  const badgeEl = document.getElementById('deposit-preview-badge');
  if (!preview || !origEl || !finalEl) return;

  if (!amount || amount < 1) {
    preview.style.display = 'none';
    return;
  }

  const isBonus = window._depositBonusEligible === true;
  const bonusRate = amount < 10000 ? 0 : amount < 25000 ? 0.5 : 1;
  const bonusAmount = isBonus ? Math.floor(amount * bonusRate) : 0;
  if (bonusAmount > 0) {
    origEl.textContent  = formatRupiah(amount);
    origEl.style.display = 'inline';
    finalEl.textContent = formatRupiah(amount + bonusAmount);
    if (badgeEl) {
      badgeEl.dataset.bonusRate = String(bonusRate * 100);
      badgeEl.textContent = `+${bonusRate * 100}% bonus pertama`;
      badgeEl.style.display = 'inline-flex';
    }
  } else {
    origEl.style.display = 'none';
    finalEl.textContent = formatRupiah(amount);
    if (badgeEl) badgeEl.style.display = 'none';
  }
  preview.style.display = 'block';
}

function updateDepositBonusIndicators() {
  document.querySelectorAll('.deposit-chip-bonus').forEach(label => {
    if (window._depositBonusEligible === null) {
      label.hidden = false;
      label.textContent = window._depositBonusEligibilityError
        ? 'cek gagal'
        : `+${label.dataset.bonusRate}%`;
      return;
    }
    if (window._depositBonusEligible !== true) {
      label.hidden = true;
      return;
    }
    label.hidden = false;
    label.textContent = `+${label.dataset.bonusRate}%`;
  });
}

window.proceedToMethod = async function() {
  const amount = parseInt(document.getElementById('deposit-amount-input').value);
  const alertEl = document.getElementById('deposit-amount-alert');
  if (!amount || amount < MIN_DEPOSIT_AMOUNT || amount > MAX_DEPOSIT_AMOUNT) {
    const msg = !amount
      ? 'Masukkan nominal.'
      : amount < MIN_DEPOSIT_AMOUNT
        ? 'Minimal Rp 5.000.'
        : 'Maksimal Rp 10.000.000.';
    alertEl.querySelector('span').textContent = msg;
    alertEl.style.display = 'flex';
    document.getElementById('deposit-amount-input').focus();
    return;
  }
  alertEl.style.display = 'none';
  
  document.getElementById('deposit-step-amount').style.display = 'none';
  document.getElementById('deposit-step-method').style.display = 'block';
  document.getElementById('deposit-selected-amount').textContent = formatRupiah(amount);

  const methodsContainer = document.getElementById('deposit-payment-methods');
  const deliveryNotice = document.getElementById('deposit-method-delivery-terms');
  methodsContainer.textContent = 'Memuat...';
  deliveryNotice.style.display = 'none';
  try {
    const res = await apiFetch(`/api/deposit/methods?amount=${encodeURIComponent(amount)}`);
    const data = await safeJson(res);
    if (!res.ok) {
      methodsContainer.textContent = data.message || 'Gagal memuat metode.';
      return;
    }

    methodsContainer.replaceChildren();
    if (!Array.isArray(data.methods) || data.methods.length === 0) {
      methodsContainer.textContent = 'Metode tidak tersedia.';
      return;
    }

    for (const method of data.methods) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn btn-ghost btn-full';
      button.style.cssText = 'min-height:44px;justify-content:flex-start;padding:8px 14px;text-align:left';

      const icon = document.createElement('i');
      icon.className = method.code === 'qris'
        ? 'fa-solid fa-qrcode'
        : method.code.startsWith('va_')
          ? 'fa-solid fa-building-columns'
          : 'fa-solid fa-mobile-screen-button';
      icon.style.cssText = 'font-size:12px;color:var(--text3);width:18px;flex-shrink:0';

      const name = document.createElement('span');
      name.style.fontWeight = '600';
      name.textContent = method.display_name;
      button.append(icon, name);
      button.addEventListener('click', () => window.selectPaymentMethod(method));
      methodsContainer.append(button);
    }

    if (data.methods.some(method => method.total_amount > DELIVERY_DETAILS_THRESHOLD)) {
      const date = getJakartaDate();
      deliveryNotice.textContent = `Saldo masuk setelah pembayaran dikonfirmasi. Estimasi: ${formatJakartaDate(date)}.`;
      deliveryNotice.style.display = 'block';
    }
  } catch (err) {
    methodsContainer.textContent = 'Gagal memuat metode.';
    console.error('[deposit] payment method loading error:', err.message);
  }
};

window.backToAmount = function() {
  document.getElementById('deposit-step-method').style.display = 'none';
  document.getElementById('deposit-step-amount').style.display = 'block';
};

window.selectPaymentMethod = async function(method) {
  const amount = parseInt(document.getElementById('deposit-amount-input').value);
  if (!method || typeof method.code !== 'string' || !Number.isSafeInteger(method.total_amount)) {
    showError('Metode tidak valid. Muat ulang pilihan.');
    return;
  }

  try {
    const requestBody = {
      amount,
      payment_method: method.code,
      quoted_total: method.total_amount,
    };
    if (method.total_amount > DELIVERY_DETAILS_THRESHOLD) {
      requestBody.delivery_date = getJakartaDate();
      requestBody.delivery_terms_shown = true;
    }
    const res = await apiFetch('/api/deposit/create', {
      method: 'POST',
      body: JSON.stringify(requestBody),
    });
    const data = await safeJson(res);
    
    if (!res.ok) {
      showError(data.message || 'Gagal membuat deposit');
      return;
    }
    
    currentDeposit = data.deposit;
    
    // Show payment instructions
    document.getElementById('deposit-step-method').style.display = 'none';
    document.getElementById('deposit-step-payment').style.display = 'block';
    
    renderPaymentInstructions(data.deposit);
    startDepositStatusCheck(data.deposit.deposit_id);
    
  } catch (err) {
    showError('Koneksi bermasalah: ' + err.message);
  }
};

window.resumeDepositPayment = async function(depositId, button) {
  if (!depositId || (button && button.disabled)) return;
  const originalButtonContent = button ? button.innerHTML : "";
  if (button) {
    button.disabled = true;
    button.innerHTML = '<i class="fa-solid fa-spinner fa-spin" style="font-size:11px"></i> Memeriksa pembayaran...';
  }

  try {
    const response = await apiFetch(`/api/deposit/status/${encodeURIComponent(depositId)}`);
    const data = await safeJson(response);
    if (!response.ok || !data.deposit) {
      throw new Error(data.message || "Gagal memeriksa status deposit.");
    }

    const deposit = data.deposit;
    if (deposit.status === "SUCCESS") {
      currentDeposit = deposit;
      finishDepositSuccess(depositId, deposit);
      return;
    }
    if (["EXPIRED", "CANCELED", "CANCELLED", "FAILED"].includes(deposit.status)) {
      loadUserHistory();
      showError("Pembayaran ini sudah " + getHistoryStatus(deposit.status).label.toLowerCase() +
        ". Buat deposit baru untuk melanjutkan.");
      return;
    }
    if (deposit.status !== "PENDING" ||
        !["qr", "payment_code", "redirect"].includes(deposit.payment?.type)) {
      throw new Error("Instruksi pembayaran tidak tersedia. Muat ulang riwayat atau buat deposit baru.");
    }

    currentDeposit = deposit;
    document.getElementById("deposit-modal").classList.remove("hidden");
    document.getElementById("deposit-step-amount").style.display = "none";
    document.getElementById("deposit-step-method").style.display = "none";
    document.getElementById("deposit-step-payment").style.display = "block";
    renderPaymentInstructions(deposit);
    startDepositStatusCheck(depositId);
  } catch (error) {
    showError(error.message || "Gagal melanjutkan pembayaran.");
  } finally {
    if (button && button.isConnected) {
      button.disabled = false;
      button.innerHTML = originalButtonContent;
    }
  }
};

function renderPaymentInstructions(deposit) {
  const container = document.getElementById('deposit-payment-instructions');
  const paymentType = deposit.payment?.type;
  const expiresAt = deposit.expired_at || deposit.expires_at;

  // ΓöÇΓöÇ QRIS ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ
  if (paymentType === 'qr') {
    const qrString = deposit.payment.qr_string;
    container.innerHTML = `
      <div style="padding:16px">
        <div style="font-size:.8125rem;color:var(--text2);margin-bottom:12px;text-align:center">Scan QRIS untuk membayar</div>
        <div style="background:#fff;padding:12px;border-radius:14px;display:flex;align-items:center;justify-content:center;margin-bottom:12px">
          <canvas id="qris-canvas" style="display:block;max-width:100%;height:auto"></canvas>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;background:var(--s2);border:1px solid var(--line);border-radius:10px;padding:11px 13px;margin-bottom:8px">
          <div>
            <div style="font-size:.5625rem;font-weight:700;color:var(--text3);letter-spacing:.08em;text-transform:uppercase;margin-bottom:3px">Total dibayar</div>
            <div style="font-family:var(--mono);font-size:1rem;font-weight:700;color:var(--ok)">${formatRupiah(deposit.total_payment || deposit.amount)}</div>
          </div>
        </div>
        <div style="font-size:.7rem;color:var(--text3);text-align:center">
          <i class="fa-solid fa-clock" style="margin-right:3px"></i>
          Berlaku sampai ${new Date(expiresAt).toLocaleString('id-ID')}
        </div>
      </div>
    `;
    const canvas = document.getElementById('qris-canvas');
    if (typeof QRCode !== 'undefined') {
      const size = Math.min(container.offsetWidth - 56, 240);
      QRCode.toCanvas(canvas, qrString, {
        width: size || 220, margin: 1,
        color: { dark: '#000000', light: '#ffffff' },
      }, err => { if (err) console.error('[QRIS]', err); });
    } else {
      canvas.parentElement.innerHTML = '<div style="color:var(--rose);font-size:.75rem;padding:16px;text-align:center">Gagal load QR library</div>';
    }

  // ΓöÇΓöÇ Virtual Account / Payment Code ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ
  } else if (paymentType === 'payment_code') {
    const paymentCode = deposit.payment.payment_code;
    const bankDisplay = deposit.payment.display_name || deposit.payment.bank || deposit.gateway_payment_method_name || 'Bank';
    container.innerHTML = `
      <div style="padding:16px">
        <div style="font-size:.8125rem;color:var(--text2);margin-bottom:13px;text-align:center">${bankDisplay} Virtual Account</div>
        <div style="background:var(--s2);border:1px solid var(--line);border-radius:10px;padding:13px;margin-bottom:10px">
          <div style="font-size:.5625rem;font-weight:700;color:var(--text3);letter-spacing:.08em;text-transform:uppercase;margin-bottom:7px">Nomor VA</div>
          <div style="display:flex;align-items:center;gap:8px">
            <span style="font-family:var(--mono);font-size:1rem;font-weight:700;color:var(--text);flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${paymentCode}</span>
            <button onclick="copyVA()" class="btn btn-icon btn-sky" style="flex-shrink:0" title="Salin nomor VA">
              <i class="fa-regular fa-copy" style="font-size:13px"></i>
            </button>
          </div>
        </div>
        <div style="background:var(--s2);border:1px solid var(--line);border-radius:10px;padding:13px;margin-bottom:10px">
          <div style="font-size:.5625rem;font-weight:700;color:var(--text3);letter-spacing:.08em;text-transform:uppercase;margin-bottom:4px">Total dibayar</div>
          <div style="font-family:var(--mono);font-size:1.25rem;font-weight:700;color:var(--ok)">${formatRupiah(deposit.total_payment || deposit.amount)}</div>
        </div>
        <div style="font-size:.75rem;color:var(--text3);text-align:center">
          <i class="fa-solid fa-clock" style="margin-right:3px"></i>
          Berlaku sampai ${new Date(expiresAt).toLocaleString('id-ID')}
        </div>
      </div>
    `;

  // ΓöÇΓöÇ Redirect (e-wallet) ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ
  } else if (paymentType === 'redirect') {
    const redirectUrl = deposit.payment.redirect_url;
    container.innerHTML = `
      <div style="text-align:center;padding:16px">
        <div style="font-size:.8125rem;color:var(--text2);margin-bottom:12px">Klik tombol di bawah untuk melanjutkan pembayaran di aplikasi e-wallet.</div>
        <div style="font-size:.75rem;color:var(--text3);margin-bottom:4px">Total dibayar</div>
        <div style="font-family:var(--mono);font-size:1.125rem;font-weight:700;color:var(--ok);margin-bottom:14px">${formatRupiah(deposit.total_payment || deposit.amount)}</div>
        <a href="${redirectUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-full btn-h" style="text-decoration:none">
          <i class="fa-solid fa-arrow-up-right-from-square" style="font-size:12px"></i> Lanjut ke ${deposit.gateway_payment_method_name || 'E-Wallet'}
        </a>
        <div style="font-size:.7rem;color:var(--text3);margin-top:10px">
          <i class="fa-solid fa-clock" style="margin-right:3px"></i>
          Berlaku sampai ${new Date(expiresAt).toLocaleString('id-ID')}
        </div>
      </div>
    `;

  // ΓöÇΓöÇ Fallback ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ
  } else {
    container.innerHTML = `
      <div style="text-align:center;padding:16px;color:var(--text2);font-size:.8125rem">
        Tipe pembayaran tidak dikenali. Hubungi admin.
      </div>
    `;
  }

  // ΓöÇΓöÇ Instruksi cara bayar ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ
  const instructions = deposit.instructions;
  if (instructions && Array.isArray(instructions.steps) && instructions.steps.length) {
    const wrapper = document.createElement('div');
    wrapper.style.cssText = 'padding:0 16px 16px;font-size:.8125rem;color:var(--text2)';
    const title = document.createElement('div');
    title.style.cssText = 'font-weight:600;margin-bottom:6px;color:var(--text)';
    title.textContent = instructions.title || 'Cara pembayaran';
    const steps = document.createElement('ol');
    steps.style.cssText = 'margin:0;padding-left:20px;line-height:1.7';
    instructions.steps.forEach(step => {
      const item = document.createElement('li');
      item.textContent = step;
      steps.appendChild(item);
    });
    wrapper.append(title, steps);
    container.appendChild(wrapper);
  }
}

window.copyVA = function() {
  const paymentCode = currentDeposit?.payment?.payment_code || currentDeposit?.va_number;
  if (!paymentCode) return;
  navigator.clipboard.writeText(paymentCode);
  showSuccessModal('Nomor VA berhasil disalin!');
};

function startDepositStatusCheck(depositId) {
  if (depositCheckInterval) clearInterval(depositCheckInterval);
  if (depositStatusListenerRef) depositStatusListenerRef.off();

  // A single deposit record is observed while its payment modal is open.
  // Firebase rules restrict this record to its owning user.
  depositStatusListenerRef = firebaseDB.ref('deposits/' + depositId);
  depositStatusListenerRef.on('value', snapshot => {
    const deposit = snapshot.val();
    if (deposit && deposit.status === 'SUCCESS') {
      finishDepositSuccess(depositId, deposit);
    }
  }, error => {
    console.warn('[deposit] realtime status unavailable; enabling API fallback:', error.message);
    if (depositCheckInterval) clearInterval(depositCheckInterval);
    const checkStatus = async () => {
      try {
        const res = await apiFetch(`/api/deposit/status/${depositId}`);
        const data = await safeJson(res);
        if (data.success && data.deposit?.status === 'SUCCESS') {
          finishDepositSuccess(depositId, data.deposit);
        }
      } catch (err) {
        console.error('[deposit] status fallback error:', err);
      }
    };
    checkStatus();
    depositCheckInterval = setInterval(checkStatus, 60000);
  });
}

function finishDepositSuccess(depositId, deposit) {
  if (!currentDeposit || currentDeposit.deposit_id !== depositId) return;
  closeDepositModal();
  setupBalanceListener();
  const historySection = document.getElementById("history-section");
  if (historySection && !historySection.hidden) loadUserHistory();
  const amount = Number(deposit.amount) || 0;
  const credited = Number(deposit.credited) || amount;
  const bonus = Math.max(0, credited - amount);
  if (bonus > 0) {
    const rate = Number(deposit.first_deposit_bonus_rate) || (amount < 25000 ? 50 : 100);
    showSuccessModal(`Deposit berhasil! Bonus pertama +${formatRupiah(bonus)} (${rate}%). Total saldo +${formatRupiah(credited)}.`);
  } else {
    showSuccessModal(`Deposit berhasil! +${formatRupiah(amount)}`);
  }
}

window.backToMethodSelect = function() {
  document.getElementById('deposit-step-payment').style.display = 'none';
  document.getElementById('deposit-step-method').style.display = 'block';
  if (depositCheckInterval) {
    clearInterval(depositCheckInterval);
    depositCheckInterval = null;
  }
};

// ------------------------------------------------------
// NOTIFICATIONS
// ------------------------------------------------------

// ΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉ
// NOTIFICATIONS
// ΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉΓòÉ

let _notifItems = [];
let _notifIndex = 0;
let _notifTimer = null;

const _notifTypeCfg = {
  info:    { icon:'fa-circle-info',          color:'#38bdf8', bg:'rgba(14,165,233,.1)',  bdr:'rgba(14,165,233,.2)'  },
  success: { icon:'fa-circle-check',         color:'#f472b6', bg:'rgba(219,39,119,.1)',  bdr:'rgba(219,39,119,.2)'  },
  warning: { icon:'fa-triangle-exclamation', color:'#fbbf24', bg:'rgba(245,158,11,.1)',  bdr:'rgba(245,158,11,.2)'  },
};

function renderNotifCarousel() {
  const container = document.getElementById("notif-banners");
  if (!container || !_notifItems.length) {
    if (container) container.innerHTML = "";
    updateScrollPadding();
    return;
  }
  const n   = _notifItems[_notifIndex];
  const cfg = _notifTypeCfg[n.type] || _notifTypeCfg.info;
  const dots = _notifItems.length > 1
    ? '<div style="display:flex;gap:4px;align-items:center;margin-top:6px">' +
        _notifItems.map((_, i) =>
          '<span style="width:'+(i===_notifIndex?'16':'6')+'px;height:6px;border-radius:3px;background:'+(i===_notifIndex?cfg.color:'rgba(255,255,255,.12)')+';transition:width .3s,background .3s"></span>'
        ).join('') +
      '</div>'
    : '';
  container.innerHTML =
    '<div class="fu" style="display:flex;align-items:flex-start;gap:10px;background:'+cfg.bg+';border:1px solid '+cfg.bdr+';border-radius:10px;padding:10px 12px">' +
      '<i class="fa-solid '+cfg.icon+'" style="color:'+cfg.color+';font-size:14px;margin-top:1px;flex-shrink:0"></i>' +
      '<div style="min-width:0;flex:1">' +
        '<div style="font-size:.8125rem;font-weight:700;color:var(--text);margin-bottom:2px">'+n.title+'</div>' +
        '<div style="font-size:.75rem;color:var(--text2);line-height:1.45">'+n.message+'</div>' +
        dots +
      '</div>' +
      '<button onclick="dismissNotif()" style="background:none;border:none;cursor:pointer;color:var(--text3);font-size:14px;padding:0;flex-shrink:0;margin-top:-1px;line-height:1" title="Tutup notifikasi"><i class="fa-solid fa-xmark"></i></button>' +
    '</div>';
  requestAnimationFrame(updateScrollPadding);
}

window.dismissNotif = function() {
  _notifItems = [];
  _notifIndex = 0;
  if (_notifTimer) { clearInterval(_notifTimer); _notifTimer = null; }
  const container = document.getElementById('notif-banners');
  if (container) container.innerHTML = '';
  updateScrollPadding();
};

function updateScrollPadding() {
  const notifEl = document.getElementById('notif-banners');
  const scrollEl = notifEl?.parentElement;
  if (!scrollEl) return;
  const notifH = notifEl.offsetHeight;
  scrollEl.style.paddingTop = (62 + (notifH > 0 ? notifH + 8 : 0)) + 'px';
  if (notifEl) notifEl.style.top = '62px';
}

async function setupNotificationsListener() {
  try {
    const snap = await firebaseDB.ref("notifications")
      .orderByChild("created_at")
      .limitToLast(20)
      .once("value");
    _notifItems = [];
    snap.forEach(child => { _notifItems.push({ id: child.key, ...child.val() }); });
    _notifItems.sort((a, b) => Number(b.created_at || 0) - Number(a.created_at || 0));
    _notifIndex = 0;
    renderNotifCarousel();
    if (_notifTimer) clearInterval(_notifTimer);
    if (_notifItems.length > 1) {
      _notifTimer = setInterval(() => {
        _notifIndex = (_notifIndex + 1) % _notifItems.length;
        renderNotifCarousel();
      }, 4000);
    }
  } catch (error) {
    showError("Gagal memuat notifikasi: " + error.message);
  }
}

// ── Inline Withdrawal Panel ──────────────────────────────────────────────────
let _wdPanelLoaded = false;

async function idxLoadWithdrawalPanel() {
  const balEl = document.getElementById("wd-available-balance");
  if (balEl) balEl.textContent = "Memuat...";
  try {
    const res = await apiFetch("/api/withdrawals");
    const data = await safeJson(res);
    if (!res.ok) {
      if (balEl) balEl.textContent = data.message || "Tidak tersedia";
      return;
    }
    if (balEl) {
      const bal = Number(data.balance) || 0;
      balEl.innerHTML = '<span style="color:var(--g-text)">Rp</span> ' + bal.toLocaleString("id-ID");
    }
    // Load rekening tersimpan
    idxLoadSavedAccounts();
    // Render riwayat withdrawal
    const histEl = document.getElementById("wd-withdrawal-history");
    if (histEl) {
      const withdrawals = Array.isArray(data.withdrawals) ? data.withdrawals : [];
      if (!withdrawals.length) {
        histEl.innerHTML = '<div style="text-align:center;padding:16px;color:var(--text3);font-size:.8125rem">Belum ada aktivitas penarikan.</div>';
      } else {
        const statusLabels = { PROCESSING:"Memproses", PENDING:"Menunggu", COMPLETED:"Selesai", REJECTING:"Memproses refund", REJECTED:"Ditolak" };
        const statusColors = { PROCESSING:"var(--amber)", PENDING:"var(--amber)", COMPLETED:"var(--g-text)", REJECTING:"var(--amber)", REJECTED:"var(--rose)" };
        histEl.innerHTML = withdrawals.map(w => {
          const st = statusLabels[w.status] || w.status;
          const sc = statusColors[w.status] || "var(--text3)";
          const num = String(w.account_number||""); const masked = num.length>4 ? "•".repeat(num.length-4)+num.slice(-4) : num;
          return '<div style="padding:11px 0;border-bottom:1px solid var(--line)">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px">' +
              '<strong style="font-family:var(--mono);font-size:.875rem;color:var(--text)">Rp '+Number(w.amount||0).toLocaleString("id-ID")+'</strong>' +
              '<span style="font-size:.625rem;font-weight:800;padding:3px 8px;border-radius:20px;background:rgba(0,0,0,.2);color:'+sc+'">'+st+'</span>' +
            '</div>' +
            '<div style="font-size:.6875rem;color:var(--text3);margin-top:3px">'+(w.bank||"-")+" · "+masked+'</div>' +
          '</div>';
        }).join("");
      }
    }
  } catch (err) {
    if (balEl) balEl.textContent = "Gagal memuat";
  }
}

let _wdSavedAccounts = [];
let _wdSelectedAccountId = null;
let _wdSelectedBank = "";
let _wdAddBankSelected = "";

async function idxLoadSavedAccounts() {
  const container = document.getElementById("wd-saved-accounts-list");
  if (!container || !currentUser) return;
  try {
    const res = await apiFetch("/api/user/bank-accounts");
    const data = await safeJson(res);
    _wdSavedAccounts = data.accounts || [];
    idxRenderSavedAccounts();
  } catch {
    if (container) container.innerHTML = '<div style="font-size:.75rem;color:var(--text3)">Gagal memuat rekening.</div>';
  }
}

function idxRenderSavedAccounts() {
  const container = document.getElementById("wd-saved-accounts-list");
  if (!container) return;
  if (!_wdSavedAccounts.length) {
    container.innerHTML = '<div style="font-size:.75rem;color:var(--text3);padding:4px 0 8px">Belum ada rekening. Tambahkan rekening dulu.</div>';
  } else {
    container.innerHTML = _wdSavedAccounts.map(a => {
      const isSelected = a.id === _wdSelectedAccountId;
      return '<div style="display:flex;align-items:center;gap:9px;padding:10px 12px;border:1px solid '+(isSelected?"var(--g-bdr)":"var(--line)")+';border-radius:9px;background:'+(isSelected?"var(--g-dim)":"var(--s2)")+';cursor:pointer;margin-bottom:6px" data-wd-account-id="'+a.id+'">' +
        '<div style="min-width:0;flex:1;pointer-events:none">' +
          '<div style="font-size:.8125rem;font-weight:600;color:var(--text)">'+a.bank+' · '+a.account_number+'</div>' +
          '<div style="font-size:.625rem;color:var(--text3);margin-top:2px">a/n '+a.account_name+'</div>' +
        '</div>' +
        (isSelected ? '<i class="fa-solid fa-circle-check" style="color:var(--g-text);font-size:15px;flex-shrink:0;pointer-events:none"></i>' : '<i class="fa-regular fa-circle" style="color:var(--text3);font-size:15px;flex-shrink:0;pointer-events:none"></i>') +
      '</div>';
    }).join("");
    container.onclick = function(e) {
      const card = e.target.closest("[data-wd-account-id]");
      if (!card) return;
      const acc = _wdSavedAccounts.find(a => a.id === card.dataset.wdAccountId);
      if (!acc) return;
      _wdSelectedAccountId = acc.id;
      _wdSelectedBank = { dana:"DANA", gopay:"GoPay", seabank:"SeaBank" }[Object.entries({dana:"DANA",gopay:"GoPay",seabank:"SeaBank"}).find(([,v])=>v===acc.bank)?.[0]] || acc.bank;
      document.getElementById("wd-withdrawal-account").value = acc.account_number;
      document.getElementById("wd-withdrawal-account-name").value = acc.account_name;
      idxRenderSavedAccounts();
    };
  }
  const addBtn = document.getElementById("wd-add-account-btn");
  if (addBtn) {
    const usedBanks = new Set(_wdSavedAccounts.map(a => a.bank));
    addBtn.style.display = (_wdSavedAccounts.length >= 3 || ["DANA","GoPay","SeaBank"].every(b => usedBanks.has(b))) ? "none" : "";
  }
}

// Form submit withdrawal inline
document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("wd-withdrawal-form");
  if (!form) return;
  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (!currentUser) return;
    const amount = Number(document.getElementById("wd-withdrawal-amount").value);
    const accountNumber = document.getElementById("wd-withdrawal-account").value.trim();
    const accountName = document.getElementById("wd-withdrawal-account-name").value.trim();
    const msgEl = document.getElementById("wd-withdrawal-message");
    const btn = document.getElementById("wd-withdrawal-submit");
    const showMsg = (msg, isErr) => {
      msgEl.textContent = msg; msgEl.className = "msg " + (isErr ? "error" : "ok"); msgEl.style.display = "block";
    };
    if (!_wdSelectedAccountId) return showMsg("Pilih rekening tujuan terlebih dahulu.", true);
    if (!amount || amount < 1000) return showMsg("Minimal penarikan Rp 1.000.", true);
    btn.disabled = true; btn.textContent = "Mengirim...";
    try {
      const token = await currentUser.getIdToken();
      const res = await fetch("/api/withdrawals", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({ amount, bank: _wdSelectedBank, account_number: accountNumber, account_name: accountName }),
      });
      const data = await res.json();
      if (!res.ok) return showMsg(data.message || "Gagal.", true);
      showMsg(data.message || "Permintaan berhasil dikirim.");
      form.reset(); _wdSelectedAccountId = null; _wdSelectedBank = "";
      idxRenderSavedAccounts();
      idxLoadWithdrawalPanel();
    } catch (err) {
      showMsg(err.message || "Koneksi bermasalah.", true);
    } finally {
      btn.disabled = false; btn.textContent = "Kirim Permintaan";
    }
  });
});

// ── Inline Referral Panel ────────────────────────────────────────────────────
let _refPanelLoaded = false;

async function idxLoadReferralPanel() {
  if (!currentUser) return;
  const loadingEl = document.getElementById("ref-loading");
  const lockedEl = document.getElementById("ref-locked");
  const pageEl = document.getElementById("ref-page");
  if (loadingEl) loadingEl.hidden = false;
  if (lockedEl) lockedEl.hidden = true;
  if (pageEl) pageEl.hidden = true;
  try {
    const token = await currentUser.getIdToken();
    const res = await fetch("/api/user/referrals", { headers: { Authorization: "Bearer " + token } });
    const data = await res.json();
    if (!res.ok) {
      if (loadingEl) loadingEl.hidden = true;
      if (lockedEl) { lockedEl.hidden = false; const p = lockedEl.querySelector("p"); if (p) p.textContent = data.message || "Belum tersedia."; }
      return;
    }
    if (loadingEl) loadingEl.hidden = true;
    if (pageEl) pageEl.hidden = false;
    // Kode referral
    const codeEl = document.getElementById("ref-code-display");
    const linkEl = document.getElementById("ref-invite-link");
    if (codeEl) codeEl.textContent = data.referral_code || "-";
    const inviteLink = window.location.origin + "/daftar?ref=" + encodeURIComponent(data.referral_code || "");
    if (linkEl) linkEl.textContent = inviteLink;
    const copyLinkBtn = document.getElementById("ref-copy-link-btn");
    if (copyLinkBtn) { copyLinkBtn.disabled = false; copyLinkBtn.onclick = () => navigator.clipboard.writeText(inviteLink); }
    // Stats
    const countEl = document.getElementById("ref-invited-count");
    const earnEl = document.getElementById("ref-total-earned");
    if (countEl) countEl.textContent = data.invited_count || 0;
    if (earnEl) earnEl.textContent = "Rp " + Number(data.total_earned||0).toLocaleString("id-ID");
    // History
    const histEl = document.getElementById("ref-commission-history");
    if (histEl) {
      const history = data.history || [];
      histEl.innerHTML = history.length ? history.map(e =>
        '<div style="padding:10px 0;border-bottom:1px solid var(--line)">' +
          '<div style="font-size:.8125rem;font-weight:700;color:var(--text)">'+(e.referred_username||"Teman")+'</div>' +
          '<div style="font-size:.6875rem;color:var(--text3)">Deposit Rp '+Number(e.deposit_amount||0).toLocaleString("id-ID")+'</div>' +
          '<div style="font-size:.8125rem;font-weight:700;color:var(--g-text);margin-top:3px">+Rp '+Number(e.commission||0).toLocaleString("id-ID")+'</div>' +
        '</div>'
      ).join("") : '<div style="text-align:center;padding:14px;color:var(--text3);font-size:.8125rem">Belum ada komisi.</div>';
    }
    // Referral list
    const listEl = document.getElementById("ref-referral-list");
    if (listEl) {
      const referrals = data.referrals || [];
      listEl.innerHTML = referrals.length ? referrals.map(r =>
        '<div style="padding:9px 0;border-bottom:1px solid var(--line)">' +
          '<div style="font-size:.8125rem;font-weight:700;color:var(--text)">'+(r.username||"Teman")+'</div>' +
        '</div>'
      ).join("") : '<div style="text-align:center;padding:14px;color:var(--text3);font-size:.8125rem">Belum ada teman.</div>';
    }
    _refPanelLoaded = true;
  } catch (err) {
    if (loadingEl) loadingEl.hidden = true;
    if (lockedEl) { lockedEl.hidden = false; const p = lockedEl.querySelector("p"); if (p) p.textContent = "Gagal memuat data referral."; }
  }
}
