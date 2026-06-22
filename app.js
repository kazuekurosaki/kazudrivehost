/**
 * DriveHost — app.js
 * Upload ke Google Apps Script, simpan riwayat di IndexedDB.
 *
 * KONFIGURASI: Ganti nilai di bawah sebelum deploy ke GitHub Pages.
 */

// ============================================================
//  KONFIGURASI — WAJIB DIISI
// ============================================================
const CONFIG = {
  // URL Google Apps Script Web App Anda (setelah deploy)
  APPS_SCRIPT_URL: "https://script.google.com/macros/s/MASUKKAN_DEPLOYMENT_ID_ANDA/exec",

  // Ukuran setiap chunk upload (dalam bytes). Default 5MB.
  CHUNK_SIZE: 5 * 1024 * 1024,

  // Nama database IndexedDB lokal
  DB_NAME: "drivehost_db",
  DB_VERSION: 1,
  STORE_NAME: "uploads",
};
// ============================================================

// ---- Inisialisasi DB ----
let db;
function initDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(CONFIG.DB_NAME, CONFIG.DB_VERSION);
    req.onupgradeneeded = e => {
      const d = e.target.result;
      if (!d.objectStoreNames.contains(CONFIG.STORE_NAME)) {
        const store = d.createObjectStore(CONFIG.STORE_NAME, { keyPath: "id", autoIncrement: true });
        store.createIndex("uploadedAt", "uploadedAt");
      }
    };
    req.onsuccess = e => { db = e.target.result; resolve(db); };
    req.onerror   = e => reject(e.target.error);
  });
}

function dbSave(record) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CONFIG.STORE_NAME, "readwrite");
    const req = tx.objectStore(CONFIG.STORE_NAME).add(record);
    req.onsuccess = () => resolve(req.result);
    req.onerror   = () => reject(req.error);
  });
}

function dbGetAll() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CONFIG.STORE_NAME, "readonly");
    const req = tx.objectStore(CONFIG.STORE_NAME).getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror   = () => reject(req.error);
  });
}

function dbDelete(id) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CONFIG.STORE_NAME, "readwrite");
    const req = tx.objectStore(CONFIG.STORE_NAME).delete(id);
    req.onsuccess = () => resolve();
    req.onerror   = () => reject(req.error);
  });
}

function dbClearAll() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CONFIG.STORE_NAME, "readwrite");
    const req = tx.objectStore(CONFIG.STORE_NAME).clear();
    req.onsuccess = () => resolve();
    req.onerror   = () => reject(req.error);
  });
}

// ---- Helper UI ----
function $(id) { return document.getElementById(id); }

function showToast(msg, type = "info", duration = 3500) {
  let container = document.querySelector(".toast-container");
  if (!container) {
    container = document.createElement("div");
    container.className = "toast-container";
    document.body.appendChild(container);
  }
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.textContent = msg;
  container.appendChild(toast);
  setTimeout(() => { toast.remove(); }, duration);
}

function formatSize(bytes) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(2) + " MB";
  return (bytes / (1024 * 1024 * 1024)).toFixed(2) + " GB";
}

function fileIcon(name) {
  const ext = name.split(".").pop().toLowerCase();
  const map = {
    pdf: "📄", zip: "🗜", rar: "🗜", "7z": "🗜", tar: "🗜", gz: "🗜",
    jpg: "🖼", jpeg: "🖼", png: "🖼", gif: "🖼", webp: "🖼", svg: "🖼", bmp: "🖼",
    mp4: "🎬", mkv: "🎬", avi: "🎬", mov: "🎬", webm: "🎬",
    mp3: "🎵", wav: "🎵", flac: "🎵", ogg: "🎵",
    doc: "📝", docx: "📝", txt: "📝", md: "📝",
    xls: "📊", xlsx: "📊", csv: "📊",
    ppt: "📋", pptx: "📋",
    js: "💻", ts: "💻", py: "💻", html: "💻", css: "💻", json: "💻",
    exe: "⚙️", apk: "📱", dmg: "💿", iso: "💿",
  };
  return map[ext] || "📦";
}

function timeAgo(ts) {
  const diff = Date.now() - ts;
  const m = Math.floor(diff / 60000);
  if (m < 1) return "Baru saja";
  if (m < 60) return m + " menit lalu";
  const h = Math.floor(m / 60);
  if (h < 24) return h + " jam lalu";
  const d = Math.floor(h / 24);
  return d + " hari lalu";
}

// Hash password sederhana (SHA-256 via SubtleCrypto)
async function hashPassword(pwd) {
  const enc = new TextEncoder().encode(pwd);
  const buf = await crypto.subtle.digest("SHA-256", enc);
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2,"0")).join("");
}

// ---- File Queue State ----
let fileQueue = [];
let pendingDownloadUrl = "";
let pendingPasswordHash = "";

// ---- Drag & Drop ----
const dropzone = $("dropzone");
const fileInput = $("fileInput");

dropzone.addEventListener("dragover", e => { e.preventDefault(); dropzone.classList.add("dragover"); });
dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
dropzone.addEventListener("drop", e => {
  e.preventDefault();
  dropzone.classList.remove("dragover");
  addFilesToQueue([...e.dataTransfer.files]);
});
fileInput.addEventListener("change", () => {
  addFilesToQueue([...fileInput.files]);
  fileInput.value = "";
});

// ---- Password Toggle ----
$("usePassword").addEventListener("change", function() {
  $("passwordInput").style.display = this.checked ? "block" : "none";
});

// ---- Add files to queue ----
function addFilesToQueue(files) {
  if (!files.length) return;
  files.forEach(f => {
    fileQueue.push({ file: f, status: "waiting", id: Date.now() + Math.random() });
  });
  renderQueue();
  $("fileQueue").style.display = "block";
  $("uploadResult").style.display = "none";
}

function renderQueue() {
  const list = $("queueList");
  list.innerHTML = "";
  fileQueue.forEach(item => {
    const li = document.createElement("li");
    li.className = "queue-item";
    li.innerHTML = `
      <span class="queue-item-icon">${fileIcon(item.file.name)}</span>
      <div class="queue-item-info">
        <div class="queue-item-name">${escapeHtml(item.file.name)}</div>
        <div class="queue-item-size">${formatSize(item.file.size)}</div>
      </div>
      <span class="queue-item-status status-${item.status}">
        ${item.status === "waiting" ? "Menunggu" :
          item.status === "uploading" ? "Mengupload..." :
          item.status === "done" ? "✓ Selesai" : "✕ Error"}
      </span>`;
    list.appendChild(li);
  });
}

function escapeHtml(s) {
  return s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
}

// ---- Upload All Button ----
$("uploadAllBtn").addEventListener("click", async () => {
  if (!fileQueue.length) return;
  if (!CONFIG.APPS_SCRIPT_URL || CONFIG.APPS_SCRIPT_URL.includes("MASUKKAN")) {
    showToast("⚠️ Set APPS_SCRIPT_URL di app.js terlebih dahulu!", "error", 5000);
    return;
  }

  const passwordRaw = $("usePassword").checked ? $("passwordInput").value.trim() : "";
  const passwordHash = passwordRaw ? await hashPassword(passwordRaw) : "";

  $("uploadAllBtn").disabled = true;
  $("uploadProgress").style.display = "block";
  $("uploadResult").style.display = "none";

  const results = [];

  for (let i = 0; i < fileQueue.length; i++) {
    const item = fileQueue[i];
    item.status = "uploading";
    renderQueue();

    try {
      const result = await uploadFile(item.file, passwordHash);
      item.status = "done";
      results.push({ name: item.file.name, size: item.file.size, ...result, passwordHash });

      // Save to IndexedDB
      await dbSave({
        name: item.file.name,
        size: item.file.size,
        downloadUrl: result.downloadUrl,
        shortUrl: result.shortUrl,
        fileId: result.fileId,
        passwordHash,
        uploadedAt: Date.now(),
        accountIndex: result.accountIndex,
      });
    } catch (err) {
      item.status = "error";
      showToast(`Gagal upload ${item.file.name}: ${err.message}`, "error");
    }
    renderQueue();
  }

  $("uploadAllBtn").disabled = false;
  $("uploadProgress").style.display = "none";
  fileQueue = fileQueue.filter(i => i.status !== "done");
  renderQueue();
  if (!fileQueue.length) $("fileQueue").style.display = "none";

  if (results.length) {
    showResults(results);
    loadFilesGrid();
  }
});

// ---- Chunk Upload Logic ----
async function uploadFile(file, passwordHash) {
  const totalChunks = Math.ceil(file.size / CONFIG.CHUNK_SIZE);
  let uploadId = null;
  let fileId = null;

  setProgress(file.name, 0, "Memulai upload...");

  for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
    const start = chunkIndex * CONFIG.CHUNK_SIZE;
    const end   = Math.min(start + CONFIG.CHUNK_SIZE, file.size);
    const chunk  = file.slice(start, end);
    const base64 = await readAsBase64(chunk);

    const payload = {
      action: "upload",
      filename: file.name,
      mimeType: file.type || "application/octet-stream",
      chunkIndex,
      totalChunks,
      totalSize: file.size,
      data: base64,
      uploadId,
      passwordHash,
    };

    const res = await fetchJSON(CONFIG.APPS_SCRIPT_URL, payload);
    if (!res.success) throw new Error(res.error || "Upload gagal");

    uploadId = res.uploadId;
    if (res.fileId) fileId = res.fileId;

    const pct = Math.round(((chunkIndex + 1) / totalChunks) * 100);
    setProgress(file.name, pct, `Chunk ${chunkIndex + 1}/${totalChunks} — ${pct}%`);
  }

  // Final: get download link
  const finalRes = await fetchJSON(CONFIG.APPS_SCRIPT_URL, {
    action: "finalize",
    uploadId,
    fileId,
    passwordHash,
  });
  if (!finalRes.success) throw new Error(finalRes.error || "Finalisasi gagal");

  return {
    downloadUrl: finalRes.downloadUrl,
    shortUrl: finalRes.shortUrl,
    fileId: finalRes.fileId,
    accountIndex: finalRes.accountIndex,
  };
}

function readAsBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload  = () => resolve(r.result.split(",")[1]);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

async function fetchJSON(url, body) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(body),
  });
  return res.json();
}

function setProgress(filename, pct, status) {
  $("progFilename").textContent = filename.length > 40 ? filename.slice(0,40)+"…" : filename;
  $("progPercent").textContent  = pct + "%";
  $("progBarFill").style.width  = pct + "%";
  $("progStatus").textContent   = status;
}

// ---- Show Results ----
function showResults(results) {
  const container = $("resultFiles");
  container.innerHTML = "";
  results.forEach(r => {
    const linkToShow = r.shortUrl || r.downloadUrl;
    const card = document.createElement("div");
    card.className = "result-file-card";
    card.innerHTML = `
      <div class="rfc-name">${fileIcon(r.name)} ${escapeHtml(r.name)}</div>
      <div class="link-row">
        <input class="link-input" readonly value="${escapeHtml(linkToShow)}" id="link_${r.fileId}">
        <button class="copy-btn" data-target="link_${r.fileId}">Salin</button>
        <a href="${escapeHtml(r.downloadUrl)}" target="_blank" class="copy-btn" style="text-decoration:none">Buka ↗</a>
      </div>
      <div class="rfc-meta">Ukuran: ${formatSize(r.size)} ${r.passwordHash ? "· 🔒 Terproteksi" : ""}</div>`;
    container.appendChild(card);
  });
  $("uploadResult").style.display = "block";

  // Copy buttons
  container.querySelectorAll(".copy-btn[data-target]").forEach(btn => {
    btn.addEventListener("click", () => {
      const val = $(btn.dataset.target).value;
      navigator.clipboard.writeText(val).then(() => {
        btn.textContent = "✓ Disalin";
        btn.classList.add("copied");
        setTimeout(() => { btn.textContent = "Salin"; btn.classList.remove("copied"); }, 2000);
      });
    });
  });
}

// ---- Files Grid (IndexedDB) ----
async function loadFilesGrid() {
  const grid    = $("filesGrid");
  const empty   = $("emptyState");
  let records;
  try { records = await dbGetAll(); } catch { return; }

  records.sort((a, b) => b.uploadedAt - a.uploadedAt);

  grid.innerHTML = "";
  if (!records.length) {
    grid.appendChild(empty);
    return;
  }

  records.forEach(r => {
    const card = document.createElement("div");
    card.className = "file-card";

    const linkToShow = r.shortUrl || r.downloadUrl;

    card.innerHTML = `
      ${r.passwordHash ? '<span class="fc-lock">🔒</span>' : ""}
      <div class="fc-header">
        <span class="fc-icon">${fileIcon(r.name)}</span>
        <div class="fc-info">
          <div class="fc-name">${escapeHtml(r.name)}</div>
          <div class="fc-meta">${formatSize(r.size)} · ${timeAgo(r.uploadedAt)}</div>
        </div>
      </div>
      <div class="fc-actions">
        <button class="fc-btn" data-copy="${escapeHtml(linkToShow)}">📋 Salin Link</button>
        <button class="fc-btn" data-download="${escapeHtml(r.downloadUrl)}" data-hash="${escapeHtml(r.passwordHash||"")}">⬇ Download</button>
        <button class="fc-btn danger" data-delete="${r.id}">✕</button>
      </div>`;

    // Copy link
    card.querySelector("[data-copy]").addEventListener("click", function() {
      navigator.clipboard.writeText(this.dataset.copy).then(() => {
        showToast("Link disalin!", "success");
      });
    });

    // Download (dengan password check jika perlu)
    card.querySelector("[data-download]").addEventListener("click", function() {
      const hash = this.dataset.hash;
      const url  = this.dataset.download;
      if (hash) {
        openDownloadModal(url, hash);
      } else {
        window.open(url, "_blank");
      }
    });

    // Delete from local history
    card.querySelector("[data-delete]").addEventListener("click", async function() {
      await dbDelete(Number(this.dataset.delete));
      loadFilesGrid();
      showToast("Dihapus dari riwayat lokal.", "info");
    });

    grid.appendChild(card);
  });
}

// ---- Download Modal (Password) ----
function openDownloadModal(url, hash) {
  pendingDownloadUrl  = url;
  pendingPasswordHash = hash;
  $("downloadModal").style.display = "flex";
  $("modalPasswordInput").value = "";
  $("modalError").style.display = "none";
}

$("modalClose").addEventListener("click", () => {
  $("downloadModal").style.display = "none";
});

$("downloadModal").addEventListener("click", function(e) {
  if (e.target === this) this.style.display = "none";
});

$("modalSubmit").addEventListener("click", async () => {
  const input = $("modalPasswordInput").value;
  const inputHash = await hashPassword(input);
  if (inputHash === pendingPasswordHash) {
    $("downloadModal").style.display = "none";
    window.open(pendingDownloadUrl, "_blank");
  } else {
    $("modalError").style.display = "block";
  }
});

$("modalPasswordInput").addEventListener("keydown", e => {
  if (e.key === "Enter") $("modalSubmit").click();
});

// ---- Clear History ----
$("clearHistoryBtn").addEventListener("click", async () => {
  if (!confirm("Hapus seluruh riwayat upload dari browser ini? (File di Google Drive tidak terpengaruh)")) return;
  await dbClearAll();
  loadFilesGrid();
  showToast("Riwayat dihapus.", "info");
});

// ---- Boot ----
initDB().then(() => {
  loadFilesGrid();
}).catch(err => {
  console.error("IndexedDB init failed:", err);
  showToast("Gagal membuka database lokal.", "error");
});
