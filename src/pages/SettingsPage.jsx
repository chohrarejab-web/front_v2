import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { 
  User, Mail, Phone, MapPin, Calendar, Lock, ShieldCheck, Check, 
  Camera, Upload, Trash2, ArrowLeft, Save, AlertCircle, Sparkles, Key,
  Shield, LogIn, UserPlus, RefreshCw, ChevronDown, Search, X, Crosshair, Loader2,
  Download, AlertTriangle
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { GOVERNORATES_AR, TUNISIAN_GOVERNORATES } from '../data/tunisiaData';
import ToastNotification from '../components/common/ToastNotification';
import TunisianPhoneInput from '../components/common/TunisianPhoneInput';
import { isMobileApp } from '../utils/mobilePlatform';
import api from '../services/api';

// Preset avatar options pour le patient (utilisateur simple)
const getPresetAvatars = (isAr) => [
  { id: 'av-1', label: isAr ? 'امرأة 1' : 'Femme 1', url: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=256&h=256&q=80&fm=avif' },
  { id: 'av-2', label: isAr ? 'رجل 1' : 'Homme 1', url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=256&h=256&q=80&fm=avif' },
  { id: 'av-3', label: isAr ? 'امرأة 2' : 'Femme 2', url: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=256&h=256&q=80&fm=avif' },
  { id: 'av-4', label: isAr ? 'رجل 2' : 'Homme 2', url: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=256&h=256&q=80&fm=avif' },
  { id: 'av-5', label: isAr ? 'امرأة 3' : 'Femme 3', url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=256&h=256&q=80&fm=avif' },
  { id: 'av-6', label: isAr ? 'رجل 3' : 'Homme 3', url: 'https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?auto=format&fit=crop&w=256&h=256&q=80&fm=avif' },
];

function resolveAvatar(avatar) {
  if (!avatar) return 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=256&h=256&q=80&fm=avif';
  if (avatar.startsWith('http://') || avatar.startsWith('https://') || avatar.startsWith('data:')) return avatar;
  const cleaned = avatar.replace(/^(\.\.\/)+/, '').replace(/^\/?images\//, '');
  return `/images/${cleaned}`;
}

export default function SettingsPage({ onOpenLogin, onOpenSignup }) {
  const { user, updateProfile, logout, isAuthenticated, loading: authLoading } = useAuth();
  const { lang, isRtl, t } = useLanguage();
  const isAr = lang === 'ar';
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  // Redirection : les paramètres de compte généraux sont exclusivement réservés à l'utilisateur simple (patient)
  // Les médecins gèrent leur profil et cabinet directement dans leur espace dédié (/doctor/dashboard)
  useEffect(() => {
    if (!authLoading && user && (user.role === 'DOCTOR' || Boolean(user.doctorId))) {
      navigate('/doctor/dashboard', { replace: true });
    }
  }, [user, authLoading, navigate]);

  // Form states pour l'utilisateur simple (patient)
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    avatar: '',
    address: '',
    city: 'Tunis',
    birthDate: '',
    gender: '',
    // Security fields
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });

  const [citySheetOpen, setCitySheetOpen] = useState(false);
  const [citySearch, setCitySearch] = useState('');

  // INPDP Data Rights states (Export & Account Erasure)
  const [exportingData, setExportingData] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const isGoogleOnlyUser = user?.provider === 'google' || user?.authProvider === 'GOOGLE';

  const handleExportMyData = async () => {
    setExportingData(true);
    setErrorMsg('');
    try {
      const res = await api.exportMyData();
      const blob = new Blob([JSON.stringify(res, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `maw3idi_mes_donnees_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setSuccessMsg(isAr
        ? 'تم تحميل نسخة كاملة من معطياتك الشخصية بصيغة JSON بنجاح.'
        : 'Copie complète de vos données personnelles téléchargée (JSON).');
    } catch (err) {
      setErrorMsg(err?.message || (isAr ? 'تعذر تصدير المعطيات.' : 'Impossible d\'exporter vos données.'));
    } finally {
      setExportingData(false);
    }
  };

  const handleConfirmDeleteAccount = async (e) => {
    e.preventDefault();
    setDeleteError('');
    setDeletingAccount(true);
    try {
      await api.deleteMyAccount(
        isGoogleOnlyUser
          ? { confirmText: deleteConfirmText }
          : { password: deletePassword }
      );
      setDeleteModalOpen(false);
      if (logout) await logout();
      navigate('/', { replace: true });
    } catch (err) {
      setDeleteError(err?.message || (isAr ? 'فشل حذف الحساب.' : 'Échec de la suppression du compte.'));
    } finally {
      setDeletingAccount(false);
    }
  };
  const [locatingAddress, setLocatingAddress] = useState(false);

  const handleLocateAddress = () => {
    if (!navigator.geolocation) {
      setErrorMsg(isAr ? 'تحديد الموقع غير مدعوم على هذا الجهاز.' : 'La géolocalisation n’est pas disponible sur cet appareil.');
      return;
    }
    setLocatingAddress(true);
    setErrorMsg('');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        try {
          const resp = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&accept-language=${isAr ? 'ar' : 'fr'}`
          );
          const geo = await resp.json();
          const addr = geo?.address || {};
          const road = [addr.house_number, addr.road || addr.neighbourhood || addr.suburb].filter(Boolean).join(' ');
          const cityRaw = addr.state || addr.city || addr.town || addr.county || '';
          const matchedGov = TUNISIAN_GOVERNORATES.find(
            (g) => cityRaw.toLowerCase().includes(g.toLowerCase()) || String(GOVERNORATES_AR[g] || '').includes(cityRaw)
          );
          const composed = [road, addr.suburb, addr.city || addr.town, addr.postcode].filter(Boolean).join(', ') || geo?.display_name || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
          setFormData((prev) => ({
            ...prev,
            address: composed,
            city: matchedGov || prev.city
          }));
          setSuccessMsg(isAr ? 'تم تحديد موقعك وعنوانك بنجاح' : 'Votre position et adresse ont été détectées');
        } catch {
          setFormData((prev) => ({ ...prev, address: `${latitude.toFixed(5)}, ${longitude.toFixed(5)}` }));
        } finally {
          setLocatingAddress(false);
        }
      },
      () => {
        setLocatingAddress(false);
        setErrorMsg(isAr ? 'يرجى السماح للتطبيق بالوصول إلى الموقع الجغرافي (GPS).' : 'Veuillez autoriser l’accès à votre position (GPS).');
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  };
  const [dateSheetOpen, setDateSheetOpen] = useState(false);
  const [draftDay, setDraftDay] = useState(1);
  const [draftMonth, setDraftMonth] = useState(1);
  const [draftYear, setDraftYear] = useState(1995);

  const MONTHS_FR = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
  const MONTHS_AR = ['جانفي', 'فيفري', 'مارس', 'أفريل', 'ماي', 'جوان', 'جويلية', 'أوت', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

  const openBirthDatePicker = () => {
    const raw = formData.birthDate || '';
    const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (match) {
      setDraftYear(Number(match[1]));
      setDraftMonth(Number(match[2]));
      setDraftDay(Number(match[3]));
    } else {
      setDraftYear(1995);
      setDraftMonth(6);
      setDraftDay(15);
    }
    setDateSheetOpen(true);
  };

  const formattedBirthDate = (() => {
    const raw = formData.birthDate || '';
    const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return isAr ? 'اختر تاريخ الولادة' : 'Choisir une date';
    const y = Number(match[1]);
    const m = Number(match[2]);
    const d = Number(match[3]);
    const monthName = (isAr ? MONTHS_AR : MONTHS_FR)[m - 1] || match[2];
    return `${String(d).padStart(2, '0')} ${monthName} ${y}`;
  })();

  const currentYearNum = new Date().getFullYear();
  const yearsList = Array.from({ length: 100 }, (_, i) => currentYearNum - i);
  const daysInDraftMonth = new Date(draftYear, draftMonth, 0).getDate();
  const daysList = Array.from({ length: daysInDraftMonth }, (_, i) => i + 1);

  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [showPasswordSection, setShowPasswordSection] = useState(false);

  // Initialisation avec les données du compte patient connecté
  useEffect(() => {
    if (user) {
      setFormData(prev => ({
        ...prev,
        name: user.name || '',
        email: user.email || '',
        phone: user.phone || '+216 20 999 123',
        avatar: user.avatar || '',
        address: user.address || '15 Rue de Palestine, Lafayette',
        city: user.city || 'Tunis',
        birthDate: user.birthDate || '1992-06-14',
        gender: user.gender || '',
      }));
    }
  }, [user]);

  // Handle image upload from computer (Base64)
  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrorMsg(isAr ? 'يرجى اختيار ملف صورة صالح (JPG, PNG, WebP).' : 'Veuillez sélectionner un fichier image valide (JPG, PNG, WebP).');
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setErrorMsg(isAr ? 'حجم الصورة كبير جداً (الحد الأقصى 2 ميغابايت).' : "L'image est trop volumineuse (maximum 2 Mo).");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setFormData(prev => ({ ...prev, avatar: reader.result }));
      setErrorMsg('');
    };
    reader.readAsDataURL(file);
  };

  const handleSelectPreset = (url) => {
    setFormData(prev => ({ ...prev, avatar: url }));
    setErrorMsg('');
  };

  const handleRemoveAvatar = () => {
    setFormData(prev => ({ ...prev, avatar: '' }));
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!formData.name.trim()) {
      setErrorMsg(isAr ? 'الاسم الكامل إجباري.' : 'Le nom complet est obligatoire.');
      return;
    }

    // Password validation if attempting to change
    if (formData.newPassword) {
      if (!formData.currentPassword) {
        setErrorMsg(isAr ? 'يرجى إدخال كلمة المرور الحالية لتغيير كلمة المرور.' : 'Veuillez saisir votre mot de passe actuel.');
        return;
      }
      if (formData.newPassword.length < 6) {
        setErrorMsg(isAr ? 'يجب أن تحتوي كلمة المرور الجديدة على 6 أحرف على الأقل.' : 'Le nouveau mot de passe doit comporter au moins 6 caractères.');
        return;
      }
      if (formData.newPassword !== formData.confirmPassword) {
        setErrorMsg(isAr ? 'كلمتا المرور غير متطابقتين.' : 'Les nouveaux mots de passe ne correspondent pas.');
        return;
      }
    }

    setSaving(true);
    try {
      const payload = {
        name: formData.name.trim(),
        phone: formData.phone.trim(),
        avatar: formData.avatar,
        address: formData.address.trim(),
        city: formData.city,
        birthDate: formData.birthDate,
        gender: formData.gender,
        ...(formData.newPassword ? {
          currentPassword: formData.currentPassword,
          newPassword: formData.newPassword
        } : {})
      };

      const res = await updateProfile(payload);

      if (res.success) {
        setSuccessMsg(isAr ? 'تم حفظ تعديلاتك بنجاح في قاعدة البيانات!' : 'Vos modifications ont été enregistrées avec succès dans la base de données !');
        setFormData(prev => ({
          ...prev,
          currentPassword: '',
          newPassword: '',
          confirmPassword: ''
        }));
        setShowPasswordSection(false);
        setTimeout(() => setSuccessMsg(''), 5000);
      }
    } catch (err) {
      setErrorMsg(err.message || (isAr ? 'حدث خطأ أثناء حفظ الملف الشخصي.' : 'Erreur lors de la sauvegarde du profil.'));
    } finally {
      setSaving(false);
    }
  };

  // User initials helper
  const getInitials = (name) => {
    if (!name) return 'U';
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  // 1. Loading state during auth initialization
  if (authLoading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center min-h-[60vh] px-4" dir={isRtl ? "rtl" : "ltr"}>
        <div className="w-16 h-16 rounded-3xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 flex items-center justify-center mb-4 text-[#00A896]">
          <RefreshCw className="w-7 h-7 animate-spin" />
        </div>
        <h3 className="text-base font-black text-slate-800 dark:text-slate-100">
          {isAr ? 'جاري التحقق من جلستك الآمنة...' : 'Vérification de votre session sécurisée...'}
        </h3>
        <p className="text-xs text-slate-400 mt-1">
          {isAr ? 'حماية وسرية المعطيات الطبية' : 'Confidentialité & protection des données'}
        </p>
      </div>
    );
  }

  // 2. Access Protection: BLOCK access if no user account is active
  if (!isAuthenticated || !user) {
    return (
      <div className="flex-1 max-w-2xl w-full mx-auto px-4 py-12 sm:py-20 flex flex-col items-center justify-center text-center" dir={isRtl ? "rtl" : "ltr"}>
        <div className="bg-white dark:bg-[#0c162d] p-8 sm:p-12 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl space-y-6 w-full animate-in fade-in zoom-in-95">
          {/* Security Shield Icon */}
          <div className="relative mx-auto w-20 h-20 rounded-3xl bg-gradient-to-tr from-[#00A896]/20 to-[#0086cd]/20 border border-[#00A896]/30 flex items-center justify-center text-[#00A896] shadow-lg shadow-teal-500/10">
            <Shield className="w-10 h-10 text-[#00A896]" />
            <div className="absolute -bottom-1 -right-1 rtl:-right-auto rtl:-left-1 w-6 h-6 rounded-full bg-amber-500 text-white flex items-center justify-center shadow-md">
              <Lock className="w-3.5 h-3.5" />
            </div>
          </div>

          {/* Badge */}
          <div>
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-teal-50 dark:bg-teal-950/60 text-[#00A896] text-xs font-black uppercase tracking-wider border border-teal-200 dark:border-teal-800">
              {isAr ? '🔒 فضاء إعدادات آمن • حماية المعطيات الشخصية INPDP' : '🔒 Espace Paramètres Sécurisé • Protection INPDP'}
            </span>
          </div>

          {/* Heading & description */}
          <div className="space-y-2">
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
              {isAr ? 'تسجيل الدخول مطلوب' : 'Connexion Requise'}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto leading-relaxed">
              {isAr 
                ? 'الوصول إلى إعدادات الحساب وتعديل البيانات الشخصية مخصص حصرياً للمستخدمين الذين يملكون حساباً مفعلاً في المنصة.'
                : "L'accès aux paramètres de votre compte et à la modification de vos informations personnelles est strictement réservé aux utilisateurs disposant d'un compte actif."}
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={onOpenLogin}
              className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-gradient-to-r from-[#00b4b6] to-[#0086cd] hover:from-[#009b9d] hover:to-[#0074b3] text-white font-extrabold text-sm shadow-md shadow-teal-500/20 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>{isAr ? 'تسجيل الدخول إلى حسابي' : 'Se connecter à mon compte'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenSignup}
              className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-extrabold text-sm border border-slate-200 dark:border-slate-700 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>{isAr ? 'إنشاء حساب جديد' : 'Créer un compte'}</span>
            </button>
          </div>

          {/* Return to Home link */}
          <div className="pt-6 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-400">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 hover:text-teal-600 dark:hover:text-teal-400 transition-colors font-bold"
            >
              <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
              <span>{isAr ? 'العودة إلى الصفحة الرئيسية' : "Retour à l'accueil"}</span>
            </Link>
            <span className="flex items-center gap-1 font-medium">
              <span>{isAr ? '🛡️ مطابق للقانون التونسي لحماية المعطيات الشخصية عدد 63 لسنة 2004' : '🛡️ Conforme loi INPDP Tunisie n° 2004-63'}</span>
            </span>
          </div>
        </div>
      </div>
    );
  }

  const presetAvatarsList = getPresetAvatars(isAr);
  const mobileMode = isMobileApp();

  return (
    <div className={`min-h-screen bg-[#edf7f9] dark:bg-[#071120] text-slate-800 dark:text-slate-100 ${mobileMode ? 'py-4 pb-24' : 'py-6 sm:py-10'}`} dir={isRtl ? "rtl" : "ltr"}>
      <div className="max-w-5xl mx-auto px-3 sm:px-6 lg:px-8">
        
        {/* Top Navigation Breadcrumb & Back Button (Desktop web only) */}
        {!mobileMode && (
          <div className="flex items-center justify-between mb-6">
            <Link
              to="/patient/dashboard"
              className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-teal-700 dark:text-teal-400 bg-white/80 dark:bg-slate-800/80 px-3.5 py-2 rounded-xl shadow-xs border border-teal-100 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 transition-colors active:scale-98"
            >
              <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
              <span>{isAr ? "العودة إلى فضائي الصحي" : "Retour à mon espace santé"}</span>
            </Link>

            <span className="text-xs text-slate-500 font-semibold flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              {isAr ? 'بيانات مشفرة وفق مبادئ القانون التونسي INPDP (2004-63)' : 'Données chiffrées selon la Loi n° 2004-63 (INPDP)'}
            </span>
          </div>
        )}

        {/* Page Title & Hero Header (Compact card on mobile app) */}
        {mobileMode ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-xs border border-slate-100 dark:border-slate-800 mb-4 flex items-center justify-between">
            <div>
              <h1 className="text-lg font-black text-slate-900 dark:text-white tracking-tight">
                {isAr ? 'حسابي' : 'Mon Profil'}
              </h1>
              <p className="text-slate-500 dark:text-slate-400 text-xs mt-0.5">
                {user?.email || user?.name}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">
              <ShieldCheck className="w-3.5 h-3.5" />
              {isAr ? 'آمن' : 'Sécurisé'}
            </span>
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 shadow-xl shadow-teal-900/5 border border-teal-100/70 dark:border-slate-800 mb-8 relative overflow-hidden">
            <div className="absolute top-0 right-0 rtl:right-auto rtl:left-0 w-80 h-80 bg-teal-500/5 rounded-full blur-3xl -mr-20 rtl:-mr-0 rtl:-ml-20 -mt-20 pointer-events-none"></div>
            
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 relative z-10">
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-50 dark:bg-teal-950/60 border border-teal-200/60 dark:border-teal-800/60 text-teal-800 dark:text-teal-300 text-xs font-bold mb-2">
                  <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                  <span>{isAr ? "الفضاء الشخصي والأمان" : "Espace Personnel & Sécurité"}</span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
                  {isAr ? "إعدادات الحساب" : "Paramètres du Compte"}
                </h1>
                <p className="text-slate-500 dark:text-slate-400 text-xs sm:text-sm mt-1 max-w-xl">
                  {isAr 
                    ? "قم بتعديل معلوماتك الشخصية، صورتك وتأمين الوصول إلى ملفك الطبي على منصة موعدي." 
                    : "Modifiez vos informations personnelles, votre photo de profil et sécurisez l'accès à votre dossier médical Maw3idi."}
                </p>
              </div>

              <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800/60 px-4 py-2.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 text-xs shrink-0">
                <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></div>
                <span className="font-bold text-slate-700 dark:text-slate-200">
                  {user?.role === 'SUPER_ADMIN' 
                    ? (isAr ? 'حساب مشرف عام' : 'Compte Super Admin') 
                    : (isAr ? 'حساب مريض موثق' : 'Compte Patient Vérifié')}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Form Container */}
        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Left Column: Photo de Profil & Informations Rapides (4 cols) */}
          <div className="lg:col-span-4 space-y-6">
            
            {/* Card: Avatar & Upload */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-xl shadow-teal-900/5 border border-teal-100/70 dark:border-slate-800 text-center">
              <h2 className="text-sm font-black text-slate-900 dark:text-white mb-4 uppercase tracking-wider text-xs">
                {isAr ? "الصورة الشخصية" : "Photo de Profil"}
              </h2>

              {/* Avatar Preview */}
              <div 
                className="relative inline-block mx-auto mb-4 group cursor-pointer"
                title={isAr ? "الصورة الشخصية" : "Photo de profil"}
              >
                {formData.avatar ? (
                  <img
                    src={resolveAvatar(formData.avatar)}
                    onError={(e) => { e.currentTarget.src = 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=256&h=256&q=80&fm=avif'; }}
                    alt={formData.name || (isAr ? 'الملف الشخصي' : 'Profil')}
                    className="w-32 h-32 sm:w-36 sm:h-36 rounded-3xl object-cover border-4 border-white dark:border-slate-800 shadow-xl ring-4 ring-teal-500/20 group-hover:ring-teal-400 group-hover:scale-102 transition-all"
                  />
                ) : (
                  <div className="w-32 h-32 sm:w-36 sm:h-36 rounded-3xl bg-gradient-to-br from-teal-500 to-[#00A896] text-white flex items-center justify-center text-4xl font-black shadow-xl border-4 border-white dark:border-slate-800 ring-4 ring-teal-500/20">
                    {getInitials(formData.name)}
                  </div>
                )}

                {/* Edit overlay on hover */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    fileInputRef.current?.click();
                  }}
                  className="absolute inset-0 bg-black/40 rounded-3xl opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center text-white text-xs font-bold transition-opacity cursor-pointer gap-1"
                  title={isAr ? "تغيير الصورة" : "Changer la photo"}
                >
                  <Camera className="w-6 h-6" />
                  <span>{isAr ? "تغيير" : "Changer"}</span>
                </button>

                <span className="absolute bottom-1 right-1 rtl:right-auto rtl:left-1 w-6 h-6 bg-emerald-500 border-2 border-white dark:border-slate-800 rounded-full flex items-center justify-center text-white text-[10px] font-black shadow-xs">
                  ✓
                </span>
              </div>

              {/* Upload Controls */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="hidden"
              />

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full inline-flex items-center justify-center gap-2 bg-[#00A896] hover:bg-teal-700 text-white font-bold text-xs px-4 py-2.5 rounded-2xl shadow-sm transition-all hover:scale-102 active:scale-98 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{isAr ? "تحميل صورة من جهازي" : "Importer depuis mon appareil"}</span>
                </button>

                {formData.avatar && (
                  <button
                    type="button"
                    onClick={handleRemoveAvatar}
                    className="w-full inline-flex items-center justify-center gap-1.5 text-xs text-rose-500 hover:text-rose-700 py-1.5 transition-colors cursor-pointer font-bold"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{isAr ? "حذف الصورة" : "Supprimer la photo"}</span>
                  </button>
                )}
              </div>

              {/* Preset Avatars */}
              <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800 text-left rtl:text-right">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block mb-2">
                  {isAr ? "أو اختر صورة من المعرض :" : "Ou choisir un avatar de la galerie :"}
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {presetAvatarsList.map((av) => (
                    <button
                      key={av.id}
                      type="button"
                      onClick={() => handleSelectPreset(av.url)}
                      className={`relative rounded-xl overflow-hidden aspect-square border-2 transition-all cursor-pointer ${
                        formData.avatar === av.url
                          ? 'border-teal-500 ring-2 ring-teal-500/30 scale-105'
                          : 'border-transparent hover:border-slate-300 dark:hover:border-slate-600 opacity-80 hover:opacity-100'
                      }`}
                      title={av.label}
                    >
                      <img src={av.url} alt={av.label} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>

            </div>

            {/* Quick Meta Info Card */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 shadow-xl shadow-teal-900/5 border border-teal-100/70 dark:border-slate-800 text-xs space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800 text-slate-600 dark:text-slate-400">
                <span>{isAr ? "نوع الحساب :" : "Rôle du compte :"}</span>
                <span className="font-bold text-slate-900 dark:text-white capitalize">
                  {user?.role === 'SUPER_ADMIN' ? (isAr ? 'مشرف عام' : 'Super Admin') : (isAr ? 'مريض (مستخدم)' : 'Patient / Simple')}
                </span>
              </div>
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800 text-slate-600 dark:text-slate-400">
                <span>{isAr ? "المعرّف بالنظام :" : "Identifiant système :"}</span>
                <span className="font-mono text-[11px] font-bold text-teal-700 dark:text-teal-400">{user?.uuid || user?.id || 'usr-patient'}</span>
              </div>
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span>{isAr ? "حالة الأمان :" : "Statut sécurité :"}</span>
                <span className="text-emerald-600 font-bold flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" /> {isAr ? "مفعل ومؤمّن" : "Actif et protégé"}
                </span>
              </div>
            </div>

          </div>

          {/* Right Column: Informations & Paramètres (8 cols) */}
          <div className="lg:col-span-8 space-y-6">
            
            {/* Card 1: Coordonnées & Données Personnelles */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 shadow-xl shadow-teal-900/5 border border-teal-100/70 dark:border-slate-800">
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white mb-5 flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <User className="w-5 h-5 text-teal-600" />
                <span>{isAr ? "المعلومات الشخصية" : "Informations Personnelles"}</span>
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
                
                {/* Nom complet */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    {isAr ? "الاسم واللقب" : "Nom & Prénom"} <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 rtl:left-auto rtl:right-3.5 top-3.5" />
                    <input
                      type="text"
                      required
                      value={formData.name}
                      onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                      placeholder={isAr ? "فاطمة بن علي" : "Fatma Benali"}
                      className="w-full pl-10 rtl:pl-3.5 rtl:pr-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-800 dark:text-slate-100 text-sm font-semibold focus:ring-2 focus:ring-teal-500 focus:outline-none transition-all"
                    />
                  </div>
                </div>

                {/* Email (Readonly with Verified badge) */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center justify-between">
                    <span>{isAr ? "البريد الإلكتروني" : "Adresse Email"}</span>
                    <span className="text-[10px] text-emerald-600 font-bold bg-emerald-50 dark:bg-emerald-950/60 px-1.5 py-0.5 rounded">
                      {isAr ? "موثق ✓" : "Vérifié ✓"}
                    </span>
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 rtl:left-auto rtl:right-3.5 top-3.5" />
                    <input
                      type="email"
                      readOnly
                      value={formData.email}
                      className="w-full pl-10 rtl:pl-3.5 rtl:pr-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-sm font-medium cursor-not-allowed"
                    />
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">
                    {isAr ? "البريد الإلكتروني مرتبط بملفاتك الصحية المؤمنة وفق معايير INPDP." : "L'adresse email est liée à vos dossiers INPDP sécurisés."}
                  </p>
                </div>

                {/* Téléphone */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    {isAr ? "رقم الهاتف" : "Numéro de Téléphone"} <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 rtl:left-auto rtl:right-3.5 top-3.5" />
                    <TunisianPhoneInput
                      value={formData.phone}
                      onChange={(e) => setFormData(prev => ({ ...prev, phone: e.target.value }))}
                      placeholder="+216 20 999 123"
                      className="w-full pl-10 rtl:pl-3.5 rtl:pr-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-800 dark:text-slate-100 text-sm font-semibold focus:ring-2 focus:ring-teal-500 focus:outline-none transition-all"
                    />
                  </div>
                </div>

                {/* Gouvernorat / Ville (Modern Maw3idi Bottom-Sheet Picker) */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    {isAr ? "الولاية / المدينة" : "Gouvernorat / Ville"}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setCitySearch('');
                      setCitySheetOpen(true);
                    }}
                    className="w-full relative flex items-center justify-between pl-10 rtl:pl-3.5 rtl:pr-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 hover:border-teal-400 dark:hover:border-teal-600 text-slate-800 dark:text-slate-100 text-sm font-semibold focus:ring-2 focus:ring-teal-500 focus:outline-none transition-all cursor-pointer text-start"
                  >
                    <MapPin className="w-4 h-4 text-[#00A896] absolute left-3.5 rtl:left-auto rtl:right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <span className="truncate">
                      {(() => {
                        const normalized = formData.city === 'La Manouba' ? 'Manouba' : (formData.city || 'Tunis');
                        return isAr ? (GOVERNORATES_AR[normalized] || normalized) : normalized;
                      })()}
                    </span>
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                </div>

                {/* Date de naissance (Modern Maw3idi Date Bottom-Sheet Picker) */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    {isAr ? "تاريخ الولادة" : "Date de Naissance"}
                  </label>
                  <button
                    type="button"
                    onClick={openBirthDatePicker}
                    className="w-full relative flex items-center justify-between pl-10 rtl:pl-3.5 rtl:pr-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 hover:border-teal-400 dark:hover:border-teal-600 text-slate-800 dark:text-slate-100 text-sm font-semibold focus:ring-2 focus:ring-teal-500 focus:outline-none transition-all cursor-pointer text-start"
                  >
                    <Calendar className="w-4 h-4 text-[#0086cd] dark:text-cyan-400 absolute left-3.5 rtl:left-auto rtl:right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <span className={`truncate ${formData.birthDate ? '' : 'text-slate-400 font-medium'}`}>
                      {formattedBirthDate}
                    </span>
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                </div>

                {/* Genre (Modern Maw3idi Segmented Pill Selector) */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    {isAr ? "الجنس" : "Genre"}
                  </label>
                  <div className="grid grid-cols-3 gap-2 p-1 rounded-2xl bg-slate-100/90 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80">
                    {[
                      { value: '', label: isAr ? 'غير محدد' : 'Non spécifié' },
                      { value: 'F', label: isAr ? 'أنثى' : 'Femme' },
                      { value: 'M', label: isAr ? 'ذكر' : 'Homme' }
                    ].map((opt) => {
                      const active = (formData.gender || '') === opt.value;
                      return (
                        <button
                          key={opt.value || 'none'}
                          type="button"
                          onClick={() => setFormData(prev => ({ ...prev, gender: opt.value }))}
                          className={`py-2 px-1.5 rounded-xl text-[11px] sm:text-xs font-extrabold transition-all cursor-pointer flex items-center justify-center gap-1 whitespace-nowrap ${
                            active
                              ? 'bg-gradient-to-r from-[#0086cd] to-[#00a896] text-white shadow-sm'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-700/50'
                          }`}
                        >
                          {active && <Check className="w-3 h-3 shrink-0" />}
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Adresse complète */}
                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between mb-1.5 gap-2">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                      {isAr ? "عنوان الإقامة" : "Adresse de Résidence"}
                    </label>
                    <button
                      type="button"
                      onClick={handleLocateAddress}
                      disabled={locatingAddress}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 text-[#00A896] dark:text-teal-300 border border-teal-200/80 dark:border-teal-800 text-[11px] font-extrabold active:scale-95 transition-all cursor-pointer disabled:opacity-60"
                    >
                      {locatingAddress ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Crosshair className="w-3.5 h-3.5" />
                      )}
                      <span>{locatingAddress ? (isAr ? 'جاري التحديد...' : 'Localisation...') : (isAr ? 'موقعي GPS' : 'Ma position')}</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    value={formData.address}
                    onChange={(e) => setFormData(prev => ({ ...prev, address: e.target.value }))}
                    placeholder={isAr ? "الشارع، العمارة، الشقة، الرمز البريدي..." : "Numéro, rue, appartement, code postal..."}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-800 dark:text-slate-100 text-sm font-medium focus:ring-2 focus:ring-teal-500 focus:outline-none transition-all"
                  />
                </div>

              </div>
            </div>

            {/* Card 2: Sécurité & Mot de Passe */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 shadow-xl shadow-teal-900/5 border border-teal-100/70 dark:border-slate-800">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Key className="w-5 h-5 text-teal-600" />
                  <span>{isAr ? "أمان كلمة المرور" : "Sécurité du Mot de Passe"}</span>
                </h2>

                <button
                  type="button"
                  onClick={() => setShowPasswordSection(!showPasswordSection)}
                  className="text-xs font-bold text-teal-600 hover:text-teal-700 bg-teal-50 dark:bg-teal-950/60 px-3 py-1.5 rounded-xl transition-all cursor-pointer border border-teal-200/50"
                >
                  {showPasswordSection 
                    ? (isAr ? 'إخفاء' : 'Masquer') 
                    : (isAr ? 'تعديل كلمة المرور' : 'Modifier le mot de passe')}
                </button>
              </div>

              {showPasswordSection ? (
                <div className="mt-5 space-y-4 animate-fadeIn">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      {isAr ? "كلمة المرور الحالية" : "Mot de passe actuel"}
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 rtl:left-auto rtl:right-3.5 top-3.5" />
                      <input
                        type="password"
                        value={formData.currentPassword}
                        onChange={(e) => setFormData(prev => ({ ...prev, currentPassword: e.target.value }))}
                        placeholder="••••••••"
                        className="w-full pl-10 rtl:pl-3.5 rtl:pr-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-800 dark:text-slate-100 text-sm font-medium focus:ring-2 focus:ring-teal-500 focus:outline-none transition-all"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                        {isAr ? "كلمة المرور الجديدة" : "Nouveau mot de passe"}
                      </label>
                      <input
                        type="password"
                        value={formData.newPassword}
                        onChange={(e) => setFormData(prev => ({ ...prev, newPassword: e.target.value }))}
                        placeholder={isAr ? "6 أحرف على الأقل" : "Au moins 6 caractères"}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-800 dark:text-slate-100 text-sm font-medium focus:ring-2 focus:ring-teal-500 focus:outline-none transition-all"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                        {isAr ? "تأكيد كلمة المرور الجديدة" : "Confirmer le nouveau mot de passe"}
                      </label>
                      <input
                        type="password"
                        value={formData.confirmPassword}
                        onChange={(e) => setFormData(prev => ({ ...prev, confirmPassword: e.target.value }))}
                        placeholder={isAr ? "أعد إدخال كلمة المرور" : "Confirmez le mot de passe"}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-800 dark:text-slate-100 text-sm font-medium focus:ring-2 focus:ring-teal-500 focus:outline-none transition-all"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-3">
                  {isAr 
                    ? "يتم حفظ كلمة المرور الخاصة بك بطريقة آمنة وسرية لحماية حسابك." 
                    : "Votre mot de passe est protégé de manière confidentielle pour sécuriser votre compte."}
                </p>
              )}
            </div>

            {/* Bottom Actions Bar */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => navigate('/patient/dashboard')}
                className="px-5 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold text-sm hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer"
              >
                {isAr ? "إلغاء" : "Annuler"}
              </button>

              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 bg-[#00A896] hover:bg-teal-700 text-white font-black text-sm px-7 py-3 rounded-2xl shadow-lg shadow-teal-700/20 hover:shadow-xl transition-all hover:scale-102 active:scale-98 disabled:opacity-50 cursor-pointer"
              >
                {saving ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                    <span>{isAr ? "جاري الحفظ..." : "Enregistrement..."}</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>{isAr ? "حفظ التعديلات" : "Enregistrer les modifications"}</span>
                  </>
                )}
              </button>
            </div>

          </div>

        </form>

        {/* ════════ INPDP PRIVACY RIGHTS CARD (LOI N° 2004-63) ════════ */}
        <section className="mt-6 bg-white dark:bg-[#0c162d] rounded-3xl p-5 sm:p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-[#00A896] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                  {isAr ? 'حقوق حماية المعطيات الشخصية (INPDP — القانون 2004-63)' : 'Vos Droits & Protection des Données (Loi INPDP n° 2004-63)'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {isAr
                    ? 'ملفك الطبي مشفر بخوارزمية AES-256-GCM. يمكنك تحميل نسخة كاملة من معطياتك أو طلب الحذف النهائي في أي وقت.'
                    : 'Votre dossier médical est chiffré en AES-256-GCM. Téléchargez une copie de vos données ou demandez leur effacement à tout moment.'}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={handleExportMyData}
              disabled={exportingData}
              className="flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/40 dark:hover:bg-teal-950/70 border border-teal-200/80 dark:border-teal-800 text-[#007F73] dark:text-teal-300 font-extrabold text-xs sm:text-sm transition-all cursor-pointer disabled:opacity-50"
            >
              {exportingData ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              <span>{isAr ? 'تحميل جميع معطياتي (JSON)' : 'Télécharger mes données (JSON)'}</span>
            </button>

            <button
              type="button"
              onClick={() => { setDeleteError(''); setDeletePassword(''); setDeleteConfirmText(''); setDeleteModalOpen(true); }}
              className="flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/30 dark:hover:bg-rose-950/60 border border-rose-200/80 dark:border-rose-900 text-rose-700 dark:text-rose-300 font-extrabold text-xs sm:text-sm transition-all cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>{isAr ? 'حذف حسابي نهائياً' : 'Supprimer définitivement mon compte'}</span>
            </button>
          </div>
        </section>

      </div>

      {/* ════════ INPDP ACCOUNT DELETION CONFIRMATION MODAL ════════ */}
      {deleteModalOpen && typeof document !== 'undefined' && createPortal(
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          onClick={() => !deletingAccount && setDeleteModalOpen(false)}
          className="fixed inset-0 z-[9995] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#0c1a2e] rounded-3xl max-w-md w-full p-6 border border-rose-200 dark:border-rose-900/60 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    {isAr ? 'تأكيد الحذف النهائي للحساب' : 'Supprimer définitivement mon compte'}
                  </h3>
                  <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
                    {isAr ? 'إجراء غير قابل للتراجع (INPDP)' : 'Action irréversible (Droit à l\'effacement INPDP)'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => setDeleteModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-900/50 text-xs text-slate-700 dark:text-slate-300 leading-relaxed space-y-1.5">
              <p>
                {isAr
                  ? '• سيتم مسح حسابك، ملفك الصحي الإلكتروني، أفراد العائلة، والإشعارات بشكل نهائي.'
                  : '• Votre profil, dossier santé (EHR), proches et notifications seront définitivement effacés.'}
              </p>
              <p>
                {isAr
                  ? '• سيتم إخفاء هويتك تماماً في سجل المواعيد السابقة للطبيب (حفظ التوازن المحاسبي القانوني فقط دون أي معطيات شخصية).'
                  : '• Vos anciens rendez-vous seront totalement anonymisés (sans nom, téléphone ni email) pour préserver la comptabilité légale du cabinet.'}
              </p>
            </div>

            <form onSubmit={handleConfirmDeleteAccount} className="space-y-3">
              {isGoogleOnlyUser ? (
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
                    {isAr ? 'اكتب كلمة "حذف" أو "SUPPRIMER" للتأكيد:' : 'Saisissez "SUPPRIMER" pour confirmer :'}
                  </label>
                  <input
                    type="text"
                    required
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    placeholder="SUPPRIMER"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
                    {isAr ? 'أدخل كلمة المرور الحالية للتأكيد:' : 'Saisissez votre mot de passe actuel pour confirmer :'}
                  </label>
                  <input
                    type="password"
                    required
                    value={deletePassword}
                    onChange={(e) => setDeletePassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>
              )}

              {deleteError && (
                <p className="text-xs font-bold text-rose-600 dark:text-rose-400">{deleteError}</p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={deletingAccount}
                  onClick={() => setDeleteModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {isAr ? 'إلغاء' : 'Annuler'}
                </button>
                <button
                  type="submit"
                  disabled={deletingAccount}
                  className="px-5 py-2.5 rounded-xl text-xs font-black bg-rose-600 hover:bg-rose-700 text-white shadow-sm cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  {deletingAccount ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                  <span>{isAr ? 'تأكيد الحذف النهائي' : 'Confirmer la suppression'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
      
      {/* ════════ FLOATING TOAST NOTIFICATION (BOTTOM-RIGHT) ════════ */}
      {successMsg && (
        <ToastNotification
          type="success"
          title={isAr ? "تم الحفظ بنجاح" : "Enregistrement Réussi"}
          message={successMsg}
          duration={4500}
          onClose={() => setSuccessMsg('')}
        />
      )}

      {errorMsg && (
        <ToastNotification
          type="error"
          title={isAr ? "تنبيه / خطأ" : "Attention / Erreur"}
          message={errorMsg}
          duration={5000}
          onClose={() => setErrorMsg('')}
        />
      )}

      {/* Legal & Privacy Links */}
      <div className="max-w-5xl mx-auto px-4 mt-6 pb-24 sm:pb-6 flex flex-wrap items-center justify-center gap-3 text-xs font-semibold text-slate-400">
        <Link to="/legal/terms" className="hover:text-[#00897B]">
          {isAr ? 'شروط الاستخدام' : 'Conditions d’utilisation (CGU)'}
        </Link>
        <span>•</span>
        <Link to="/legal/privacy" className="hover:text-[#00897B]">
          {isAr ? 'سياسة الخصوصية (INPDP)' : 'Politique de confidentialité'}
        </Link>
        <span>•</span>
        <Link to="/legal/cookies" className="hover:text-[#00897B]">
          {isAr ? 'ملفات الارتباط والإشعارات' : 'Cookies & Push'}
        </Link>
        <span>•</span>
        <Link to="/legal/mentions" className="hover:text-[#00897B]">
          {isAr ? 'البيانات القانونية' : 'Mentions légales'}
        </Link>
      </div>

      {/* MODERN MAW3IDI GOVERNORATE BOTTOM-SHEET PICKER */}
      {citySheetOpen && typeof document !== 'undefined' && createPortal(
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          onClick={() => setCitySheetOpen(false)}
          className="fixed inset-0 z-[9990] bg-slate-950/60 flex items-end sm:items-center justify-center animate-fadeIn p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="gpu-sheet bg-white dark:bg-[#0c1a2e] rounded-t-3xl sm:rounded-3xl w-full max-w-md max-h-[78dvh] flex flex-col overflow-hidden border-t sm:border border-slate-200 dark:border-slate-800 shadow-2xl"
          >
            <div className="pt-2.5 pb-3 px-4 border-b border-slate-100 dark:border-slate-800 space-y-2.5">
              <div className="flex justify-center sm:hidden">
                <span className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-[#00A896] flex items-center justify-center">
                    <MapPin className="w-4 h-4" />
                  </span>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    {isAr ? 'اختر الولاية / المدينة' : 'Gouvernorat / Ville'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setCitySheetOpen(false)}
                  className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="relative">
                <input
                  type="search"
                  value={citySearch}
                  onChange={(e) => setCitySearch(e.target.value)}
                  placeholder={isAr ? 'ابحث عن ولاية...' : 'Rechercher un gouvernorat...'}
                  className="w-full h-10 rounded-xl bg-slate-100 dark:bg-[#071322] text-slate-900 dark:text-white placeholder-slate-400 text-xs font-semibold ps-9 pe-3 outline-none focus:ring-2 focus:ring-[#00A896]/40"
                />
                <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
              </div>
            </div>
            <div className="overflow-y-auto p-3 pb-7 space-y-1">
              {TUNISIAN_GOVERNORATES.filter((gov) => {
                const q = citySearch.trim().toLowerCase();
                if (!q) return true;
                const arLabel = String(GOVERNORATES_AR[gov] || '').toLowerCase();
                return gov.toLowerCase().includes(q) || arLabel.includes(q);
              }).map((gov) => {
                const normalizedCurrent = formData.city === 'La Manouba' ? 'Manouba' : formData.city;
                const active = String(normalizedCurrent || '').toLowerCase() === gov.toLowerCase();
                const label = isAr ? (GOVERNORATES_AR[gov] || gov) : gov;
                return (
                  <button
                    key={gov}
                    type="button"
                    onClick={() => {
                      setFormData(prev => ({ ...prev, city: gov }));
                      setCitySheetOpen(false);
                    }}
                    className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between transition-colors cursor-pointer ${
                      active
                        ? 'bg-gradient-to-r from-[#0086cd]/12 to-[#00a896]/15 text-[#0086cd] dark:text-cyan-300 font-extrabold border border-cyan-200/80 dark:border-cyan-800/70'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <span>{label}</span>
                    {active && (
                      <span className="w-5 h-5 rounded-full bg-gradient-to-r from-[#0086cd] to-[#00a896] text-white flex items-center justify-center">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* MODERN MAW3IDI BIRTH DATE BOTTOM-SHEET PICKER */}
      {dateSheetOpen && typeof document !== 'undefined' && createPortal(
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          onClick={() => setDateSheetOpen(false)}
          className="fixed inset-0 z-[9990] bg-slate-950/60 flex items-end sm:items-center justify-center animate-fadeIn p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="gpu-sheet bg-white dark:bg-[#0c1a2e] rounded-t-3xl sm:rounded-3xl w-full max-w-md flex flex-col overflow-hidden border-t sm:border border-slate-200 dark:border-slate-800 shadow-2xl"
          >
            {/* Header */}
            <div className="bg-gradient-to-r from-[#0086cd] to-[#00a896] px-4 pt-3 pb-4 text-white space-y-2">
              <div className="flex justify-center sm:hidden">
                <span className="w-10 h-1 rounded-full bg-white/35" />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-bold text-cyan-100 uppercase tracking-wider">
                    {isAr ? 'تاريخ الولادة' : 'Date de Naissance'}
                  </p>
                  <h3 className="text-lg font-black tracking-tight mt-0.5">
                    {String(Math.min(draftDay, daysInDraftMonth)).padStart(2, '0')}{' '}
                    {(isAr ? MONTHS_AR : MONTHS_FR)[draftMonth - 1]} {draftYear}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setDateSheetOpen(false)}
                  className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* 3 Modern Scrollable Columns: Day / Month / Year */}
            <div className="grid grid-cols-3 gap-2 p-4">
              {/* Day */}
              <div className="flex flex-col">
                <span className="text-[10.5px] font-extrabold text-slate-400 text-center uppercase mb-1.5">
                  {isAr ? 'اليوم' : 'Jour'}
                </span>
                <div className="h-44 overflow-y-auto no-scrollbar rounded-2xl bg-slate-50 dark:bg-[#071322] border border-slate-200/80 dark:border-slate-800 p-1 space-y-1">
                  {daysList.map((d) => {
                    const active = Math.min(draftDay, daysInDraftMonth) === d;
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDraftDay(d)}
                        className={`w-full py-2 rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
                          active
                            ? 'bg-gradient-to-r from-[#0086cd] to-[#00a896] text-white shadow-xs'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                        }`}
                      >
                        {String(d).padStart(2, '0')}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Month */}
              <div className="flex flex-col">
                <span className="text-[10.5px] font-extrabold text-slate-400 text-center uppercase mb-1.5">
                  {isAr ? 'الشهر' : 'Mois'}
                </span>
                <div className="h-44 overflow-y-auto no-scrollbar rounded-2xl bg-slate-50 dark:bg-[#071322] border border-slate-200/80 dark:border-slate-800 p-1 space-y-1">
                  {(isAr ? MONTHS_AR : MONTHS_FR).map((mName, idx) => {
                    const mVal = idx + 1;
                    const active = draftMonth === mVal;
                    return (
                      <button
                        key={mVal}
                        type="button"
                        onClick={() => setDraftMonth(mVal)}
                        className={`w-full py-2 px-1 rounded-xl text-xs font-extrabold transition-colors cursor-pointer truncate ${
                          active
                            ? 'bg-gradient-to-r from-[#0086cd] to-[#00a896] text-white shadow-xs'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                        }`}
                      >
                        {mName}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Year */}
              <div className="flex flex-col">
                <span className="text-[10.5px] font-extrabold text-slate-400 text-center uppercase mb-1.5">
                  {isAr ? 'السنة' : 'Année'}
                </span>
                <div className="h-44 overflow-y-auto no-scrollbar rounded-2xl bg-slate-50 dark:bg-[#071322] border border-slate-200/80 dark:border-slate-800 p-1 space-y-1">
                  {yearsList.map((y) => {
                    const active = draftYear === y;
                    return (
                      <button
                        key={y}
                        type="button"
                        onClick={() => setDraftYear(y)}
                        className={`w-full py-2 rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
                          active
                            ? 'bg-gradient-to-r from-[#0086cd] to-[#00a896] text-white shadow-xs'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                        }`}
                      >
                        {y}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Footer Actions */}
            <div className="px-4 pb-6 pt-2 flex items-center gap-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setFormData(prev => ({ ...prev, birthDate: '' }));
                  setDateSheetOpen(false);
                }}
                className="px-3.5 py-2.5 rounded-xl text-xs font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                {isAr ? 'مسح' : 'Effacer'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const safeDay = Math.min(draftDay, daysInDraftMonth);
                  const iso = `${draftYear}-${String(draftMonth).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
                  setFormData(prev => ({ ...prev, birthDate: iso }));
                  setDateSheetOpen(false);
                }}
                className="flex-1 py-2.5 px-4 rounded-xl text-xs font-black text-white bg-gradient-to-r from-[#0086cd] to-[#00a896] shadow-md shadow-cyan-500/20 active:scale-[0.98] transition-transform cursor-pointer"
              >
                {isAr ? 'تأكيد التاريخ' : 'Confirmer la date'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
