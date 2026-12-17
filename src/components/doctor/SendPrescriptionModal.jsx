import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import {
  X,
  Send,
  Phone,
  Mail,
  CheckCircle,
  MessageCircle,
  QrCode,
  Copy,
  Check,
  Loader2,
  UserCheck,
  UserPlus,
  ExternalLink
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import api from '../../services/api';

/**
 * Smart "Envoyer au Patient" Modal for Ordonnances:
 * - Auto-detects if the patient has a Maw3idi account (by phone or email)
 * - If yes: 1-click delivery straight to their account + Android/in-app push notification
 * - If no: auto-saves for future account claim + offers WhatsApp link, Email delivery, and Desk QR Code scan
 */
export default function SendPrescriptionModal({
  isOpen,
  onClose,
  prescriptionPayload,
  onSentSuccess
}) {
  const { lang } = useLanguage();
  const isAr = lang === 'ar';

  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupResult, setLookupResult] = useState(null); // { found, patient }
  const [sendingChannel, setSendingChannel] = useState(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [verifyUrl, setVerifyUrl] = useState('');
  const [deskQrDataUrl, setDeskQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);

  // Reset modal state on open
  useEffect(() => {
    if (!isOpen) return;
    setStatusMsg('');
    setErrorMsg('');
    setDeskQrDataUrl('');
    setVerifyUrl('');
    setSendingChannel(null);
    setCopied(false);
  }, [isOpen]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  // Live debounced patient lookup by phone or email
  useEffect(() => {
    if (!isOpen) return;
    const cleanPhone = phone.replace(/\D/g, '');
    const cleanEmail = email.trim();
    const query = cleanEmail.includes('@') ? cleanEmail : (cleanPhone.length >= 8 ? cleanPhone : '');
    if (!query) {
      setLookupResult(null);
      setLookingUp(false);
      return;
    }

    let cancelled = false;
    setLookingUp(true);
    const timer = setTimeout(async () => {
      try {
        const res = await api.lookupPatientForPrescription(query);
        if (!cancelled) {
          setLookupResult(res?.found ? { found: true, patient: res.patient } : { found: false, patient: null });
        }
      } catch {
        if (!cancelled) setLookupResult({ found: false, patient: null });
      } finally {
        if (!cancelled) setLookingUp(false);
      }
    }, 320);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [phone, email, isOpen]);

  if (!isOpen) return null;

  const clientOrigin =
    typeof window !== 'undefined' && window.location?.origin?.startsWith('http')
      ? window.location.origin
      : 'https://frontend.chohrarejab.workers.dev';

  const handleDeliver = async (channel) => {
    setErrorMsg('');
    setStatusMsg('');

    if (!prescriptionPayload?.drugs?.length) {
      setErrorMsg(
        isAr
          ? 'يرجى إضافة دواء واحد على الأقل إلى الوصفة قبل الإرسال.'
          : 'Ajoutez au moins un médicament à l\'ordonnance avant de l\'envoyer.'
      );
      return;
    }

    if (channel === 'email' && !email.trim().includes('@')) {
      setErrorMsg(isAr ? 'يرجى إدخال بريد إلكتروني صحيح.' : 'Veuillez saisir une adresse email valide.');
      return;
    }

    setSendingChannel(channel);
    try {
      const res = await api.sendPrescriptionToPatient({
        ...prescriptionPayload,
        patientPhone: phone.trim(),
        patientEmail: email.trim(),
        deliveryChannel: channel,
        clientOrigin
      });

      const finalUrl = res?.verifyUrl || '';
      if (finalUrl) setVerifyUrl(finalUrl);

      if (channel === 'account') {
        const msg = isAr
          ? `✓ تم إرسال الوصفة مباشرة إلى حساب ${res?.matchedPatient?.name || 'المريض'} مع إشعار فوري.`
          : `✓ Ordonnance envoyée sur le compte Maw3idi de ${res?.matchedPatient?.name || 'votre patient'} avec notification instantanée !`;
        setStatusMsg(msg);
        onSentSuccess?.(msg);
      } else if (channel === 'whatsapp') {
        const waUrl = res?.whatsappUrl;
        if (waUrl) {
          window.open(waUrl, '_blank', 'noopener,noreferrer');
        }
        const msg = isAr
          ? '✓ تم حفظ الوصفة وفتح واتساب بالرابط الآمن للمريض.'
          : '✓ Ordonnance certifiée enregistrée et lien WhatsApp prêt à envoyer !';
        setStatusMsg(msg);
        onSentSuccess?.(msg);
      } else if (channel === 'email') {
        if (res?.emailSent) {
          const msg = isAr
            ? `✓ تم إرسال الوصفة إلى ${email.trim()} بنجاح.`
            : `✓ Ordonnance envoyée par email à ${email.trim()} avec succès !`;
          setStatusMsg(msg);
          onSentSuccess?.(msg);
        } else {
          setErrorMsg(
            res?.emailError
              ? (isAr ? `تعذر إرسال البريد : ${res.emailError}` : `Échec d'envoi email : ${res.emailError}`)
              : (isAr ? 'تعذر إرسال البريد الإلكتروني. تحقق من إعدادات SMTP/Resend.' : 'Échec de l\'envoi email. Vérifiez la configuration email du serveur.')
          );
        }
      } else if (channel === 'qr') {
        if (finalUrl) {
          const qrImg = await QRCode.toDataURL(finalUrl, {
            width: 240,
            margin: 2,
            color: { dark: '#032b43', light: '#ffffff' }
          });
          setDeskQrDataUrl(qrImg);
        }
        setStatusMsg(
          isAr
            ? 'يمكن للمريض الآن مسح الرمز بهاتفه للحصول على الوصفة فوراً.'
            : 'Le patient peut scanner ce QR Code avec son téléphone pour ouvrir son ordonnance immédiatement.'
        );
      }
    } catch (err) {
      setErrorMsg(err?.message || (isAr ? 'حدث خطأ أثناء إرسال الوصفة.' : 'Erreur lors de l\'envoi de l\'ordonnance.'));
    } finally {
      setSendingChannel(null);
    }
  };

  const handleCopyLink = async () => {
    if (!verifyUrl) return;
    try {
      await navigator.clipboard.writeText(verifyUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[99999] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white dark:bg-[#0c162d] w-full max-w-lg rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-[#00A896] to-sky-600 text-white">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center">
              <Send className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black">
                {isAr ? 'إرسال الوصفة إلى المريض' : 'Envoyer l\'Ordonnance au Patient'}
              </h3>
              <p className="text-[11px] text-white/85 font-medium">
                {prescriptionPayload?.patientName || (isAr ? 'المريض' : 'Patient')} · {prescriptionPayload?.drugs?.length || 0} {isAr ? 'دواء' : 'médicament(s)'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          {/* Phone & Email Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                {isAr ? 'رقم هاتف المريض (+216)' : 'Téléphone du patient (+216)'}
              </label>
              <div className="relative">
                <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="98 123 456"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-[#00A896]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                {isAr ? 'البريد الإلكتروني (اختياري)' : 'Email du patient (optionnel)'}
              </label>
              <div className="relative">
                <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="patient@email.com"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-[#00A896]"
                />
              </div>
            </div>
          </div>

          {/* Live Account Detection Status */}
          {lookingUp && (
            <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-[#00A896]" />
              <span>{isAr ? 'جاري البحث عن حساب المريض في موعدي...' : 'Recherche du compte Maw3idi du patient...'}</span>
            </div>
          )}

          {!lookingUp && lookupResult?.found && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-black text-emerald-800 dark:text-emerald-300">
                    {isAr ? '✓ تم العثور على حساب موعدي للمريض' : '✓ Compte Maw3idi détecté !'}
                  </p>
                  <p className="text-[11px] font-semibold text-emerald-700/80 dark:text-emerald-400/80 truncate">
                    {lookupResult.patient?.name} · {lookupResult.patient?.phone || lookupResult.patient?.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={Boolean(sendingChannel)}
                onClick={() => handleDeliver('account')}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {sendingChannel === 'account' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span>{isAr ? 'إرسال مباشرة إلى حساب المريض (إشعار فوري)' : 'Envoyer sur son compte Maw3idi (Notification instantanée)'}</span>
              </button>
            </div>
          )}

          {!lookingUp && lookupResult && !lookupResult.found && (
            <div className="p-3 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 flex items-start gap-2.5">
              <UserPlus className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed">
                <strong className="block font-black">
                  {isAr ? 'المريض ليس لديه حساب موعدي بعد' : 'Aucun compte Maw3idi trouvé pour ce contact'}
                </strong>
                <span>
                  {isAr
                    ? 'يمكنك إرسالها فوراً عبر واتساب أو البريد أو QR، وستُربط تلقائياً بحسابه فور تسجيله بنفس الرقم.'
                    : 'Envoyez-la instantanément par WhatsApp, Email ou QR Code. Elle sera automatiquement rattachée à son compte dès qu\'il s\'inscrira avec ce numéro.'}
                </span>
              </div>
            </div>
          )}

          {/* Instant Delivery Options (Always available for both non-account and account patients) */}
          <div className="space-y-2">
            <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">
              {isAr ? 'طرق الإرسال الفوري (بدون حاجة لحساب)' : 'Envoi instantané (fonctionne même sans compte)'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                disabled={Boolean(sendingChannel)}
                onClick={() => handleDeliver('whatsapp')}
                className="py-2.5 px-3 rounded-xl bg-[#25D366]/12 hover:bg-[#25D366]/20 border border-[#25D366]/40 text-emerald-800 dark:text-emerald-300 text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {sendingChannel === 'whatsapp' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MessageCircle className="w-4 h-4 text-[#25D366]" />}
                <span>WhatsApp</span>
              </button>

              <button
                type="button"
                disabled={Boolean(sendingChannel)}
                onClick={() => handleDeliver('email')}
                className="py-2.5 px-3 rounded-xl bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/50 dark:hover:bg-sky-900/50 border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {sendingChannel === 'email' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-4 h-4" />}
                <span>Email</span>
              </button>

              <button
                type="button"
                disabled={Boolean(sendingChannel)}
                onClick={() => handleDeliver('qr')}
                className="py-2.5 px-3 rounded-xl bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/50 dark:hover:bg-teal-900/50 border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {sendingChannel === 'qr' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <QrCode className="w-4 h-4" />}
                <span>{isAr ? 'رمز QR' : 'QR Cabinet'}</span>
              </button>
            </div>
          </div>

          {/* Desk QR Code Display */}
          {deskQrDataUrl && (
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col items-center text-center space-y-2.5">
              <img
                src={deskQrDataUrl}
                alt="QR Code Ordonnance Patient"
                className="w-48 h-48 rounded-xl border border-slate-200 bg-white p-2 shadow-sm"
              />
              <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                {isAr ? 'اطلب من المريض توجيه كاميرا هاتفه نحو الشاشة' : 'Demandez au patient de scanner ce QR Code avec son téléphone'}
              </p>
            </div>
          )}

          {/* Success / Error Feedback */}
          {statusMsg && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-700 dark:text-emerald-300">
              <CheckCircle className="w-4 h-4 shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-300">
              {errorMsg}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
