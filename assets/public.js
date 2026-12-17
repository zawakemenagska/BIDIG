/**
 * BIDIG — Logika Portal Publik (Statistik, Direktori, Layanan Online,
 * Pelacakan Tiket & Verifikasi QR Sertifikat)
 */
(function () {
  const U = window.BIDIG_UTILS;
  const state = {
    directories: { masjid: [], majelis_taklim: [], ormas: [], tokoh_agama: [], pegawai: [] },
    activeDir: 'masjid',
    settings: {}
  };

  const DIR_CONFIG = {
    masjid: {
      label: 'Masjid / SIMAS',
      cols: [
        { k: 'id_simas', l: 'ID SIMAS' },
        { k: 'nama', l: 'Nama Masjid' },
        { k: 'tipologi', l: 'Tipologi' },
        { k: 'kecamatan', l: 'Kecamatan' },
        { k: 'daya_tampung', l: 'Kapasitas' },
        { k: 'status_verifikasi', l: 'Status' }
      ]
    },
    majelis_taklim: {
      label: 'Majelis Taklim',
      cols: [
        { k: 'no_sk_terdaftar', l: 'No. SK' },
        { k: 'nama', l: 'Nama Lembaga' },
        { k: 'pimpinan', l: 'Pimpinan' },
        { k: 'kecamatan', l: 'Kecamatan' },
        { k: 'jumlah_jamaah', l: 'Jamaah' },
        { k: 'jadwal_kegiatan', l: 'Jadwal' }
      ]
    },
    ormas: {
      label: 'Ormas Islam',
      cols: [
        { k: 'singkatan', l: 'Singkatan' },
        { k: 'nama', l: 'Nama Ormas' },
        { k: 'kategori', l: 'Kategori' },
        { k: 'ketua', l: 'Ketua' },
        { k: 'kecamatan', l: 'Kecamatan' },
        { k: 'status', l: 'Status' }
      ]
    },
    tokoh_agama: {
      label: 'Tokoh Agama',
      cols: [
        { k: 'nama', l: 'Nama Tokoh' },
        { k: 'peran', l: 'Peran' },
        { k: 'afiliasi_lembaga', l: 'Afiliasi' },
        { k: 'kecamatan', l: 'Kecamatan' },
        { k: 'spesialisasi', l: 'Bidang' }
      ]
    },
    pegawai: {
      label: 'Pegawai & Penyuluh',
      cols: [
        { k: 'nama', l: 'Nama' },
        { k: 'jenis', l: 'Kategori' },
        { k: 'jabatan', l: 'Jabatan' },
        { k: 'unit_kerja', l: 'Unit / KUA' },
        { k: 'wilayah_binaan', l: 'Wilayah Binaan' }
      ]
    }
  };

  function applySettings(s) {
    state.settings = s || {};
    U.applyTheme(s);
    const title = s.site_title || 'BIDIG — Bimas Islam Digital';
    document.title = title;
    U.el('pub-title').textContent = title;
    U.el('pub-subtitle').textContent = s.site_subtitle || 'Portal Layanan Terpadu Bimas Islam';
    U.el('pub-instansi').textContent = s.instansi || 'Seksi Bimas Islam';
    U.el('pub-footer').textContent = s.footer_text || '© 2026 Bimas Islam Digital';

    const logo = U.el('pub-logo');
    const fb = U.el('pub-logo-fb');
    const logoUrl = U.safeUrl(s.logo_url);
    if (logoUrl) {
      logo.onload = () => { logo.classList.remove('hidden'); fb.classList.add('hidden'); };
      logo.onerror = () => { logo.classList.add('hidden'); fb.classList.remove('hidden'); };
      logo.src = logoUrl;
    }

    const wa = String(s.whatsapp_admin || '').replace(/[^0-9]/g, '');
    if (wa) {
      U.el('pub-wa-link').href = `https://wa.me/${wa}`;
      U.el('pub-wa-link').classList.remove('hidden');
    }
  }

  function renderStats(kpi) {
    const cards = [
      { label: 'Masjid / SIMAS', val: kpi.masjid_simas || 0, icon: '🕌' },
      { label: 'Majelis Taklim', val: kpi.majelis_taklim || 0, icon: '📖' },
      { label: 'Peristiwa Nikah', val: kpi.nikah_total || 0, icon: '💍' },
      { label: 'Peserta BINWIN/BRUS/BRUN', val: (kpi.binwin || 0) + (kpi.brus || 0) + (kpi.brun || 0), icon: '🎓' },
      { label: 'Ormas Islam', val: kpi.ormas || 0, icon: '🤝' },
      { label: 'Pegawai & Penyuluh', val: kpi.pegawai_penyuluh || 0, icon: '👥' }
    ];
    U.el('pub-stats-grid').innerHTML = cards.map((c) => `
      <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm hover:shadow transition">
        <div class="flex items-center justify-between">
          <span class="text-xl">${c.icon}</span>
          <span class="text-2xl font-extrabold text-slate-900">${U.formatNumber(c.val)}</span>
        </div>
        <p class="text-xs font-medium text-slate-500 mt-2">${U.escapeHtml(c.label)}</p>
      </div>
    `).join('');
  }

  function renderDirTabs() {
    U.el('dir-tabs').innerHTML = Object.keys(DIR_CONFIG).map((k) => {
      const cls = k === state.activeDir
        ? 'pill-active'
        : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50';
      return `<button type="button" data-dir="${k}" class="px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold border transition ${cls}">${U.escapeHtml(DIR_CONFIG[k].label)}</button>`;
    }).join('');
  }

  function renderDirTable() {
    const cfg = DIR_CONFIG[state.activeDir];
    const q = (U.el('dir-search').value || '').trim().toLowerCase();
    const list = (state.directories[state.activeDir] || []).filter((r) =>
      !q || Object.values(r).some((v) => String(v).toLowerCase().includes(q))
    );

    U.el('dir-thead').innerHTML = `<tr>${cfg.cols.map((c) => `<th class="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600 whitespace-nowrap">${U.escapeHtml(c.l)}</th>`).join('')}</tr>`;
    const tbody = U.el('dir-tbody');
    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="${cfg.cols.length}" class="px-4 py-10 text-center text-sm text-slate-500">Tidak ada data yang cocok.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.slice(0, 100).map((r) => `
      <tr class="hover:bg-slate-50/80 border-t border-slate-100">
        ${cfg.cols.map((c) => {
          const val = r[c.k];
          if (c.k.includes('status')) {
            return `<td class="px-4 py-3 whitespace-nowrap"><span class="px-2 py-0.5 text-xs font-medium rounded-full border ${U.badgeClass(val)}">${U.escapeHtml(val || '-')}</span></td>`;
          }
          return `<td class="px-4 py-3 text-sm text-slate-700">${U.escapeHtml(val === '' || val === undefined ? '-' : val)}</td>`;
        }).join('')}
      </tr>
    `).join('');
  }

  function populateLayananOptions(opts) {
    const sel = U.el('lay-jenis');
    const list = Array.isArray(opts) && opts.length ? opts : [
      'Rekomendasi Bantuan Masjid', 'Pendaftaran Majelis Taklim',
      'Surat Keterangan Ormas', 'Konsultasi Keluarga Sakinah', 'Layanan Lainnya'
    ];
    sel.innerHTML = list.map((o) => `<option value="${U.escapeHtml(o)}">${U.escapeHtml(o)}</option>`).join('');
  }

  async function handleSubmitLayanan(e) {
    e.preventDefault();
    const btn = U.el('lay-submit-btn');
    btn.disabled = true;
    btn.textContent = 'Mengirim...';
    const resultBox = U.el('lay-result');
    resultBox.classList.add('hidden');

    try {
      const fInput = U.el('lay-file');
      const fileObj = fInput.files && fInput.files[0]
        ? await U.fileToBase64Obj(fInput.files[0], window.BIDIG_CONFIG.MAX_UPLOAD_MB)
        : null;

      const res = await U.apiPost({
        action: 'public_submit_layanan',
        data: {
          pemohon_nama: U.el('lay-nama').value.trim(),
          pemohon_nik: U.el('lay-nik').value.trim(),
          pemohon_hp: U.el('lay-hp').value.trim(),
          pemohon_email: U.el('lay-email').value.trim(),
          kecamatan: U.el('lay-kec').value.trim(),
          jenis_layanan: U.el('lay-jenis').value,
          perihal: U.el('lay-perihal').value.trim()
        },
        file: fileObj
      });

      if (!res.ok) throw new Error(res.error || 'Gagal mengirim pengajuan.');
      U.el('layanan-form').reset();
      resultBox.className = 'mt-4 p-4 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-900 text-sm';
      resultBox.innerHTML = `
        <p class="font-bold">Pengajuan Berhasil Dikirim!</p>
        <p class="mt-1">Simpan kode tiket berikut untuk melacak status layanan Anda:</p>
        <p class="mt-2 inline-block px-3 py-1.5 rounded-lg bg-white border border-emerald-300 font-mono text-base font-bold select-all">${U.escapeHtml(res.kode_tiket)}</p>
      `;
      U.toast('Pengajuan layanan berhasil terkirim!', 'success');
    } catch (err) {
      resultBox.className = 'mt-4 p-4 rounded-xl border border-red-200 bg-red-50 text-red-700 text-sm';
      resultBox.textContent = err.message;
    } finally {
      btn.disabled = false;
      btn.textContent = 'Kirim Pengajuan Layanan';
    }
  }

  async function handleTrackTicket(e) {
    e.preventDefault();
    const kode = U.el('track-kode').value.trim();
    const box = U.el('track-result');
    box.className = 'mt-4 p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-600';
    box.textContent = 'Mencari tiket...';

    try {
      const res = await U.apiGet({ action: 'track_ticket', kode });
      if (!res.ok) throw new Error(res.error || 'Gagal mencari tiket.');
      if (!res.found) {
        box.className = 'mt-4 p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900';
        box.textContent = res.message;
        return;
      }
      const t = res.ticket;
      const hasilLink = U.safeUrl(t.hasil_url)
        ? `<a href="${U.escapeHtml(t.hasil_url)}" target="_blank" rel="noopener" class="inline-flex mt-3 items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent text-white text-xs font-semibold hover:opacity-95">Unduh Dokumen Hasil ↗</a>`
        : '';
      box.className = 'mt-4 p-4 rounded-xl bg-white border border-slate-200 shadow-sm text-sm';
      box.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
          <span class="font-mono font-bold text-slate-900">${U.escapeHtml(t.kode_tiket)}</span>
          <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold border ${U.badgeClass(t.status)}">${U.escapeHtml(t.status)}</span>
        </div>
        <p class="font-semibold text-slate-800">${U.escapeHtml(t.jenis_layanan)}</p>
        <p class="text-xs text-slate-500 mt-0.5">Pemohon: ${U.escapeHtml(t.pemohon_nama)} • Masuk: ${U.formatDateId(t.tanggal_masuk)}</p>
        <p class="mt-2 text-slate-700 bg-slate-50 p-2.5 rounded-lg border border-slate-100"><strong>Catatan Petugas:</strong> ${U.escapeHtml(t.catatan_petugas)}</p>
        ${hasilLink}
      `;
    } catch (err) {
      box.className = 'mt-4 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700';
      box.textContent = err.message;
    }
  }

  async function runVerifyCertificate(no, hash) {
    const box = U.el('verify-result');
    box.classList.remove('hidden');
    box.className = 'mt-4 p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-600';
    box.textContent = 'Memvalidasi sertifikat pada database resmi...';

    try {
      const res = await U.apiGet({ action: 'verify_cert', no, hash: hash || '' });
      if (!res.ok) throw new Error(res.error || 'Gagal verifikasi.');
      if (!res.verified) {
        box.className = 'mt-4 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800';
        box.innerHTML = `<p class="font-bold">✗ Sertifikat Tidak Valid</p><p class="mt-1">${U.escapeHtml(res.message)}</p>`;
        return;
      }
      const c = res.certificate;
      box.className = 'mt-4 p-5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-950 text-sm';
      box.innerHTML = `
        <p class="font-bold text-emerald-800 text-base">✓ Sertifikat Resmi & Terverifikasi</p>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3 text-xs sm:text-sm">
          <div><span class="text-emerald-700">No. Sertifikat:</span> <strong class="font-mono">${U.escapeHtml(c.nomor_sertifikat)}</strong></div>
          <div><span class="text-emerald-700">Program:</span> <strong>${U.escapeHtml(c.modul)}</strong></div>
          <div><span class="text-emerald-700">Nama Peserta:</span> <strong>${U.escapeHtml(c.peserta_nama)}</strong></div>
          <div><span class="text-emerald-700">Kegiatan:</span> <strong>${U.escapeHtml(c.kegiatan_judul)}</strong></div>
          <div><span class="text-emerald-700">Tanggal:</span> <strong>${U.formatDateId(c.tanggal)}</strong></div>
          <div><span class="text-emerald-700">Unit/KUA:</span> <strong>${U.escapeHtml(c.kua_unit || c.kecamatan)}</strong></div>
        </div>
      `;
    } catch (err) {
      box.className = 'mt-4 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700';
      box.textContent = err.message;
    }
  }

  async function init() {
    U.el('admin-nav-btn').href = window.BIDIG_CONFIG.ADMIN_URL || 'admin.html';
    renderDirTabs();

    U.el('dir-tabs').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-dir]');
      if (!btn) return;
      state.activeDir = btn.dataset.dir;
      renderDirTabs();
      renderDirTable();
    });
    U.el('dir-search').addEventListener('input', renderDirTable);
    U.el('layanan-form').addEventListener('submit', handleSubmitLayanan);
    U.el('track-form').addEventListener('submit', handleTrackTicket);
    U.el('verify-form').addEventListener('submit', (e) => {
      e.preventDefault();
      runVerifyCertificate(U.el('verify-no').value.trim(), U.el('verify-hash').value.trim());
    });

    if (!U.isConfigured()) {
      U.el('pub-notice').innerHTML = '<strong>Setup Awal Belum Selesai:</strong> Isi <code>API_URL</code> di dalam file <code>assets/config.js</code> dengan URL Deployment Web App Google Apps Script Anda.';
      U.el('pub-notice').classList.remove('hidden');
      renderStats({});
      populateLayananOptions([]);
      return;
    }

    try {
      const res = await U.apiGet({ action: 'public_bootstrap' });
      if (!res.ok) throw new Error(res.error || 'Gagal memuat portal.');
      applySettings(res.settings || {});
      renderStats(res.stats || {});
      state.directories = res.directories || state.directories;
      renderDirTable();
      populateLayananOptions(res.layanan_options || []);

      // Otomatis verifikasi jika dibuka dari scan QR Code (?verify=...&hash=...)
      const params = new URLSearchParams(window.location.search);
      if (params.get('verify')) {
        U.el('verify-no').value = params.get('verify');
        U.el('verify-hash').value = params.get('hash') || '';
        document.getElementById('cek-sertifikat').scrollIntoView({ behavior: 'smooth' });
        runVerifyCertificate(params.get('verify'), params.get('hash') || '');
      }
    } catch (err) {
      U.el('pub-notice').textContent = 'Gagal memuat data server: ' + err.message;
      U.el('pub-notice').classList.remove('hidden');
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
