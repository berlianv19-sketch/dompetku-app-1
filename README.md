# DompetKu - Aplikasi Pengatur Keuangan Pribadi

Aplikasi pencatat pemasukan dan pengeluaran berbasis web dengan sistem autentikasi pengguna (Login & Register) menggunakan Firebase.

## Fitur
- Registrasi dan Login pengguna (Email & Password)
- Pencatatan Pemasukan & Pengeluaran secara *real-time*
- Perhitungan otomatis Total Saldo, Pemasukan, dan Pengeluaran
- Filter riwayat transaksi

## Cara Menjalankan
1. Buat proyek gratis di [Firebase Console](https://console.firebase.google.com/).
2. Aktifkan **Authentication** (metode Email/Password) dan **Cloud Firestore**.
3. Salin `firebaseConfig` dari pengaturan proyek Firebase ke dalam file `app.js`.
4. Unggah ke GitHub dan aktifkan **GitHub Pages** pada menu *Settings > Pages*.
