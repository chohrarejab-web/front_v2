import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { X, FileDown, CheckCircle2, ClipboardCheck, Stethoscope, Calendar, FlaskConical, Loader2 } from 'lucide-react';
import { downloadMedicalCertificatePdf } from '../../utils/medicalCertificatePdf';
import api from '../../services/api';

const LAB_EXAMS = [
  'NFS (Numération Formule Sanguine)',
  'Glycémie à jeun',
  'HbA1c (Hémoglobine glyquée)',
  'Bilan Lipidique (CT, HDL, LDL, TG)',
  'Créatinine & Urée sanguine',
  'Bilan Hépatique (ASAT, ALAT, GGT)',
  'TSH (Bilan Thyroïdien)',
  'CRP / VS (Bilan inflammatoire)',
  'ECBU (Examen cytobactériologique des urines)',
  'ECG (Électrocardiogramme)',
  'Radiographie Thoracique (Face)',
  'Échographie Abdomino-pelvienne'
];

const QUICK_DAYS = [1, 2, 3, 5, 7, 10, 15];

const APTITUDE_TYPES = [
  { id: 'sport', fr: 'la pratique sportive', ar: 'ممارسة النشاط الرياضي' },
  { id: 'work', fr: 'l\'exercice de son activité professionnelle', ar: 'مزاولة نشاطه المهني' },
  { id: 'school', fr: 'la fréquentation scolaire / universitaire', ar: 'مواصلة الدراسة' },
  { id: 'travel', fr: 'le voyage aérien', ar: 'السفر الجوي' }
];

export default function QuickCertificateModal({
  isOpen,
  onClose,
  patientName = 'Patient',
  patientId = null,
  patientPhone = '',
  doctorName = 'Médecin Praticien',
  doctorSpecialty = '',
  orderNumber = '14092',
  cabinetAddress = '',
  cabinetPhone = '',
  cabinetCity = 'Tunis',
  doctorSignature = null,
  doctorStamp = null,
  isAr = false,
  onArchived
}) {
  const [certType, setCertType] = useState('ARRET_TRAVAIL'); // ARRET_TRAVAIL | APTITUDE | PRESENCE | BILAN
  const [days, setDays] = useState(3);
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [isProlongation, setIsProlongation] = useState(false);
  const [aptitudeFor, setAptitudeFor] = useState('sport');
  const [selectedExams, setSelectedExams] = useState(['NFS (Numération Formule Sanguine)', 'Glycémie à jeun']);
  const [customNote, setCustomNote] = useState('');
  const [generating, setGenerating] = useState(false);

  if (!isOpen || typeof document === 'undefined') return null;

  const toggleExam = (exam) => {
    setSelectedExams((prev) =>
      prev.includes(exam) ? prev.filter((x) => x !== exam) : [...prev, exam]
    );
  };

  const formatFrDate = (iso) => {
    if (!iso) return new Date().toLocaleDateString('fr-FR');
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
  };

  const buildCertificateContent = () => {
    const startStr = formatFrDate(startDate);
    const todayStr = new Date().toLocaleDateString('fr-FR');
    const nowTime = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

    if (certType === 'ARRET_TRAVAIL') {
      const nDays = Math.max(1, Number(days) || 1);
      const docTitle = isAr ? 'شهادة طبية للراحة (توقف عن العمل)' : 'Certificat Médical de Repos / Arrêt de Travail';
      const bodyText = isAr
        ? `أشهد أنا الموقع أسفله، ${doctorName}، أنني فحصت اليوم السيد(ة) ${patientName}، وأن حالته(ها) الصحية تستوجب ${isProlongation ? 'تمديد الراحة الطبية' : 'راحة طبية وتوقفاً عن العمل'} لمدة ${nDays} يوم(أيام) ابتداءً من تاريخ ${startStr}.${customNote ? `\n\nملاحظات إضافية: ${customNote}` : ''}\n\nسُلمت هذه الشهادة للمعني(ة) بالأمر للإدلاء بها عند الاقتضاء.`
        : `Je soussigné(e), ${doctorName}, certifie avoir examiné ce jour ${patientName} et constate que son état de santé nécessite ${isProlongation ? 'une prolongation de repos médical' : 'un repos médical avec arrêt de travail'} d'une durée de ${nDays} jour(s), à compter du ${startStr}.${customNote ? `\n\nObservations : ${customNote}` : ''}\n\nCertificat établi à la demande de l'intéressé(e) et remis en main propre pour faire valoir ce que de droit.`;
      return { docTitle, bodyText, bulletHeading: '', bulletItems: [], summary: `${nDays} jour(s) dès le ${startStr}` };
    }

    if (certType === 'APTITUDE') {
      const aptObj = APTITUDE_TYPES.find((a) => a.id === aptitudeFor) || APTITUDE_TYPES[0];
      const docTitle = isAr ? 'شهادة طبية في الكفاءة الصحية' : 'Certificat Médical d\'Aptitude';
      const bodyText = isAr
        ? `أشهد أنا الموقع أسفله، ${doctorName}، أنني فحصت اليوم السيد(ة) ${patientName}، ولم يُظهر الفحص السريري أي مانع طبي يحول دون ${aptObj.ar}.${customNote ? `\n\nملاحظات: ${customNote}` : ''}\n\nسُلمت هذه الشهادة للإدلاء بها لدى من يهمه الأمر.`
        : `Je soussigné(e), ${doctorName}, certifie avoir examiné ce jour ${patientName} et ne constate aucune contre-indication clinique apparente à ${aptObj.fr}.${customNote ? `\n\nObservations : ${customNote}` : ''}\n\nCertificat délivré à la demande de l'intéressé(e) pour servir et valoir ce que de droit.`;
      return { docTitle, bodyText, bulletHeading: '', bulletItems: [], summary: isAr ? aptObj.ar : aptObj.fr };
    }

    if (certType === 'PRESENCE') {
      const docTitle = isAr ? 'شهادة حضور ومراجعة طبية' : 'Certificat de Présence / Consultation';
      const bodyText = isAr
        ? `أشهد أنا الموقع أسفله، ${doctorName}، أن السيد(ة) ${patientName} قد حضر(ت) إلى عيادتي الطبية يوم ${todayStr} على الساعة ${nowTime} لإجراء فحص طبي.${customNote ? `\n\nملاحظات: ${customNote}` : ''}\n\nسُلمت هذه الشهادة لتبرير الغياب لدى المؤسسة المعنية.`
        : `Je soussigné(e), ${doctorName}, certifie que ${patientName} s'est présenté(e) à mon cabinet médical le ${todayStr} à ${nowTime} pour une consultation médicale.${customNote ? `\n\nObservations : ${customNote}` : ''}\n\nCertificat remis en main propre pour justifier sa présence au cabinet.`;
      return { docTitle, bodyText, bulletHeading: '', bulletItems: [], summary: `Présence le ${todayStr} à ${nowTime}` };
    }

    // BILAN
    const docTitle = isAr ? 'طلب تحاليل مخبرية وفحوصات طبية' : 'Demande de Bilan Biologique / Radiologique';
    const bulletItems = selectedExams.map((ex) => ({ title: ex, sub: '' }));
    const bodyText = customNote
      ? (isAr ? `ملاحظات وتوجيهات سريرية:\n${customNote}` : `Renseignements cliniques / Examens complémentaires :\n${customNote}`)
      : (isAr ? 'الرجاء إجراء الفحوصات المذكورة أعلاه وموافاتنا بالنتائج.' : 'Merci de réaliser les examens mentionnés ci-dessus.');
    return {
      docTitle,
      bodyText,
      bulletHeading: isAr ? 'الفحوصات والتحاليل المطلوبة:' : 'EXAMENS DEMANDÉS :',
      bulletItems,
      summary: `${selectedExams.length} examen(s)${customNote ? ' + note' : ''}`
    };
  };

  const handleGenerateAndArchive = async () => {
    if (certType === 'BILAN' && selectedExams.length === 0 && !customNote.trim()) return;
    setGenerating(true);
    try {
      const built = buildCertificateContent();
      await downloadMedicalCertificatePdf({
        type: certType,
        docTitle: built.docTitle,
        bodyText: built.bodyText,
        bulletHeading: built.bulletHeading,
        bulletItems: built.bulletItems,
        patientName,
        doctorName,
        doctorSpecialty,
        orderNumber,
        cabinetAddress,
        cabinetPhone,
        cabinetCity,
        doctorSignature,
        doctorStamp,
        isAr
      });

      // Auto-archive in EHR (backend + parent callback)
      const archiveNotes = certType === 'BILAN'
        ? `${selectedExams.join(' · ')}${customNote ? `\n${customNote}` : ''}`
        : built.bodyText;

      api.addMedicalDocument({
        patientId: patientId || undefined,
        title: built.docTitle,
        category: certType === 'BILAN' ? 'BIOLOGIE' : 'CERTIFICAT',
        doctorName,
        date: new Date().toLocaleDateString('fr-FR'),
        notes: archiveNotes,
        fileUrl: `${certType.toLowerCase()}.pdf`
      }).catch(() => {});

      if (typeof onArchived === 'function') {
        onArchived({
          title: built.docTitle,
          summary: built.summary,
          notes: archiveNotes,
          type: certType
        });
      }
      onClose();
    } catch (err) {
      console.error('[QuickCertificateModal] Error:', err);
    } finally {
      setGenerating(false);
    }
  };

  const tabs = [
    { id: 'ARRET_TRAVAIL', icon: Calendar, label: isAr ? 'راحة / توقف عمل' : 'Arrêt de Travail' },
    { id: 'APTITUDE', icon: ClipboardCheck, label: isAr ? 'كفاءة صحية' : 'Aptitude' },
    { id: 'PRESENCE', icon: Stethoscope, label: isAr ? 'شهادة حضور' : 'Présence' },
    { id: 'BILAN', icon: FlaskConical, label: isAr ? 'تحاليل / أشعة' : 'Bilan / Radio' }
  ];

  return createPortal(
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      onClick={() => !generating && onClose()}
      className="fixed inset-0 z-[9995] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-[#0c162d] rounded-3xl max-w-xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800 shadow-2xl"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 bg-gradient-to-r from-[#071a2b] to-[#005f73] text-white">
          <div>
            <h3 className="text-sm sm:text-base font-black">
              {isAr ? '📄 الشهادات الطبية وطلبات التحاليل السريعة' : '📄 Certificats Médicaux & Bilans Rapides'}
            </h3>
            <p className="text-[11px] text-teal-200 font-bold mt-0.5">
              {isAr ? `المريض: ${patientName}` : `Patient : ${patientName}`} · PDF A4 + {isAr ? 'أرشفة تلقائية' : 'Archivage EHR auto'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Type Tabs */}
        <div className="px-5 pt-3 pb-2 grid grid-cols-2 sm:grid-cols-4 gap-2 border-b border-slate-100 dark:border-slate-800">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = certType === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCertType(tab.id)}
                className={`py-2 px-2.5 rounded-xl text-[11px] font-black flex items-center justify-center gap-1.5 border transition-all cursor-pointer ${
                  active
                    ? 'bg-[#00A896] text-white border-[#00A896] shadow-sm'
                    : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[#00A896]/60'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {certType === 'ARRET_TRAVAIL' && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
                  {isAr ? 'مدة الراحة الطبية (بالأيام):' : 'Durée du repos médical (jours) :'}
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  {QUICK_DAYS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDays(d)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black border cursor-pointer transition-all ${
                        Number(days) === d
                          ? 'bg-[#0c2238] text-white border-[#0c2238]'
                          : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {d} {isAr ? 'يوم' : 'j'}
                    </button>
                  ))}
                  <input
                    type="number"
                    min="1"
                    max="180"
                    value={days}
                    onChange={(e) => setDays(e.target.value)}
                    className="w-20 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-black text-center"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1">
                    {isAr ? 'ابتداءً من تاريخ:' : 'À compter du :'}
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-bold"
                  />
                </div>
                <label className="flex items-center gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 cursor-pointer self-end">
                  <input
                    type="checkbox"
                    checked={isProlongation}
                    onChange={(e) => setIsProlongation(e.target.checked)}
                    className="w-4 h-4 accent-[#00A896]"
                  />
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    {isAr ? 'تمديد راحة طبية (Prolongation)' : 'Prolongation d\'arrêt'}
                  </span>
                </label>
              </div>
            </div>
          )}

          {certType === 'APTITUDE' && (
            <div className="space-y-2">
              <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200">
                {isAr ? 'الغرض من الشهادة:' : 'Objet de l\'aptitude :'}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {APTITUDE_TYPES.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => setAptitudeFor(a.id)}
                    className={`p-3 rounded-xl text-xs font-bold text-start border cursor-pointer transition-all ${
                      aptitudeFor === a.id
                        ? 'bg-teal-50 dark:bg-teal-950/50 border-[#00A896] text-[#007F73] dark:text-teal-200'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {isAr ? a.ar : a.fr}
                  </button>
                ))}
              </div>
            </div>
          )}

          {certType === 'PRESENCE' && (
            <div className="p-3.5 rounded-2xl bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200/80 dark:border-teal-800 text-xs font-semibold text-teal-900 dark:text-teal-100">
              {isAr
                ? `سيتم إصدار شهادة حضور رسمية باسم ${patientName} بتاريخ وساعة اليوم تلقائياً.`
                : `Un certificat de présence officiel au nom de ${patientName} avec la date et l'heure actuelles sera généré en PDF A4.`}
            </div>
          )}

          {certType === 'BILAN' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                  {isAr ? 'اختر التحاليل والفحوصات المطلوبة:' : 'Sélectionnez les examens demandés :'}
                </label>
                <span className="text-[11px] font-black text-[#00A896]">
                  {selectedExams.length} {isAr ? 'محدد' : 'sélectionné(s)'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-52 overflow-y-auto pr-1">
                {LAB_EXAMS.map((exam) => {
                  const checked = selectedExams.includes(exam);
                  return (
                    <button
                      key={exam}
                      type="button"
                      onClick={() => toggleExam(exam)}
                      className={`px-3 py-2 rounded-xl text-[11px] font-bold text-start border flex items-center gap-2 cursor-pointer transition-all ${
                        checked
                          ? 'bg-teal-50 dark:bg-teal-950/60 border-[#00A896] text-teal-900 dark:text-teal-100'
                          : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${checked ? 'text-[#00A896]' : 'text-slate-300'}`} />
                      <span className="truncate">{exam}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Optional Custom Note */}
          <div>
            <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1">
              {isAr ? 'ملاحظات أو فحوصات إضافية (اختياري):' : 'Observations / Examens complémentaires (optionnel) :'}
            </label>
            <textarea
              rows={2}
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
              placeholder={isAr ? 'أضف أي ملاحظة طبية...' : 'Ex: À jeun depuis 12h, contrôle dans 15 jours...'}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#00A896]/30 resize-none"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2 bg-slate-50/70 dark:bg-slate-900/60">
          <button
            type="button"
            disabled={generating}
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
          >
            {isAr ? 'إلغاء' : 'Annuler'}
          </button>
          <button
            type="button"
            disabled={generating || (certType === 'BILAN' && selectedExams.length === 0 && !customNote.trim())}
            onClick={handleGenerateAndArchive}
            className="px-5 py-2.5 rounded-xl text-xs font-black bg-[#00A896] hover:bg-[#008F80] text-white shadow-md shadow-teal-500/20 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
            <span>{isAr ? 'تحميل PDF وأرشفة في الملف' : 'Télécharger PDF & Archiver (EHR)'}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
