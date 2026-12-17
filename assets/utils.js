/**
 * BIDIG — Utilitas Bersama (API, Keamanan XSS, Toast, Format, File Base64)
 */
window.BIDIG_UTILS = (function () {
  function el(id) { return document.getElementById(id); }

  function escapeHtml(str) {
    return String(str === null || str === undefined ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeUrl(url) {
    const s = String(url || '').trim();
    return /^https?:\/\//i.test(s) ? s : '';
  }

  function getApiUrl() {
    return (window.BIDIG_CONFIG && window.BIDIG_CONFIG.API_URL) || '';
  }

  function isConfigured() {
    const u = getApiUrl();
    return u.startsWith('https://script.google.com/');
  }

  async function apiGet(params) {
    if (!isConfigured()) {
      throw new Error('API_URL belum dikonfigurasi pada assets/config.js.');
    }
    const qs = new URLSearchParams(params || {}).toString();
    const res = await fetch(`${getApiUrl()}?${qs}`, { redirect: 'follow' });
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch (e) {
      throw new Error('Respons server bukan JSON valid. Pastikan Deployment Web App berakses "Siapa saja".');
    }
  }

  async function apiPost(payload) {
    if (!isConfigured()) {
      throw new Error('API_URL belum dikonfigurasi pada assets/config.js.');
    }
    // Gunakan text/plain agar bebas preflight CORS pada Google Apps Script
    const res = await fetch(getApiUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload || {}),
      redirect: 'follow'
    });
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch (e) {
      throw new Error('Respons POST server tidak valid.');
    }
  }

  let toastTimer = null;
  function toast(msg, type = 'success') {
    const box = el('bidig-toast');
    if (!box) return;
    const palette = {
      success: 'bg-emerald-700',
      error: 'bg-red-600',
      warning: 'bg-amber-600',
      info: 'bg-slate-800'
    };
    box.textContent = msg;
    box.className = `fixed bottom-5 right-5 z-[100] px-4 py-3 rounded-xl shadow-lg text-sm font-medium text-white max-w-sm animate-fade-up ${palette[type] || palette.info}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => box.classList.add('hidden'), 3600);
  }

  function formatRupiah(num) {
    const n = Number(num) || 0;
    return 'Rp ' + n.toLocaleString('id-ID');
  }

  function formatNumber(num) {
    return (Number(num) || 0).toLocaleString('id-ID');
  }

  function formatDateId(val) {
    if (!val) return '-';
    const s = String(val).slice(0, 10);
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return String(val);
    const bulan = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
    return `${parseInt(m[3], 10)} ${bulan[parseInt(m[2], 10) - 1] || m[2]} ${m[1]}`;
  }

  function fileToBase64Obj(file, maxMb) {
    const limit = (maxMb || 4) * 1024 * 1024;
    return new Promise((resolve, reject) => {
      if (!file) return resolve(null);
      if (file.size > limit) return reject(new Error(`Ukuran file maksimal ${maxMb || 4} MB.`));
      const reader = new FileReader();
      reader.onload = () => {
        resolve({
          name: file.name,
          mimeType: file.type || 'application/octet-stream',
          base64: String(reader.result || '')
        });
      };
      reader.onerror = () => reject(new Error('Gagal membaca file yang dipilih.'));
      reader.readAsDataURL(file);
    });
  }

  function applyTheme(settings) {
    if (!settings) return;
    if (/^#[0-9a-fA-F]{6}$/.test(settings.accent_color || '')) {
      document.documentElement.style.setProperty('--accent', settings.accent_color);
    }
    if (/^#[0-9a-fA-F]{6}$/.test(settings.secondary_color || '')) {
      document.documentElement.style.setProperty('--secondary', settings.secondary_color);
    }
    if (safeUrl(settings.favicon_url)) {
      const fav = document.getElementById('dynamic-favicon');
      if (fav) fav.setAttribute('href', safeUrl(settings.favicon_url));
    }
  }

  function badgeClass(value) {
    const v = String(value || '').toLowerCase();
    if (['aktif','lulus','selesai','terverifikasi','selesai / kondusif','lengkap','hadir penuh','rendah','sudah'].includes(v)) {
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    }
    if (['menunggu','diproses','dalam pantauan','sedang','proses','menunggu verifikasi','terdaftar','perlu pembaruan','perlu perpanjangan'].includes(v)) {
      return 'bg-amber-50 text-amber-700 border-amber-200';
    }
    if (['tinggi','kritis','ditolak','batal','nonaktif','tidak aktif','mengulang','perlu revisi','mediasi / eskalasi'].includes(v)) {
      return 'bg-red-50 text-red-700 border-red-200';
    }
    return 'bg-slate-100 text-slate-600 border-slate-200';
  }

  function downloadCsv(filename, headers, rows) {
    const esc = (v) => `"${String(v === null || v === undefined ? '' : v).replace(/"/g, '""')}"`;
    const csv = [headers.map(esc).join(',')].concat(
      rows.map((r) => headers.map((h) => esc(r[h])).join(','))
    ).join('\r\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }

  return {
    el, escapeHtml, safeUrl, isConfigured, apiGet, apiPost, toast,
    formatRupiah, formatNumber, formatDateId, fileToBase64Obj, applyTheme, badgeClass, downloadCsv
  };
})();
