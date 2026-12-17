/**
 * BIDIG (Bimas Islam Digital) — Pengendali Panel Admin RBAC
 * Meliputi: Dashboard 1-Read (Chart.js), CRUD Dinamis (11 Modul),
 * Unified Engine (BINWIN/BRUS/BRUN/EWS), Impor Cerdas, Sertifikat PDF+QR,
 * Dynamic Form Builder JSON, Annual Rollover, Manajemen User & Audit Logs.
 */
(function () {
  const U = window.BIDIG_UTILS;
  const CFG = window.BIDIG_CONFIG;

  const NAV_GROUPS = [
    {
      label: 'Utama',
      items: [
        { key: 'dashboard', label: 'Dashboard', icon: '📊', desc: 'Ringkasan statistik & grafik lintas modul' }
      ]
    },
    {
      label: 'SDM & Layanan',
      items: [
        { key: 'pegawai', label: 'Pegawai / Penyuluh', icon: '👥', desc: 'ASN, PPPK, Penghulu & Penyuluh Agama Islam' },
        { key: 'layanan', label: 'Layanan Online', icon: '📥', trx: true, desc: 'Antrean tiket layanan publik & unggah dokumen hasil' },
        { key: 'nikah', label: 'Nikah / SIMKAH', icon: '💍', trx: true, importable: true, desc: 'Pencatatan nikah & impor cerdas CSV/XLSX SIMKAH' }
      ]
    },
    {
      label: 'Pusat Bimbingan (Unified)',
      items: [
        { key: 'binwin', label: 'BINWIN', icon: '🎓', trx: true, cert: true, importable: true, desc: 'Bimbingan Perkawinan & Sertifikat QR' },
        { key: 'brus', label: 'BRUS', icon: '🏫', trx: true, cert: true, importable: true, desc: 'Bimbingan Remaja Usia Sekolah & Sertifikat QR' },
        { key: 'brun', label: 'BRUN', icon: '🧭', trx: true, cert: true, importable: true, desc: 'Bimbingan Remaja Usia Nikah & Sertifikat QR' },
        { key: 'ews', label: 'EWS', icon: '🚨', trx: true, desc: 'Early Warning System / Deteksi Dini Risiko' }
      ]
    },
    {
      label: 'Direktori Kelembagaan',
      items: [
        { key: 'masjid', label: 'Masjid / SIMAS', icon: '🕌', importable: true, desc: 'Direktori masjid/musholla & impor cerdas SIMAS' },
        { key: 'majelis_taklim', label: 'Majelis Taklim', icon: '📖', importable: true, desc: 'Daftar majelis taklim terdaftar & jadwal pembinaan' },
        { key: 'ormas', label: 'Ormas Islam', icon: '🤝', desc: 'Basis data organisasi kemasyarakatan Islam' },
        { key: 'tokoh_agama', label: 'Tokoh Agama', icon: '⭐', desc: 'Ulama, kiai, ustadz, dai & tokoh masyarakat' }
      ]
    },
    {
      label: 'Tata Kelola',
      items: [
        { key: 'settings', label: 'Pengaturan Aplikasi', icon: '⚙️', desc: 'Branding, Form Builder JSON, Rollover, RBAC & Audit' }
      ]
    }
  ];

  const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

  const state = {
    user: null,
    permissions: {},
    settings: {},
    schemas: {},
    dashboard: null,
    archives: [],
    activeKey: 'dashboard',
    selectedYear: null,
    moduleRows: [],
    editingRecord: null,
    charts: [],
    pendingConfirmFn: null,
    impParsed: null,
    impMapping: {}
  };

  function token() { return sessionStorage.getItem(CFG.TOKEN_KEY) || ''; }
  function can(resource, action) {
    const acts = state.permissions[resource];
    if (!Array.isArray(acts)) return false;
    return acts.includes(action);
  }
  function canSeeNav(item) {
    if (item.key === 'settings') {
      return can('settings', 'read') || can('form_builder', 'read') || can('rollover', 'read') || can('users', 'read') || can('audit', 'read') || true;
    }
    return can(item.key, 'read');
  }

  function destroyCharts() {
    state.charts.forEach((c) => { try { c.destroy(); } catch (e) {} });
    state.charts = [];
  }

  function applyBranding() {
    U.applyTheme(state.settings);
    const activeYear = state.settings.active_year || new Date().getFullYear();
    U.el('adm-year-badge').textContent = `Tahun Aktif: ${activeYear}`;
    if (U.safeUrl(state.settings.logo_url)) {
      const img = U.el('adm-logo');
      img.onload = () => { img.classList.remove('hidden'); U.el('adm-logo-fb').classList.add('hidden'); };
      img.src = U.safeUrl(state.settings.logo_url);
    }
    if (state.user) {
      U.el('adm-user-name').textContent = state.user.nama || state.user.username;
      U.el('adm-user-role').textContent = `Role: ${state.user.role}`;
    }
  }

  function renderSidebar() {
    const nav = U.el('sidebar-nav');
    nav.innerHTML = NAV_GROUPS.map((g) => {
      const visible = g.items.filter(canSeeNav);
      if (!visible.length) return '';
      return `
        <div>
          <p class="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">${U.escapeHtml(g.label)}</p>
          <div class="space-y-1">
            ${visible.map((it) => {
              const cls = it.key === state.activeKey
                ? 'nav-item-active'
                : 'text-slate-700 hover:bg-slate-100';
              return `
                <button type="button" data-nav="${it.key}"
                        class="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-semibold transition text-left ${cls}">
                  <span class="text-base leading-none">${it.icon}</span>
                  <span class="truncate">${U.escapeHtml(it.label)}</span>
                </button>`;
            }).join('')}
          </div>
        </div>`;
    }).join('');
  }

  function setMobileSidebar(open) {
    U.el('sidebar').classList.toggle('-translate-x-full', !open);
    U.el('sidebar-backdrop').classList.toggle('hidden', !open);
  }

  async function navigate(key) {
    state.activeKey = key;
    state.selectedYear = state.settings.active_year || String(new Date().getFullYear());
    setMobileSidebar(false);
    renderSidebar();
    destroyCharts();

    const item = ALL_NAV_ITEMS.find((i) => i.key === key) || { label: key, desc: '' };
    U.el('page-title').textContent = item.label;
    U.el('page-subtitle').textContent = item.desc || '';
    U.el('topbar-actions').innerHTML = '';

    if (key === 'dashboard') return renderDashboardView();
    if (key === 'settings') return renderSettingsView();
    return loadAndRenderModuleView(item);
  }

  /* ==================== 1. DASHBOARD (1-READ + CHART.JS) ==================== */

  function renderDashboardView() {
    const d = state.dashboard || { kpi: {}, charts: {} };
    const kpi = d.kpi || {};
    const ch = d.charts || {};

    if (can('dashboard', 'refresh')) {
      U.el('topbar-actions').innerHTML = `<button id="dash-refresh-btn" type="button" class="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold hover:bg-slate-50">↻ Refresh Statistik</button>`;
      U.el('dash-refresh-btn').onclick = async () => {
        U.toast('Menghitung ulang statistik lintas tabel...', 'info');
        try {
          const res = await U.apiGet({ action: 'dashboard', token: token(), refresh: '1' });
          if (!res.ok) throw new Error(res.error);
          state.dashboard = res.dashboard;
          renderDashboardView();
          U.toast('Cache dashboard berhasil diperbarui!', 'success');
        } catch (err) { U.toast(err.message, 'error'); }
      };
    }

    const cards = [
      { l: 'Layanan Online', v: kpi.layanan_total || 0, sub: `${kpi.layanan_menunggu || 0} menunggu`, c: 'text-emerald-700' },
      { l: 'Peristiwa Nikah', v: kpi.nikah_total || 0, sub: `PNBP ${U.formatRupiah(kpi.total_pnbp || 0)}`, c: 'text-slate-900' },
      { l: 'Peserta BINWIN', v: kpi.binwin || 0, sub: `BRUS ${kpi.brus || 0} • BRUN ${kpi.brun || 0}`, c: 'text-amber-700' },
      { l: 'Alert EWS', v: kpi.ews_total || 0, sub: `${kpi.ews_prioritas || 0} tinggi/kritis`, c: (kpi.ews_prioritas > 0 ? 'text-red-600' : 'text-emerald-700') },
      { l: 'Masjid / SIMAS', v: kpi.masjid_simas || 0, sub: `Kapasitas ${U.formatNumber(kpi.total_daya_tampung_masjid || 0)}`, c: 'text-slate-900' },
      { l: 'Majelis Taklim', v: kpi.majelis_taklim || 0, sub: `${U.formatNumber(kpi.jamaah_mt || 0)} jamaah`, c: 'text-slate-900' },
      { l: 'Ormas & Tokoh', v: (kpi.ormas || 0) + (kpi.tokoh_agama || 0), sub: `${kpi.ormas || 0} Ormas • ${kpi.tokoh_agama || 0} Tokoh`, c: 'text-slate-900' },
      { l: 'Sertifikat QR Terbit', v: kpi.total_sertifikat || 0, sub: `${kpi.pegawai_penyuluh || 0} Pegawai/Penyuluh`, c: 'text-emerald-700' }
    ];

    U.el('main-content').innerHTML = `
      <div class="space-y-6 animate-fade-up">
        <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>Sumber: <strong>sys_dashboard_cache (Pre-Aggregated 1-Read)</strong> • Tahun Aktif: <strong>${U.escapeHtml(d.active_year || '-')}</strong></span>
          <span>Pembaruan terakhir: ${d.updated_at ? new Date(d.updated_at).toLocaleString('id-ID') : '-'}</span>
        </div>

        <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
          ${cards.map((c) => `
            <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
              <p class="text-xs font-semibold text-slate-500">${U.escapeHtml(c.l)}</p>
              <p class="text-2xl sm:text-3xl font-extrabold mt-1 ${c.c}">${U.formatNumber(c.v)}</p>
              <p class="text-[11px] text-slate-400 mt-1">${U.escapeHtml(c.sub)}</p>
            </div>`).join('')}
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <h3 class="text-sm font-extrabold text-slate-900 mb-3">Tren Peristiwa Nikah Bulanan</h3>
            <div class="h-64"><canvas id="chart-nikah"></canvas></div>
          </div>
          <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <h3 class="text-sm font-extrabold text-slate-900 mb-3">Capaian Pusat Bimbingan (Unified Engine)</h3>
            <div class="h-64"><canvas id="chart-bimbingan"></canvas></div>
          </div>
          <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <h3 class="text-sm font-extrabold text-slate-900 mb-3">Status Tiket Layanan Online</h3>
            <div class="h-64 flex items-center justify-center"><canvas id="chart-layanan"></canvas></div>
          </div>
          <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <h3 class="text-sm font-extrabold text-slate-900 mb-3">Sebaran Tipologi Masjid / SIMAS</h3>
            <div class="h-64 flex items-center justify-center"><canvas id="chart-masjid"></canvas></div>
          </div>
        </div>
      </div>`;

    if (typeof Chart !== 'undefined') {
      state.charts.push(new Chart(U.el('chart-nikah'), {
        type: 'bar',
        data: {
          labels: ch.bulan_labels || ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'],
          datasets: [{ label: 'Jumlah Nikah', data: ch.nikah_bulanan || [], backgroundColor: '#065f46', borderRadius: 6 }]
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
      }));

      const bm = ch.bimbingan_per_modul || {};
      state.charts.push(new Chart(U.el('chart-bimbingan'), {
        type: 'bar',
        data: {
          labels: Object.keys(bm),
          datasets: [{ label: 'Jumlah Record', data: Object.values(bm), backgroundColor: ['#065f46','#0d9488','#d97706','#dc2626'], borderRadius: 6 }]
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
      }));

      const ls = ch.layanan_status || { BelumAda: 0 };
      state.charts.push(new Chart(U.el('chart-layanan'), {
        type: 'doughnut',
        data: {
          labels: Object.keys(ls),
          datasets: [{ data: Object.values(ls), backgroundColor: ['#f59e0b','#0d9488','#065f46','#ef4444','#64748b'] }]
        },
        options: { responsive: true, maintainAspectRatio: false }
      }));

      const mt = ch.masjid_tipologi || { BelumAda: 0 };
      state.charts.push(new Chart(U.el('chart-masjid'), {
        type: 'doughnut',
        data: {
          labels: Object.keys(mt),
          datasets: [{ data: Object.values(mt), backgroundColor: ['#065f46','#047857','#0f766e','#d97706','#b45309','#64748b'] }]
        },
        options: { responsive: true, maintainAspectRatio: false }
      }));
    }
  }

  /* ==================== 2. DYNAMIC MODULE CRUD VIEW ==================== */

  async function loadAndRenderModuleView(item) {
    U.el('main-content').innerHTML = `<div class="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">Memuat data ${U.escapeHtml(item.label)}...</div>`;
    try {
      const res = await U.apiGet({ action: 'list', module: item.key, year: state.selectedYear, token: token() });
      if (!res.ok) throw new Error(res.error);
      state.moduleRows = Array.isArray(res.items) ? res.items : [];
      renderModuleView(item);
    } catch (err) {
      U.el('main-content').innerHTML = `<div class="bg-red-50 border border-red-200 text-red-700 p-5 rounded-2xl text-sm">${U.escapeHtml(err.message)}</div>`;
    }
  }

  function renderModuleView(item) {
    const schema = state.schemas[item.key] || { fields: [] };
    const tableFields = (schema.fields || []).filter((f) => f.inTable).slice(0, 7);
    const activeYear = String(state.settings.active_year || new Date().getFullYear());
    const isArchiveReadOnly = item.trx && state.selectedYear !== activeYear;

    const actions = [];
    if (can(item.key, 'export')) {
      actions.push(`<button id="mod-export-btn" type="button" class="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold hover:bg-slate-50">↓ CSV</button>`);
    }
    if (item.importable && !isArchiveReadOnly && can(item.key, 'import')) {
      actions.push(`<button id="mod-import-btn" type="button" class="px-3 py-2 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-xs sm:text-sm font-semibold hover:bg-amber-100">⬆ Impor</button>`);
    }
    if (!isArchiveReadOnly && can(item.key, 'create')) {
      actions.push(`<button id="mod-add-btn" type="button" class="px-3.5 py-2 rounded-xl bg-accent text-white text-xs sm:text-sm font-bold hover:opacity-95">+ Tambah</button>`);
    }
    U.el('topbar-actions').innerHTML = actions.join('');

    const yearSelector = item.trx
      ? `<select id="mod-year-select" class="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold">
          <option value="${U.escapeHtml(activeYear)}" ${state.selectedYear === activeYear ? 'selected' : ''}>Tahun Aktif: ${U.escapeHtml(activeYear)}</option>
          ${state.archives.map((a) => `<option value="${U.escapeHtml(a.tahun)}" ${state.selectedYear === String(a.tahun) ? 'selected' : ''}>Arsip: ${U.escapeHtml(a.tahun)}</option>`).join('')}
        </select>`
      : '';

    U.el('main-content').innerHTML = `
      <div class="space-y-4 animate-fade-up">
        ${isArchiveReadOnly ? `<div class="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-semibold">Mode Baca Arsip Tahunan (${U.escapeHtml(state.selectedYear)}). Penambahan/pengubahan data hanya aktif pada tahun berjalan (${U.escapeHtml(activeYear)}).</div>` : ''}
        <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div class="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div class="flex flex-wrap items-center gap-2 flex-1">
              <input id="mod-search" type="search" placeholder="Cari data pada ${U.escapeHtml(item.label)}..."
                     class="w-full sm:w-72 rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/30" />
              ${yearSelector}
            </div>
            <span id="mod-count" class="text-xs font-semibold text-slate-500"></span>
          </div>
          <div class="overflow-x-auto thin-scroll">
            <table class="w-full text-sm text-left">
              <thead class="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-600">
                <tr>
                  ${tableFields.map((f) => `<th class="px-4 py-3 whitespace-nowrap">${U.escapeHtml(f.label)}</th>`).join('')}
                  <th class="px-4 py-3 whitespace-nowrap">Berkas</th>
                  <th class="px-4 py-3 text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody id="mod-tbody" class="divide-y divide-slate-100"></tbody>
            </table>
          </div>
        </div>
      </div>`;

    const drawRows = () => {
      const q = (U.el('mod-search').value || '').trim().toLowerCase();
      const filtered = state.moduleRows.filter((r) =>
        !q || Object.values(r).some((v) => String(v).toLowerCase().includes(q))
      );
      U.el('mod-count').textContent = `${filtered.length} baris`;
      const tbody = U.el('mod-tbody');
      if (!filtered.length) {
        tbody.innerHTML = `<tr><td colspan="${tableFields.length + 2}" class="px-4 py-12 text-center text-sm text-slate-400">Belum ada data ditemukan.</td></tr>`;
        return;
      }

      tbody.innerHTML = filtered.slice(0, 250).map((r) => {
        const fileUrl = U.safeUrl(r.hasil_url || r.lampiran_url || r.dok_url || r.foto_url);
        const fileHtml = fileUrl
          ? `<a href="${U.escapeHtml(fileUrl)}" target="_blank" rel="noopener" class="text-xs font-semibold text-emerald-700 hover:underline">Lihat ↗</a>`
          : '<span class="text-xs text-slate-300">-</span>';

        const certBtn = (item.cert && r.nomor_sertifikat && can(item.key, 'cert'))
          ? `<button type="button" data-act="cert" data-id="${U.escapeHtml(r.id)}" class="px-2 py-1 rounded-lg border border-amber-300 bg-amber-50 text-amber-800 text-xs font-semibold hover:bg-amber-100">PDF QR</button>`
          : '';
        const editBtn = (!isArchiveReadOnly && can(item.key, 'update'))
          ? `<button type="button" data-act="edit" data-id="${U.escapeHtml(r.id)}" class="px-2 py-1 rounded-lg border border-slate-300 text-xs font-semibold hover:bg-slate-100">Edit</button>`
          : '';
        const delBtn = (!isArchiveReadOnly && can(item.key, 'delete'))
          ? `<button type="button" data-act="del" data-id="${U.escapeHtml(r.id)}" class="px-2 py-1 rounded-lg border border-red-200 text-red-600 text-xs font-semibold hover:bg-red-50">Hapus</button>`
          : '';

        return `
          <tr class="hover:bg-slate-50/80">
            ${tableFields.map((f) => {
              let v = r[f.key];
              if (f.type === 'date') v = U.formatDateId(v);
              if (f.key.includes('status') || f.key.includes('risiko')) {
                return `<td class="px-4 py-3 whitespace-nowrap"><span class="px-2 py-0.5 text-[11px] font-semibold rounded-full border ${U.badgeClass(r[f.key])}">${U.escapeHtml(r[f.key] || '-')}</span></td>`;
              }
              return `<td class="px-4 py-3 text-slate-700 max-w-[240px] truncate">${U.escapeHtml(v === '' || v === undefined ? '-' : v)}</td>`;
            }).join('')}
            <td class="px-4 py-3 whitespace-nowrap">${fileHtml}</td>
            <td class="px-4 py-3 text-right whitespace-nowrap space-x-1">${certBtn}${editBtn}${delBtn}</td>
          </tr>`;
      }).join('');
    };

    drawRows();
    U.el('mod-search').oninput = drawRows;
    if (U.el('mod-year-select')) {
      U.el('mod-year-select').onchange = (e) => {
        state.selectedYear = e.target.value;
        loadAndRenderModuleView(item);
      };
    }
    if (U.el('mod-add-btn')) U.el('mod-add-btn').onclick = () => openCrudModal(item, null);
    if (U.el('mod-import-btn')) U.el('mod-import-btn').onclick = () => openImportModal(item);
    if (U.el('mod-export-btn')) {
      U.el('mod-export-btn').onclick = () => {
        const headers = (schema.fields || []).map((f) => f.key);
        U.downloadCsv(`bidig_${item.key}_${state.selectedYear}.csv`, headers, state.moduleRows);
      };
    }

    U.el('mod-tbody').onclick = async (e) => {
      const btn = e.target.closest('button[data-act]');
      if (!btn) return;
      const rec = state.moduleRows.find((x) => String(x.id) === String(btn.dataset.id));
      if (!rec) return;

      if (btn.dataset.act === 'edit') openCrudModal(item, rec);
      else if (btn.dataset.act === 'del') {
        askConfirm(`Data "${rec.nama || rec.peserta_nama || rec.pemohon_nama || rec.nama_suami || rec.id}" akan dihapus permanen.`, async () => {
          const res = await U.apiPost({ action: 'delete', token: token(), module: item.key, id: rec.id });
          if (!res.ok) throw new Error(res.error);
          U.toast('Data berhasil dihapus.', 'success');
          await refreshDashboardSilent();
          await loadAndRenderModuleView(item);
        });
      } else if (btn.dataset.act === 'cert') {
        try {
          U.toast('Menyusun sertifikat PDF + QR...', 'info');
          await window.BIDIG_CERT.generateCertificatePdf(rec, state.settings, item.key.toUpperCase());
          U.toast('Sertifikat PDF berhasil diunduh!', 'success');
        } catch (err) { U.toast(err.message, 'error'); }
      }
    };
  }

  function openCrudModal(item, record) {
    state.editingRecord = record;
    const schema = state.schemas[item.key] || { fields: [] };
    U.el('crud-modal-title').textContent = (record ? 'Edit ' : 'Tambah ') + item.label;
    U.el('crud-file-input').value = '';
    U.el('crud-hasil-input').value = '';
    U.el('crud-hasil-wrap').classList.toggle('hidden', item.key !== 'layanan');

    const fieldsHtml = (schema.fields || []).map((f) => {
      const val = record && record[f.key] !== undefined ? record[f.key] : '';
      const span = f.type === 'textarea' ? 'sm:col-span-2' : '';
      const req = f.required ? 'required' : '';
      const ro = f.readonly ? 'readonly bg-slate-50' : '';
      const baseCls = `w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/30 ${ro}`;
      let input = '';

      if (f.type === 'textarea') {
        input = `<textarea data-fkey="${f.key}" rows="3" ${req} placeholder="${U.escapeHtml(f.placeholder || '')}" class="${baseCls}">${U.escapeHtml(val)}</textarea>`;
      } else if (f.type === 'select') {
        const opts = f.options || [];
        input = `<select data-fkey="${f.key}" ${req} class="${baseCls} bg-white">
          <option value="">-- Pilih --</option>
          ${opts.map((o) => `<option value="${U.escapeHtml(o)}" ${String(val) === String(o) ? 'selected' : ''}>${U.escapeHtml(o)}</option>`).join('')}
        </select>`;
      } else {
        input = `<input data-fkey="${f.key}" type="${f.type || 'text'}" value="${U.escapeHtml(val)}" ${req} ${f.readonly ? 'readonly' : ''} placeholder="${U.escapeHtml(f.placeholder || '')}" class="${baseCls}" />`;
      }

      return `<div class="${span}"><label class="block text-xs font-semibold text-slate-600 mb-1">${U.escapeHtml(f.label)}${f.required ? ' *' : ''}</label>${input}</div>`;
    }).join('');

    U.el('crud-form-fields').innerHTML = fieldsHtml;
    U.el('crud-modal').classList.remove('hidden');
  }

  async function saveCrudForm(e) {
    e.preventDefault();
    const item = ALL_NAV_ITEMS.find((i) => i.key === state.activeKey);
    const btn = U.el('crud-save-btn');
    btn.disabled = true;
    btn.textContent = 'Menyimpan...';

    try {
      const data = {};
      document.querySelectorAll('#crud-form-fields [data-fkey]').forEach((inp) => {
        data[inp.dataset.fkey] = inp.value;
      });
      if (state.editingRecord) data.id = state.editingRecord.id;

      let fileObj = null;
      const fMain = U.el('crud-file-input').files[0];
      const fHasil = U.el('crud-hasil-input').files[0];
      if (fHasil) {
        fileObj = await U.fileToBase64Obj(fHasil, CFG.MAX_UPLOAD_MB);
        fileObj.targetField = 'hasil';
      } else if (fMain) {
        fileObj = await U.fileToBase64Obj(fMain, CFG.MAX_UPLOAD_MB);
      }

      const res = await U.apiPost({
        action: state.editingRecord ? 'update' : 'create',
        token: token(),
        module: item.key,
        data,
        file: fileObj
      });
      if (!res.ok) throw new Error(res.error);
      U.el('crud-modal').classList.add('hidden');
      U.toast('Data berhasil disimpan ke Google Sheets!', 'success');
      await refreshDashboardSilent();
      await loadAndRenderModuleView(item);
    } catch (err) {
      U.toast(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Simpan Data';
    }
  }

  /* ==================== 3. MESIN IMPOR CERDAS MODAL ==================== */

  function openImportModal(item) {
    state.impParsed = null;
    state.impMapping = {};
    U.el('imp-title').textContent = `Mesin Impor Cerdas — ${item.label}`;
    U.el('imp-file').value = '';
    U.el('imp-mapper-wrap').classList.add('hidden');
    U.el('imp-progress-wrap').classList.add('hidden');
    U.el('imp-run-btn').disabled = true;
    U.el('import-modal').classList.remove('hidden');

    const schemaFields = (state.schemas[item.key] && state.schemas[item.key].fields) || [];
    U.el('imp-download-tpl').onclick = () => window.BIDIG_IMPORTER.downloadTemplate(item.key, schemaFields);

    const drawPreview = () => {
      if (!state.impParsed) return;
      const mapped = window.BIDIG_IMPORTER.transformRows(state.impParsed.rows.slice(0, 5), state.impMapping, schemaFields);
      const activeKeys = Object.keys(state.impMapping).filter((k) => state.impMapping[k]);
      U.el('imp-prev-head').innerHTML = `<tr>${activeKeys.map((k) => `<th class="px-2.5 py-2 text-left whitespace-nowrap border-b border-slate-200">${U.escapeHtml(k)}</th>`).join('')}</tr>`;
      U.el('imp-prev-body').innerHTML = mapped.map((r) => `<tr class="border-t border-slate-100">${activeKeys.map((k) => `<td class="px-2.5 py-1.5 whitespace-nowrap">${U.escapeHtml(r[k])}</td>`).join('')}</tr>`).join('');
    };

    U.el('imp-file').onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        const parsed = await window.BIDIG_IMPORTER.parseFile(f);
        state.impParsed = parsed;
        state.impMapping = window.BIDIG_IMPORTER.suggestMapping(item.key, parsed.headers, schemaFields);
        U.el('imp-summary').textContent = `${parsed.rows.length} baris terdeteksi dari sheet "${parsed.sheetName}"`;
        U.el('imp-mapping-grid').innerHTML = schemaFields.filter((sf) => !sf.readonly).map((sf) => `
          <div class="flex items-center justify-between gap-2 bg-slate-50 px-3 py-2 rounded-lg border border-slate-200">
            <span class="text-xs font-semibold text-slate-700 truncate">${U.escapeHtml(sf.label)}</span>
            <select data-mkey="${sf.key}" class="w-40 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs">
              <option value="">-- Lewati --</option>
              ${parsed.headers.map((h) => `<option value="${U.escapeHtml(h)}" ${state.impMapping[sf.key] === h ? 'selected' : ''}>${U.escapeHtml(h)}</option>`).join('')}
            </select>
          </div>`).join('');

        U.el('imp-mapping-grid').querySelectorAll('select[data-mkey]').forEach((sel) => {
          sel.onchange = () => { state.impMapping[sel.dataset.mkey] = sel.value; drawPreview(); };
        });
        U.el('imp-mapper-wrap').classList.remove('hidden');
        U.el('imp-run-btn').disabled = false;
        drawPreview();
      } catch (err) { U.toast(err.message, 'error'); }
    };

    U.el('imp-run-btn').onclick = async () => {
      if (!state.impParsed) return;
      const transformed = window.BIDIG_IMPORTER.transformRows(state.impParsed.rows, state.impMapping, schemaFields);
      if (!transformed.length) return U.toast('Tidak ada baris valid untuk diimpor.', 'warning');

      U.el('imp-run-btn').disabled = true;
      U.el('imp-progress-wrap').classList.remove('hidden');
      try {
        const res = await window.BIDIG_IMPORTER.runChunkedImport(
          item.key, transformed, U.el('imp-mode').value, token(),
          (done, total, ins, skip) => {
            const pct = Math.round((done / total) * 100);
            U.el('imp-progress-bar').style.width = `${pct}%`;
            U.el('imp-progress-text').textContent = `Memproses ${done}/${total} baris (masuk: ${ins}, duplikat dilewati: ${skip})...`;
          }
        );
        U.toast(`Impor selesai! ${res.inserted} baris masuk, ${res.skipped} dilewati.`, 'success');
        await refreshDashboardSilent();
        await loadAndRenderModuleView(item);
      } catch (err) {
        U.toast(err.message, 'error');
        U.el('imp-run-btn').disabled = false;
      }
    };
  }

  /* ==================== 4. PENGATURAN APLIKASI (5 SUB-TAB) ==================== */

  function renderSettingsView() {
    const tabs = [
      { id: 'branding', label: 'Identitas & Sertifikat', show: can('settings', 'read') },
      { id: 'formbuilder', label: 'Form Builder JSON', show: can('form_builder', 'read') },
      { id: 'rollover', label: 'Annual Rollover & Arsip', show: can('rollover', 'read') },
      { id: 'users', label: 'Pengguna & RBAC', show: can('users', 'read') },
      { id: 'security', label: 'Password & Audit Log', show: true }
    ].filter((t) => t.show);

    let activeSub = tabs[0].id;
    U.el('main-content').innerHTML = `
      <div class="space-y-5 animate-fade-up">
        <div id="set-subtabs" class="flex flex-wrap gap-2">
          ${tabs.map((t) => `<button type="button" data-sub="${t.id}" class="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition">${U.escapeHtml(t.label)}</button>`).join('')}
        </div>
        <div id="set-subbody" class="bg-white rounded-2xl border border-slate-200 shadow-sm p-6"></div>
      </div>`;

    const switchSub = (id) => {
      activeSub = id;
      U.el('set-subtabs').querySelectorAll('button[data-sub]').forEach((b) => {
        b.className = b.dataset.sub === activeSub
          ? 'px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border pill-active transition'
          : 'px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border bg-white text-slate-600 border-slate-300 hover:bg-slate-50 transition';
      });
      if (id === 'branding') drawBrandingTab();
      if (id === 'formbuilder') drawFormBuilderTab();
      if (id === 'rollover') drawRolloverTab();
      if (id === 'users') drawUsersTab();
      if (id === 'security') drawSecurityTab();
    };

    U.el('set-subtabs').onclick = (e) => {
      const b = e.target.closest('button[data-sub]');
      if (b) switchSub(b.dataset.sub);
    };
    switchSub(activeSub);
  }

  function drawBrandingTab() {
    const s = state.settings;
    U.el('set-subbody').innerHTML = `
      <form id="brand-form" class="space-y-5 max-w-3xl">
        <h3 class="text-base font-extrabold text-slate-900">Branding Portal & Penandatangan Sertifikat QR</h3>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div><label class="text-xs font-semibold text-slate-600">Judul Website</label><input id="bs-title" value="${U.escapeHtml(s.site_title || '')}" class="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" /></div>
          <div><label class="text-xs font-semibold text-slate-600">Nama Instansi</label><input id="bs-instansi" value="${U.escapeHtml(s.instansi || '')}" class="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" /></div>
          <div class="sm:col-span-2"><label class="text-xs font-semibold text-slate-600">Tagline / Subjudul</label><input id="bs-sub" value="${U.escapeHtml(s.site_subtitle || '')}" class="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" /></div>
          <div><label class="text-xs font-semibold text-slate-600">No. WhatsApp Admin (62...)</label><input id="bs-wa" value="${U.escapeHtml(s.whatsapp_admin || '')}" class="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" /></div>
          <div><label class="text-xs font-semibold text-slate-600">Teks Footer</label><input id="bs-footer" value="${U.escapeHtml(s.footer_text || '')}" class="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" /></div>
          <div><label class="text-xs font-semibold text-slate-600">Warna Utama (Hex)</label><input id="bs-c1" type="color" value="${U.escapeHtml(s.accent_color || '#065f46')}" class="mt-1 h-10 w-24 rounded border border-slate-300" /></div>
          <div><label class="text-xs font-semibold text-slate-600">Warna Sekunder (Hex)</label><input id="bs-c2" type="color" value="${U.escapeHtml(s.secondary_color || '#b45309')}" class="mt-1 h-10 w-24 rounded border border-slate-300" /></div>
          <div><label class="text-xs font-semibold text-slate-600">URL Logo (opsional)</label><input id="bs-logo-url" value="${U.escapeHtml(s.logo_url || '')}" class="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" /></div>
          <div><label class="text-xs font-semibold text-slate-600">Atau Unggah Logo Baru ke Drive</label><input id="bs-logo-file" type="file" accept=".png,.jpg,.jpeg,.webp" class="mt-1 w-full text-xs" /></div>
        </div>
        <hr class="border-slate-200" />
        <h4 class="text-sm font-extrabold text-slate-800">Konfigurasi Sertifikat PDF (Client-Side)</h4>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div class="sm:col-span-2"><label class="text-xs font-semibold text-slate-600">Kop Baris Pertama</label><input id="bs-kop" value="${U.escapeHtml(s.cert_kop_text || '')}" class="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" /></div>
          <div><label class="text-xs font-semibold text-slate-600">Kota Penandatangan</label><input id="bs-city" value="${U.escapeHtml(s.cert_city || '')}" class="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" /></div>
          <div><label class="text-xs font-semibold text-slate-600">Jabatan Penandatangan</label><input id="bs-stitle" value="${U.escapeHtml(s.cert_signer_title || '')}" class="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" /></div>
          <div><label class="text-xs font-semibold text-slate-600">Nama Pejabat</label><input id="bs-sname" value="${U.escapeHtml(s.cert_signer_name || '')}" class="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" /></div>
          <div><label class="text-xs font-semibold text-slate-600">NIP Pejabat</label><input id="bs-snip" value="${U.escapeHtml(s.cert_signer_nip || '')}" class="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" /></div>
        </div>
        ${can('settings', 'update') ? `<button id="bs-save" type="submit" class="px-6 py-2.5 rounded-xl bg-accent text-white text-sm font-bold hover:opacity-95">Simpan Pengaturan</button>` : ''}
      </form>`;

    const form = U.el('brand-form');
    if (form && can('settings', 'update')) {
      form.onsubmit = async (e) => {
        e.preventDefault();
        try {
          const lf = U.el('bs-logo-file').files[0];
          const logoFile = lf ? await U.fileToBase64Obj(lf, CFG.MAX_UPLOAD_MB) : null;
          const res = await U.apiPost({
            action: 'save_settings',
            token: token(),
            settings: {
              site_title: U.el('bs-title').value.trim(),
              instansi: U.el('bs-instansi').value.trim(),
              site_subtitle: U.el('bs-sub').value.trim(),
              whatsapp_admin: U.el('bs-wa').value.trim(),
              footer_text: U.el('bs-footer').value.trim(),
              accent_color: U.el('bs-c1').value,
              secondary_color: U.el('bs-c2').value,
              logo_url: U.el('bs-logo-url').value.trim(),
              cert_kop_text: U.el('bs-kop').value.trim(),
              cert_city: U.el('bs-city').value.trim(),
              cert_signer_title: U.el('bs-stitle').value.trim(),
              cert_signer_name: U.el('bs-sname').value.trim(),
              cert_signer_nip: U.el('bs-snip').value.trim()
            },
            logoFile
          });
          if (!res.ok) throw new Error(res.error);
          state.settings = res.settings;
          applyBranding();
          U.toast('Pengaturan aplikasi berhasil disimpan!', 'success');
        } catch (err) { U.toast(err.message, 'error'); }
      };
    }
  }

  function drawFormBuilderTab() {
    const modKeys = Object.keys(state.schemas);
    U.el('set-subbody').innerHTML = `
      <div class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 class="text-base font-extrabold text-slate-900">Dynamic Form Builder (Berbasis JSON)</h3>
            <p class="text-xs text-slate-500">Ubah label, tipe input, opsi dropdown, kolom wajib, atau tampilan tabel tanpa menyentuh kode.</p>
          </div>
          <select id="fb-mod-select" class="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold">
            ${modKeys.map((k) => `<option value="${k}">${U.escapeHtml(k)} — ${U.escapeHtml(state.schemas[k].title || '')}</option>`).join('')}
          </select>
        </div>
        <textarea id="fb-json-editor" rows="16" spellcheck="false"
                  class="w-full rounded-xl border border-slate-300 bg-slate-950 text-emerald-300 font-mono text-xs p-4 focus:outline-none"></textarea>
        <div class="flex justify-end gap-2">
          <button id="fb-format-btn" type="button" class="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold hover:bg-slate-50">Rapikan JSON</button>
          <button id="fb-save-btn" type="button" class="px-5 py-2 rounded-xl bg-accent text-white text-xs font-bold hover:opacity-95">Simpan Skema JSON</button>
        </div>
      </div>`;

    const loadMod = () => {
      const k = U.el('fb-mod-select').value;
      U.el('fb-json-editor').value = JSON.stringify((state.schemas[k] && state.schemas[k].fields) || [], null, 2);
    };
    loadMod();
    U.el('fb-mod-select').onchange = loadMod;
    U.el('fb-format-btn').onclick = () => {
      try { U.el('fb-json-editor').value = JSON.stringify(JSON.parse(U.el('fb-json-editor').value), null, 2); }
      catch (e) { U.toast('Format JSON tidak valid: ' + e.message, 'error'); }
    };
    U.el('fb-save-btn').onclick = async () => {
      try {
        const modKey = U.el('fb-mod-select').value;
        const fields = JSON.parse(U.el('fb-json-editor').value);
        const res = await U.apiPost({
          action: 'save_form_schema',
          token: token(),
          module_key: modKey,
          title: state.schemas[modKey].title,
          description: state.schemas[modKey].description,
          fields
        });
        if (!res.ok) throw new Error(res.error);
        state.schemas[modKey] = res.schema;
        U.toast(`Skema form "${modKey}" tersimpan!`, 'success');
      } catch (err) { U.toast(err.message, 'error'); }
    };
  }

  function drawRolloverTab() {
    const activeYear = String(state.settings.active_year || new Date().getFullYear());
    const nextYear = String(parseInt(activeYear, 10) + 1);
    U.el('set-subbody').innerHTML = `
      <div class="space-y-6">
        <div>
          <h3 class="text-base font-extrabold text-slate-900">Annual Rollover & Arsip Tahunan Google Drive</h3>
          <p class="text-xs text-slate-500 mt-1">Memindahkan <code>BIDIG_DB_TRANSAKSI_${U.escapeHtml(activeYear)}</code> (Layanan, Nikah, BINWIN/BRUS/BRUN/EWS) ke folder <code>06_Arsip_Rollover_Tahunan</code> dan membuka Spreadsheet kosong tahun baru.</p>
        </div>
        ${can('rollover', 'execute') ? `
          <form id="rollover-form" class="p-5 rounded-2xl border border-amber-300 bg-amber-50 space-y-4 max-w-xl">
            <div class="grid grid-cols-2 gap-3">
              <div><label class="text-xs font-semibold text-amber-900">Tahun Aktif Saat Ini</label><input readonly value="${U.escapeHtml(activeYear)}" class="mt-1 w-full rounded-xl border border-amber-200 bg-white/80 px-3 py-2 text-sm font-mono font-bold" /></div>
              <div><label class="text-xs font-semibold text-amber-900">Tahun Baru</label><input id="ro-new-year" value="${U.escapeHtml(nextYear)}" maxlength="4" class="mt-1 w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm font-mono font-bold" /></div>
            </div>
            <div><label class="text-xs font-semibold text-amber-900">Ketik konfirmasi persis: <code id="ro-confirm-hint">ROLLOVER-${U.escapeHtml(nextYear)}</code></label><input id="ro-confirm" required placeholder="ROLLOVER-${U.escapeHtml(nextYear)}" class="mt-1 w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm font-mono" /></div>
            <button id="ro-submit" type="submit" class="px-5 py-2.5 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-sm font-bold">Jalankan Annual Rollover</button>
          </form>` : '<p class="text-xs text-slate-500">Hanya Super Admin yang dapat mengeksekusi Rollover.</p>'}

        <div>
          <h4 class="text-sm font-extrabold text-slate-800 mb-2">Indeks Arsip Tersimpan (${state.archives.length})</h4>
          <div class="overflow-x-auto border border-slate-200 rounded-xl">
            <table class="w-full text-xs text-left">
              <thead class="bg-slate-50 text-slate-600 uppercase"><tr><th class="px-4 py-2.5">Tahun</th><th class="px-4 py-2.5">Layanan</th><th class="px-4 py-2.5">Nikah</th><th class="px-4 py-2.5">Bimbingan</th><th class="px-4 py-2.5">Tanggal Arsip</th><th class="px-4 py-2.5">Drive</th></tr></thead>
              <tbody class="divide-y divide-slate-100">
                ${state.archives.length ? state.archives.map((a) => `
                  <tr>
                    <td class="px-4 py-2.5 font-mono font-bold">${U.escapeHtml(a.tahun)}</td>
                    <td class="px-4 py-2.5">${U.escapeHtml(a.row_layanan)}</td>
                    <td class="px-4 py-2.5">${U.escapeHtml(a.row_nikah)}</td>
                    <td class="px-4 py-2.5">${U.escapeHtml(a.row_bimbingan)}</td>
                    <td class="px-4 py-2.5">${a.archived_at ? new Date(a.archived_at).toLocaleString('id-ID') : '-'}</td>
                    <td class="px-4 py-2.5"><a href="${U.escapeHtml(a.drive_url)}" target="_blank" rel="noopener" class="font-semibold text-emerald-700 hover:underline">Buka ↗</a></td>
                  </tr>`).join('') : '<tr><td colspan="6" class="px-4 py-6 text-center text-slate-400">Belum ada arsip tahun sebelumnya.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </div>`;

    if (U.el('ro-new-year')) {
      U.el('ro-new-year').oninput = (e) => {
        const y = e.target.value.trim();
        U.el('ro-confirm-hint').textContent = `ROLLOVER-${y}`;
        U.el('ro-confirm').placeholder = `ROLLOVER-${y}`;
      };
    }
    if (U.el('rollover-form')) {
      U.el('rollover-form').onsubmit = async (e) => {
        e.preventDefault();
        const btn = U.el('ro-submit');
        btn.disabled = true;
        btn.textContent = 'Mengarsipkan & membuat DB baru...';
        try {
          const res = await U.apiPost({
            action: 'run_rollover',
            token: token(),
            new_year: U.el('ro-new-year').value.trim(),
            confirm_text: U.el('ro-confirm').value.trim()
          });
          if (!res.ok) throw new Error(res.error);
          state.archives.push(res.archived);
          state.settings.active_year = res.new_active_year;
          state.dashboard = res.dashboard;
          applyBranding();
          drawRolloverTab();
          U.toast(`Rollover berhasil! Tahun aktif sekarang ${res.new_active_year}.`, 'success');
        } catch (err) { U.toast(err.message, 'error'); btn.disabled = false; btn.textContent = 'Jalankan Annual Rollover'; }
      };
    }
  }

  async function drawUsersTab() {
    U.el('set-subbody').innerHTML = `<p class="text-sm text-slate-500">Memuat daftar pengguna RBAC...</p>`;
    try {
      const res = await U.apiGet({ action: 'users', token: token() });
      if (!res.ok) throw new Error(res.error);
      const users = res.items || [];
      const roles = ['super_admin','admin_kua','operator_bimbingan','operator_layanan','operator_kelembagaan','penyuluh','viewer'];
      U.el('set-subbody').innerHTML = `
        <div class="space-y-6">
          <form id="usr-form" class="p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input id="uf-user" required placeholder="Username" class="rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white" />
            <input id="uf-nama" required placeholder="Nama Lengkap" class="rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white" />
            <input id="uf-pass" required minlength="8" type="password" placeholder="Password (min. 8)" class="rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white" />
            <select id="uf-role" class="rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white">${roles.map((r) => `<option value="${r}">${r}</option>`).join('')}</select>
            <input id="uf-unit" placeholder="Unit Kerja / KUA" class="rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white" />
            <button type="submit" class="rounded-lg bg-accent text-white text-xs font-bold py-2">+ Tambah Pengguna</button>
          </form>
          <div class="overflow-x-auto border border-slate-200 rounded-xl">
            <table class="w-full text-xs text-left">
              <thead class="bg-slate-50 uppercase text-slate-600"><tr><th class="px-4 py-2.5">Username</th><th class="px-4 py-2.5">Nama</th><th class="px-4 py-2.5">Role RBAC</th><th class="px-4 py-2.5">Unit</th><th class="px-4 py-2.5">Status</th><th class="px-4 py-2.5 text-right">Aksi</th></tr></thead>
              <tbody class="divide-y divide-slate-100">
                ${users.map((u) => `<tr>
                  <td class="px-4 py-2.5 font-mono font-bold">${U.escapeHtml(u.username)}</td>
                  <td class="px-4 py-2.5">${U.escapeHtml(u.nama)}</td>
                  <td class="px-4 py-2.5"><span class="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 font-semibold">${U.escapeHtml(u.role)}</span></td>
                  <td class="px-4 py-2.5">${U.escapeHtml(u.unit_kerja || '-')}</td>
                  <td class="px-4 py-2.5"><span class="px-2 py-0.5 rounded-full border ${U.badgeClass(u.status)}">${U.escapeHtml(u.status)}</span></td>
                  <td class="px-4 py-2.5 text-right">${String(u.id) !== String(state.user.id) ? `<button type="button" data-udel="${U.escapeHtml(u.id)}" class="text-red-600 font-semibold hover:underline">Hapus</button>` : '<span class="text-slate-400">Aktif</span>'}</td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>`;

      U.el('usr-form').onsubmit = async (e) => {
        e.preventDefault();
        try {
          const r = await U.apiPost({
            action: 'save_user', token: token(),
            data: { username: U.el('uf-user').value.trim(), nama: U.el('uf-nama').value.trim(), password: U.el('uf-pass').value, role: U.el('uf-role').value, unit_kerja: U.el('uf-unit').value.trim() }
          });
          if (!r.ok) throw new Error(r.error);
          U.toast('Pengguna berhasil ditambahkan!', 'success');
          drawUsersTab();
        } catch (err) { U.toast(err.message, 'error'); }
      };
      U.el('set-subbody').querySelectorAll('button[data-udel]').forEach((b) => {
        b.onclick = () => askConfirm('Hapus pengguna ini?', async () => {
          const r = await U.apiPost({ action: 'delete_user', token: token(), id: b.dataset.udel });
          if (!r.ok) throw new Error(r.error);
          U.toast('Pengguna dihapus.', 'success');
          drawUsersTab();
        });
      });
    } catch (err) { U.el('set-subbody').innerHTML = `<p class="text-sm text-red-600">${U.escapeHtml(err.message)}</p>`; }
  }

  async function drawSecurityTab() {
    U.el('set-subbody').innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form id="pw-form" class="lg:col-span-5 space-y-3">
          <h3 class="text-base font-extrabold text-slate-900">Ganti Password Saya</h3>
          <input id="pw-old" type="password" required placeholder="Password Lama" class="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
          <input id="pw-new" type="password" required minlength="8" placeholder="Password Baru (min. 8 karakter)" class="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
          <input id="pw-conf" type="password" required minlength="8" placeholder="Ulangi Password Baru" class="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
          <button type="submit" class="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-bold">Perbarui Password</button>
        </form>
        <div class="lg:col-span-7">
          <h3 class="text-base font-extrabold text-slate-900 mb-2">Audit Log Aktivitas Terbaru</h3>
          <div id="audit-wrap" class="border border-slate-200 rounded-xl overflow-auto max-h-96 text-xs text-slate-500 p-3">Memuat log...</div>
        </div>
      </div>`;

    U.el('pw-form').onsubmit = async (e) => {
      e.preventDefault();
      if (U.el('pw-new').value !== U.el('pw-conf').value) return U.toast('Konfirmasi password tidak cocok.', 'error');
      try {
        const res = await U.apiPost({ action: 'change_password', token: token(), oldPassword: U.el('pw-old').value, newPassword: U.el('pw-new').value });
        if (!res.ok) throw new Error(res.error);
        U.el('pw-form').reset();
        U.toast('Password berhasil diperbarui!', 'success');
      } catch (err) { U.toast(err.message, 'error'); }
    };

    if (can('audit', 'read')) {
      try {
        const res = await U.apiGet({ action: 'audit_logs', token: token() });
        const logs = (res.items || []).slice(0, 50);
        U.el('audit-wrap').innerHTML = logs.length
          ? logs.map((l) => `<div class="py-2 border-b border-slate-100"><span class="font-mono text-[10px] text-slate-400">${U.escapeHtml(new Date(l.timestamp).toLocaleString('id-ID'))}</span> • <strong>${U.escapeHtml(l.username)}</strong> [${U.escapeHtml(l.action)}/${U.escapeHtml(l.module)}] — ${U.escapeHtml(l.summary)}</div>`).join('')
          : 'Belum ada catatan log.';
      } catch (e) { U.el('audit-wrap').textContent = e.message; }
    } else {
      U.el('audit-wrap').textContent = 'Akses audit log khusus Super Admin / Admin KUA.';
    }
  }

  async function refreshDashboardSilent() {
    try {
      const res = await U.apiGet({ action: 'dashboard', token: token() });
      if (res.ok && res.dashboard) state.dashboard = res.dashboard;
    } catch (e) {}
  }

  function askConfirm(text, fn) {
    U.el('confirm-text').textContent = text;
    state.pendingConfirmFn = fn;
    U.el('confirm-modal').classList.remove('hidden');
  }

  function showApp(boot) {
    state.user = boot.user;
    state.permissions = boot.permissions || {};
    state.settings = boot.settings || {};
    state.schemas = boot.schemas || {};
    state.dashboard = boot.dashboard || null;
    state.archives = boot.archives || [];
    U.el('login-view').classList.add('hidden');
    U.el('app-shell').classList.remove('hidden');
    applyBranding();
    navigate('dashboard');
  }

  function showLogin(errMsg) {
    U.el('app-shell').classList.add('hidden');
    U.el('login-view').classList.remove('hidden');
    const eb = U.el('login-error');
    if (errMsg) { eb.textContent = errMsg; eb.classList.remove('hidden'); }
    else eb.classList.add('hidden');
  }

  /* ==================== EVENT WIRING ==================== */

  document.addEventListener('DOMContentLoaded', async () => {
    U.el('login-back-pub').href = CFG.INDEX_URL || 'index.html';
    U.el('adm-pub-link').href = CFG.INDEX_URL || 'index.html';

    U.el('sidebar-open').onclick = () => setMobileSidebar(true);
    U.el('sidebar-close').onclick = () => setMobileSidebar(false);
    U.el('sidebar-backdrop').onclick = () => setMobileSidebar(false);

    U.el('sidebar-nav').onclick = (e) => {
      const btn = e.target.closest('button[data-nav]');
      if (btn) navigate(btn.dataset.nav);
    };

    U.el('crud-modal-close').onclick = () => U.el('crud-modal').classList.add('hidden');
    U.el('crud-modal-cancel').onclick = () => U.el('crud-modal').classList.add('hidden');
    U.el('crud-form').onsubmit = saveCrudForm;

    U.el('imp-close').onclick = () => U.el('import-modal').classList.add('hidden');
    U.el('imp-cancel').onclick = () => U.el('import-modal').classList.add('hidden');

    U.el('confirm-cancel').onclick = () => U.el('confirm-modal').classList.add('hidden');
    U.el('confirm-ok').onclick = async () => {
      U.el('confirm-modal').classList.add('hidden');
      if (state.pendingConfirmFn) {
        try { await state.pendingConfirmFn(); } catch (err) { U.toast(err.message, 'error'); }
        state.pendingConfirmFn = null;
      }
    };

    U.el('logout-btn').onclick = async () => {
      const t = token();
      sessionStorage.removeItem(CFG.TOKEN_KEY);
      if (t) U.apiPost({ action: 'logout', token: t }).catch(() => {});
      showLogin();
    };

    U.el('login-form').onsubmit = async (e) => {
      e.preventDefault();
      if (!U.isConfigured()) return showLogin('Isi API_URL pada assets/config.js terlebih dahulu.');
      const btn = U.el('login-btn');
      btn.disabled = true;
      btn.textContent = 'Memeriksa kredensial...';
      try {
        const res = await U.apiPost({ action: 'login', username: U.el('login-username').value.trim(), password: U.el('login-password').value });
        if (!res.ok) throw new Error(res.error);
        sessionStorage.setItem(CFG.TOKEN_KEY, res.token);
        const boot = await U.apiGet({ action: 'admin_bootstrap', token: res.token });
        if (!boot.ok) throw new Error(boot.error);
        U.el('login-password').value = '';
        showApp(boot);
      } catch (err) {
        showLogin(err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = 'Masuk ke Dashboard';
      }
    };

    // Auto-restore sesi aktif
    const saved = token();
    if (saved && U.isConfigured()) {
      try {
        const boot = await U.apiGet({ action: 'admin_bootstrap', token: saved });
        if (boot.ok) return showApp(boot);
      } catch (e) {}
      sessionStorage.removeItem(CFG.TOKEN_KEY);
    }
    showLogin();
  });
})();
