import React, { useState, useEffect, useRef } from 'react';
import { X, Mail, Lock, CheckCircle2, Clock, RefreshCw, ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import api from '../../services/api';

const OTP_LENGTH = 6;
const OTP_TIMEOUT_SECONDS = 120; // 2 minutes

function formatCountdown(secs) {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function ForgotPasswordModal({ isOpen, onClose, initialEmail = '' }) {
  const { lang, isRtl } = useLanguage();
  const isAr = lang === 'ar';

  const [step, setStep] = useState(1); // 1: Email, 2: OTP Code, 3: New Password, 4: Success
  const [email, setEmail] = useState(initialEmail || '');
  const [resetToken, setResetToken] = useState('');
  const [verifiedToken, setVerifiedToken] = useState('');
  const [otpDigits, setOtpDigits] = useState(Array(OTP_LENGTH).fill(''));
  const [secondsLeft, setSecondsLeft] = useState(OTP_TIMEOUT_SECONDS);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  const otpRefs = useRef([]);

  // Reset modal state cleanly when opened
  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setEmail(initialEmail || '');
      setResetToken('');
      setVerifiedToken('');
      setOtpDigits(Array(OTP_LENGTH).fill(''));
      setSecondsLeft(OTP_TIMEOUT_SECONDS);
      setNewPassword('');
      setConfirmPassword('');
      setError('');
      setLoading(false);
      setResending(false);
    }
  }, [isOpen, initialEmail]);

  // Close on Escape key
  useEffect(() => {
    function handleKeyDown(e) {
      if ((e.key === 'Escape' || e.key === 'Esc') && isOpen) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // 2-minute countdown timer on Step 2
  useEffect(() => {
    if (!isOpen || step !== 2) return;
    if (secondsLeft <= 0) return;

    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [isOpen, step, secondsLeft]);

  // Auto-focus first OTP box when entering Step 2
  useEffect(() => {
    if (isOpen && step === 2) {
      setTimeout(() => {
        otpRefs.current[0]?.focus();
      }, 100);
    }
  }, [isOpen, step]);

  if (!isOpen) return null;

  const code = otpDigits.join('');
  const isExpired = step === 2 && secondsLeft <= 0;

  const handleOtpChange = (index, rawValue) => {
    const cleaned = String(rawValue || '').replace(/\D/g, '');
    if (!cleaned) {
      setOtpDigits((prev) => {
        const next = [...prev];
        next[index] = '';
        return next;
      });
      return;
    }

    // Handle multi-digit autofill / paste directly inside onChange
    if (cleaned.length > 1) {
      const next = [...otpDigits];
      for (let i = 0; i < cleaned.length && index + i < OTP_LENGTH; i++) {
        next[index + i] = cleaned[i];
      }
      setOtpDigits(next);
      const focusIdx = Math.min(index + cleaned.length, OTP_LENGTH - 1);
      otpRefs.current[focusIdx]?.focus();
      setError('');
      return;
    }

    // Single digit entry -> auto-advance cursor to next box
    setOtpDigits((prev) => {
      const next = [...prev];
      next[index] = cleaned;
      return next;
    });
    setError('');
    if (index < OTP_LENGTH - 1) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace') {
      if (otpDigits[index]) {
        setOtpDigits((prev) => {
          const next = [...prev];
          next[index] = '';
          return next;
        });
      } else if (index > 0) {
        e.preventDefault();
        setOtpDigits((prev) => {
          const next = [...prev];
          next[index - 1] = '';
          return next;
        });
        otpRefs.current[index - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      otpRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      e.preventDefault();
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (e) => {
    e.preventDefault();
    const pasted = (e.clipboardData || window.clipboardData)?.getData('text') || '';
    const digits = pasted.replace(/\D/g, '').slice(0, OTP_LENGTH);
    if (!digits) return;

    const next = Array(OTP_LENGTH).fill('');
    for (let i = 0; i < digits.length; i++) {
      next[i] = digits[i];
    }
    setOtpDigits(next);
    setError('');
    const focusIdx = Math.min(digits.length, OTP_LENGTH - 1);
    otpRefs.current[focusIdx]?.focus();
  };

  const handleStep1 = async (e) => {
    e?.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.forgotPassword(email.trim());
      if (res && res.userExists === false) {
        setError(
          isAr
            ? 'لا يوجد حساب مسجل بهذا البريد الإلكتروني. يرجى التحقق من العنوان.'
            : 'Aucun compte n’est associé à cette adresse email. Vérifiez l’orthographe.'
        );
        return;
      }
      if (!res?.resetToken) {
        setError(
          res?.message ||
            (isAr
              ? 'تعذر إرسال رمز التحقق إلى بريدك الإلكتروني حالياً.'
              : "Impossible d'envoyer le code de vérification pour le moment.")
        );
        return;
      }
      setResetToken(res.resetToken);
      setOtpDigits(Array(OTP_LENGTH).fill(''));
      setSecondsLeft(OTP_TIMEOUT_SECONDS);
      setStep(2);
    } catch (err) {
      setError(err.message || (isAr ? 'حدث خطأ أثناء إرسال الرمز.' : "Erreur lors de l'envoi du code"));
    } finally {
      setLoading(false);
    }
  };

  const handleResendCode = async () => {
    setError('');
    setResending(true);
    try {
      const res = await api.forgotPassword(email.trim());
      setResetToken(res.resetToken || '');
      setOtpDigits(Array(OTP_LENGTH).fill(''));
      setSecondsLeft(OTP_TIMEOUT_SECONDS);
      setTimeout(() => otpRefs.current[0]?.focus(), 100);
    } catch (err) {
      setError(err.message || (isAr ? 'تعذر إعادة إرسال الرمز.' : 'Impossible de renvoyer le code'));
    } finally {
      setResending(false);
    }
  };

  const handleStep2 = async (e) => {
    e?.preventDefault();
    if (isExpired) {
      setError(
        isAr
          ? 'انتهت مهلة صلاحية الرمز (دقيقتان). يرجى طلب رمز جديد.'
          : 'Le délai de 2 minutes est expiré. Veuillez demander un nouveau code.'
      );
      return;
    }
    if (code.length < OTP_LENGTH) {
      setError(
        isAr
          ? 'يرجى إدخال الأرقام الستة كاملة لرمز التحقق.'
          : 'Veuillez saisir les 6 chiffres du code de vérification.'
      );
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await api.verifyResetCode({ resetToken, code });
      setVerifiedToken(res.verifiedToken);
      setStep(3);
    } catch (err) {
      setError(err.message || (isAr ? 'رمز التحقق غير صحيح أو منتهي الصلاحية.' : 'Code de vérification invalide'));
    } finally {
      setLoading(false);
    }
  };

  const handleStep3 = async (e) => {
    e?.preventDefault();
    if (newPassword.length < 8) {
      setError(
        isAr
          ? 'يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.'
          : 'Le mot de passe doit contenir au moins 8 caractères.'
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(isAr ? 'كلمتا المرور غير متطابقتين.' : 'Les mots de passe ne correspondent pas');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await api.resetPassword({ verifiedToken, newPassword });
      setStep(4);
    } catch (err) {
      setError(err.message || (isAr ? 'حدث خطأ أثناء إعادة تعيين كلمة المرور.' : 'Erreur réinitialisation mot de passe'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      onClick={onClose}
      className="fixed inset-0 z-[9995] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg sm:max-w-xl bg-white dark:bg-[#0b132b] text-slate-800 dark:text-slate-100 rounded-3xl p-6 sm:p-9 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-6 max-h-[92vh] overflow-y-auto"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
              {isAr ? 'استرجاع الحساب' : 'Récupération de Compte'}
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 font-medium">
              {step <= 3
                ? isAr
                  ? `الخطوة ${step} من 3 • تحقق آمن`
                  : `Étape ${step} sur 3 • Vérification sécurisée`
                : isAr
                  ? 'تم التحقق بنجاح'
                  : 'Vérification terminée'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق' : 'Fermer'}
            className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Progress Bar */}
        {step <= 3 && (
          <div className="grid grid-cols-3 gap-2">
            {[1, 2, 3].map((s) => (
              <div
                key={s}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  s <= step ? 'bg-[#00A896]' : 'bg-slate-200 dark:bg-slate-800'
                }`}
              />
            ))}
          </div>
        )}

        {error && (
          <div className="p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs sm:text-sm rounded-2xl font-bold">
            {error}
          </div>
        )}

        {/* STEP 1: Enter Email */}
        {step === 1 && (
          <form onSubmit={handleStep1} className="space-y-5 text-sm">
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              {isAr
                ? 'أدخل عنوان البريد الإلكتروني المرتبط بحسابك لتلقي رمز تحقق آمن مكوّن من 6 أرقام.'
                : "Saisissez l'adresse email de votre compte pour recevoir un code OTP de sécurité à 6 chiffres."}
            </p>
            <div>
              <label className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">
                {isAr ? 'البريد الإلكتروني' : 'Adresse Email'}
              </label>
              <div className="relative">
                <Mail className={`w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 pointer-events-none ${isAr ? 'right-3.5' : 'left-3.5'}`} />
                <input
                  type="email"
                  required
                  dir="ltr"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="votre.email@gmail.com"
                  className={`w-full py-3.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl font-bold text-sm outline-none focus:ring-2 focus:ring-[#00b4b6] ${isAr ? 'pr-11 pl-4 text-right' : 'pl-11 pr-4 text-left'}`}
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#0086cd] hover:bg-[#0074b3] disabled:opacity-60 text-white font-black py-4 px-6 rounded-2xl shadow-lg cursor-pointer transition-all text-sm sm:text-base"
            >
              {loading
                ? isAr
                  ? 'جاري إرسال الرمز...'
                  : 'Envoi du code...'
                : isAr
                  ? 'إرسال رمز التحقق ‹'
                  : 'Envoyer le Code OTP ›'}
            </button>
          </form>
        )}

        {/* STEP 2: Enter 6-Digit OTP in 6 Separate Boxes + 2-Minute Countdown */}
        {step === 2 && (
          <form onSubmit={handleStep2} className="space-y-5 text-sm">
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              {isAr ? (
                <>
                  أدخل رمز التحقق المكوّن من 6 أرقام المرسل إلى{' '}
                  <bdi dir="ltr" className="font-black text-slate-900 dark:text-white">{email}</bdi>.
                </>
              ) : (
                <>
                  Saisissez le code à 6 chiffres envoyé à{' '}
                  <strong className="text-slate-900 dark:text-white">{email}</strong>.
                </>
              )}
            </p>

            {/* 2-Minute Countdown Badge */}
            <div
              className={`flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border text-xs sm:text-sm font-bold transition-colors ${
                isExpired
                  ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                  : secondsLeft <= 30
                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300'
                    : 'bg-teal-50 dark:bg-teal-950/40 border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300'
              }`}
            >
              <span className="flex items-center gap-2">
                <Clock className="w-4 h-4 shrink-0" />
                {isExpired
                  ? isAr
                    ? 'انتهت صلاحية الرمز — أعد إرسال رمز جديد'
                    : 'Code expiré — veuillez renvoyer un nouveau code'
                  : isAr
                    ? 'صلاحية رمز الاسترجاع تنتهي خلال :'
                    : 'Temps restant avant expiration :'}
              </span>
              <span dir="ltr" className="font-mono text-sm sm:text-base font-black tracking-wider shrink-0">
                {formatCountdown(secondsLeft)}
              </span>
            </div>

            {/* 6 Individual OTP Digit Boxes (Always LTR left-to-right) */}
            <div
              dir="ltr"
              onPaste={handleOtpPaste}
              className="flex items-center justify-center gap-2 sm:gap-3.5 py-2"
            >
              {otpDigits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    otpRefs.current[idx] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                  maxLength={OTP_LENGTH}
                  disabled={isExpired || loading}
                  value={digit}
                  onChange={(e) => handleOtpChange(idx, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                  onFocus={(e) => e.target.select()}
                  aria-label={`Digit ${idx + 1}`}
                  className={`w-11 h-14 sm:w-14 sm:h-16 text-center font-mono text-2xl sm:text-3xl font-black rounded-2xl border-2 outline-none transition-all ${
                    isExpired
                      ? 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400 cursor-not-allowed'
                      : digit
                        ? 'bg-teal-50/50 dark:bg-teal-950/30 border-[#00A896] text-slate-900 dark:text-white shadow-xs'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:border-[#0086cd] focus:ring-2 focus:ring-[#0086cd]/25'
                  }`}
                />
              ))}
            </div>

            <button
              type="submit"
              disabled={loading || isExpired || code.length < OTP_LENGTH}
              className="w-full bg-[#00A896] hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-black py-4 px-6 rounded-2xl shadow-lg cursor-pointer transition-all text-sm sm:text-base"
            >
              {loading
                ? isAr
                  ? 'جاري التحقق...'
                  : 'Validation...'
                : isAr
                  ? 'تأكيد الرمز ‹'
                  : 'Valider le Code ›'}
            </button>

            {/* Footer actions: Resend & Back */}
            <div className="flex items-center justify-between gap-3 pt-1 text-xs sm:text-sm">
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setStep(1);
                }}
                className="font-bold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
                <span>{isAr ? 'تغيير البريد' : "Changer d'email"}</span>
              </button>

              <button
                type="button"
                onClick={handleResendCode}
                disabled={resending}
                className="font-extrabold text-[#0086cd] dark:text-cyan-400 hover:underline flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
                <span>
                  {resending
                    ? isAr
                      ? 'جاري الإرسال...'
                      : 'Envoi...'
                    : isAr
                      ? 'إعادة إرسال الرمز'
                      : 'Renvoyer le code'}
                </span>
              </button>
            </div>
          </form>
        )}

        {/* STEP 3: Enter New Password */}
        {step === 3 && (
          <form onSubmit={handleStep3} className="space-y-5 text-sm">
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              {isAr
                ? 'اختر كلمة مرور جديدة قوية (8 أحرف على الأقل، حرف كبير، رقم ورمز).'
                : 'Choisissez un nouveau mot de passe robuste (min. 8 caractères, majuscule, chiffre et symbole).'}
            </p>
            <div>
              <label className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">
                {isAr ? 'كلمة المرور الجديدة' : 'Nouveau mot de passe'}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showNewPass ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full ps-10 pe-11 py-3.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl font-bold outline-none focus:ring-2 focus:ring-[#00b4b6]"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPass((p) => !p)}
                  className="absolute end-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div>
              <label className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">
                {isAr ? 'تأكيد كلمة المرور' : 'Confirmer le mot de passe'}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showConfirmPass ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full ps-10 pe-11 py-3.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl font-bold outline-none focus:ring-2 focus:ring-[#00b4b6]"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPass((p) => !p)}
                  className="absolute end-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showConfirmPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#0086cd] hover:bg-[#0074b3] disabled:opacity-60 text-white font-black py-4 px-6 rounded-2xl shadow-lg cursor-pointer transition-all text-sm sm:text-base"
            >
              {loading
                ? isAr
                  ? 'جاري التحديث...'
                  : 'Mise à jour...'
                : isAr
                  ? 'حفظ كلمة المرور الجديدة'
                  : 'Enregistrer le Nouveau Mot de Passe'}
            </button>
          </form>
        )}

        {/* STEP 4: Success */}
        {step === 4 && (
          <div className="text-center py-6 space-y-4">
            <CheckCircle2 className="w-16 h-16 text-emerald-500 mx-auto" />
            <h4 className="text-xl font-black text-slate-900 dark:text-white">
              {isAr ? 'تمت إعادة تعيين كلمة المرور بنجاح!' : 'Mot de passe réinitialisé !'}
            </h4>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
              {isAr
                ? 'تم تحديث حسابك بنجاح. يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة بكل أمان.'
                : 'Votre compte est déverrouillé et à jour. Vous pouvez maintenant vous connecter en toute sécurité.'}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="w-full bg-[#00b4b6] hover:bg-teal-600 text-white font-black py-4 px-6 rounded-2xl shadow-lg cursor-pointer text-sm sm:text-base"
            >
              {isAr ? 'الانتقال إلى تسجيل الدخول' : 'Accéder à la Connexion'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
