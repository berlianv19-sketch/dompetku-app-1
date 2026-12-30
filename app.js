import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithCredential,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore,
  collection,
  addDoc,
  deleteDoc,
  updateDoc,
  arrayUnion,
  doc,
  query,
  where,
  onSnapshot,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyBY75xvCAhDSnAPBw20uFfr1s6l86yxhk0",
  authDomain: "dompetku-4aca9.firebaseapp.com",
  projectId: "dompetku-4aca9",
  storageBucket: "dompetku-4aca9.firebasestorage.app",
  messagingSenderId: "136117746341",
  appId: "1:136117746341:web:b26a679d92426d6c306b4c",
  measurementId: "G-43L0KC1K1D"
};

const WEB_CLIENT_ID = "136117746341-2s2jfou43vnfcjb7b1k42nrhv6qk11c7.apps.googleusercontent.com";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// Inisialisasi Capacitor Native Plugins
const isNativeApp = Boolean(
  window.Capacitor &&
  window.Capacitor.isNativePlatform &&
  window.Capacitor.isNativePlatform()
);
const NativeGoogleAuth = isNativeApp && window.Capacitor.Plugins
  ? window.Capacitor.Plugins.GoogleAuth
  : null;
const BankNotifPlugin = isNativeApp && window.Capacitor.Plugins
  ? window.Capacitor.Plugins.BankNotif
  : null;

if (NativeGoogleAuth) {
  NativeGoogleAuth.initialize({
    clientId: WEB_CLIENT_ID,
    scopes: ["profile", "email"],
    grantOfflineAccess: true
  });
}

// ==================== DARK MODE & PIN SECURITY ====================
const themeToggleBtn = document.getElementById("theme-toggle-btn");
if (localStorage.getItem("dompetku_dark") === "true") {
  document.body.classList.add("dark-mode");
  if (themeToggleBtn) themeToggleBtn.textContent = "☀️";
}

if (themeToggleBtn) {
  themeToggleBtn.addEventListener("click", () => {
    const isDark = document.body.classList.toggle("dark-mode");
    localStorage.setItem("dompetku_dark", isDark);
    themeToggleBtn.textContent = isDark ? "☀️" : "🌙";
    renderExpenseChart();
  });
}

const pinLockScreen = document.getElementById("pin-lock-screen");
const pinUnlockInput = document.getElementById("pin-unlock-input");
const pinUnlockError = document.getElementById("pin-unlock-error");
const pinUnlockBtn = document.getElementById("pin-unlock-btn");
const pinModal = document.getElementById("pin-modal");

if (localStorage.getItem("dompetku_pin") && pinLockScreen) {
  pinLockScreen.classList.remove("hidden");
}

pinUnlockBtn?.addEventListener("click", () => {
  const savedPin = localStorage.getItem("dompetku_pin");
  if (pinUnlockInput.value === savedPin) {
    pinLockScreen.classList.add("hidden");
    pinUnlockInput.value = "";
    pinUnlockError.textContent = "";
  } else {
    pinUnlockError.textContent = "PIN salah. Silakan coba lagi.";
  }
});

document.getElementById("pin-settings-btn")?.addEventListener("click", () => pinModal.classList.remove("hidden"));
document.getElementById("close-pin-modal")?.addEventListener("click", () => pinModal.classList.add("hidden"));
document.getElementById("pin-setup-form")?.addEventListener("submit", (e) => {
  e.preventDefault();
  const val = document.getElementById("new-pin-input").value.trim();
  if (/^\d{4}$/.test(val)) {
    localStorage.setItem("dompetku_pin", val);
    alert("PIN 4-digit berhasil diaktifkan!");
    pinModal.classList.add("hidden");
    e.target.reset();
  }
});
document.getElementById("disable-pin-btn")?.addEventListener("click", () => {
  localStorage.removeItem("dompetku_pin");
  alert("Kunci PIN dinonaktifkan.");
  pinModal.classList.add("hidden");
});

// ==================== STATE & DOM ELEMENTS ====================
const authContainer = document.getElementById("auth-container");
const appContainer = document.getElementById("app-container");
const authForm = document.getElementById("auth-form");
const authTitle = document.getElementById("auth-title");
const authSubmitBtn = document.getElementById("auth-submit-btn");
const toggleAuthLink = document.getElementById("toggle-auth-mode");
const toggleText = document.getElementById("toggle-text");
const authError = document.getElementById("auth-error");
const googleLoginBtn = document.getElementById("google-login-btn");

const userEmailDisplay = document.getElementById("user-email-display");
const logoutBtn = document.getElementById("logout-btn");
const bankNotifBtn = document.getElementById("bank-notif-btn");

const reportMonthPicker = document.getElementById("report-month-picker");
const showAllMonthsBtn = document.getElementById("show-all-months-btn");

const totalBalanceEl = document.getElementById("total-balance");
const totalIncomeEl = document.getElementById("total-income");
const totalExpenseEl = document.getElementById("total-expense");
const incomePeriodLabel = document.getElementById("income-period-label");
const expensePeriodLabel = document.getElementById("expense-period-label");
const walletsStripEl = document.getElementById("wallets-strip");

const txForm = document.getElementById("transaction-form");
const txList = document.getElementById("transaction-list");
const searchTxInput = document.getElementById("search-tx");
const filterType = document.getElementById("filter-type");
const filterCategory = document.getElementById("filter-category");

const recurringForm = document.getElementById("recurring-form");
const recCategory = document.getElementById("rec-category");
const recTenorGroup = document.getElementById("rec-tenor-group");
const recTenorInput = document.getElementById("rec-tenor");
const recStartMonthInput = document.getElementById("rec-start-month");
const recurringListEl = document.getElementById("recurring-list");

let isRegisterMode = false;
let currentUser = null;
let unsubscribers = [];
let allTransactions = [];
let allWallets = [];
let allBudgets = [];
let allGoals = [];
let allRecurringRules = [];
let isSyncingRecurring = false;
let isSyncingBankNotif = false;
let isCreatingDefaultWallets = false;
let expenseChartInstance = null;

const today = new Date();
const defaultMonthStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
let selectedPeriodMonth = defaultMonthStr;

if (reportMonthPicker) reportMonthPicker.value = defaultMonthStr;
if (document.getElementById("date")) document.getElementById("date").valueAsDate = today;
if (document.getElementById("transfer-date")) document.getElementById("transfer-date").valueAsDate = today;
if (recStartMonthInput) recStartMonthInput.value = defaultMonthStr;

// ==================== BANK NOTIFICATION LISTENER SYNC ====================
async function cekDanSinkronNotifikasiBank(showToast = false) {
  if (!BankNotifPlugin) {
    if (bankNotifBtn) bankNotifBtn.textContent = "🔔 Auto-Notif (Khusus APK)";
    if (showToast) alert("Fitur pembaca notifikasi bank hanya aktif saat dijalankan di aplikasi Android (APK).");
    return;
  }

  try {
    const perm = await BankNotifPlugin.isPermissionGranted();
    if (!perm.granted) {
      if (bankNotifBtn) {
        bankNotifBtn.textContent = "🔔 Aktifkan Notif Bank";
        bankNotifBtn.classList.remove("active");
      }
      if (showToast) {
        const setuju = confirm(
          "Izinkan DompetKu membaca notifikasi dari myBCA, BRImo, Allo Bank, DANA, dan GoPay agar transaksi tercatat otomatis?"
        );
        if (setuju) await BankNotifPlugin.openPermissionSettings();
      }
      return;
    }

    if (bankNotifBtn) {
      bankNotifBtn.textContent = "🔔 Auto-Notif: Aktif";
      bankNotifBtn.classList.add("active");
    }

    if (!currentUser || isSyncingBankNotif) return;
    isSyncingBankNotif = true;

    const res = await BankNotifPlugin.consumePending();
    const items = JSON.parse(res.items || "[]");
    let addedCount = 0;

    for (const item of items) {
      const bankName = item.bank || "Bank";
      const isEwallet = ["DANA", "GoPay"].includes(bankName);

      // Cari dompet yang namanya mengandung nama bank, atau fallback ke Rekening Bank / E-Wallet
      let matchedWallet = allWallets.find((w) =>
        w.name.toLowerCase().includes(bankName.toLowerCase())
      );
      if (!matchedWallet) {
        matchedWallet = allWallets.find((w) =>
          isEwallet ? w.name.toLowerCase().includes("wallet") : w.name.toLowerCase().includes("bank")
        );
      }
      const targetWalletId = matchedWallet ? matchedWallet.id : (allWallets[0]?.id || "");

      const dt = new Date(item.timestamp || Date.now());
      const dateStr = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
      const cleanBody = (item.body || item.title || "").slice(0, 60);
      const desc = `[${bankName}] ${cleanBody || (item.type === "income" ? "Dana Masuk" : "Transaksi Keluar")}`;

      await addDoc(collection(db, "transactions"), {
        uid: currentUser.uid,
        desc,
        amount: Number(item.amount),
        type: item.type,
        category: item.type === "income" ? "Gaji & Bonus" : "Belanja",
        walletId: targetWalletId,
        date: dateStr,
        autoFromNotif: true,
        createdAt: serverTimestamp()
      });
      addedCount++;
    }

    if (showToast) {
      alert(
        addedCount > 0
          ? `${addedCount} transaksi baru dari notifikasi bank berhasil dicatat otomatis!`
          : "Auto-Notif Bank aktif. Belum ada notifikasi mutasi baru."
      );
    }
  } catch (err) {
    console.error("Error sinkronisasi notifikasi bank:", err);
  } finally {
    isSyncingBankNotif = false;
  }
}

bankNotifBtn?.addEventListener("click", () => cekDanSinkronNotifikasiBank(true));
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && currentUser) {
    cekDanSinkronNotifikasiBank(false);
  }
});

// ==================== TAB & PERIOD NAVIGATION ====================
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.add("hidden"));
    btn.classList.add("active");
    document.getElementById(btn.getAttribute("data-tab"))?.classList.remove("hidden");
  });
});

reportMonthPicker?.addEventListener("change", () => {
  selectedPeriodMonth = reportMonthPicker.value;
  showAllMonthsBtn?.classList.remove("active");
  renderAll();
});

showAllMonthsBtn?.addEventListener("click", () => {
  if (selectedPeriodMonth === "") {
    selectedPeriodMonth = defaultMonthStr;
    reportMonthPicker.value = defaultMonthStr;
    showAllMonthsBtn.classList.remove("active");
  } else {
    selectedPeriodMonth = "";
    reportMonthPicker.value = "";
    showAllMonthsBtn.classList.add("active");
  }
  renderAll();
});

// ==================== AUTH HANDLERS ====================
toggleAuthLink?.addEventListener("click", (e) => {
  e.preventDefault();
  isRegisterMode = !isRegisterMode;
  authError.textContent = "";
  authTitle.textContent = isRegisterMode ? "Daftar Akun Baru" : "Masuk ke DompetKu";
  authSubmitBtn.textContent = isRegisterMode ? "Daftar" : "Masuk";
  toggleText.textContent = isRegisterMode ? "Sudah punya akun?" : "Belum punya akun?";
  toggleAuthLink.textContent = isRegisterMode ? "Masuk di sini" : "Daftar sekarang";
});

authForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  authError.textContent = "";
  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;
  try {
    if (isRegisterMode) {
      await createUserWithEmailAndPassword(auth, email, password);
    } else {
      await signInWithEmailAndPassword(auth, email, password);
    }
    authForm.reset();
  } catch (err) {
    authError.textContent = terjemahkanErrorFirebase(err.code);
  }
});

const googleProvider = new GoogleAuthProvider();
googleLoginBtn?.addEventListener("click", async () => {
  authError.textContent = "";
  try {
    if (NativeGoogleAuth) {
      const googleUser = await NativeGoogleAuth.signIn();
      const credential = GoogleAuthProvider.credential(googleUser.authentication.idToken);
      await signInWithCredential(auth, credential);
    } else {
      await signInWithPopup(auth, googleProvider);
    }
  } catch (err) {
    authError.textContent = err.code
      ? terjemahkanErrorFirebase(err.code)
      : "Login Google gagal: " + (err.message || JSON.stringify(err));
  }
});

logoutBtn?.addEventListener("click", async () => {
  if (NativeGoogleAuth) {
    try { await NativeGoogleAuth.signOut(); } catch (_) {}
  }
  await signOut(auth);
});

onAuthStateChanged(auth, (user) => {
  unsubscribers.forEach((unsub) => unsub());
  unsubscribers = [];

  if (user) {
    currentUser = user;
    userEmailDisplay.textContent = user.email;
    authContainer.classList.add("hidden");
    appContainer.classList.remove("hidden");
    initUserListeners(user.uid);
    cekDanSinkronNotifikasiBank(false);
  } else {
    currentUser = null;
    appContainer.classList.add("hidden");
    authContainer.classList.remove("hidden");
  }
});

// ==================== REALTIME FIRESTORE LISTENERS ====================
function initUserListeners(uid) {
  const qWallets = query(collection(db, "wallets"), where("uid", "==", uid));
  unsubscribers.push(onSnapshot(qWallets, async (snap) => {
    allWallets = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    if (allWallets.length === 0 && !isCreatingDefaultWallets) {
      isCreatingDefaultWallets = true;
      const defaults = [
        { name: "Tunai", initialBalance: 0 },
        { name: "Rekening Bank", initialBalance: 0 },
        { name: "E-Wallet", initialBalance: 0 }
      ];
      for (const w of defaults) {
        await addDoc(collection(db, "wallets"), {
          uid,
          name: w.name,
          initialBalance: w.initialBalance,
          createdAt: serverTimestamp()
        });
      }
      isCreatingDefaultWallets = false;
      return;
    }
    populateWalletSelects();
    renderAll();
    cekDanSinkronNotifikasiBank(false);
  }));

  const qTx = query(collection(db, "transactions"), where("uid", "==", uid));
  unsubscribers.push(onSnapshot(qTx, (snap) => {
    allTransactions = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    allTransactions.sort((a, b) => new Date(b.date) - new Date(a.date));
    renderAll();
  }));

  const qBudgets = query(collection(db, "budgets"), where("uid", "==", uid));
  unsubscribers.push(onSnapshot(qBudgets, (snap) => {
    allBudgets = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderBudgets();
  }));

  const qGoals = query(collection(db, "goals"), where("uid", "==", uid));
  unsubscribers.push(onSnapshot(qGoals, (snap) => {
    allGoals = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderGoals();
  }));

  const qRec = query(collection(db, "recurring_rules"), where("uid", "==", uid));
  unsubscribers.push(onSnapshot(qRec, async (snap) => {
    allRecurringRules = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderRecurringList();
    await prosesJadwalJatuhTempo(uid, allRecurringRules);
  }));
}

function populateWalletSelects() {
  const selectIds = ["wallet-select", "edit-wallet", "transfer-from", "transfer-to", "rec-wallet"];
  selectIds.forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    const prevVal = el.value;
    el.innerHTML = allWallets
      .map((w) => `<option value="${w.id}">${escapeHTML(w.name)}</option>`)
      .join("");
    if (prevVal && allWallets.some((w) => w.id === prevVal)) {
      el.value = prevVal;
    } else if (id === "transfer-to" && allWallets.length > 1) {
      el.value = allWallets[1].id;
    }
  });
}

function getWalletName(walletId) {
  if (!walletId && allWallets.length > 0) return allWallets[0].name;
  const found = allWallets.find((w) => w.id === walletId);
  return found ? found.name : "Tunai";
}

function hitungSaldoPerDompet() {
  const balances = {};
  const defaultWalletId = allWallets[0]?.id || "default";

  allWallets.forEach((w) => {
    balances[w.id] = Number(w.initialBalance || 0);
  });

  allTransactions.forEach((tx) => {
    const amt = Number(tx.amount || 0);
    if (tx.type === "transfer") {
      if (tx.fromWalletId && balances[tx.fromWalletId] !== undefined) balances[tx.fromWalletId] -= amt;
      if (tx.toWalletId && balances[tx.toWalletId] !== undefined) balances[tx.toWalletId] += amt;
    } else {
      const targetWallet = (tx.walletId && balances[tx.walletId] !== undefined) ? tx.walletId : defaultWalletId;
      if (balances[targetWallet] !== undefined) {
        balances[targetWallet] += tx.type === "income" ? amt : -amt;
      }
    }
  });

  return balances;
}

// ==================== CRUD TRANSACTIONS & EDIT ====================
txForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser) return;

  try {
    await addDoc(collection(db, "transactions"), {
      uid: currentUser.uid,
      desc: document.getElementById("desc").value.trim(),
      amount: Number(document.getElementById("amount").value),
      type: document.getElementById("type").value,
      category: document.getElementById("category").value,
      walletId: document.getElementById("wallet-select").value || allWallets[0]?.id || "",
      date: document.getElementById("date").value,
      createdAt: serverTimestamp()
    });
    txForm.reset();
    document.getElementById("date").valueAsDate = new Date();
  } catch (err) {
    alert("Gagal menyimpan transaksi: " + err.message);
  }
});

const editModal = document.getElementById("edit-modal");
document.getElementById("close-edit-modal")?.addEventListener("click", () => editModal.classList.add("hidden"));

function bukaModalEdit(tx) {
  document.getElementById("edit-tx-id").value = tx.id;
  document.getElementById("edit-desc").value = tx.desc;
  document.getElementById("edit-amount").value = tx.amount;
  document.getElementById("edit-type").value = tx.type === "income" ? "income" : "expense";
  document.getElementById("edit-category").value = tx.category || "Lainnya";
  document.getElementById("edit-wallet").value = tx.walletId || allWallets[0]?.id || "";
  document.getElementById("edit-date").value = tx.date;
  editModal.classList.remove("hidden");
}

document.getElementById("edit-tx-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = document.getElementById("edit-tx-id").value;
  try {
    await updateDoc(doc(db, "transactions", id), {
      desc: document.getElementById("edit-desc").value.trim(),
      amount: Number(document.getElementById("edit-amount").value),
      type: document.getElementById("edit-type").value,
      category: document.getElementById("edit-category").value,
      walletId: document.getElementById("edit-wallet").value,
      date: document.getElementById("edit-date").value
    });
    editModal.classList.add("hidden");
  } catch (err) {
    alert("Gagal memperbarui transaksi: " + err.message);
  }
});

// ==================== WALLETS & TRANSFER ====================
document.getElementById("wallet-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser) return;
  try {
    await addDoc(collection(db, "wallets"), {
      uid: currentUser.uid,
      name: document.getElementById("wallet-name").value.trim(),
      initialBalance: Number(document.getElementById("wallet-initial").value || 0),
      createdAt: serverTimestamp()
    });
    e.target.reset();
  } catch (err) {
    alert("Gagal menambah dompet: " + err.message);
  }
});

document.getElementById("transfer-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser) return;

  const fromId = document.getElementById("transfer-from").value;
  const toId = document.getElementById("transfer-to").value;
  if (fromId === toId) {
    alert("Dompet asal dan tujuan tidak boleh sama.");
    return;
  }

  const fromName = getWalletName(fromId);
  const toName = getWalletName(toId);
  const amount = Number(document.getElementById("transfer-amount").value);
  const date = document.getElementById("transfer-date").value;

  try {
    await addDoc(collection(db, "transactions"), {
      uid: currentUser.uid,
      desc: `Transfer: ${fromName} → ${toName}`,
      amount,
      type: "transfer",
      category: "Transfer",
      fromWalletId: fromId,
      toWalletId: toId,
      date,
      createdAt: serverTimestamp()
    });
    e.target.reset();
    document.getElementById("transfer-date").valueAsDate = new Date();
    alert("Transfer antar-dompet berhasil dicatat!");
  } catch (err) {
    alert("Gagal memproses transfer: " + err.message);
  }
});

// ==================== BUDGETS & GOALS ====================
document.getElementById("budget-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser) return;

  const category = document.getElementById("budget-category").value;
  const limit = Number(document.getElementById("budget-limit").value);
  const existing = allBudgets.find((b) => b.category === category);

  try {
    if (existing) {
      await updateDoc(doc(db, "budgets", existing.id), { limit });
    } else {
      await addDoc(collection(db, "budgets"), {
        uid: currentUser.uid,
        category,
        limit,
        createdAt: serverTimestamp()
      });
    }
    e.target.reset();
  } catch (err) {
    alert("Gagal menyimpan anggaran: " + err.message);
  }
});

document.getElementById("goal-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser) return;

  try {
    await addDoc(collection(db, "goals"), {
      uid: currentUser.uid,
      name: document.getElementById("goal-name").value.trim(),
      targetAmount: Number(document.getElementById("goal-target").value),
      savedAmount: Number(document.getElementById("goal-saved").value || 0),
      createdAt: serverTimestamp()
    });
    e.target.reset();
  } catch (err) {
    alert("Gagal membuat target tabungan: " + err.message);
  }
});

// ==================== RECURRING & INSTALLMENTS ====================
recCategory?.addEventListener("change", () => {
  const isInstallment = recCategory.value === "installment";
  recTenorGroup.classList.toggle("hidden", !isInstallment);
  recTenorInput.required = isInstallment;
  if (!isInstallment) recTenorInput.value = "";
});

recurringForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser) return;

  const category = recCategory.value;
  const desc = document.getElementById("rec-desc").value.trim();
  const amount = Number(document.getElementById("rec-amount").value);
  const dayOfMonth = Number(document.getElementById("rec-day").value);
  const walletId = document.getElementById("rec-wallet").value || allWallets[0]?.id || "";
  const startMonth = recStartMonthInput.value;
  const totalMonths = category === "installment" ? Number(recTenorInput.value) : null;
  const type = category === "monthly_income" ? "income" : "expense";
  const txCategory = category === "monthly_income"
    ? "Gaji & Bonus"
    : (category === "installment" ? "Cicilan & Kredit" : "Tagihan & Utilitas");

  try {
    await addDoc(collection(db, "recurring_rules"), {
      uid: currentUser.uid,
      category,
      txCategory,
      type,
      desc,
      amount,
      dayOfMonth,
      walletId,
      startMonth,
      totalMonths,
      generatedMonths: [],
      createdAt: serverTimestamp()
    });
    recurringForm.reset();
    recTenorGroup.classList.add("hidden");
    recTenorInput.required = false;
    recStartMonthInput.value = defaultMonthStr;
  } catch (err) {
    alert("Gagal menyimpan jadwal otomatis: " + err.message);
  }
});

async function prosesJadwalJatuhTempo(uid, rules) {
  if (isSyncingRecurring) return;
  isSyncingRecurring = true;

  try {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;
    const currentDay = now.getDate();

    for (const rule of rules) {
      if (!rule.startMonth) continue;
      const generated = Array.isArray(rule.generatedMonths) ? [...rule.generatedMonths] : [];
      if (rule.category === "installment" && rule.totalMonths && generated.length >= rule.totalMonths) {
        continue;
      }

      const [startY, startM] = rule.startMonth.split("-").map(Number);
      let y = startY;
      let m = startM;

      while (y < currentYear || (y === currentYear && m <= currentMonth)) {
        if (rule.category === "installment" && rule.totalMonths && generated.length >= rule.totalMonths) {
          break;
        }

        const isCurrentMonth = (y === currentYear && m === currentMonth);
        const maxDaysInMonth = new Date(y, m, 0).getDate();
        const effectiveDay = Math.min(rule.dayOfMonth || 1, maxDaysInMonth);

        if (isCurrentMonth && currentDay < effectiveDay) break;

        const ymKey = `${y}-${String(m).padStart(2, "0")}`;
        if (!generated.includes(ymKey)) {
          const installmentNumber = generated.length + 1;
          const txDate = `${ymKey}-${String(effectiveDay).padStart(2, "0")}`;
          const txDesc = rule.category === "installment"
            ? `${rule.desc} (${installmentNumber}/${rule.totalMonths})`
            : `${rule.desc} (Rutin)`;

          await addDoc(collection(db, "transactions"), {
            uid,
            desc: txDesc,
            amount: rule.amount,
            type: rule.type,
            category: rule.txCategory || (rule.type === "income" ? "Gaji & Bonus" : "Tagihan & Utilitas"),
            walletId: rule.walletId || allWallets[0]?.id || "",
            date: txDate,
            recurringId: rule.id,
            createdAt: serverTimestamp()
          });

          await updateDoc(doc(db, "recurring_rules", rule.id), {
            generatedMonths: arrayUnion(ymKey)
          });

          generated.push(ymKey);
        }

        m++;
        if (m > 12) { m = 1; y++; }
      }
    }
  } catch (err) {
    console.error("Gagal memproses jadwal otomatis:", err);
  } finally {
    isSyncingRecurring = false;
  }
}

// ==================== RENDER ALL UI ====================
searchTxInput?.addEventListener("input", renderTransactionsList);
filterType?.addEventListener("change", renderTransactionsList);
filterCategory?.addEventListener("change", renderTransactionsList);

function getPeriodTransactions() {
  if (!selectedPeriodMonth) return allTransactions;
  return allTransactions.filter((tx) => tx.date && tx.date.startsWith(selectedPeriodMonth));
}

function renderAll() {
  const walletBalances = hitungSaldoPerDompet();
  const totalWealth = Object.values(walletBalances).reduce((acc, v) => acc + v, 0);
  totalBalanceEl.textContent = formatRupiah(totalWealth);

  walletsStripEl.innerHTML = allWallets.map((w) => `
    <div class="wallet-pill-card">
      <span>${escapeHTML(w.name)}</span>
      <strong>${formatRupiah(walletBalances[w.id] || 0)}</strong>
    </div>
  `).join("");

  const walletsManageList = document.getElementById("wallets-manage-list");
  if (walletsManageList) {
    walletsManageList.innerHTML = allWallets.map((w) => `
      <li class="rec-item">
        <div class="rec-info">
          <strong>${escapeHTML(w.name)}</strong>
          <span class="rec-meta">Saldo: ${formatRupiah(walletBalances[w.id] || 0)}</span>
        </div>
        ${allWallets.length > 1 ? `<button class="delete-btn wallet-del-btn" data-id="${w.id}">Hapus</button>` : ""}
      </li>
    `).join("");

    document.querySelectorAll(".wallet-del-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await deleteDoc(doc(db, "wallets", btn.getAttribute("data-id")));
      });
    });
  }

  const periodTxs = getPeriodTransactions();
  let income = 0;
  let expense = 0;

  periodTxs.forEach((tx) => {
    if (tx.type === "income") income += Number(tx.amount || 0);
    else if (tx.type === "expense") expense += Number(tx.amount || 0);
  });

  incomePeriodLabel.textContent = selectedPeriodMonth ? `Pemasukan (${selectedPeriodMonth})` : "Total Pemasukan";
  expensePeriodLabel.textContent = selectedPeriodMonth ? `Pengeluaran (${selectedPeriodMonth})` : "Total Pengeluaran";
  totalIncomeEl.textContent = formatRupiah(income);
  totalExpenseEl.textContent = formatRupiah(expense);

  renderTransactionsList();
  renderExpenseChart();
  renderBudgets();
}

function renderTransactionsList() {
  const periodTxs = getPeriodTransactions();
  const qSearch = (searchTxInput?.value || "").toLowerCase().trim();
  const selType = filterType?.value || "all";
  const selCat = filterCategory?.value || "all";

  const filtered = periodTxs.filter((tx) => {
    const matchSearch = !qSearch || (tx.desc || "").toLowerCase().includes(qSearch);
    const matchType = selType === "all" || tx.type === selType;
    const matchCat = selCat === "all" || (tx.category || "Lainnya") === selCat;
    return matchSearch && matchType && matchCat;
  });

  txList.innerHTML = "";
  if (filtered.length === 0) {
    txList.innerHTML = `<li class="empty-note">Tidak ada transaksi yang sesuai filter.</li>`;
    return;
  }

  filtered.forEach((tx) => {
    const li = document.createElement("li");
    li.className = "transaction-item";
    const sign = tx.type === "income" ? "+" : (tx.type === "expense" ? "-" : "⇄");
    const walletBadge = tx.type === "transfer"
      ? "Transfer"
      : `${tx.category || "Lainnya"} • ${getWalletName(tx.walletId)}`;

    li.innerHTML = `
      <div class="tx-info">
        <strong>${escapeHTML(tx.desc)}</strong>
        <div class="tx-tags">
          <span class="tx-tag">${escapeHTML(walletBadge)}</span>
          <small>${tx.date}</small>
        </div>
      </div>
      <div class="tx-actions">
        <span class="tx-amount ${tx.type}">${sign} ${formatRupiah(tx.amount)}</span>
        <div class="tx-btn-row">
          ${tx.type !== "transfer" ? `<button class="edit-btn" data-id="${tx.id}">Edit</button>` : ""}
          <button class="delete-btn tx-delete-btn" data-id="${tx.id}">Hapus</button>
        </div>
      </div>
    `;
    txList.appendChild(li);
  });

  document.querySelectorAll(".edit-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tx = allTransactions.find((item) => item.id === btn.getAttribute("data-id"));
      if (tx) bukaModalEdit(tx);
    });
  });

  document.querySelectorAll(".tx-delete-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await deleteDoc(doc(db, "transactions", btn.getAttribute("data-id")));
    });
  });
}

function renderExpenseChart() {
  const canvas = document.getElementById("expense-chart");
  const emptyMsg = document.getElementById("chart-empty-msg");
  if (!canvas || typeof Chart === "undefined") return;

  const periodExpenses = getPeriodTransactions().filter((tx) => tx.type === "expense");
  const byCategory = {};

  periodExpenses.forEach((tx) => {
    const cat = tx.category || "Lainnya";
    byCategory[cat] = (byCategory[cat] || 0) + Number(tx.amount || 0);
  });

  const labels = Object.keys(byCategory);
  const dataValues = Object.values(byCategory);

  if (expenseChartInstance) {
    expenseChartInstance.destroy();
    expenseChartInstance = null;
  }

  if (labels.length === 0) {
    canvas.classList.add("hidden");
    emptyMsg?.classList.remove("hidden");
    return;
  }

  canvas.classList.remove("hidden");
  emptyMsg?.classList.add("hidden");

  const isDark = document.body.classList.contains("dark-mode");
  expenseChartInstance = new Chart(canvas, {
    type: "doughnut",
    data: {
      labels,
      datasets: [{
        data: dataValues,
        backgroundColor: [
          "#2563eb", "#059669", "#e11d48", "#d97706",
          "#7c3aed", "#0891b2", "#db2777", "#4f46e5", "#64748b"
        ],
        borderWidth: 2,
        borderColor: isDark ? "#111827" : "#ffffff"
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: "bottom",
          labels: {
            color: isDark ? "#cbd5e1" : "#334155",
            font: { family: "'Plus Jakarta Sans', sans-serif", size: 11 }
          }
        }
      }
    }
  });
}

function renderBudgets() {
  const budgetListEl = document.getElementById("budget-list");
  if (!budgetListEl) return;

  if (allBudgets.length === 0) {
    budgetListEl.innerHTML = `<li class="empty-note">Belum ada batas anggaran yang diatur.</li>`;
    return;
  }

  const periodExpenses = getPeriodTransactions().filter((tx) => tx.type === "expense");

  budgetListEl.innerHTML = allBudgets.map((b) => {
    const spent = periodExpenses
      .filter((tx) => (tx.category || "Lainnya") === b.category)
      .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);

    const pct = Math.min(100, Math.round((spent / b.limit) * 100));
    const fillClass = spent >= b.limit ? "danger" : (pct >= 80 ? "warning" : "");

    return `
      <li class="progress-item">
        <div class="progress-top">
          <strong>${escapeHTML(b.category)}</strong>
          <span>${formatRupiah(spent)} / ${formatRupiah(b.limit)} (${pct}%)</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill ${fillClass}" style="width: ${pct}%"></div>
        </div>
        <div class="progress-actions">
          <small style="color:var(--muted)">Sisa: ${formatRupiah(Math.max(0, b.limit - spent))}</small>
          <button class="delete-btn budget-del-btn" data-id="${b.id}">Hapus</button>
        </div>
      </li>
    `;
  }).join("");

  document.querySelectorAll(".budget-del-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await deleteDoc(doc(db, "budgets", btn.getAttribute("data-id")));
    });
  });
}

function renderGoals() {
  const goalListEl = document.getElementById("goal-list");
  if (!goalListEl) return;

  if (allGoals.length === 0) {
    goalListEl.innerHTML = `<li class="empty-note">Belum ada target tabungan.</li>`;
    return;
  }

  goalListEl.innerHTML = allGoals.map((g) => {
    const saved = Number(g.savedAmount || 0);
    const target = Number(g.targetAmount || 1);
    const pct = Math.min(100, Math.round((saved / target) * 100));

    return `
      <li class="progress-item">
        <div class="progress-top">
          <strong>${escapeHTML(g.name)}</strong>
          <span>${formatRupiah(saved)} / ${formatRupiah(target)} (${pct}%)</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width: ${pct}%"></div>
        </div>
        <div class="goal-deposit-row">
          <input type="number" id="deposit-input-${g.id}" placeholder="Tambah tabungan (Rp)" min="1" inputmode="numeric" />
          <button type="button" class="btn-mini goal-add-btn" data-id="${g.id}" data-saved="${saved}">+ Setor</button>
          <button type="button" class="delete-btn goal-del-btn" data-id="${g.id}">Hapus</button>
        </div>
      </li>
    `;
  }).join("");

  document.querySelectorAll(".goal-add-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.getAttribute("data-id");
      const currentSaved = Number(btn.getAttribute("data-saved") || 0);
      const inputEl = document.getElementById(`deposit-input-${id}`);
      const addAmt = Number(inputEl?.value || 0);
      if (addAmt <= 0) return;
      await updateDoc(doc(db, "goals", id), {
        savedAmount: currentSaved + addAmt
      });
    });
  });

  document.querySelectorAll(".goal-del-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await deleteDoc(doc(db, "goals", btn.getAttribute("data-id")));
    });
  });
}

function renderRecurringList() {
  if (!recurringListEl) return;
  if (allRecurringRules.length === 0) {
    recurringListEl.innerHTML = `<li class="empty-note">Belum ada jadwal bulanan atau cicilan.</li>`;
    return;
  }

  const labelMap = {
    monthly_income: "Pemasukan Bulanan",
    fixed_expense: "Pengeluaran Tetap",
    installment: "Cicilan"
  };

  recurringListEl.innerHTML = allRecurringRules.map((rule) => {
    const generatedCount = Array.isArray(rule.generatedMonths) ? rule.generatedMonths.length : 0;
    const isCompleted = rule.category === "installment" && rule.totalMonths && generatedCount >= rule.totalMonths;
    const badgeText = rule.category === "installment"
      ? (isCompleted ? `Lunas (${rule.totalMonths}/${rule.totalMonths})` : `Cicilan ${generatedCount}/${rule.totalMonths}x`)
      : labelMap[rule.category];
    const badgeClass = isCompleted ? "completed" : rule.category;

    return `
      <li class="rec-item">
        <div class="rec-info">
          <div class="rec-title-row">
            <strong>${escapeHTML(rule.desc)}</strong>
            <span class="rec-badge ${badgeClass}">${badgeText}</span>
          </div>
          <span class="rec-meta">${formatRupiah(rule.amount)} / bln • Tgl ${rule.dayOfMonth} • ${getWalletName(rule.walletId)}</span>
        </div>
        <button class="delete-btn rec-delete-btn" data-id="${rule.id}">Hapus</button>
      </li>
    `;
  }).join("");

  document.querySelectorAll(".rec-delete-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await deleteDoc(doc(db, "recurring_rules", btn.getAttribute("data-id")));
    });
  });
}

// ==================== EKSPOR LAPORAN CSV ====================
function eksporLaporanCSV() {
  const data = getPeriodTransactions();
  if (data.length === 0) {
    alert("Tidak ada data transaksi pada periode ini untuk diekspor.");
    return;
  }

  const headers = ["Tanggal", "Keterangan", "Jenis", "Kategori", "Dompet", "Nominal"];
  const rows = data.map((tx) => {
    const jenis = tx.type === "income" ? "Pemasukan" : (tx.type === "expense" ? "Pengeluaran" : "Transfer");
    const dompet = tx.type === "transfer"
      ? `${getWalletName(tx.fromWalletId)} -> ${getWalletName(tx.toWalletId)}`
      : getWalletName(tx.walletId);
    return [
      tx.date,
      `"${(tx.desc || "").replace(/"/g, '""')}"`,
      jenis,
      `"${tx.category || "Lainnya"}"`,
      `"${dompet}"`,
      tx.amount
    ].join(",");
  });

  const csvContent = "\uFEFF" + [headers.join(","), ...rows].join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `Laporan-DompetKu-${selectedPeriodMonth || "Semua"}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

document.getElementById("export-csv-btn")?.addEventListener("click", eksporLaporanCSV);
document.getElementById("export-csv-inline")?.addEventListener("click", eksporLaporanCSV);

// ==================== HELPERS ====================
function formatRupiah(angka) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0
  }).format(angka || 0);
}

function escapeHTML(str) {
  return String(str || "").replace(/[&<>'"]/g, (tag) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "'": "&#39;",
    '"': "&quot;"
  }[tag]));
}

function terjemahkanErrorFirebase(code) {
  const map = {
    "auth/invalid-credential": "Email atau kata sandi salah.",
    "auth/email-already-in-use": "Email ini sudah terdaftar.",
    "auth/weak-password": "Kata sandi minimal 6 karakter.",
    "auth/invalid-email": "Format email tidak valid.",
    "auth/unauthorized-domain": "Domain ini belum didaftarkan di Authorized Domains Firebase.",
    "auth/operation-not-allowed": "Metode login ini belum diaktifkan di Firebase Console.",
    "auth/popup-closed-by-user": "Jendela login Google ditutup sebelum selesai."
  };
  return map[code] || "Terjadi kesalahan (" + code + ")";
}
