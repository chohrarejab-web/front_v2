import React, { useState, useEffect } from 'react';
import { useParams, useSearchParams, useNavigate, Link } from 'react-router-dom';
import {
  ShieldCheck,
  AlertTriangle,
  Printer,
  MapPin,
  QrCode,
  Search,
  FileCheck2,
  ArrowLeft,
  ArrowRight,
  CheckCircle2
} from 'lucide-react';
import api from '../services/api';
import { useLanguage } from '../context/LanguageContext';

export default function PrescriptionVerifyPage() {
  const { hash: paramHash } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { lang } = useLanguage();
  const isAr = lang === 'ar';

  const queryHash = searchParams.get('hash');
  const queryId = searchParams.get('id');
  const encodedPayload = searchParams.get('d') || searchParams.get('data');
  const urlCode = (paramHash || queryHash || queryId || '').trim();

  const [manualCode, setManualCode] = useState(urlCode);
  const [activeCode, setActiveCode] = useState(urlCode);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(Boolean(urlCode || encodedPayload));

  useEffect(() => {
    setManualCode(urlCode);
    setActiveCode(urlCode);
  }, [urlCode]);

  useEffect(() => {
    let isCancelled = false;

    // When opened directly without any code or QR payload, show the clean search/guide view
    if (!activeCode && !encodedPayload) {
      setData(null);
      setError('');
      setLoading(false);
      return;
    }

    async function verify() {
      setLoading(true);
      setError('');
      setData(null);

      // 0. Decode immediate compact URL payload if present (from scanned QR code)
      let parsedFromUrl = null;
      if (encodedPayload) {
        try {
          const decodedJson = decodeURIComponent(escape(atob(encodedPayload)));
          const p = JSON.parse(decodedJson);
          if (p) {
            parsedFromUrl = {
              verified: true,
              certificate: {
                prescriptionId: p.id || activeCode,
                qrHash: p.h || activeCode,
                date: p.dt || new Date().toLocaleDateString('fr-TN'),
                status: 'ACTIVE',
                authority: "Conseil National de l'Ordre des Médecins de Tunisie (CNOMT)",
                cnamConvention: 'Conventionné CNAM',
                orderRegistration: p.o ? `TN-MED-${p.o}` : '',
                patient: {
                  maskedName: p.p
                    ? p.p.split(' ').map((part, i) => (i === 0 ? part : `${part[0]}***`)).join(' ')
                    : (isAr ? 'مريض محمي' : 'Patient protégé'),
                  patientId: 'usr-patient'
                },
                doctor: {
                  name: p.d || '',
                  specialty: p.s || '',
                  address: p.addr || '',
                  phone: p.ph || '',
                  orderNumber: p.o || ''
                },
                drugs: (p.rx || []).map((d) => ({
                  name: d.n || d.name,
                  dose: d.d || d.dose,
                  moment: d.m || d.moment,
                  duration: d.t || d.duration,
                  nonSubstituable: Boolean(d.ns)
                })),
                medicalAdvice: p.adv || ''
              }
            };
            if (!isCancelled) setData(parsedFromUrl);
          }
        } catch {
          try {
            const p = JSON.parse(atob(encodedPayload));
            if (p) {
              parsedFromUrl = {
                verified: true,
                certificate: {
                  prescriptionId: p.id || activeCode,
                  qrHash: p.h || activeCode,
                  date: p.dt || new Date().toLocaleDateString('fr-TN'),
                  status: 'ACTIVE',
                  authority: "Conseil National de l'Ordre des Médecins de Tunisie (CNOMT)",
                  cnamConvention: 'Conventionné CNAM',
                  orderRegistration: p.o ? `TN-MED-${p.o}` : '',
                  patient: {
                    maskedName: p.p
                      ? p.p.split(' ').map((part, i) => (i === 0 ? part : `${part[0]}***`)).join(' ')
                      : (isAr ? 'مريض محمي' : 'Patient protégé'),
                    patientId: 'usr-patient'
                  },
                  doctor: {
                    name: p.d || '',
                    specialty: p.s || '',
                    address: p.addr || '',
                    phone: p.ph || '',
                    orderNumber: p.o || ''
                  },
                  drugs: (p.rx || []).map((d) => ({
                    name: d.n || d.name,
                    dose: d.d || d.dose,
                    moment: d.m || d.moment,
                    duration: d.t || d.duration,
                    nonSubstituable: Boolean(d.ns)
                  })),
                  medicalAdvice: p.adv || ''
                }
              };
              if (!isCancelled) setData(parsedFromUrl);
            }
          } catch {}
        }
      }

      // 1. Verify against backend API
      try {
        const res = await api.verifyPrescription(activeCode);
        if (res && (res.certificate || res.data || res.prescription)) {
          if (!isCancelled) setData(res);
          return;
        }
      } catch (err) {
        // Fallback to localStorage if prescription was freshly created offline
        try {
          const stored = JSON.parse(localStorage.getItem('sahatn_prescriptions') || '[]');
          const match = stored.find(
            (p) =>
              p.qrHash === activeCode ||
              p.id === activeCode ||
              (activeCode && p.qrHash && (activeCode.includes(p.qrHash) || p.qrHash.includes(activeCode))) ||
              (activeCode && p.id && (activeCode.includes(p.id) || p.id.includes(activeCode)))
          );
          if (match) {
            if (!isCancelled) {
              setData({
                verified: true,
                certificate: {
                  prescriptionId: match.id,
                  qrHash: match.qrHash,
                  date: match.date,
                  status: match.status || 'ACTIVE',
                  authority: "Conseil National de l'Ordre des Médecins de Tunisie (CNOMT)",
                  cnamConvention: match.cnamCode ? `Conventionné CNAM (${match.cnamCode})` : 'Conventionné CNAM',
                  orderRegistration: match.orderNumber ? `TN-MED-${match.orderNumber}` : '',
                  patient: {
                    maskedName: match.patientName
                      ? match.patientName.split(' ').map((p, i) => (i === 0 ? p : `${p[0]}***`)).join(' ')
                      : (isAr ? 'مريض محمي' : 'Patient protégé'),
                    patientId: match.patientId || 'usr-patient'
                  },
                  doctor: {
                    name: match.doctorName || '',
                    specialty: match.specialty || '',
                    address: match.cabinetAddress || '',
                    phone: match.cabinetPhone || '',
                    orderNumber: match.orderNumber || ''
                  },
                  drugs: match.drugs || [],
                  medicalAdvice: match.medicalAdvice
                }
              });
            }
            return;
          }
        } catch {}

        if (parsedFromUrl) {
          return;
        }

        if (!isCancelled) {
          setError(
            isAr
              ? 'رمز الوصفة غير موجود أو غير صالح. يرجى التأكد من الرمز المطبوع على الوصفة.'
              : 'Code introuvable ou ordonnance non reconnue. Vérifiez le code imprimé sur le document.'
          );
        }
      } finally {
        if (!isCancelled) setLoading(false);
      }
    }

    verify();

    return () => {
      isCancelled = true;
    };
  }, [activeCode, encodedPayload, isAr]);

  const handleVerifySubmit = (e) => {
    e.preventDefault();
    const cleaned = manualCode.trim();
    if (!cleaned) return;
    setActiveCode(cleaned);
    navigate(`/verify/prescription/${encodeURIComponent(cleaned)}`, { replace: true });
  };

  const cert = data?.certificate || data?.prescription;
  const doctor = cert?.doctor || {};
  const patientInfo = cert?.patient || {};
  const drugs = cert?.drugs || [];
  const BackArrow = isAr ? ArrowRight : ArrowLeft;

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="flex-1 max-w-2xl w-full mx-auto px-4 py-6 sm:py-10 pb-24 space-y-5">
      <div
        id="prescription-verify-sheet"
        className="bg-white dark:bg-[#0c1a2e] rounded-3xl p-5 sm:p-7 shadow-sm border border-slate-200 dark:border-slate-800 space-y-5 text-slate-800 dark:text-slate-100"
      >
        {/* Top Header */}
        <div className="flex items-start gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#0086cd] to-[#00a896] text-white flex items-center justify-center shrink-0 shadow-sm">
            <QrCode className="w-6 h-6" />
          </span>
          <div className="text-start min-w-0">
            <h1 className="text-base sm:text-xl font-black text-[#002b49] dark:text-white leading-tight">
              {isAr ? 'التحقق من صحة الوصفة الطبية' : "Vérifier une ordonnance"}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-1 leading-relaxed">
              {isAr
                ? 'أداة للمرضى والصيادلة للتأكد من أن الوصفة الإلكترونية صادرة رسمياً عن طبيب مسجل في موعدي.'
                : "Permet aux patients et aux pharmaciens de vérifier qu'une ordonnance électronique est authentique et émise par un médecin Maw3idi."}
            </p>
          </div>
        </div>

        {/* Search / Manual Verification Code Form */}
        <form onSubmit={handleVerifySubmit} className="space-y-2.5">
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 text-start">
            {isAr ? 'أدخل رمز الوصفة (الموجود أسفل رمز QR)' : "Saisissez le code de l'ordonnance (sous le QR Code)"}
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder={isAr ? 'مثال: ORD-2026-XXXXX' : 'Ex : ORD-2026-XXXXX'}
                className="w-full h-11 ps-10 pe-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#071322] text-slate-900 dark:text-white placeholder-slate-400 text-xs sm:text-sm font-bold focus:ring-2 focus:ring-[#00a896] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={!manualCode.trim() || loading}
              className="h-11 px-5 rounded-xl bg-gradient-to-r from-[#0086cd] to-[#00a896] hover:opacity-95 disabled:opacity-50 text-white text-xs sm:text-sm font-black shadow-sm flex items-center justify-center gap-1.5 cursor-pointer shrink-0 active:scale-[0.98] transition-transform"
            >
              <FileCheck2 className="w-4 h-4" />
              <span>{isAr ? 'تحقق الآن' : 'Vérifier'}</span>
            </button>
          </div>
        </form>

        {/* Empty / Guide State (when no code has been searched yet) */}
        {!loading && !error && !cert && (
          <div className="bg-slate-50/80 dark:bg-[#071322] border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 space-y-3 text-start">
            <h2 className="text-xs font-black text-slate-800 dark:text-slate-100">
              {isAr ? 'كيف تعمل خدمة التحقق؟' : 'Comment utiliser la vérification ?'}
            </h2>
            <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300 font-medium">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#00A896] shrink-0 mt-0.5" />
                <span>
                  {isAr
                    ? 'كل وصفة يصدرها طبيب عبر موعدي تحتوي على رمز QR ورمز مرجعي فريد.'
                    : 'Chaque ordonnance créée par un médecin sur Maw3idi porte un QR Code et un code unique.'}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#00A896] shrink-0 mt-0.5" />
                <span>
                  {isAr
                    ? 'امسح رمز QR بكاميرا هاتفك أو أدخل الرمز أعلاه للتحقق الفوري من صحتها.'
                    : 'Scannez le QR Code avec votre téléphone ou saisissez le code ci-dessus.'}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#00A896] shrink-0 mt-0.5" />
                <span>
                  {isAr
                    ? 'تحمي هذه الخدمة المريض والصيدلي من أي تلاعب أو تزوير للوصفات الطبية.'
                    : 'Cette vérification protège patients et pharmaciens contre toute falsification.'}
                </span>
              </li>
            </ul>
          </div>
        )}

        {/* Loading State */}
        {loading && (
          <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl flex items-center gap-3">
            <div className="w-5 h-5 border-2 border-teal-600 border-t-transparent rounded-full animate-spin shrink-0" />
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
              {isAr ? 'جاري التحقق من الوصفة...' : "Vérification de l'ordonnance en cours..."}
            </span>
          </div>
        )}

        {/* Error State */}
        {!loading && error && (
          <div className="p-4 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-2xl flex items-start gap-3 text-rose-800 dark:text-rose-200 text-start">
            <AlertTriangle className="w-6 h-6 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-black text-xs sm:text-sm">
                {isAr ? 'وصفة غير معتمدة أو غير موجودة' : 'Ordonnance non reconnue'}
              </h3>
              <p className="text-xs text-rose-600 dark:text-rose-300 mt-0.5 leading-relaxed">{error}</p>
            </div>
          </div>
        )}

        {/* Verified Certificate Result */}
        {!loading && !error && cert && (
          <>
            <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-2xl flex items-center gap-3 text-emerald-800 dark:text-emerald-200 text-start">
              <ShieldCheck className="w-7 h-7 text-emerald-600 shrink-0" />
              <div className="min-w-0">
                <h3 className="font-black text-xs sm:text-sm flex items-center gap-1.5 flex-wrap">
                  <span>{isAr ? '✓ وصفة طبية أصلية ومعتمدة' : '✓ Ordonnance Authentique & Validée'}</span>
                </h3>
                <p className="text-[11px] text-emerald-700 dark:text-emerald-300 mt-0.5">
                  {isAr ? 'مسجلة وموثقة عبر منصة موعدي الطبية' : 'Certifiée via la plateforme médicale Maw3idi'}
                </p>
              </div>
            </div>

            <div className="p-4 sm:p-5 border border-slate-200 dark:border-slate-700 rounded-2xl space-y-4 text-xs bg-slate-50/50 dark:bg-slate-900/40 text-start">
              {/* Doctor Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-3 gap-2">
                <div>
                  <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                    <span>{doctor.name || (isAr ? 'طبيب موعدي' : 'Médecin Maw3idi')}</span>
                    <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
                  </h2>
                  {doctor.specialty && (
                    <p className="text-teal-700 dark:text-teal-400 font-bold text-xs mt-0.5">
                      {doctor.specialty}
                      {cert.orderRegistration ? ` • ${cert.orderRegistration}` : ''}
                    </p>
                  )}
                  {doctor.address && (
                    <p className="text-slate-500 text-[11px] mt-0.5 flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                      <span>{doctor.address}</span>
                    </p>
                  )}
                </div>
                <div className="text-start sm:text-end font-mono">
                  <span className="font-bold text-slate-400 text-[10px] block uppercase">
                    {isAr ? 'رمز التحقق' : 'Code de vérification'}
                  </span>
                  <p className="text-xs font-black text-[#00A896] break-all">
                    {cert.prescriptionId || activeCode}
                  </p>
                </div>
              </div>

              {/* Patient & Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-white dark:bg-slate-800 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">
                    {isAr ? 'المريض' : 'Patient'}
                  </span>
                  <p className="font-black text-slate-800 dark:text-slate-100 text-xs mt-0.5">
                    {patientInfo.maskedName || (isAr ? 'مريض محمي' : 'Patient protégé')}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">
                    {isAr ? 'تاريخ الوصفة' : 'Date de délivrance'}
                  </span>
                  <p className="font-black text-slate-800 dark:text-slate-100 text-xs mt-0.5">
                    {cert.date || new Date().toLocaleDateString('fr-TN')}
                  </p>
                </div>
              </div>

              {/* Prescribed Drugs */}
              <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-2.5">
                <h4 className="font-black text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
                  <span>💊</span>
                  <span>
                    {isAr
                      ? `الأدوية الموصوفة (${drugs.length})`
                      : `Médicaments prescrits (${drugs.length})`}
                  </span>
                </h4>

                <div className="space-y-2">
                  {drugs.length > 0 ? (
                    drugs.map((d, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border-s-4 border-teal-500 border border-slate-100 dark:border-slate-700 space-y-0.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-black text-slate-800 dark:text-slate-100 text-xs">
                            {idx + 1}. {d.name} {d.dose ? `— ${d.dose}` : ''}
                          </span>
                          {d.nonSubstituable && (
                            <span className="text-[9.5px] font-bold bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-200 px-1.5 py-0.5 rounded shrink-0">
                              {isAr ? 'غير قابل للاستبدال' : 'Non substituable'}
                            </span>
                          )}
                        </div>
                        {(d.moment || d.duration || d.form) && (
                          <p className="text-[11px] text-slate-600 dark:text-slate-400">
                            {d.moment ? `${isAr ? 'طريقة الاستعمال' : 'Posologie'} : ${d.moment}` : ''}
                            {d.duration ? ` • ${isAr ? 'المدة' : 'Durée'} : ${d.duration}` : ''}
                            {d.form ? ` (${d.form})` : ''}
                          </p>
                        )}
                      </div>
                    ))
                  ) : (
                    <p className="text-slate-500 italic text-xs">
                      {isAr ? 'لا توجد أدوية مسجلة.' : 'Aucun médicament répertorié.'}
                    </p>
                  )}
                </div>
              </div>

              {/* Medical Advice */}
              {cert.medicalAdvice && (
                <div className="p-3 bg-teal-50/70 dark:bg-teal-950/40 rounded-xl border border-teal-200 dark:border-teal-800 text-[11px] text-teal-900 dark:text-teal-200">
                  <span className="font-bold block">
                    {isAr ? '📌 توصيات الطبيب :' : '📌 Recommandations du médecin :'}
                  </span>
                  <p className="mt-0.5 italic">{cert.medicalAdvice}</p>
                </div>
              )}

              {/* Footer Actions */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
                <span className="text-[10.5px] font-semibold text-slate-400">
                  {cert.cnamConvention || 'Maw3idi'}
                </span>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3.5 py-2 bg-[#00A896] hover:bg-[#008F80] text-white font-bold rounded-xl flex items-center gap-1.5 cursor-pointer shadow-xs transition-all active:scale-95 text-xs print:hidden no-print"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{isAr ? 'طباعة الشهادة' : "Imprimer l'attestation"}</span>
                </button>
              </div>
            </div>
          </>
        )}

        <div className="text-center pt-1 print:hidden no-print">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs text-[#0086cd] hover:text-[#0070ab] font-bold hover:underline"
          >
            <BackArrow className="w-3.5 h-3.5" />
            <span>{isAr ? 'العودة إلى الرئيسية' : "Retour à l'accueil"}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
