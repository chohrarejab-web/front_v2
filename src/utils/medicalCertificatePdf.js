/**
 * Maw3idi — Official Tunisian A4 Medical Paper PDF Generator
 *
 * Matches the EXACT visual identity of DoctorOrdonnanceTab.jsx:
 * - Crisp white A4 medical paper (no heavy dark/teal blocks)
 * - 3-column bilingual FR / Center Medical Emblem / AR letterhead
 * - Double security divider (#032b43 + #00A896)
 * - Patient(e) + City/Date/Ref metadata strip
 * - Classical ℞ prescription layout OR centered serif Certificate / Bilan layout
 * - Real doctor stamp & signature images (or authentic blue oval Tunisian medical stamp)
 * - High-res QR verification block + Décret N° 93-1155 legal footer
 */

import { buildApiUrl } from '../services/api';

function safeFilePart(str, fallback = 'Document') {
  return (
    String(str || fallback)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9\u0600-\u06FF_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 42) || fallback
  );
}

function resolveMediaUrl(src) {
  if (!src || typeof src !== 'string') return null;
  if (src.startsWith('data:') || src.startsWith('http://') || src.startsWith('https://')) {
    return src;
  }
  if (src.startsWith('/api/')) {
    return buildApiUrl(src);
  }
  return src;
}

function loadImage(src) {
  return new Promise((resolve) => {
    const resolved = resolveMediaUrl(src);
    if (!resolved) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = resolved;
  });
}

function toArabicDoctorName(doctorName = '') {
  const clean = String(doctorName || '').trim();
  if (!clean) return 'د. طبيب مباشر';
  if (/[\u0600-\u06FF]/.test(clean)) return clean;
  if (/selim ben ali/i.test(clean)) return 'د. سليم بن علي';
  return clean.startsWith('Dr.') ? clean.replace(/^Dr\.?\s*/i, 'د. ') : `د. ${clean}`;
}

function toArabicSpecialty(spec = '') {
  const s = String(spec || '').toLowerCase();
  if (/[\u0600-\u06FF]/.test(spec)) return spec;
  if (s.includes('cardio')) return 'أخصائي في أمراض القلب والشرايين';
  if (s.includes('pédiat') || s.includes('pediat')) return 'أخصائي في طب الأطفال';
  if (s.includes('gynéco') || s.includes('gyneco')) return 'أخصائي في أمراض النساء والتوليد';
  if (s.includes('dermato')) return 'أخصائي في الأمراض الجلدية';
  if (s.includes('ophtalmo')) return 'أخصائي في طب العيون';
  if (s.includes('dent')) return 'طبيب أسنان';
  if (s.includes('général') || s.includes('general')) return 'طبيب عام';
  return 'طبيب مباشر';
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapTextLines(ctx, text, maxWidth) {
  const out = [];
  const paragraphs = String(text || '').replace(/\r\n/g, '\n').split('\n');
  for (const para of paragraphs) {
    if (!para.trim()) {
      out.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let line = '';
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > maxWidth && line) {
        out.push(line);
        line = w;
      } else {
        line = test;
      }
    }
    if (line) out.push(line);
  }
  return out;
}

/**
 * Draw the official Tunisian Ordonnance A4 Canvas (identical to DoctorOrdonnanceTab.jsx)
 */
async function renderOfficialMedicalA4Canvas(opts) {
  const W = 1240; // 150 DPI A4
  const H = 1754;
  const M = 76;
  const contentW = W - M * 2;
  const serifFont = 'Georgia, "Times New Roman", Cairo, serif';
  const sansFont = '"Plus Jakarta Sans", Cairo, "Segoe UI", Tahoma, Arial, sans-serif';
  const monoFont = '"JetBrains Mono", Consolas, monospace';

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // 1. Clean white medical paper background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  // Subtle top accent hairline (matches official paper frame)
  ctx.fillStyle = '#032b43';
  ctx.fillRect(0, 0, W, 6);

  // ════════════════════════════════════════════════════════════════════════
  // 2. BILINGUAL 3-COLUMN TUNISIAN LETTERHEAD (FR | EMBLEM | AR)
  // ════════════════════════════════════════════════════════════════════════
  const topY = 58;

  // LEFT (French Credentials)
  ctx.direction = 'ltr';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#032b43';
  ctx.font = `900 31px ${serifFont}`;
  ctx.fillText(opts.doctorName, M, topY + 26);

  ctx.fillStyle = '#00A896';
  ctx.font = `800 19px ${sansFont}`;
  ctx.fillText(opts.doctorSpecialty || 'Médecin Praticien', M, topY + 56);

  ctx.fillStyle = '#475569';
  ctx.font = `500 15.5px ${sansFont}`;
  ctx.fillText('Ancien Résident des Hôpitaux de Tunisie', M, topY + 84);
  ctx.fillText('Diplômé de la Faculté de Médecine', M, topY + 106);

  ctx.fillStyle = '#64748b';
  ctx.font = `600 14.5px ${sansFont}`;
  ctx.fillText(`N° Ordre des Médecins : ${opts.orderNumber || '14092'}`, M, topY + 134);

  // CENTER (Official Circular Medical Emblem)
  const cx = W / 2;
  const cy = topY + 62;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 44, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#032b43';
  ctx.stroke();

  // Inner teal ring
  ctx.beginPath();
  ctx.arc(cx, cy, 37, 0, Math.PI * 2);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = '#00A896';
  ctx.stroke();

  // Medical Cross + Caduceus Staff
  ctx.fillStyle = '#032b43';
  ctx.fillRect(cx - 5, cy - 22, 10, 44);
  ctx.fillRect(cx - 22, cy - 5, 44, 10);
  ctx.fillStyle = '#00A896';
  ctx.beginPath();
  ctx.arc(cx, cy, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#032b43';
  ctx.font = `900 12px ${sansFont}`;
  ctx.fillText('ORDRE MÉDICAL', cx, cy + 62);
  ctx.restore();

  // RIGHT (Arabic Credentials)
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#032b43';
  ctx.font = `900 32px ${sansFont}`;
  ctx.fillText(toArabicDoctorName(opts.doctorName), W - M, topY + 26);

  ctx.fillStyle = '#00A896';
  ctx.font = `800 19px ${sansFont}`;
  ctx.fillText(toArabicSpecialty(opts.doctorSpecialty), W - M, topY + 58);

  ctx.fillStyle = '#475569';
  ctx.font = `600 16px ${sansFont}`;
  ctx.fillText('مقيم سابق بمستشفيات تونس', W - M, topY + 86);
  ctx.fillText('متخرج من كلية الطب بتونس', W - M, topY + 110);

  ctx.fillStyle = '#64748b';
  ctx.font = `700 15px ${sansFont}`;
  ctx.fillText(`عمادة الأطباء رقم : ${opts.orderNumber || '14092'}`, W - M, topY + 136);

  // Double Security Divider Line (#032b43 thick + #00A896 thin)
  const divY = topY + 162;
  ctx.fillStyle = '#032b43';
  ctx.fillRect(M, divY, contentW, 3.5);
  ctx.fillStyle = '#00A896';
  ctx.fillRect(M, divY + 7, contentW, 1.8);

  // ════════════════════════════════════════════════════════════════════════
  // 3. PATIENT & CONSULTATION METADATA BANNER
  // ════════════════════════════════════════════════════════════════════════
  const metaY = divY + 26;
  const metaH = 58;
  drawRoundedRect(ctx, M, metaY, contentW, metaH, 12);
  ctx.fillStyle = '#f8fafc';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#e2e8f0';
  ctx.stroke();

  ctx.direction = 'ltr';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#475569';
  ctx.font = `700 19px ${sansFont}`;
  ctx.fillText('Patient(e) :', M + 20, metaY + 36);

  const labelW = ctx.measureText('Patient(e) : ').width;
  ctx.fillStyle = '#0f172a';
  ctx.font = `900 22px ${sansFont}`;
  ctx.fillText(String(opts.patientName || 'Patient').toUpperCase(), M + 20 + labelW, metaY + 36);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#334155';
  ctx.font = `600 17.5px ${sansFont}`;
  const cityLabel = opts.cabinetCity || 'Tunis';
  ctx.fillText(`${cityLabel}, le ${opts.formattedDate}   |   ${opts.refCode}`, W - M - 20, metaY + 36);

  // ════════════════════════════════════════════════════════════════════════
  // 4. DOCUMENT CORE (CLASSICAL ℞ ORDONNANCE OR OFFICIAL CERTIFICAT/BILAN)
  // ════════════════════════════════════════════════════════════════════════
  let y = metaY + metaH + 54;

  if (opts.mode === 'ORDONNANCE') {
    // Classical ℞ ligature header + gradient line
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#032b43';
    ctx.font = `italic 900 58px ${serifFont}`;
    ctx.fillText('℞', M, y);

    const grad = ctx.createLinearGradient(M + 68, y - 14, W - M, y - 14);
    grad.addColorStop(0, '#cbd5e1');
    grad.addColorStop(0.6, '#e2e8f0');
    grad.addColorStop(1, 'rgba(226,232,240,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(M + 68, y - 16, contentW - 68, 3);
    y += 42;

    // Classical Drug List matching DoctorOrdonnanceTab.jsx
    (opts.drugs || []).forEach((d, idx) => {
      if (y > H - 420) return;

      ctx.direction = 'ltr';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#032b43';
      ctx.font = `900 22px ${monoFont}`;
      ctx.fillText(`${idx + 1}.`, M + 6, y);

      ctx.fillStyle = '#0f172a';
      ctx.font = `900 23px ${sansFont}`;
      ctx.fillText(d.name || d.drug || 'Médicament', M + 46, y);

      y += 32;
      ctx.fillStyle = '#334155';
      ctx.font = `600 19px ${sansFont}`;
      const posoParts = [];
      if (d.dose || d.posology) posoParts.push(`Posologie : ${d.dose || d.posology}`);
      if (d.duration) posoParts.push(`Pendant ${d.duration}`);
      ctx.fillText(`↳ ${posoParts.join(' — ') || 'Selon prescription médicale'}`, M + 46, y);

      if (d.moment) {
        y += 26;
        ctx.fillStyle = '#64748b';
        ctx.font = `italic 500 17.5px ${sansFont}`;
        ctx.fillText(`↳ ${d.moment}`, M + 46, y);
      }

      y += 20;
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(M + 6, y, contentW - 12, 1.5);
      y += 32;
    });

    // Medical Advice Box (if present)
    if (opts.medicalAdvice) {
      y += 8;
      ctx.font = `italic 600 18.5px ${sansFont}`;
      const advLines = wrapTextLines(ctx, opts.medicalAdvice, contentW - 54);
      const boxH = 56 + advLines.length * 28;
      drawRoundedRect(ctx, M, y, contentW, boxH, 14);
      ctx.fillStyle = '#f8fafc';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#e2e8f0';
      ctx.stroke();

      ctx.direction = opts.isAr ? 'rtl' : 'ltr';
      ctx.textAlign = opts.isAr ? 'right' : 'left';
      ctx.fillStyle = '#0f172a';
      ctx.font = `800 18px ${sansFont}`;
      ctx.fillText(
        opts.isAr ? '📌 نصائح وإرشادات طبية :' : '📌 Recommandations & Conseils Hygiéno-Diététiques :',
        opts.isAr ? W - M - 22 : M + 22,
        y + 32
      );

      ctx.fillStyle = '#475569';
      ctx.font = `italic 600 18px ${sansFont}`;
      advLines.forEach((ln, i) => {
        ctx.fillText(ln, opts.isAr ? W - M - 30 : M + 30, y + 64 + i * 28);
      });
    }
  } else {
    // OFFICIAL CERTIFICATE OR BILAN DESIGN (Same elegant white medical paper!)
    ctx.direction = opts.isAr ? 'rtl' : 'ltr';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#032b43';
    ctx.font = `900 32px ${opts.isAr ? sansFont : serifFont}`;
    ctx.fillText(opts.docTitle.toUpperCase(), W / 2, y);

    // Subtle centered teal underline
    ctx.fillStyle = '#00A896';
    ctx.fillRect(W / 2 - 120, y + 14, 240, 3.5);
    y += 66;

    // Optional checklist items (for BILAN)
    if (Array.isArray(opts.bulletItems) && opts.bulletItems.length > 0) {
      ctx.direction = opts.isAr ? 'rtl' : 'ltr';
      ctx.textAlign = opts.isAr ? 'right' : 'left';
      if (opts.bulletHeading) {
        ctx.fillStyle = '#032b43';
        ctx.font = `900 21px ${sansFont}`;
        ctx.fillText(opts.bulletHeading, opts.isAr ? W - M : M, y);
        y += 38;
      }

      opts.bulletItems.forEach((item, idx) => {
        if (y > H - 430) return;
        ctx.fillStyle = '#032b43';
        ctx.font = `900 20px ${monoFont}`;
        const numX = opts.isAr ? W - M - 8 : M + 8;
        const txtX = opts.isAr ? W - M - 48 : M + 48;
        ctx.fillText(`${idx + 1}.`, numX, y);
        ctx.fillStyle = '#0f172a';
        ctx.font = `700 21px ${sansFont}`;
        ctx.fillText(item.title, txtX, y);

        y += 16;
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(M + 6, y, contentW - 12, 1.2);
        y += 32;
      });
      y += 20;
    }

    // Formal Certificate Body Text
    if (opts.bodyText) {
      ctx.direction = opts.isAr ? 'rtl' : 'ltr';
      ctx.textAlign = opts.isAr ? 'right' : 'left';
      ctx.fillStyle = '#1e293b';
      ctx.font = `600 23px ${opts.isAr ? sansFont : serifFont}`;
      const lines = wrapTextLines(ctx, opts.bodyText, contentW - 24);
      for (const ln of lines) {
        if (y > H - 390) break;
        if (!ln) {
          y += 22;
          continue;
        }
        ctx.fillText(ln, opts.isAr ? W - M - 12 : M + 12, y);
        y += 40;
      }
    }
  }

  // ════════════════════════════════════════════════════════════════════════
  // 5. AUTHENTIC SEAL, REAL SIGNATURE & QR CODE FOOTER (IDENTICAL TO ORDONNANCE)
  // ════════════════════════════════════════════════════════════════════════
  const footerTop = H - 340;
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(M, footerTop, contentW, 2.5);

  // Left: QR Code with teal border + Legal Text
  const qrY = footerTop + 26;
  if (opts.qrDataUrl) {
    const qrImg = await loadImage(opts.qrDataUrl);
    if (qrImg) {
      drawRoundedRect(ctx, M, qrY, 118, 118, 12);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#00A896';
      ctx.stroke();
      ctx.drawImage(qrImg, M + 7, qrY + 7, 104, 104);
    }
  }

  const qrTxtX = opts.qrDataUrl ? M + 136 : M;
  ctx.direction = 'ltr';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#059669';
  ctx.font = `900 17px ${sansFont}`;
  ctx.fillText('✓', qrTxtX, qrY + 30);

  ctx.fillStyle = '#0f172a';
  ctx.font = `900 17px ${sansFont}`;
  ctx.fillText(
    opts.mode === 'ORDONNANCE' ? 'Ordonnance Médicale Certifiée' : 'Document Médical Certifié',
    qrTxtX + 20,
    qrY + 30
  );

  ctx.fillStyle = '#475569';
  ctx.font = `700 14.5px ${monoFont}`;
  ctx.fillText(`Réf : ${opts.refCode}`, qrTxtX, qrY + 58);

  ctx.fillStyle = '#64748b';
  ctx.font = `500 13.5px ${sansFont}`;
  ctx.fillText('Conforme au Décret N° 93-1155 du Code de Déontologie Médicale', qrTxtX, qrY + 84);
  ctx.fillText('Plateforme Nationale Maw3idi · Protection INPDP (Loi 2004-63)', qrTxtX, qrY + 104);

  // Right: Real Doctor Stamp & Signature (or Authentic Blue Oval Tunisian Stamp)
  const sigCenterX = W - M - 165;
  ctx.direction = 'ltr';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#64748b';
  ctx.font = `700 15.5px ${sansFont}`;
  ctx.fillText('Signature & Cachet du Praticien', sigCenterX, qrY + 12);

  const [stampImg, sigImg] = await Promise.all([
    loadImage(opts.doctorStamp),
    loadImage(opts.doctorSignature)
  ]);

  if (stampImg) {
    const scale = Math.min(230 / stampImg.width, 120 / stampImg.height, 1);
    const dw = stampImg.width * scale;
    const dh = stampImg.height * scale;
    ctx.save();
    ctx.globalAlpha = 0.88;
    ctx.drawImage(stampImg, sigCenterX - dw / 2, qrY + 24 + (110 - dh) / 2, dw, dh);
    ctx.restore();
  } else {
    // Authentic Blue Oval Tunisian Medical Stamp (exact match to DoctorOrdonnanceTab fallback)
    ctx.save();
    ctx.translate(sigCenterX, qrY + 82);
    ctx.rotate(-0.05);
    ctx.strokeStyle = '#1e40af';
    ctx.fillStyle = '#1e40af';
    ctx.globalAlpha = 0.85;

    ctx.beginPath();
    ctx.setLineDash([7, 5]);
    ctx.lineWidth = 2.5;
    ctx.ellipse(0, 0, 128, 56, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.lineWidth = 1.2;
    ctx.ellipse(0, 0, 120, 49, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = `900 11px ${sansFont}`;
    ctx.fillText('★ RÉPUBLIQUE TUNISIENNE ★', 0, -24);
    ctx.font = `900 15.5px ${sansFont}`;
    ctx.fillText(String(opts.doctorName || '').toUpperCase().slice(0, 26), 0, -2);
    ctx.font = `700 12px ${sansFont}`;
    ctx.fillText(String(opts.doctorSpecialty || 'Médecin').slice(0, 30), 0, 16);
    ctx.font = `600 11px ${sansFont}`;
    ctx.fillText(`Ordre N° ${opts.orderNumber || '14092'} · ${cityLabel}`, 0, 33);
    ctx.restore();
  }

  if (sigImg) {
    const scale = Math.min(210 / sigImg.width, 96 / sigImg.height, 1);
    const dw = sigImg.width * scale;
    const dh = sigImg.height * scale;
    ctx.drawImage(sigImg, sigCenterX - dw / 2, qrY + 34 + (90 - dh) / 2, dw, dh);
  }

  // ════════════════════════════════════════════════════════════════════════
  // 6. CLINIC CONTACT BOTTOM FOOTER
  // ════════════════════════════════════════════════════════════════════════
  const bottomLineY = H - 122;
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(M, bottomLineY, contentW, 1.5);

  ctx.direction = 'ltr';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#334155';
  ctx.font = `700 15px ${sansFont}`;
  ctx.fillText(opts.cabinetAddress || 'Cabinet Médical, Tunisie', W / 2, bottomLineY + 28);

  ctx.fillStyle = '#64748b';
  ctx.font = `600 14px ${sansFont}`;
  ctx.fillText(
    `Tél : ${opts.cabinetPhone || '+216 71 000 000'}  ·  Plateforme Maw3idi (maw3iditn.com)`,
    W / 2,
    bottomLineY + 52
  );

  ctx.fillStyle = '#94a3b8';
  ctx.font = `500 12.5px ${sansFont}`;
  ctx.fillText(
    opts.mode === 'ORDONNANCE'
      ? 'Document officiel original réservé à la délivrance en officine pharmaceutique agréée en République Tunisienne.'
      : 'Document médical officiel établi par le praticien traitant en République Tunisienne.',
    W / 2,
    bottomLineY + 74
  );

  return canvas;
}

/**
 * Generate & download an official Tunisian Medical Certificate or Lab Request PDF
 */
export async function downloadMedicalCertificatePdf({
  type = 'ARRET_TRAVAIL',
  docTitle,
  bodyText,
  bulletHeading = '',
  bulletItems = [],
  patientName = 'Patient',
  doctorName = 'Médecin Praticien',
  doctorSpecialty = '',
  orderNumber = '14092',
  cabinetAddress = '',
  cabinetPhone = '',
  cabinetCity = 'Tunis',
  doctorSignature = null,
  doctorStamp = null,
  isAr = false
}) {
  const [{ jsPDF }, QRCode] = await Promise.all([
    import('jspdf'),
    import('qrcode')
  ]);

  const refCode = `CERT-${Date.now().toString().slice(-6)}`;
  const formattedDate = new Date().toLocaleDateString('fr-TN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

  let qrDataUrl = null;
  try {
    qrDataUrl = await QRCode.toDataURL(`https://maw3iditn.com/verify/${refCode}`, {
      width: 240,
      margin: 1
    });
  } catch {}

  const canvas = await renderOfficialMedicalA4Canvas({
    mode: 'CERTIFICAT',
    docTitle,
    bodyText,
    bulletHeading,
    bulletItems,
    patientName,
    doctorName,
    doctorSpecialty,
    orderNumber,
    cabinetAddress,
    cabinetPhone,
    cabinetCity,
    doctorSignature,
    doctorStamp,
    formattedDate,
    refCode,
    qrDataUrl,
    isAr
  });

  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, 210, 297, undefined, 'FAST');

  const displayDate = new Date().toLocaleDateString('fr-FR').replace(/\//g, '-');
  const fileName = `${safeFilePart(type, 'Certificat')}_${safeFilePart(patientName, 'Patient')}_${displayDate}.pdf`;
  pdf.save(fileName);
  return { fileName, refCode };
}

/**
 * Generate & download a Quick Official Prescription PDF matching DoctorOrdonnanceTab.jsx
 */
export async function downloadQuickPrescriptionPdf({
  prescriptionId,
  verifyUrl,
  drugs = [],
  medicalAdvice = '',
  patientName = 'Patient',
  doctorName = 'Médecin Praticien',
  doctorSpecialty = '',
  orderNumber = '14092',
  cabinetAddress = '',
  cabinetPhone = '',
  cabinetCity = 'Tunis',
  doctorSignature = null,
  doctorStamp = null,
  isAr = false
}) {
  const [{ jsPDF }, QRCode] = await Promise.all([
    import('jspdf'),
    import('qrcode')
  ]);

  const refCode = prescriptionId || `ORD-${Date.now().toString().slice(-6)}`;
  const formattedDate = new Date().toLocaleDateString('fr-TN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

  let qrDataUrl = null;
  try {
    qrDataUrl = await QRCode.toDataURL(verifyUrl || `https://maw3iditn.com/verify/${refCode}`, {
      width: 240,
      margin: 1
    });
  } catch {}

  const canvas = await renderOfficialMedicalA4Canvas({
    mode: 'ORDONNANCE',
    docTitle: 'Ordonnance Médicale',
    drugs,
    medicalAdvice,
    patientName,
    doctorName,
    doctorSpecialty,
    orderNumber,
    cabinetAddress,
    cabinetPhone,
    cabinetCity,
    doctorSignature,
    doctorStamp,
    formattedDate,
    refCode,
    qrDataUrl,
    isAr
  });

  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, 210, 297, undefined, 'FAST');

  const displayDate = new Date().toLocaleDateString('fr-FR').replace(/\//g, '-');
  const fileName = `Ordonnance_${safeFilePart(patientName, 'Patient')}_${displayDate}.pdf`;
  pdf.save(fileName);
  return { fileName };
}
