/**
 * Maw3idi — Official A4 PDF Generator for Tunisian Medical Certificates,
 * Lab/Imaging Requests (Bilans), and Quick QR Prescriptions.
 *
 * Lazily imports jsPDF & qrcode on demand (0 KB initial bundle impact).
 */

const ARABIC_REGEX = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;

function hasArabic(text = '') {
  return ARABIC_REGEX.test(String(text || ''));
}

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

/**
 * Draw doctor letterhead + patient banner + body + signature into A4 Vector PDF (FR/Latin)
 */
function buildVectorDocumentPdf(jsPDF, opts) {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const margin = 16;
  const contentW = pageW - margin * 2;

  // Top medical header bar
  pdf.setFillColor(0, 168, 150);
  pdf.rect(0, 0, pageW, 30, 'F');

  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(13.5);
  pdf.text(opts.doctorName, margin, 11.5);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.8);
  pdf.text(opts.doctorSpecialty || 'Medecin Praticien', margin, 17.5);
  const metaLine = [opts.cabinetAddress, opts.cabinetPhone].filter(Boolean).join('  |  ');
  if (metaLine) {
    pdf.setFontSize(7.8);
    pdf.text(pdf.splitTextToSize(metaLine, contentW - 42)[0] || '', margin, 23.5);
  }

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  pdf.text('Maw3idi', pageW - margin, 12, { align: 'right' });
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.8);
  pdf.text(`Date : ${opts.displayDate}`, pageW - margin, 18.5, { align: 'right' });
  if (opts.refCode) {
    pdf.text(`Ref : ${opts.refCode}`, pageW - margin, 24, { align: 'right' });
  }

  let y = 42;

  // Document Title Banner
  pdf.setFillColor(11, 23, 42);
  pdf.roundedRect(margin, y, contentW, 11, 2.5, 2.5, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(11.5);
  pdf.text(opts.docTitle.toUpperCase(), pageW / 2, y + 7.2, { align: 'center' });
  y += 18;

  // Patient Box
  pdf.setFillColor(240, 253, 250);
  pdf.setDrawColor(153, 246, 228);
  pdf.setLineWidth(0.4);
  pdf.roundedRect(margin, y, contentW, 18, 2.5, 2.5, 'FD');

  pdf.setTextColor(0, 127, 115);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7.8);
  pdf.text('PATIENT(E)', margin + 4, y + 5.8);

  pdf.setTextColor(15, 23, 42);
  pdf.setFontSize(10.5);
  pdf.text(opts.patientName, margin + 4, y + 12.2);

  if (opts.patientMeta) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8.5);
    pdf.setTextColor(71, 85, 105);
    pdf.text(opts.patientMeta, pageW - margin - 4, y + 12.2, { align: 'right' });
  }
  y += 26;

  // Structured sections (e.g., drugs list OR lab checklist OR certificate body)
  if (Array.isArray(opts.bulletItems) && opts.bulletItems.length > 0) {
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9.2);
    pdf.setTextColor(0, 127, 115);
    if (opts.bulletHeading) {
      pdf.text(opts.bulletHeading, margin, y);
      y += 6.5;
    }

    opts.bulletItems.forEach((item, idx) => {
      if (y > pageH - 48) {
        pdf.addPage();
        y = 22;
      }
      pdf.setFillColor(248, 250, 252);
      pdf.setDrawColor(226, 232, 240);
      const subLines = item.sub ? pdf.splitTextToSize(item.sub, contentW - 14) : [];
      const boxH = 9 + subLines.length * 4.6;
      pdf.roundedRect(margin, y, contentW, boxH, 2, 2, 'FD');

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(10);
      pdf.setTextColor(15, 23, 42);
      pdf.text(`${idx + 1}. ${item.title}`, margin + 4, y + 6);

      if (subLines.length > 0) {
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(8.6);
        pdf.setTextColor(71, 85, 105);
        subLines.forEach((sl, sIdx) => {
          pdf.text(sl, margin + 8, y + 11.2 + sIdx * 4.6);
        });
      }
      y += boxH + 3.2;
    });
    y += 4;
  }

  // Body paragraphs
  if (opts.bodyText) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(10.5);
    pdf.setTextColor(30, 41, 59);
    const paras = String(opts.bodyText).replace(/\r\n/g, '\n').split('\n');
    for (const p of paras) {
      if (!p.trim()) {
        y += 4;
        continue;
      }
      const lines = pdf.splitTextToSize(p, contentW - 2);
      for (const l of lines) {
        if (y > pageH - 46) {
          pdf.addPage();
          y = 22;
        }
        pdf.text(l, margin + 1, y);
        y += 6.2;
      }
    }
  }

  // Optional QR Code + Signature Block at bottom
  const bottomY = Math.max(y + 10, pageH - 54);
  if (bottomY > pageH - 44) {
    pdf.addPage();
  }
  const blockY = bottomY > pageH - 44 ? 26 : bottomY;

  if (opts.qrDataUrl) {
    try {
      pdf.addImage(opts.qrDataUrl, 'PNG', margin, blockY, 26, 26);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(7.5);
      pdf.setTextColor(0, 127, 115);
      pdf.text('VERIFICATION PHARMACIE (QR)', margin + 30, blockY + 7);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7.2);
      pdf.setTextColor(100, 116, 139);
      pdf.text(`Code : ${opts.refCode || 'MAW3IDI'}`, margin + 30, blockY + 12.5);
      pdf.text('Scannez pour verifier l\'authenticite', margin + 30, blockY + 17.5);
    } catch {}
  }

  // Signature box on right
  pdf.setFillColor(248, 250, 252);
  pdf.setDrawColor(203, 213, 225);
  pdf.roundedRect(pageW - margin - 72, blockY, 72, 26, 2.5, 2.5, 'FD');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7.6);
  pdf.setTextColor(0, 127, 115);
  pdf.text('CACHET & SIGNATURE', pageW - margin - 36, blockY + 6, { align: 'center' });
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9.8);
  pdf.setTextColor(15, 23, 42);
  pdf.text(opts.doctorName, pageW - margin - 36, blockY + 14.5, { align: 'center' });
  pdf.setFont('helvetica', 'italic');
  pdf.setFontSize(7.4);
  pdf.setTextColor(100, 116, 139);
  pdf.text(`Fait le ${opts.displayDate}`, pageW - margin - 36, blockY + 21.5, { align: 'center' });

  // Footer
  const total = pdf.internal.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    pdf.setPage(p);
    pdf.setDrawColor(226, 232, 240);
    pdf.line(margin, pageH - 14, pageW - margin, pageH - 14);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.4);
    pdf.setTextColor(100, 116, 139);
    pdf.text('Maw3idi e-Sante Tunisie — Document medical etabli par le praticien traitant', margin, pageH - 9);
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(0, 127, 115);
    pdf.text(`Page ${p} / ${total}`, pageW - margin, pageH - 9, { align: 'right' });
  }

  return pdf;
}

/**
 * High-DPI Arabic/RTL Canvas A4 PDF builder (native browser Arabic shaping)
 */
function buildArabicDocumentPdf(jsPDF, opts) {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const W = 1240;
  const H = 1754;
  const M = 76;
  const contentW = W - M * 2;
  const fontStack = 'Cairo, "Segoe UI", Tahoma, Arial, sans-serif';

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  // Header
  ctx.fillStyle = '#00A896';
  ctx.fillRect(0, 0, W, 165);
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 36px ${fontStack}`;
  ctx.fillText(opts.doctorName, W - M, 66);
  ctx.font = `600 22px ${fontStack}`;
  ctx.fillStyle = '#ccfbf1';
  ctx.fillText(`${opts.doctorSpecialty || 'طبيب مباشر'}  •  ${opts.displayDate}`, W - M, 118);

  // Title Bar
  ctx.fillStyle = '#0B172A';
  ctx.fillRect(M, 200, contentW, 66);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = `900 29px ${fontStack}`;
  ctx.fillText(opts.docTitle, W / 2, 244);

  // Patient Box
  ctx.fillStyle = '#f0fdfa';
  ctx.strokeStyle = '#99f6e4';
  ctx.lineWidth = 2;
  ctx.fillRect(M, 290, contentW, 96);
  ctx.strokeRect(M, 290, contentW, 96);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#0f172a';
  ctx.font = `800 27px ${fontStack}`;
  ctx.fillText(`المريض(ة): ${opts.patientName}`, W - M - 24, 342);
  if (opts.patientMeta) {
    ctx.fillStyle = '#475569';
    ctx.font = `600 20px ${fontStack}`;
    ctx.fillText(opts.patientMeta, W - M - 24, 376);
  }

  let y = 440;

  // Bullet items (drugs or lab checklist)
  if (Array.isArray(opts.bulletItems) && opts.bulletItems.length > 0) {
    if (opts.bulletHeading) {
      ctx.fillStyle = '#007F73';
      ctx.font = `800 24px ${fontStack}`;
      ctx.fillText(opts.bulletHeading, W - M, y);
      y += 42;
    }
    opts.bulletItems.forEach((item, idx) => {
      if (y > H - 310) return;
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2;
      const boxH = item.sub ? 86 : 56;
      ctx.fillRect(M, y, contentW, boxH);
      ctx.strokeRect(M, y, contentW, boxH);

      ctx.fillStyle = '#0f172a';
      ctx.font = `800 24px ${fontStack}`;
      ctx.fillText(`${idx + 1}. ${item.title}`, W - M - 20, y + 36);
      if (item.sub) {
        ctx.fillStyle = '#475569';
        ctx.font = `600 20px ${fontStack}`;
        ctx.fillText(item.sub, W - M - 26, y + 70);
      }
      y += boxH + 14;
    });
    y += 18;
  }

  // Body lines with word wrapping
  if (opts.bodyText) {
    ctx.fillStyle = '#1e293b';
    ctx.font = `600 25px ${fontStack}`;
    const paras = String(opts.bodyText).replace(/\r\n/g, '\n').split('\n');
    for (const para of paras) {
      if (!para.trim()) {
        y += 24;
        continue;
      }
      const words = para.split(/\s+/);
      let line = '';
      for (const w of words) {
        const test = line ? `${line} ${w}` : w;
        if (ctx.measureText(test).width > contentW - 24 && line) {
          ctx.fillText(line, W - M - 10, y);
          y += 42;
          line = w;
        } else {
          line = test;
        }
      }
      if (line) {
        ctx.fillText(line, W - M - 10, y);
        y += 42;
      }
    }
  }

  // Signature box
  const sigY = H - 235;
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.fillRect(M, sigY, 440, 120);
  ctx.strokeRect(M, sigY, 440, 120);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#007F73';
  ctx.font = `800 19px ${fontStack}`;
  ctx.fillText('ختم وتوقيع الطبيب المباشر', M + 220, sigY + 34);
  ctx.fillStyle = '#0f172a';
  ctx.font = `900 24px ${fontStack}`;
  ctx.fillText(opts.doctorName, M + 220, sigY + 72);
  ctx.fillStyle = '#64748b';
  ctx.font = `600 18px ${fontStack}`;
  ctx.fillText(`حرر بتاريخ ${opts.displayDate}`, M + 220, sigY + 104);

  // Footer
  ctx.strokeStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.moveTo(M, H - 72);
  ctx.lineTo(W - M, H - 72);
  ctx.stroke();
  ctx.textAlign = 'right';
  ctx.fillStyle = '#64748b';
  ctx.font = `600 18px ${fontStack}`;
  ctx.fillText('منصة موعدي الصحية (Maw3idi) — وثيقة طبية صادرة عن الطبيب المباشر', W - M, H - 38);

  pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, 210, 297, undefined, 'FAST');

  // Overlay crisp QR code directly on PDF if provided
  if (opts.qrDataUrl) {
    try {
      pdf.addImage(opts.qrDataUrl, 'PNG', 166, 250, 28, 28);
    } catch {}
  }

  return pdf;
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
  patientMeta = '',
  doctorName = 'Médecin Praticien',
  doctorSpecialty = '',
  cabinetAddress = '',
  cabinetPhone = '',
  isAr = false
}) {
  const { jsPDF } = await import('jspdf');
  const displayDate = new Date().toLocaleDateString('fr-FR');
  const refCode = `CERT-${Date.now().toString().slice(-6)}`;

  const opts = {
    docTitle,
    bodyText,
    bulletHeading,
    bulletItems,
    patientName,
    patientMeta,
    doctorName,
    doctorSpecialty,
    cabinetAddress,
    cabinetPhone,
    displayDate,
    refCode
  };

  const combined = `${docTitle} ${bodyText} ${patientName} ${doctorName}`;
  const pdf = (isAr || hasArabic(combined))
    ? buildArabicDocumentPdf(jsPDF, opts)
    : buildVectorDocumentPdf(jsPDF, opts);

  const fileName = `${safeFilePart(type, 'Certificat')}_${safeFilePart(patientName, 'Patient')}_${displayDate.replace(/\//g, '-')}.pdf`;
  pdf.save(fileName);
  return { fileName, refCode };
}

/**
 * Generate & download a Quick Official Prescription PDF with QR Verification Code
 */
export async function downloadQuickPrescriptionPdf({
  prescriptionId,
  verifyUrl,
  drugs = [],
  medicalAdvice = '',
  patientName = 'Patient',
  patientMeta = '',
  doctorName = 'Médecin Praticien',
  doctorSpecialty = '',
  cabinetAddress = '',
  cabinetPhone = '',
  isAr = false
}) {
  const [{ jsPDF }, QRCode] = await Promise.all([
    import('jspdf'),
    import('qrcode')
  ]);

  let qrDataUrl = null;
  try {
    qrDataUrl = await QRCode.toDataURL(verifyUrl || `https://maw3iditn.com/verify/${prescriptionId}`, {
      width: 240,
      margin: 1
    });
  } catch {}

  const displayDate = new Date().toLocaleDateString('fr-FR');
  const bulletItems = (drugs || []).map((d) => ({
    title: d.name || d.drug || 'Médicament',
    sub: [d.dose || d.posology, d.moment, d.duration].filter(Boolean).join(' • ')
  }));

  const opts = {
    docTitle: isAr ? 'وصفة طبية إلكترونية' : 'Ordonnance Médicale',
    bulletHeading: isAr ? 'الأدوية الموصوفة:' : 'TRAITEMENT PRESCRIT :',
    bulletItems,
    bodyText: medicalAdvice ? `${isAr ? 'نصائح وإرشادات:' : 'Recommandations :'}\n${medicalAdvice}` : '',
    patientName,
    patientMeta,
    doctorName,
    doctorSpecialty,
    cabinetAddress,
    cabinetPhone,
    displayDate,
    refCode: prescriptionId || `ORD-${Date.now().toString().slice(-6)}`,
    qrDataUrl
  };

  const combined = `${patientName} ${doctorName} ${medicalAdvice} ${bulletItems.map(i => `${i.title} ${i.sub}`).join(' ')}`;
  const pdf = (isAr || hasArabic(combined))
    ? buildArabicDocumentPdf(jsPDF, opts)
    : buildVectorDocumentPdf(jsPDF, opts);

  const fileName = `Ordonnance_${safeFilePart(patientName, 'Patient')}_${displayDate.replace(/\//g, '-')}.pdf`;
  pdf.save(fileName);
  return { fileName };
}
