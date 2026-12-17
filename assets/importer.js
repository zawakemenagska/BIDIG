/**
 * BIDIG — Mesin Impor Cerdas (SIMKAH, SIMAS, SDM, Kelembagaan, Bimbingan)
 * Parsing CSV/XLSX di sisi klien (SheetJS), auto-mapping header Indonesia,
 * normalisasi tanggal Excel, deduplikasi & batch upload berprogres.
 */
window.BIDIG_IMPORTER = (function () {
  const ALIASES = {
    nikah: {
      no_daftar: ['no daftar', 'nomor daftar', 'no pendaftaran', 'nomor pendaftaran', 'no_daftar'],
      no_akta: ['no akta', 'nomor akta', 'no akta nikah', 'akta nikah', 'no_akta'],
      tgl_nikah: ['tgl nikah', 'tanggal nikah', 'tgl akad', 'tanggal akad', 'tgl_nikah'],
      kua_kecamatan: ['kua', 'kua kecamatan', 'kecamatan', 'nama kua', 'kua_kecamatan'],
      nama_suami: ['nama suami', 'suami', 'calon suami', 'nama catin laki', 'nama_suami'],
      nik_suami: ['nik suami', 'nik_suami'],
      nama_istri: ['nama istri', 'istri', 'calon istri', 'nama catin perempuan', 'nama_istri'],
      nik_istri: ['nik istri', 'nik_istri'],
      nama_wali: ['nama wali', 'wali', 'wali nikah', 'nama_wali'],
      nama_penghulu: ['nama penghulu', 'penghulu', 'ppn', 'nama_penghulu'],
      lokasi_nikah: ['lokasi nikah', 'tempat nikah', 'lokasi', 'kantor/luar', 'lokasi_nikah'],
      biaya_pnbp: ['pnbp', 'biaya', 'biaya pnbp', 'tarif', 'biaya_pnbp'],
      status_kursus_catin: ['binwin', 'status binwin', 'kursus catin', 'suscatin', 'status_kursus_catin'],
      status_berkas: ['status berkas', 'status', 'status_berkas'],
      catatan: ['catatan', 'keterangan', 'ket']
    },
    masjid: {
      id_simas: ['id simas', 'no id simas', 'kode simas', 'simas', 'id_simas'],
      nama: ['nama masjid', 'nama musholla', 'nama', 'masjid', 'nama rumah ibadah'],
      tipologi: ['tipologi', 'tipe', 'jenis', 'kategori masjid'],
      alamat: ['alamat', 'alamat lengkap', 'jalan'],
      kelurahan: ['kelurahan', 'desa', 'kel/desa', 'kel'],
      kecamatan: ['kecamatan', 'kec'],
      status_tanah: ['status tanah', 'tanah', 'status_tanah'],
      luas_tanah: ['luas tanah', 'luas_tanah'],
      luas_bangunan: ['luas bangunan', 'luas_bangunan'],
      tahun_berdiri: ['tahun berdiri', 'thn berdiri', 'tahun', 'tahun_berdiri'],
      daya_tampung: ['daya tampung', 'kapasitas', 'jamaah', 'daya_tampung'],
      ketua_takmir: ['ketua takmir', 'takmir', 'pengurus', 'ketua', 'ketua_takmir'],
      no_hp_takmir: ['hp takmir', 'no hp', 'telepon', 'telp', 'wa', 'no_hp_takmir'],
      koordinat: ['koordinat', 'latlng', 'gps', 'lokasi'],
      status_verifikasi: ['status verifikasi', 'status', 'verifikasi', 'status_verifikasi']
    }
  };

  function normHeader(h) {
    return String(h || '').toLowerCase().replace(/[^a-z0-9/ ]+/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function excelSerialToDate(val) {
    if (val === null || val === undefined || val === '') return '';
    if (typeof val === 'number' && val > 25000 && val < 65000) {
      const d = new Date(Math.round((val - 25569) * 86400 * 1000));
      return d.toISOString().slice(0, 10);
    }
    const s = String(val).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (dmy) {
      return `${dmy[3]}-${String(dmy[2]).padStart(2, '0')}-${String(dmy[1]).padStart(2, '0')}`;
    }
    return s;
  }

  async function parseFile(file) {
    if (typeof XLSX === 'undefined') {
      throw new Error('Library SheetJS (XLSX) belum termuat. Periksa koneksi internet.');
    }
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array', cellDates: false });
    const firstSheet = wb.SheetNames[0];
    const ws = wb.Sheets[firstSheet];
    const rows = XLSX.utils.sheet_to_json(ws, { defval: '' });
    if (!rows.length) throw new Error('File tidak memiliki baris data.');
    const headers = Object.keys(rows[0]);
    return { sheetName: firstSheet, headers, rows };
  }

  function suggestMapping(moduleKey, fileHeaders, schemaFields) {
    const map = {};
    const modAliases = ALIASES[moduleKey] || {};
    const normMap = fileHeaders.map((h) => ({ raw: h, norm: normHeader(h) }));

    schemaFields.forEach((f) => {
      if (f.readonly) return;
      const candidates = [normHeader(f.key), normHeader(f.label)].concat((modAliases[f.key] || []).map(normHeader));
      let hit = normMap.find((hm) => candidates.includes(hm.norm));
      if (!hit) {
        hit = normMap.find((hm) => candidates.some((c) => c && c.length >= 4 && hm.norm.includes(c)));
      }
      map[f.key] = hit ? hit.raw : '';
    });
    return map;
  }

  function transformRows(rawRows, mapping, schemaFields) {
    const dateKeys = new Set(schemaFields.filter((f) => f.type === 'date').map((f) => f.key));
    const numKeys = new Set(schemaFields.filter((f) => f.type === 'number').map((f) => f.key));

    return rawRows.map((r) => {
      const obj = {};
      Object.keys(mapping).forEach((fieldKey) => {
        const col = mapping[fieldKey];
        if (!col) return;
        let v = r[col];
        if (dateKeys.has(fieldKey)) v = excelSerialToDate(v);
        else if (numKeys.has(fieldKey)) {
          const clean = String(v || '').replace(/[^0-9.-]/g, '');
          v = clean === '' ? '' : Number(clean);
        } else {
          v = v === null || v === undefined ? '' : String(v).trim();
        }
        obj[fieldKey] = v;
      });
      return obj;
    }).filter((obj) => Object.values(obj).some((v) => v !== '' && v !== null));
  }

  async function runChunkedImport(moduleKey, rows, mode, token, onProgress) {
    const chunkSize = 80;
    let totalInserted = 0;
    let totalSkipped = 0;

    for (let i = 0; i < rows.length; i += chunkSize) {
      const chunk = rows.slice(i, i + chunkSize);
      const res = await window.BIDIG_UTILS.apiPost({
        action: 'batch_import',
        token,
        module: moduleKey,
        mode,
        rows: chunk
      });
      if (!res.ok) throw new Error(res.error || 'Batch impor gagal.');
      totalInserted += res.inserted || 0;
      totalSkipped += res.skipped || 0;
      if (typeof onProgress === 'function') {
        onProgress(Math.min(i + chunk.length, rows.length), rows.length, totalInserted, totalSkipped);
      }
    }
    return { inserted: totalInserted, skipped: totalSkipped, total: rows.length };
  }

  function downloadTemplate(moduleKey, schemaFields) {
    const headers = schemaFields.filter((f) => !f.readonly).map((f) => f.key);
    const sample = {};
    headers.forEach((h) => { sample[h] = ''; });
    window.BIDIG_UTILS.downloadCsv(`template_impor_${moduleKey}.csv`, headers, [sample]);
  }

  return { parseFile, suggestMapping, transformRows, runChunkedImport, downloadTemplate };
})();
