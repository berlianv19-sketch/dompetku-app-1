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

// Inisialisasi GoogleAuth bawaan Capacitor saat dijalankan di APK
const isNativeApp = Boolean(
  window.Capacitor &&
  window.Capacitor.isNativePlatform &&
  window.Capacitor.isNativePlatform()
);
const NativeGoogleAuth = isNativeApp && window.Capacitor.Plugins
  ? window.Capacitor.Plugins.GoogleAuth
  : null;

if (NativeGoogleAuth) {
  NativeGoogleAuth.initialize({
    clientId: WEB_CLIENT_ID,
    scopes: ["profile", "email"],
    grantOfflineAccess: true
  });
}

// Elemen DOM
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
const txForm = document.getElementById("transaction-form");
const txList = document.getElementById("transaction-list");
const filterType = document.getElementById("filter-type");

const recurringForm = document.getElementById("recurring-form");
const recCategory = document.getElementById("rec-category");
const recTenorGroup = document.getElementById("rec-tenor-group");
const recTenorInput = document.getElementById("rec-tenor");
const recStartMonthInput = document.getElementById("rec-start-month");
const recurringListEl = document.getElementById("recurring-list");

const totalBalanceEl = document.getElementById("total-balance");
const totalIncomeEl = document.getElementById("total-income");
const totalExpenseEl = document.getElementById("total-expense");

let isRegisterMode = false;
let currentUser = null;
let unsubscribeTx = null;
let unsubscribeRecurring = null;
let allTransactions = [];
let allRecurringRules = [];
let isSyncingRecurring = false;

// Set tanggal & bulan default hari ini
const today = new Date();
const dateInput = document.getElementById("date");
if (dateInput) dateInput.valueAsDate = today;

const defaultMonthStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
if (recStartMonthInput) recStartMonthInput.value = defaultMonthStr;

// Tampilkan kolom Jumlah Cicilan hanya jika kategori "installment" dipilih
if (recCategory) {
  recCategory.addEventListener("change", () => {
    const isInstallment = recCategory.value === "installment";
    recTenorGroup.classList.toggle("hidden", !isInstallment);
    recTenorInput.required = isInstallment;
    if (!isInstallment) recTenorInput.value = "";
  });
}

// Toggle Login / Daftar
if (toggleAuthLink) {
  toggleAuthLink.addEventListener("click", (e) => {
    e.preventDefault();
    isRegisterMode = !isRegisterMode;
    authError.textContent = "";
    authTitle.textContent = isRegisterMode ? "Daftar Akun Baru" : "Masuk ke DompetKu";
    authSubmitBtn.textContent = isRegisterMode ? "Daftar" : "Masuk";
    toggleText.textContent = isRegisterMode ? "Sudah punya akun?" : "Belum punya akun?";
    toggleAuthLink.textContent = isRegisterMode ? "Masuk di sini" : "Daftar sekarang";
  });
}

// Submit Login / Daftar Email
if (authForm) {
  authForm.addEventListener("submit", async (e) => {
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
}

// Login / Daftar dengan Google
const googleProvider = new GoogleAuthProvider();
if (googleLoginBtn) {
  googleLoginBtn.addEventListener("click", async () => {
    authError.textContent = "";
    try {
      if (NativeGoogleAuth) {
        const googleUser = await NativeGoogleAuth.signIn();
        const idToken = googleUser.authentication.idToken;
        const credential = GoogleAuthProvider.credential(idToken);
        await signInWithCredential(auth, credential);
      } else {
        await signInWithPopup(auth, googleProvider);
      }
    } catch (err) {
      console.error(err);
      authError.textContent = err.code
        ? terjemahkanErrorFirebase(err.code)
        : "Login Google gagal: " + (err.message || JSON.stringify(err));
    }
  });
}

// Logout
if (logoutBtn) {
  logoutBtn.addEventListener("click", async () => {
    if (NativeGoogleAuth) {
      try { await NativeGoogleAuth.signOut(); } catch (_) {}
    }
    await signOut(auth);
  });
}

// Pantau Status Login Pengguna
onAuthStateChanged(auth, (user) => {
  if (user) {
    currentUser = user;
    userEmailDisplay.textContent = user.email;
    authContainer.classList.add("hidden");
    appContainer.classList.remove("hidden");
    muatTransaksiRealtime(user.uid);
    muatJadwalRutinRealtime(user.uid);
  } else {
    currentUser = null;
    if (unsubscribeTx) unsubscribeTx();
    if (unsubscribeRecurring) unsubscribeRecurring();
    appContainer.classList.add("hidden");
    authContainer.classList.remove("hidden");
  }
});

// Tambah Transaksi Harian
if (txForm) {
  txForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!currentUser) return;

    const desc = document.getElementById("desc").value.trim();
    const amount = Number(document.getElementById("amount").value);
    const type = document.getElementById("type").value;
    const date = document.getElementById("date").value;

    try {
      await addDoc(collection(db, "transactions"), {
        uid: currentUser.uid,
        desc,
        amount,
        type,
        date,
        createdAt: serverTimestamp()
      });
      txForm.reset();
      if (dateInput) dateInput.valueAsDate = new Date();
    } catch (err) {
      alert("Gagal menyimpan transaksi: " + err.message);
    }
  });
}

// Tambah Jadwal Bulanan / Pengeluaran Tetap / Cicilan
if (recurringForm) {
  recurringForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!currentUser) return;

    const category = recCategory.value;
    const desc = document.getElementById("rec-desc").value.trim();
    const amount = Number(document.getElementById("rec-amount").value);
    const dayOfMonth = Number(document.getElementById("rec-day").value);
    const startMonth = recStartMonthInput.value;
    const totalMonths = category === "installment" ? Number(recTenorInput.value) : null;
    const type = category === "monthly_income" ? "income" : "expense";

    try {
      await addDoc(collection(db, "recurring_rules"), {
        uid: currentUser.uid,
        category,
        type,
        desc,
        amount,
        dayOfMonth,
        startMonth,
        totalMonths,
        generatedMonths: [],
        createdAt: serverTimestamp()
      });
      recurringForm.reset();
      recTenorGroup.classList.add("hidden");
      recTenorInput.required = false;
      if (recStartMonthInput) recStartMonthInput.value = defaultMonthStr;
    } catch (err) {
      alert("Gagal menyimpan jadwal otomatis: " + err.message);
    }
  });
}

// Ambil & Sinkronkan Jadwal Rutin / Cicilan
function muatJadwalRutinRealtime(uid) {
  const q = query(collection(db, "recurring_rules"), where("uid", "==", uid));
  unsubscribeRecurring = onSnapshot(q, async (snapshot) => {
    allRecurringRules = snapshot.docs.map((d) => ({
      id: d.id,
      ...d.data()
    }));
    renderRecurringList();
    await prosesJadwalJatuhTempo(uid, allRecurringRules);
  });
}

// Proses otomatis pencatatan bulan yang sudah jatuh tempo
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

        // Jika bulan berjalan dan tanggal belum tiba, tunggu sampai tanggalnya
        if (isCurrentMonth && currentDay < effectiveDay) {
          break;
        }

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
        if (m > 12) {
          m = 1;
          y++;
        }
      }
    }
  } catch (err) {
    console.error("Gagal memproses jadwal otomatis:", err);
  } finally {
    isSyncingRecurring = false;
  }
}

function renderRecurringList() {
  if (!recurringListEl) return;
  recurringListEl.innerHTML = "";

  if (allRecurringRules.length === 0) {
    recurringListEl.innerHTML = `<li style="color:#64748b; font-size:0.82rem; text-align:center; padding:0.5rem 0;">Belum ada jadwal bulanan atau cicilan.</li>`;
    return;
  }

  const labelMap = {
    monthly_income: "Pemasukan Bulanan",
    fixed_expense: "Pengeluaran Tetap",
    installment: "Cicilan"
  };

  allRecurringRules.forEach((rule) => {
    const generatedCount = Array.isArray(rule.generatedMonths) ? rule.generatedMonths.length : 0;
    const isCompleted = rule.category === "installment" && rule.totalMonths && generatedCount >= rule.totalMonths;

    const badgeText = rule.category === "installment"
      ? (isCompleted ? `Lunas (${rule.totalMonths}/${rule.totalMonths})` : `Cicilan ${generatedCount}/${rule.totalMonths}x`)
      : labelMap[rule.category];

    const badgeClass = isCompleted ? "completed" : rule.category;

    const li = document.createElement("li");
    li.className = "rec-item";
    li.innerHTML = `
      <div class="rec-info">
        <div class="rec-title-row">
          <strong>${escapeHTML(rule.desc)}</strong>
          <span class="rec-badge ${badgeClass}">${badgeText}</span>
        </div>
        <span class="rec-meta">${formatRupiah(rule.amount)} / bln • Setiap tgl ${rule.dayOfMonth}</span>
      </div>
      <button class="delete-btn rec-delete-btn" data-id="${rule.id}">Hapus</button>
    `;
    recurringListEl.appendChild(li);
  });

  document.querySelectorAll(".rec-delete-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.getAttribute("data-id");
      await deleteDoc(doc(db, "recurring_rules", id));
    });
  });
}

// Ambil Data Realtime per User
function muatTransaksiRealtime(uid) {
  const q = query(collection(db, "transactions"), where("uid", "==", uid));
  unsubscribeTx = onSnapshot(q, (snapshot) => {
    allTransactions = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data()
    }));
    allTransactions.sort((a, b) => new Date(b.date) - new Date(a.date));
    renderUI();
  });
}

if (filterType) {
  filterType.addEventListener("change", renderUI);
}

function renderUI() {
  let income = 0;
  let expense = 0;

  allTransactions.forEach((tx) => {
    if (tx.type === "income") income += tx.amount;
    else expense += tx.amount;
  });

  totalIncomeEl.textContent = formatRupiah(income);
  totalExpenseEl.textContent = formatRupiah(expense);
  totalBalanceEl.textContent = formatRupiah(income - expense);

  const selectedFilter = filterType.value;
  const filtered = allTransactions.filter((tx) =>
    selectedFilter === "all" ? true : tx.type === selectedFilter
  );

  txList.innerHTML = "";
  if (filtered.length === 0) {
    txList.innerHTML = `<li style="color:#64748b; text-align:center; padding:1rem 0;">Belum ada transaksi.</li>`;
    return;
  }

  filtered.forEach((tx) => {
    const li = document.createElement("li");
    li.className = "transaction-item";
    const sign = tx.type === "income" ? "+" : "-";

    li.innerHTML = `
      <div class="tx-info">
        <strong>${escapeHTML(tx.desc)}</strong>
        <small>${tx.date}</small>
      </div>
      <div class="tx-actions">
        <span class="tx-amount ${tx.type}">${sign} ${formatRupiah(tx.amount)}</span>
        <button class="delete-btn tx-delete-btn" data-id="${tx.id}">Hapus</button>
      </div>
    `;
    txList.appendChild(li);
  });

  document.querySelectorAll(".tx-delete-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.getAttribute("data-id");
      await deleteDoc(doc(db, "transactions", id));
    });
  });
}

function formatRupiah(angka) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0
  }).format(angka);
}

function escapeHTML(str) {
  return str.replace(/[&<>'"]/g, (tag) => ({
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
