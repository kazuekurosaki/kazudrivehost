# 📁 DriveHost — Panduan Setup Lengkap

> File hosting gratis berbasis Google Drive + GitHub Pages.  
> **Cocok untuk pemula** — ikuti langkah demi langkah!

---

## 📋 Daftar Isi

1. [Gambaran Arsitektur](#arsitektur)
2. [Persyaratan](#persyaratan)
3. [Langkah 1 — Buat Project Google Cloud](#langkah-1)
4. [Langkah 2 — Dapatkan Refresh Token (OAuth2 Playground)](#langkah-2)
5. [Langkah 3 — Setup Google Apps Script](#langkah-3)
6. [Langkah 4 — Isi Script Properties](#langkah-4)
7. [Langkah 5 — Deploy Apps Script sebagai Web App](#langkah-5)
8. [Langkah 6 — Upload ke GitHub Pages](#langkah-6)
9. [Langkah 7 — Konfigurasi Frontend](#langkah-7)
10. [Cara Menambah Akun Google Drive Baru](#tambah-akun)
11. [Menggunakan Admin Panel](#admin-panel)
12. [Troubleshooting](#troubleshooting)
13. [Struktur File](#struktur-file)

---

## 🏗️ Arsitektur {#arsitektur}

```
[Browser Pengguna]
    │ Upload file (chunk base64)
    ▼
[GitHub Pages — Frontend]
    │ Kirim POST request
    ▼
[Google Apps Script — Backend]
    │ Simpan chunk temp di Drive Script Owner
    │ Pilih akun Drive yang masih ada ruang
    │ Gabungkan chunk & upload ke Drive akun target
    │ Set permission public
    │ Kembalikan download link
    ▼
[Google Drive Akun 1/2/3...]
    │ File tersimpan & bisa didownload siapa saja
    ▼
[Link Download] → https://drive.google.com/uc?export=download&id=FILE_ID
```

---

## ✅ Persyaratan {#persyaratan}

- [ ] Akun Google (minimal 2 untuk multi-storage)
- [ ] Akun GitHub
- [ ] Browser modern (Chrome/Firefox/Edge/Safari)
- [ ] Tidak perlu server, tidak perlu coding tambahan!

---

## LANGKAH 1 — Buat Project Google Cloud & OAuth Credentials {#langkah-1}

Kita perlu OAuth credentials agar Apps Script bisa mengakses Drive akun lain.

### 1.1 Buat Project Google Cloud

1. Buka https://console.cloud.google.com
2. Klik **"Select a project"** (pojok kiri atas) → **"New Project"**
3. Isi nama project, misal: `drivehost-project` → klik **Create**
4. Pastikan project yang baru dibuat sudah terpilih

### 1.2 Aktifkan Google Drive API

1. Di menu kiri, klik **"APIs & Services"** → **"Library"**
2. Cari **"Google Drive API"**
3. Klik hasilnya → klik tombol **"Enable"**
4. Tunggu hingga aktif (biasanya beberapa detik)

### 1.3 Buat OAuth 2.0 Credentials

1. Di menu kiri, klik **"APIs & Services"** → **"Credentials"**
2. Klik **"+ Create Credentials"** → pilih **"OAuth client ID"**
3. Jika muncul pesan "Configure Consent Screen", klik tombol tersebut:
   - Pilih **External** → klik **Create**
   - Isi **App name**: `DriveHost`
   - Isi **User support email**: email Anda
   - Isi **Developer contact information**: email Anda
   - Klik **Save and Continue** (lewati semua tahap selanjutnya dengan klik Save and Continue)
   - Di halaman Summary, klik **Back to Dashboard**
   - Klik **"Publish App"** → Confirm (agar tidak ada batas 100 pengguna)
4. Kembali ke **Credentials** → **"+ Create Credentials"** → **"OAuth client ID"**
5. **Application type**: pilih **"Web application"**
6. **Name**: `DriveHost Client`
7. Di bagian **"Authorized redirect URIs"**, klik **"+ Add URI"** dan masukkan:
   ```
   https://developers.google.com/oauthplayground
   ```
8. Klik **Create**
9. **CATAT** `Client ID` dan `Client Secret` yang muncul! (simpan di Notepad)

---

## LANGKAH 2 — Dapatkan Refresh Token untuk Setiap Akun {#langkah-2}

Ulangi langkah ini untuk **setiap akun Google Drive** yang ingin digunakan.

### 2.1 Buka OAuth2 Playground

1. Buka https://developers.google.com/oauthplayground
2. Klik ikon **roda gigi ⚙️** (Settings) di pojok kanan atas
3. Centang **"Use your own OAuth credentials"**
4. Masukkan **Client ID** dan **Client Secret** dari Langkah 1
5. Klik **Close**

### 2.2 Authorize Google Drive API

1. Di panel kiri bawah **"Select & authorize APIs"**, cari dan klik:
   `https://www.googleapis.com/auth/drive`
2. Klik **"Authorize APIs"**
3. **Pilih akun Google Drive** yang ingin Anda gunakan (akun 1, 2, dst)
4. Jika muncul peringatan "This app isn't verified", klik **Advanced** → **"Go to DriveHost (unsafe)"**
5. Centang semua izin yang diminta → klik **Continue**
6. Anda akan diarahkan kembali ke OAuth Playground

### 2.3 Tukar Code dengan Refresh Token

1. Klik **"Exchange authorization code for tokens"**
2. Di bagian **"Refresh token"** yang muncul, **salin seluruh tokennya** (string panjang)
3. Simpan refresh token ini dengan label, misal: `REFRESH_TOKEN_AKUN_1`

### 2.4 Ulangi untuk Akun ke-2 (dan seterusnya)

- Klik tombol **"Reset"** atau buka tab baru OAuth Playground
- Ulangi **Langkah 2.2 dan 2.3** menggunakan **akun Google yang berbeda**
- Simpan hasilnya sebagai `REFRESH_TOKEN_AKUN_2`

---

## LANGKAH 3 — Setup Google Apps Script {#langkah-3}

### 3.1 Buat Project Apps Script Baru

1. Buka https://script.google.com
2. Klik **"New project"**
3. Ganti nama project (klik "Untitled project" di atas) menjadi `DriveHost Backend`

### 3.2 Upload File Code.gs

1. Di editor, Anda akan melihat file `Code.gs` dengan kode kosong
2. **Hapus semua kode** yang ada
3. **Copy paste** seluruh isi file `Code.gs` yang ada di folder ini
4. Klik **Ctrl+S** (atau Cmd+S di Mac) untuk menyimpan

### 3.3 Aktifkan appsscript.json

1. Di toolbar kiri, klik **"Project Settings"** (ikon ⚙️)
2. Centang **"Show 'appsscript.json' manifest file in editor"**
3. Kembali ke editor, klik file `appsscript.json`
4. **Hapus semua isi** yang ada
5. **Copy paste** seluruh isi file `appsscript.json` dari folder ini
6. Simpan dengan **Ctrl+S**

---

## LANGKAH 4 — Isi Script Properties (Rahasia/Token) {#langkah-4}

Script Properties adalah tempat menyimpan konfigurasi rahasia (seperti password dan token) dengan aman di Google Apps Script.

### 4.1 Buka Script Properties

1. Di Apps Script Editor, klik **"Project Settings"** (ikon ⚙️ di sidebar kiri)
2. Scroll ke bawah ke bagian **"Script Properties"**
3. Klik **"Add script property"**

### 4.2 Tambahkan Property Berikut (satu per satu)

| Property Name | Value | Keterangan |
|---|---|---|
| `CLIENT_ID` | `xxxxx.apps.googleusercontent.com` | Dari Langkah 1 |
| `CLIENT_SECRET` | `GOCSPX-xxxxx` | Dari Langkah 1 |
| `ACCOUNT_1_REFRESH_TOKEN` | `1//xxxxx...` | Refresh token akun Drive 1 |
| `ACCOUNT_2_REFRESH_TOKEN` | `1//xxxxx...` | Refresh token akun Drive 2 |
| `ADMIN_PASSWORD_HASH` | *(lihat di bawah)* | Hash SHA-256 password admin |
| `ALLOWED_ORIGIN` | `https://USERNAME.github.io` | Ganti dengan username GitHub Anda |
| `QUOTA_THRESHOLD` | `90` | Pindah akun jika storage ≥ 90% |

**Cara mendapatkan ADMIN_PASSWORD_HASH:**
1. Buka browser Anda, tekan **F12** (Developer Tools) → tab **Console**
2. Copy paste kode berikut, ganti `passwordAnda` dengan password yang Anda inginkan:
   ```javascript
   crypto.subtle.digest('SHA-256', new TextEncoder().encode('passwordAnda'))
     .then(buf => console.log(Array.from(new Uint8Array(buf)).map(b=>b.toString(16).padStart(2,'0')).join('')));
   ```
3. Tekan Enter → salin hasilnya (string hex 64 karakter)
4. Paste sebagai value dari `ADMIN_PASSWORD_HASH`

> **⚠️ PENTING:** Jangan pernah share Script Properties ke orang lain. Token dan password tersimpan di sini!

### 4.3 Klik "Save script properties"

---

## LANGKAH 5 — Deploy Apps Script sebagai Web App {#langkah-5}

### 5.1 Deploy

1. Di Apps Script Editor, klik tombol **"Deploy"** (pojok kanan atas)
2. Pilih **"New deployment"**
3. Klik ikon ⚙️ di sebelah "Select type" → pilih **"Web app"**
4. Isi konfigurasi:
   - **Description**: `DriveHost v1.0`
   - **Execute as**: `Me (email@gmail.com)`
   - **Who has access**: `Anyone`
5. Klik **"Deploy"**
6. **Izinkan akses** jika diminta:
   - Klik "Authorize access"
   - Pilih akun Google Anda
   - Klik "Advanced" → "Go to DriveHost Backend (unsafe)"
   - Klik "Allow"
7. **SALIN URL Web App** yang muncul! Formatnya:
   ```
   https://script.google.com/macros/s/AKfycbxXXXXXXXXXXXXX/exec
   ```
   Ini adalah URL backend Anda. Simpan baik-baik!

### 5.2 Test Deployment

Buka URL Web App di browser. Anda harusnya melihat halaman kosong (bukan error). Itu normal — endpoint hanya menerima POST request.

---

## LANGKAH 6 — Upload ke GitHub Pages {#langkah-6}

### 6.1 Buat Repository GitHub

1. Buka https://github.com dan login
2. Klik **"+"** (pojok kanan atas) → **"New repository"**
3. **Repository name**: `drivehost` (atau nama lain sesuka Anda)
4. Pilih **"Public"**
5. Klik **"Create repository"**

### 6.2 Upload File Frontend

**Cara termudah (via browser):**

1. Di halaman repository yang baru dibuat, klik **"uploading an existing file"**
2. Drag & drop semua file berikut ke area upload:
   - `index.html`
   - `style.css`
   - `app.js`
   - `admin.html`
   - `download.html`
3. Isi commit message: `Initial DriveHost deployment`
4. Klik **"Commit changes"**

**Alternatif via Git (jika tahu cara pakai Git):**
```bash
git clone https://github.com/USERNAME/drivehost.git
# Copy semua file ke folder
cd drivehost
git add .
git commit -m "Initial DriveHost deployment"
git push origin main
```

### 6.3 Aktifkan GitHub Pages

1. Di repository, klik tab **"Settings"**
2. Di sidebar kiri, klik **"Pages"**
3. Di bagian **"Source"**, pilih:
   - Branch: `main`
   - Folder: `/ (root)`
4. Klik **"Save"**
5. Tunggu 1-3 menit, lalu refresh halaman
6. GitHub akan menampilkan URL Anda: `https://USERNAME.github.io/drivehost`

---

## LANGKAH 7 — Konfigurasi Frontend {#langkah-7}

Sekarang kita hubungkan frontend dengan backend.

### 7.1 Edit app.js

Buka file `app.js`, cari baris ini di bagian atas:
```javascript
APPS_SCRIPT_URL: "https://script.google.com/macros/s/MASUKKAN_DEPLOYMENT_ID_ANDA/exec",
```
Ganti `MASUKKAN_DEPLOYMENT_ID_ANDA` dengan URL Web App dari Langkah 5.

### 7.2 Edit admin.html

Buka file `admin.html`, cari:
```javascript
APPS_SCRIPT_URL: "https://script.google.com/macros/s/MASUKKAN_DEPLOYMENT_ID_ANDA/exec",
```
Ganti dengan URL yang sama.

### 7.3 Edit download.html

Buka file `download.html`, cari:
```javascript
const APPS_SCRIPT_URL = "https://script.google.com/macros/s/MASUKKAN_DEPLOYMENT_ID_ANDA/exec";
```
Ganti dengan URL yang sama.

### 7.4 Update ALLOWED_ORIGIN di Script Properties

Kembali ke Apps Script → Project Settings → Script Properties.
Pastikan `ALLOWED_ORIGIN` berisi URL GitHub Pages Anda yang lengkap, misal:
```
https://username.github.io
```
(tanpa garis miring di akhir, dan TANPA /drivehost)

### 7.5 Upload Ulang File yang Sudah Diedit

Upload kembali `app.js`, `admin.html`, dan `download.html` ke GitHub.

### 7.6 Test Sistem!

1. Buka `https://USERNAME.github.io/drivehost`
2. Coba upload file kecil (misalnya 1KB)
3. Jika berhasil, akan muncul link download
4. Klik link tersebut dan pastikan file bisa didownload

---

## ➕ Cara Menambah Akun Google Drive Baru {#tambah-akun}

1. **Dapatkan refresh token** untuk akun baru menggunakan OAuth2 Playground (Langkah 2)
2. Di Apps Script → Project Settings → Script Properties:
   - Tambah property baru: `ACCOUNT_3_REFRESH_TOKEN` (ganti 3 dengan nomor urut)
3. Buka `Code.gs`, cari baris:
   ```javascript
   var TOTAL_ACCOUNTS = 2;
   ```
   Ganti `2` dengan jumlah akun yang baru (misal `3`)
4. **Deploy ulang** Apps Script:
   - Klik **"Deploy"** → **"Manage deployments"**
   - Klik ikon edit (✏️) pada deployment yang ada
   - Ubah versi: pilih **"New version"**
   - Klik **"Deploy"**
   - URL Web App tetap sama, tidak perlu update frontend

---

## 🛡️ Admin Panel {#admin-panel}

Akses admin panel di: `https://USERNAME.github.io/drivehost/admin.html`

**Fitur:**
- Lihat status penggunaan storage setiap akun
- Pantau akun mana yang sedang aktif
- Progress bar penggunaan storage

**Login:**
- Gunakan password yang Anda set saat membuat `ADMIN_PASSWORD_HASH`
- Default (jika tidak diganti): `admin123` — **SEGERA GANTI!**

---

## 🔧 Troubleshooting {#troubleshooting}

### ❌ "CORS Error" saat upload
- Pastikan `ALLOWED_ORIGIN` di Script Properties sudah benar
- Format: `https://username.github.io` (tanpa trailing slash)
- Deploy ulang Apps Script setelah mengubah Properties

### ❌ "Token refresh failed"
- Refresh token mungkin kedaluwarsa atau dicabut
- Ulangi Langkah 2 untuk mendapatkan refresh token baru
- Update di Script Properties

### ❌ Upload gagal di tengah jalan
- File terlalu besar untuk satu sesi → chunk upload harusnya menangani ini
- Cek koneksi internet
- Buka Console browser (F12) untuk melihat error detail

### ❌ "Sesi upload tidak ditemukan atau kedaluwarsa"
- Proses upload membutuhkan > 6 jam (batas cache)
- Ini sangat jarang terjadi kecuali file sangat besar
- Solusi: upload file yang lebih kecil atau tingkatkan CHUNK_SIZE di app.js

### ❌ Admin panel tidak bisa login
- Pastikan hash di `admin.html` sama dengan yang di Script Properties
- Generate ulang hash password Anda

### ❌ Download link tidak berfungsi
- File mungkin belum di-set public → cek Apps Script logs
- Buka Apps Script → menu **Executions** untuk melihat log error

### ⏱️ Upload sangat lambat
- Ini normal karena data dikirim via Apps Script (ada overhead base64)
- Untuk file > 100MB, proses bisa memakan 5-15 menit
- Jangan tutup tab browser saat upload berlangsung

---

## 📁 Struktur File {#struktur-file}

```
drivehost/
├── index.html        → Halaman utama (upload + daftar file)
├── style.css         → Stylesheet global
├── app.js            → Logic frontend (upload, IndexedDB, UI)
├── admin.html        → Admin panel (statistik storage)
├── download.html     → Halaman download (untuk link terproteksi)
├── Code.gs           → Google Apps Script backend
├── appsscript.json   → Manifest Apps Script
└── README.md         → Panduan ini
```

**Data yang disimpan di browser pengguna (IndexedDB):**
- Nama file, ukuran, tanggal upload
- Link download
- Hash password (jika ada)
- TIDAK menyimpan isi file

**Data yang disimpan di Google Drive:**
- File asli (di folder `DriveHostFiles`)
- Chunk temp saat upload (dihapus otomatis setelah selesai)

---

## 🔐 Catatan Keamanan

- **Refresh token** tersimpan di Script Properties (terenkripsi oleh Google, tidak bisa diakses publik)
- **Password file** disimpan sebagai SHA-256 hash, bukan plaintext
- **File ID Google Drive** tidak ditampilkan langsung di URL publik (dikodekan base64)
- **Admin panel** hanya bisa diakses dengan password
- **CORS** membatasi akses API hanya dari domain GitHub Pages Anda

> ⚠️ **Peringatan:** DriveHost tidak menyediakan enkripsi end-to-end untuk file. File yang diupload bisa diakses oleh siapa saja yang memiliki link download. Jangan upload file sensitif/rahasia!

---

## 📊 Batasan & Kapasitas

| Item | Nilai |
|---|---|
| Storage per akun Google (gratis) | 15 GB |
| Storage dengan 2 akun | 30 GB |
| Storage dengan 5 akun | 75 GB |
| Batas upload per hari per akun | ~750 MB (Google Drive API) |
| Batas ukuran file tunggal | Tidak ada (chunk upload) |
| Bandwidth download | Tidak terbatas (langsung dari Google) |

---

*DriveHost dibuat dengan ❤️ menggunakan Google Apps Script + GitHub Pages*
*Tidak ada server yang dibutuhkan — 100% gratis!*
