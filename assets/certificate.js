/**
 * BIDIG — Client-Side Certificate Engine (PDF Landscape A4 + QR Code)
 * 100% diproses di browser menggunakan jsPDF + QRCodeJS tanpa kuota PDF server!
 */
window.BIDIG_CERT = (function () {
  function buildVerifyUrl(nomor, hash) {
    const base = new URL(window.BIDIG_CONFIG.INDEX_URL || 'index.html', window.location.href).href;
    const u = new URL(base);
    u.searchParams.set('verify', nomor || '');
    if (hash) u.searchParams.set('hash', hash);
    return u.toString();
  }

  function renderQrDataUrl(text) {
    return new Promise((resolve) => {
      if (typeof QRCode === 'undefined') return resolve(null);
      const holder = document.createElement('div');
      holder.style.position = 'fixed';
      holder.style.left = '-9999px';
      document.body.appendChild(holder);
      try {
        new QRCode(holder, {
          text: text,
          width: 240,
          height: 240,
          colorDark: '#064e3b',
          colorLight: '#ffffff',
          correctLevel: QRCode.CorrectLevel.M
        });
        setTimeout(() => {
          const canvas = holder.querySelector('canvas');
          const img = holder.querySelector('img');
          let dataUrl = null;
          if (canvas) dataUrl = canvas.toDataURL('image/png');
          else if (img && img.src) dataUrl = img.src;
          document.body.removeChild(holder);
          resolve(dataUrl);
        }, 120);
      } catch (e) {
        if (holder.parentNode) document.body.removeChild(holder);
        resolve(null);
      }
    });
  }

  async function generateCertificatePdf(record, settings, moduleKey) {
    if (!window.jspdf || !window.jspdf.jsPDF) {
      throw new Error('Library jsPDF belum termuat. Periksa koneksi internet.');
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' }); // 297 x 210
    const W = 297, H = 210;

    // Latar belakang lembut + bingkai ganda emerald & gold
    doc.setFillColor(253, 252, 248);
    doc.rect(0, 0, W, H, 'F');

    doc.setDrawColor(6, 95, 70);
    doc.setLineWidth(2.4);
    doc.rect(9, 9, W - 18, H - 18);

    doc.setDrawColor(180, 83, 9);
    doc.setLineWidth(0.7);
    doc.rect(13, 13, W - 26, H - 26);

    // Sudut ornamen segitiga kecil
    doc.setFillColor(6, 95, 70);
    doc.triangle(13, 13, 28, 13, 13, 28, 'F');
    doc.triangle(W - 13, 13, W - 28, 13, W - 13, 28, 'F');
    doc.triangle(13, H - 13, 28, H - 13, 13, H - 28, 'F');
    doc.triangle(W - 13, H - 13, W - 28, H - 13, W - 13, H - 28, 'F');

    // Kop Instansi
    doc.setTextColor(6, 95, 70);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text(String(settings.cert_kop_text || 'KEMENTERIAN AGAMA REPUBLIK INDONESIA').toUpperCase(), W / 2, 30, { align: 'center' });

    doc.setFontSize(11);
    doc.setTextColor(51, 65, 85);
    doc.setFont('helvetica', 'normal');
    doc.text(String(settings.instansi || 'Seksi Bimbingan Masyarakat Islam'), W / 2, 37, { align: 'center' });

    doc.setDrawColor(180, 83, 9);
    doc.setLineWidth(0.5);
    doc.line(70, 42, W - 70, 42);

    // Judul Sertifikat
    const programLabel = {
      BINWIN: 'BIMBINGAN PERKAWINAN (BINWIN)',
      BRUS: 'BIMBINGAN REMAJA USIA SEKOLAH (BRUS)',
      BRUN: 'BIMBINGAN REMAJA USIA NIKAH (BRUN)'
    }[String(moduleKey || record.modul || 'BINWIN').toUpperCase()] || 'BIMBINGAN KEAGAMAAN';

    doc.setFont('times', 'bold');
    doc.setFontSize(34);
    doc.setTextColor(6, 78, 59);
    doc.text('SERTIFIKAT', W / 2, 58, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    doc.setTextColor(71, 85, 105);
    doc.text(`Nomor: ${record.nomor_sertifikat || '-'}`, W / 2, 65, { align: 'center' });

    doc.setFontSize(12);
    doc.setTextColor(51, 65, 85);
    doc.text('Diberikan kepada:', W / 2, 79, { align: 'center' });

    // Nama Peserta
    doc.setFont('times', 'bolditalic');
    doc.setFontSize(28);
    doc.setTextColor(15, 23, 42);
    const nama = String(record.peserta_nama || 'Peserta');
    doc.text(nama, W / 2, 95, { align: 'center' });

    doc.setDrawColor(6, 95, 70);
    doc.setLineWidth(0.6);
    doc.line(82, 99, W - 82, 99);

    // Deskripsi
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11.5);
    doc.setTextColor(51, 65, 85);
    doc.text('Telah mengikuti dan menyelesaikan kegiatan', W / 2, 111, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(180, 83, 9);
    doc.text(programLabel, W / 2, 120, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(51, 65, 85);
    const detailLine = [
      record.kegiatan_judul ? `“${record.kegiatan_judul}”` : '',
      record.tanggal ? `Tanggal: ${window.BIDIG_UTILS.formatDateId(record.tanggal)}` : '',
      record.kua_unit || record.instansi_asal ? `Lokasi/Unit: ${record.kua_unit || record.instansi_asal}` : ''
    ].filter(Boolean).join('   •   ');
    doc.text(detailLine || '-', W / 2, 129, { align: 'center', maxWidth: 220 });

    if (record.meta_nama_pasangan) {
      doc.setFontSize(10.5);
      doc.text(`Pasangan Calon Pengantin: ${record.meta_nama_pasangan}`, W / 2, 136, { align: 'center' });
    }

    // QR Code di kiri bawah
    const verifyUrl = buildVerifyUrl(record.nomor_sertifikat, record.cert_qr_hash);
    const qrDataUrl = await renderQrDataUrl(verifyUrl);
    if (qrDataUrl) {
      doc.setFillColor(255, 255, 255);
      doc.rect(28, 148, 32, 32, 'F');
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.3);
      doc.rect(28, 148, 32, 32);
      doc.addImage(qrDataUrl, 'PNG', 30, 150, 28, 28);
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);
      doc.text('Pindai QR untuk validasi keaslian', 44, 185, { align: 'center' });
      doc.text(`Hash: ${record.cert_qr_hash || '-'}`, 44, 189, { align: 'center' });
    }

    // Tanda tangan di kanan bawah
    const signX = W - 75;
    const city = settings.cert_city || 'Surakarta';
    const tglStr = window.BIDIG_UTILS.formatDateId(record.tanggal || new Date().toISOString().slice(0, 10));
    doc.setFontSize(10.5);
    doc.setTextColor(30, 41, 59);
    doc.setFont('helvetica', 'normal');
    doc.text(`${city}, ${tglStr}`, signX, 152, { align: 'center' });
    doc.text(String(settings.cert_signer_title || 'Kepala Seksi Bimas Islam'), signX, 158, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.text(String(settings.cert_signer_name || 'Pejabat Penandatangan'), signX, 180, { align: 'center' });
    doc.setDrawColor(30, 41, 59);
    doc.setLineWidth(0.35);
    doc.line(signX - 35, 181.5, signX + 35, 181.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text(`NIP. ${settings.cert_signer_nip || '-'}`, signX, 186.5, { align: 'center' });

    const safeFile = String(record.peserta_nama || 'peserta').replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 40);
    doc.save(`Sertifikat_${moduleKey || 'BIDIG'}_${safeFile}.pdf`);
  }

  return { generateCertificatePdf, buildVerifyUrl };
})();
