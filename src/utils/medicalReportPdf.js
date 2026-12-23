/**
 * Maw3idi — Official Medical Report PDF Generator (A4)
 *
 * Lazily loads jsPDF on demand (0 KB initial bundle impact) so doctors can
 * download generated EHR reports and uploaded .txt medical files directly as
 * styled, multi-page A4 PDF documents.
 *
 * Supports both Latin/French (native vector PDF text) and Arabic/RTL
 * (high-DPI browser-shaped Canvas pages embedded into A4 PDF so Arabic glyphs
 * render cleanly without external 500 KB TTF bundles).
 */

const ARABIC_REGEX = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;

function hasArabicText(text = '') {
  return ARABIC_REGEX.test(String(text || ''));
}

export function decodeTextDataUrl(dataUrl = '') {
  if (!dataUrl || typeof dataUrl !== 'string') return '';
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return '';
    const meta = dataUrl.slice(0, commaIdx);
    const payload = dataUrl.slice(commaIdx + 1);
    if (meta.includes(';base64')) {
      const binary = atob(payload);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return new TextDecoder('utf-8').decode(bytes);
    }
    return decodeURIComponent(payload);
  } catch {
    return '';
  }
}

export function isPlainTextAttachment(doc) {
  if (!doc) return false;
  const url = String(doc.fileUrl || '').toLowerCase();
  const name = String(doc.fileName || '').toLowerCase();
  return url.startsWith('data:text/plain') || name.endsWith('.txt');
}

function buildSafePdfFilename(title, date) {
  const cleanTitle = String(title || 'Compte_Rendu')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9\u0600-\u06FF_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48) || 'Compte_Rendu';
  const cleanDate = String(date || new Date().toLocaleDateString('fr-FR'))
    .replace(/[\/\\\s:]+/g, '-')
    .replace(/[^a-zA-Z0-9-]/g, '');
  return `CR_${cleanTitle}_${cleanDate || 'document'}.pdf`;
}

/**
 * Vector PDF builder for French / Latin documents (fast, selectable text, multi-page)
 */
function buildVectorMedicalPdf(jsPDF, data) {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const margin = 15;
  const contentW = pageW - margin * 2;
  const footerReserve = 24;

  const drawHeader = (isFirstPage) => {
    // Top teal banner
    pdf.setFillColor(0, 168, 150);
    pdf.rect(0, 0, pageW, isFirstPage ? 30 : 16, 'F');

    pdf.setTextColor(255, 255, 255);
    if (isFirstPage) {
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(14);
      pdf.text('COMPTE-RENDU MEDICAL OFFICIEL', margin, 12);

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8.5);
      pdf.text('PLATEFORME E-SANTE MAW3IDI  |  DOSSIER MEDICAL ELECTRONIQUE (EHR)', margin, 18.5);
      pdf.text(`Ref: ${data.docId}   •   Date d'examen: ${data.date}`, margin, 24.5);

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(10);
      pdf.text('Maw3idi', pageW - margin, 13, { align: 'right' });
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8);
      pdf.text('maw3iditn.com', pageW - margin, 18.5, { align: 'right' });
    } else {
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(10);
      pdf.text(`COMPTE-RENDU MEDICAL — ${data.title}`, margin, 10.5);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8);
      pdf.text(`Patient: ${data.patientName}`, pageW - margin, 10.5, { align: 'right' });
    }
  };

  drawHeader(true);

  let y = 37;

  // Info Card (Patient + Cabinet)
  pdf.setFillColor(240, 253, 250);
  pdf.setDrawColor(153, 246, 228);
  pdf.setLineWidth(0.4);
  pdf.roundedRect(margin, y, contentW, 34, 3, 3, 'FD');

  const colMid = margin + contentW / 2 + 2;

  // Left column: Patient
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8);
  pdf.setTextColor(0, 127, 115);
  pdf.text('INFORMATIONS PATIENT', margin + 4, y + 6.5);

  pdf.setTextColor(15, 23, 42);
  pdf.setFontSize(9.5);
  pdf.text(data.patientName, margin + 4, y + 12.5);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.2);
  pdf.setTextColor(51, 65, 85);
  pdf.text(`Age / Sexe : ${data.ageGender}`, margin + 4, y + 18.5);
  pdf.text(`Groupe Sanguin : ${data.bloodGroup}`, margin + 4, y + 24);
  const allergyLine = pdf.splitTextToSize(`Allergies : ${data.allergies}`, contentW / 2 - 8)[0] || '';
  pdf.text(allergyLine, margin + 4, y + 29.5);

  // Vertical divider
  pdf.setDrawColor(203, 213, 225);
  pdf.line(colMid - 3, y + 4, colMid - 3, y + 30);

  // Right column: Praticien & Examen
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8);
  pdf.setTextColor(0, 127, 115);
  pdf.text('PRATICIEN & ETABLISSEMENT', colMid, y + 6.5);

  pdf.setTextColor(15, 23, 42);
  pdf.setFontSize(9.5);
  pdf.text(data.doctorName, colMid, y + 12.5);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.2);
  pdf.setTextColor(51, 65, 85);
  const labLine = pdf.splitTextToSize(`Etablissement : ${data.lab}`, contentW / 2 - 6)[0] || '';
  pdf.text(labLine, colMid, y + 18.5);
  const titleLine = pdf.splitTextToSize(`Examen : ${data.title}`, contentW / 2 - 6)[0] || '';
  pdf.text(titleLine, colMid, y + 24);
  pdf.text(`Date : ${data.date}`, colMid, y + 29.5);

  y += 42;

  // Section heading
  pdf.setFillColor(11, 23, 42);
  pdf.roundedRect(margin, y, contentW, 8.5, 2, 2, 'F');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.8);
  pdf.setTextColor(255, 255, 255);
  pdf.text('CONCLUSIONS & RESULTATS CLINIQUES', margin + 4, y + 5.7);

  y += 14;

  // Body paragraphs with clean page breaks
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);
  pdf.setTextColor(30, 41, 59);

  const lineHeight = 5.6;
  const paragraphs = String(data.bodyText || '').replace(/\r\n/g, '\n').split('\n');

  for (const rawPara of paragraphs) {
    const trimmed = rawPara.trimEnd();
    if (!trimmed) {
      y += 3.2;
      if (y > pageH - footerReserve) {
        pdf.addPage();
        drawHeader(false);
        y = 24;
      }
      continue;
    }

    const wrapped = pdf.splitTextToSize(trimmed, contentW - 4);
    for (const line of wrapped) {
      if (y > pageH - footerReserve) {
        pdf.addPage();
        drawHeader(false);
        y = 24;
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(10);
        pdf.setTextColor(30, 41, 59);
      }
      pdf.text(line, margin + 2, y);
      y += lineHeight;
    }
  }

  // Signature block on last page
  if (y + 24 > pageH - footerReserve) {
    pdf.addPage();
    drawHeader(false);
    y = 26;
  } else {
    y += 10;
  }

  pdf.setDrawColor(226, 232, 240);
  pdf.setFillColor(248, 250, 252);
  pdf.roundedRect(pageW - margin - 72, y, 72, 22, 2.5, 2.5, 'FD');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8);
  pdf.setTextColor(0, 127, 115);
  pdf.text('CACHET & SIGNATURE DU PRATICIEN', pageW - margin - 36, y + 6, { align: 'center' });
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9.5);
  pdf.setTextColor(15, 23, 42);
  pdf.text(data.doctorName, pageW - margin - 36, y + 13, { align: 'center' });
  pdf.setFont('helvetica', 'italic');
  pdf.setFontSize(7.5);
  pdf.setTextColor(100, 116, 139);
  pdf.text(`Signe numeriquement le ${data.generatedDate}`, pageW - margin - 36, y + 18.5, { align: 'center' });

  // Running footer on every page
  const totalPages = pdf.internal.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    pdf.setPage(p);
    pdf.setDrawColor(226, 232, 240);
    pdf.line(margin, pageH - 14, pageW - margin, pageH - 14);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.5);
    pdf.setTextColor(100, 116, 139);
    pdf.text('Document certifie conforme a la norme INPDP Tunisie (Loi N° 2004-63) — Maw3idi e-Sante', margin, pageH - 9);
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(0, 127, 115);
    pdf.text(`Page ${p} / ${totalPages}`, pageW - margin, pageH - 9, { align: 'right' });
  }

  return pdf;
}

/**
 * High-DPI Canvas-to-PDF builder for Arabic / mixed RTL documents
 * Uses the browser's native Arabic shaping engine so glyphs never break.
 */
function buildArabicCanvasMedicalPdf(jsPDF, data) {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const W = 1240; // ~150 DPI A4 width
  const H = 1754; // ~150 DPI A4 height
  const M = 76;
  const contentW = W - M * 2;
  const fontStack = 'Cairo, "Segoe UI", Tahoma, Arial, sans-serif';

  const wrapCanvasLines = (ctx, text, maxWidth) => {
    const out = [];
    const paragraphs = String(text || '').replace(/\r\n/g, '\n').split('\n');
    for (const para of paragraphs) {
      if (!para.trim()) {
        out.push('');
        continue;
      }
      const words = para.split(/\s+/);
      let line = '';
      for (const word of words) {
        const test = line ? `${line} ${word}` : word;
        if (ctx.measureText(test).width > maxWidth && line) {
          out.push(line);
          line = word;
        } else {
          line = test;
        }
      }
      if (line) out.push(line);
    }
    return out;
  };

  // Measure and paginate body lines
  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  mCtx.font = `600 24px ${fontStack}`;
  const allLines = wrapCanvasLines(mCtx, data.bodyText, contentW - 36);

  const lineH = 40;
  const firstPageStartY = 510;
  const nextPageStartY = 170;
  const bottomLimit = H - 230;

  const pages = [];
  let idx = 0;
  while (idx < allLines.length || pages.length === 0) {
    const startY = pages.length === 0 ? firstPageStartY : nextPageStartY;
    const maxLines = Math.max(1, Math.floor((bottomLimit - startY) / lineH));
    pages.push(allLines.slice(idx, idx + maxLines));
    idx += maxLines;
    if (idx >= allLines.length) break;
  }

  pages.forEach((pageLines, pageIdx) => {
    if (pageIdx > 0) pdf.addPage();
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // Background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    // Header bar
    const hdrH = pageIdx === 0 ? 155 : 90;
    ctx.fillStyle = '#00A896';
    ctx.fillRect(0, 0, W, hdrH);

    ctx.fillStyle = '#ffffff';
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';

    if (pageIdx === 0) {
      ctx.font = `900 36px ${fontStack}`;
      ctx.fillText('التقرير الطبي الرسمي — Compte-Rendu Médical', W - M, 62);
      ctx.font = `600 21px ${fontStack}`;
      ctx.fillStyle = '#ccfbf1';
      ctx.fillText(`منصة موعدي الصحية (Maw3idi)  •  المرجع: ${data.docId}  •  التاريخ: ${data.date}`, W - M, 112);

      // Patient & Doctor info card
      const cardY = 190;
      const cardH = 215;
      ctx.fillStyle = '#f0fdfa';
      ctx.strokeStyle = '#99f6e4';
      ctx.lineWidth = 2;
      ctx.fillRect(M, cardY, contentW, cardH);
      ctx.strokeRect(M, cardY, contentW, cardH);

      ctx.fillStyle = '#0f172a';
      ctx.font = `800 25px ${fontStack}`;
      ctx.fillText(`المريض: ${data.patientName}`, W - M - 24, cardY + 46);
      ctx.font = `600 21px ${fontStack}`;
      ctx.fillStyle = '#334155';
      ctx.fillText(`العمر / الجنس: ${data.ageGender}   •   فصيلة الدم: ${data.bloodGroup}`, W - M - 24, cardY + 86);
      ctx.fillText(`الحساسية: ${data.allergies}`, W - M - 24, cardY + 124);
      ctx.fillText(`الطبيب المباشر: ${data.doctorName}   •   المؤسسة: ${data.lab}`, W - M - 24, cardY + 164);
      ctx.fillText(`عنوان الفحص: ${data.title}`, W - M - 24, cardY + 200);

      // Section bar
      ctx.fillStyle = '#0B172A';
      ctx.fillRect(M, 430, contentW, 50);
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 23px ${fontStack}`;
      ctx.fillText('النتائج والاستنتاجات السريرية', W - M - 20, 463);
    } else {
      ctx.font = `800 26px ${fontStack}`;
      ctx.fillText(`${data.title} — ${data.patientName}`, W - M, 56);
    }

    // Body lines
    let y = pageIdx === 0 ? firstPageStartY : nextPageStartY;
    ctx.fillStyle = '#1e293b';
    ctx.font = `600 24px ${fontStack}`;
    for (const line of pageLines) {
      if (line) {
        ctx.fillText(line, W - M - 14, y);
      }
      y += lineH;
    }

    // Signature block on final page
    if (pageIdx === pages.length - 1) {
      const sigY = H - 205;
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.fillRect(M, sigY, 420, 105);
      ctx.strokeRect(M, sigY, 420, 105);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#007F73';
      ctx.font = `800 19px ${fontStack}`;
      ctx.fillText('ختم وتوقيع الطبيب المباشر', M + 210, sigY + 32);
      ctx.fillStyle = '#0f172a';
      ctx.font = `900 23px ${fontStack}`;
      ctx.fillText(data.doctorName, M + 210, sigY + 65);
      ctx.fillStyle = '#64748b';
      ctx.font = `600 17px ${fontStack}`;
      ctx.fillText(`موقّع رقمياً بتاريخ ${data.generatedDate}`, M + 210, sigY + 92);
    }

    // Footer
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(M, H - 72);
    ctx.lineTo(W - M, H - 72);
    ctx.stroke();

    ctx.textAlign = 'right';
    ctx.fillStyle = '#64748b';
    ctx.font = `600 18px ${fontStack}`;
    ctx.fillText('وثيقة طبية معتمدة ومطابقة لمعايير حماية المعطيات الشخصية INPDP تونس — Maw3idi', W - M, H - 38);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#007F73';
    ctx.font = `800 19px ${fontStack}`;
    ctx.fillText(`Page ${pageIdx + 1} / ${pages.length}`, M, H - 38);

    const imgData = canvas.toDataURL('image/png');
    pdf.addImage(imgData, 'PNG', 0, 0, 210, 297, undefined, 'FAST');
  });

  return pdf;
}

/**
 * Generate and immediately download an official Medical Report PDF.
 */
export async function downloadMedicalReportPdf({
  doc,
  patient,
  doctorName = 'Médecin Praticien',
  plainTextBody = '',
  isAr = false
}) {
  const { jsPDF } = await import('jspdf');

  const data = {
    docId: String(doc?.id || `CR-${Date.now()}`),
    date: String(doc?.date || new Date().toLocaleDateString('fr-FR')),
    lab: String(doc?.lab || `Cabinet Médical ${doctorName}`),
    title: String(doc?.title || 'Compte-Rendu Médical'),
    doctorName: String(doctorName || 'Médecin Praticien'),
    patientName: String(patient?.name || 'Patient'),
    ageGender: String(patient?.ageGender || '—'),
    bloodGroup: String(patient?.bloodGroup || '—'),
    allergies: String(patient?.allergies || (isAr ? 'لا توجد' : 'Aucune')),
    bodyText: String(plainTextBody || (isAr ? 'تقرير طبي مسجل دون ملاحظات إضافية.' : 'Suivi médical standard.')),
    generatedDate: new Date().toLocaleDateString('fr-FR')
  };

  const combinedText = `${data.title} ${data.lab} ${data.doctorName} ${data.patientName} ${data.bodyText}`;
  const useArabicRenderer = isAr || hasArabicText(combinedText);

  const pdf = useArabicRenderer
    ? buildArabicCanvasMedicalPdf(jsPDF, data)
    : buildVectorMedicalPdf(jsPDF, data);

  const filename = buildSafePdfFilename(data.title, data.date);
  pdf.save(filename);
  return filename;
}
