import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  UserPlus,
  Shield,
  Lock,
  Unlock,
  Trash2,
  Eye,
  EyeOff,
  KeyRound,
  CheckCircle,
  AlertCircle,
  AlertTriangle,
  X,
  Loader2,
  Mail,
  Phone,
  User,
  Save
} from 'lucide-react';
import { useLanguage } from '../../../context/LanguageContext';
import api from '../../../services/api';

const PERMISSION_ITEMS = [
  {
    key: 'agenda',
    lockedOn: true,
    labelFr: "Agenda & File d'Attente",
    labelAr: 'جدول المواعيد وقاعة الانتظار',
    descFr: 'Pointage comptoir, nouveaux RDV, appel patients',
    descAr: 'تسجيل الحضور، المواعيد الجديدة، استدعاء المرضى'
  },
  {
    key: 'retard',
    labelFr: 'Retard Cabinet',
    labelAr: 'تأخير العيادة',
    descFr: 'Signaler un décalage (+15 / +30 min)',
    descAr: 'الإبلاغ عن تأخير العيادة'
  },
  {
    key: 'caisse',
    labelFr: 'Caisse & Encaissements',
    labelAr: 'الصندوق والمدفوعات',
    descFr: 'Encaisser les consultations et éditer reçus',
    descAr: 'استخلاص الاستشارات وإصدار الوصولات'
  },
  {
    key: 'whatsapp',
    labelFr: 'WhatsApp & Rappels',
    labelAr: 'واتساب وتذكير المرضى',
    descFr: 'Envoyer des rappels aux patients',
    descAr: 'إرسال رسائل تذكير للمرضى'
  },
  {
    key: 'cabinet',
    labelFr: 'Horaires & Congés',
    labelAr: 'أوقات العمل والعطل',
    descFr: 'Modifier les horaires et créneaux bloqués',
    descAr: 'تعديل أوقات العمل والفترات المحظورة'
  }
];

export default function CabinetSecretarySection({ doctorId }) {
  const { lang } = useLanguage();
  const isAr = lang === 'ar';

  const [secretaries, setSecretaries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null); // { type: 'success'|'error', text }

  // Create form state
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [permissions, setPermissions] = useState({
    agenda: true,
    retard: true,
    caisse: true,
    whatsapp: true,
    cabinet: false
  });

  // Inline password reset & permission saving
  const [resetTargetUuid, setResetTargetUuid] = useState(null);
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [busyUuid, setBusyUuid] = useState(null);

  const loadSecretaries = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getSecretaries(doctorId);
      if (res?.success && Array.isArray(res.data)) {
        setSecretaries(res.data);
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'Erreur chargement secrétariat.' });
    } finally {
      setLoading(false);
    }
  }, [doctorId]);

  useEffect(() => {
    loadSecretaries();
  }, [loadSecretaries]);

  const feedbackTimerRef = React.useRef(null);
  const showFeedback = (type, text) => {
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    setFeedback({ type, text, ts: Date.now() });
    feedbackTimerRef.current = setTimeout(() => setFeedback(null), 4500);
  };

  const generateStrongPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#';
    let pwd = '';
    for (let i = 0; i < 10; i++) pwd += chars[Math.floor(Math.random() * chars.length)];
    setPassword(pwd);
    setShowPwd(true);
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      const res = await api.createSecretary({
        doctorId,
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password,
        permissions
      });
      if (res?.success && res.data) {
        setSecretaries((prev) => [res.data, ...prev]);
        setName('');
        setEmail('');
        setPhone('');
        setPassword('');
        setPermissions({ agenda: true, retard: true, caisse: true, whatsapp: true, cabinet: false });
        showFeedback(
          'success',
          isAr
            ? `تم إنشاء حساب السكرتارية بنجاح لـ ${res.data.name}.`
            : `Compte secrétariat créé avec succès pour ${res.data.name} !`
        );
      }
    } catch (err) {
      showFeedback('error', err?.message || (isAr ? 'تعذر إنشاء الحساب.' : 'Impossible de créer le compte secrétariat.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleTogglePermission = async (sec, permKey) => {
    if (permKey === 'agenda') return;
    const nextPerms = {
      ...(sec.secretaryPermissions || {}),
      agenda: true,
      [permKey]: !(sec.secretaryPermissions?.[permKey])
    };
    setBusyUuid(sec.uuid);
    try {
      const res = await api.updateSecretary(sec.uuid, { permissions: nextPerms });
      if (res?.success && res.data) {
        setSecretaries((prev) => prev.map((s) => (s.uuid === sec.uuid ? res.data : s)));
        showFeedback('success', isAr ? 'تم تحديث الصلاحيات.' : 'Permissions mises à jour.');
      }
    } catch (err) {
      showFeedback('error', err?.message || 'Erreur mise à jour permissions.');
    } finally {
      setBusyUuid(null);
    }
  };

  const handleToggleStatus = async (sec) => {
    const nextStatus = sec.accountStatus === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED';
    setBusyUuid(sec.uuid);
    try {
      const res = await api.updateSecretary(sec.uuid, { accountStatus: nextStatus });
      if (res?.success && res.data) {
        setSecretaries((prev) => prev.map((s) => (s.uuid === sec.uuid ? res.data : s)));
        showFeedback(
          'success',
          nextStatus === 'SUSPENDED'
            ? (isAr ? `تم تعليق حساب ${sec.name} فوراً.` : `Compte de ${sec.name} suspendu immédiatement.`)
            : (isAr ? `تم تفعيل حساب ${sec.name}.` : `Compte de ${sec.name} réactivé.`)
        );
      }
    } catch (err) {
      showFeedback('error', err?.message || 'Erreur changement statut.');
    } finally {
      setBusyUuid(null);
    }
  };

  const handleResetPassword = async (sec) => {
    if (!newPasswordInput || newPasswordInput.length < 6) {
      showFeedback('error', isAr ? 'كلمة المرور يجب أن تحتوي على 6 أحرف على الأقل.' : 'Le mot de passe doit contenir au moins 6 caractères.');
      return;
    }
    setBusyUuid(sec.uuid);
    try {
      const res = await api.updateSecretary(sec.uuid, { password: newPasswordInput });
      if (res?.success) {
        setResetTargetUuid(null);
        setNewPasswordInput('');
        showFeedback('success', isAr ? `تم تحديث كلمة مرور ${sec.name}.` : `Mot de passe de ${sec.name} réinitialisé avec succès.`);
      }
    } catch (err) {
      showFeedback('error', err?.message || 'Erreur réinitialisation mot de passe.');
    } finally {
      setBusyUuid(null);
    }
  };

  const [confirmDeleteSec, setConfirmDeleteSec] = useState(null);

  const handleDelete = (sec) => {
    setConfirmDeleteSec(sec);
  };

  const executeConfirmDelete = useCallback(async () => {
    if (!confirmDeleteSec) return;
    const sec = confirmDeleteSec;
    setBusyUuid(sec.uuid);
    try {
      const res = await api.deleteSecretary(sec.uuid);
      if (res?.success) {
        setSecretaries((prev) => prev.filter((s) => s.uuid !== sec.uuid));
        showFeedback('success', isAr ? 'تم حذف الحساب بنجاح.' : `Compte de ${sec.name} supprimé.`);
        setConfirmDeleteSec(null);
      }
    } catch (err) {
      showFeedback('error', err?.message || 'Erreur suppression compte.');
    } finally {
      setBusyUuid(null);
    }
  }, [confirmDeleteSec, isAr]);

  // Lock background scroll + Escape/Enter shortcuts while delete confirmation modal is open
  useEffect(() => {
    if (!confirmDeleteSec) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setConfirmDeleteSec(null);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        executeConfirmDelete();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [confirmDeleteSec, executeConfirmDelete]);

  return (
    <div className="space-y-6">
      {/* Feedback banner */}
      {feedback && (
        <div
          className={`flex items-center gap-2.5 p-3.5 rounded-2xl border text-xs font-bold ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
          }`}
        >
          {feedback.type === 'success' ? <CheckCircle className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* 1. Create New Secretary Card */}
      <form
        onSubmit={handleCreate}
        className="bg-white dark:bg-[#0c162d] rounded-3xl p-5 sm:p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3.5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                {isAr ? 'إنشاء حساب سكرتارية خاص بالعيادة' : 'Créer un Compte Secrétariat Dédié'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isAr
                  ? 'وصول منفصل وآمن للسكرتيرة — مع حماية كاملة للسر الطبي والوصفات.'
                  : 'Accès séparé et sécurisé — les Ordonnances, Dossiers EHR et Signature restent strictement réservés au médecin.'}
              </p>
            </div>
          </div>
          <span className="text-[10px] font-black px-2.5 py-1 rounded-full bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
            {secretaries.length} / 5 {isAr ? 'حسابات' : 'comptes'}
          </span>
        </div>

        {/* Inputs Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              {isAr ? 'الاسم واللقب *' : 'Nom & Prénom *'}
            </label>
            <div className="relative">
              <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={isAr ? 'مثال: سارة بن عمار' : 'Ex: Sarra Ben Ammar'}
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-[#00A896]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              {isAr ? 'البريد الإلكتروني لتسجيل الدخول *' : 'Email de connexion *'}
            </label>
            <div className="relative">
              <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="secretariat@cabinet.tn"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-[#00A896]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              {isAr ? 'رقم الهاتف (اختياري)' : 'Téléphone (optionnel)'}
            </label>
            <div className="relative">
              <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+216 98 123 456"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-[#00A896]"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                {isAr ? 'كلمة المرور الأولية *' : 'Mot de passe initial *'}
              </label>
              <button
                type="button"
                onClick={generateStrongPassword}
                className="text-[10px] font-black text-[#00A896] hover:underline cursor-pointer"
              >
                {isAr ? 'توليد تلقائي' : 'Générer'}
              </button>
            </div>
            <div className="relative">
              <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type={showPwd ? 'text' : 'password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min. 6 caractères"
                className="w-full pl-9 pr-9 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-[#00A896]"
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        {/* Permissions Checkboxes */}
        <div className="space-y-2.5 pt-1">
          <p className="text-xs font-black text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
            <Shield className="w-4 h-4 text-[#00A896]" />
            <span>{isAr ? 'الصلاحيات الممنوحة للسكرتيرة :' : 'Permissions accordées au secrétariat :'}</span>
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {PERMISSION_ITEMS.map((item) => {
              const checked = item.lockedOn ? true : Boolean(permissions[item.key]);
              return (
                <label
                  key={item.key}
                  className={`flex items-start gap-2.5 p-3 rounded-2xl border transition-all ${
                    item.lockedOn
                      ? 'bg-teal-50/70 dark:bg-teal-950/40 border-teal-200 dark:border-teal-800 cursor-not-allowed'
                      : checked
                      ? 'bg-teal-50/50 dark:bg-teal-950/30 border-teal-300 dark:border-teal-800 cursor-pointer'
                      : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 cursor-pointer hover:border-slate-300'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={item.lockedOn}
                    onChange={() =>
                      setPermissions((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                    }
                    className="mt-0.5 accent-[#00A896] w-4 h-4 rounded cursor-pointer"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-black text-slate-900 dark:text-white">
                      {isAr ? item.labelAr : item.labelFr}
                    </div>
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400 leading-snug">
                      {isAr ? item.descAr : item.descFr}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/60 px-3 py-2 rounded-xl border border-slate-200/70 dark:border-slate-800">
            🔒 {isAr
              ? 'الوصفات الطبية، الملف الطبي (EHR)، رسائل التحويل، والختم/التوقيع محجوبة تلقائياً للسكرتارية (حماية السر الطبي).'
              : 'Protection du secret médical : Ordonnances, Dossiers EHR, Lettres de liaison, Signature/Cachet et Abonnement sont automatiquement bloqués pour le secrétariat.'}
          </p>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting || secretaries.length >= 5}
            className="px-5 py-2.5 rounded-xl bg-[#00A896] hover:bg-[#008F80] disabled:opacity-50 text-white text-xs font-black shadow-sm flex items-center gap-2 cursor-pointer transition-all"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
            <span>{isAr ? 'إنشاء حساب السكرتارية' : 'Créer le compte Secrétaire'}</span>
          </button>
        </div>
      </form>

      {/* 2. Existing Secretaries List */}
      <div className="bg-white dark:bg-[#0c162d] rounded-3xl p-5 sm:p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
        <h4 className="text-sm font-black text-slate-900 dark:text-white">
          {isAr ? 'حسابات السكرتارية المسجلة بالعيادة' : 'Comptes Secrétariat de votre Cabinet'} ({secretaries.length})
        </h4>

        {loading ? (
          <div className="flex items-center justify-center py-8 text-slate-400 text-xs font-bold gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#00A896]" />
            <span>{isAr ? 'جاري التحميل...' : 'Chargement...'}</span>
          </div>
        ) : secretaries.length === 0 ? (
          <div className="text-center py-8 px-4 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500">
            {isAr
              ? 'لا يوجد أي حساب سكرتارية بعد. استخدم النموذج أعلاه لإنشاء أول حساب.'
              : 'Aucun compte secrétariat créé pour le moment. Utilisez le formulaire ci-dessus pour ajouter votre secrétaire.'}
          </div>
        ) : (
          <div className="space-y-3">
            {secretaries.map((sec) => {
              const isSuspended = sec.accountStatus === 'SUSPENDED';
              const isBusy = busyUuid === sec.uuid;
              return (
                <div
                  key={sec.uuid}
                  className={`p-4 rounded-2xl border transition-all space-y-3 ${
                    isSuspended
                      ? 'bg-rose-50/40 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/60'
                      : 'bg-slate-50/70 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-teal-500 text-white font-black text-sm flex items-center justify-center shrink-0">
                        {(sec.name || 'S').slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-black text-slate-900 dark:text-white truncate">{sec.name}</span>
                          <span
                            className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                              isSuspended
                                ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                                : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                            }`}
                          >
                            {isSuspended ? (isAr ? 'معلق' : 'Suspendu') : (isAr ? 'نشط' : 'Actif')}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold truncate">
                          {sec.email}{sec.phone ? ` · ${sec.phone}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setResetTargetUuid(resetTargetUuid === sec.uuid ? null : sec.uuid);
                          setNewPasswordInput('');
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:border-teal-400 flex items-center gap-1 cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5 text-teal-600" />
                        <span>{isAr ? 'كلمة المرور' : 'Mot de passe'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggleStatus(sec)}
                        className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                          isSuspended
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                            : 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100'
                        }`}
                      >
                        {isSuspended ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                        <span>{isSuspended ? (isAr ? 'تفعيل' : 'Réactiver') : (isAr ? 'تعليق' : 'Suspendre')}</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDelete(sec)}
                        className="p-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-100 cursor-pointer"
                        title={isAr ? 'حذف نهائي' : 'Supprimer définitivement'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Live Permission Pills */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {PERMISSION_ITEMS.map((item) => {
                      const active = item.lockedOn ? true : Boolean(sec.secretaryPermissions?.[item.key]);
                      return (
                        <button
                          key={item.key}
                          type="button"
                          disabled={item.lockedOn || isBusy}
                          onClick={() => handleTogglePermission(sec, item.key)}
                          className={`px-2.5 py-1 rounded-lg text-[10.5px] font-extrabold border transition-all ${
                            item.lockedOn
                              ? 'bg-teal-100/80 dark:bg-teal-950/60 border-teal-300 dark:border-teal-800 text-teal-800 dark:text-teal-300 cursor-default'
                              : active
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 cursor-pointer hover:bg-emerald-100'
                              : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400 cursor-pointer hover:text-slate-600'
                          }`}
                        >
                          {active ? '✓ ' : '+ '}
                          {isAr ? item.labelAr : item.labelFr}
                        </button>
                      );
                    })}
                  </div>

                  {/* Inline Password Reset Row */}
                  {resetTargetUuid === sec.uuid && (
                    <div className="flex items-center gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                      <input
                        type="text"
                        value={newPasswordInput}
                        onChange={(e) => setNewPasswordInput(e.target.value)}
                        placeholder={isAr ? 'أدخل كلمة المرور الجديدة (6+ أحرف)' : 'Nouveau mot de passe (min. 6 caractères)'}
                        className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-[#00A896]"
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleResetPassword(sec)}
                        className="px-3.5 py-2 rounded-xl bg-[#00A896] hover:bg-[#008F80] text-white text-xs font-black flex items-center gap-1 cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>{isAr ? 'حفظ' : 'Enregistrer'}</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Fixed Floating Success / Error Alert Toast — Smooth Slide Right-to-Left */}
      {feedback && typeof document !== 'undefined' && createPortal(
        <>
          <style>{`
            @keyframes sahatn-toast-slide-rtl {
              0% { opacity: 0; transform: translateX(115%); }
              100% { opacity: 1; transform: translateX(0); }
            }
            @keyframes sahatn-toast-progress {
              0% { transform: scaleX(1); }
              100% { transform: scaleX(0); }
            }
            .sahatn-toast-slide-in {
              animation: sahatn-toast-slide-rtl 420ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
              will-change: transform, opacity;
            }
            .sahatn-toast-bar {
              transform-origin: left center;
              animation: sahatn-toast-progress 4500ms linear forwards;
            }
          `}</style>
          <div
            key={feedback.ts || feedback.text}
            dir={isAr ? 'rtl' : 'ltr'}
            className="fixed top-5 right-5 z-[1200] max-w-sm w-[calc(100vw-2.5rem)] sahatn-toast-slide-in"
          >
            <div
              className={`relative overflow-hidden p-4 rounded-2xl shadow-[0_20px_50px_-12px_rgba(0,0,0,0.28)] border-2 backdrop-blur-xl flex items-start gap-3 ${
                feedback.type === 'success'
                  ? 'bg-white/95 dark:bg-[#081326]/95 border-emerald-500/80 text-slate-900 dark:text-white'
                  : 'bg-white/95 dark:bg-[#081326]/95 border-rose-500/80 text-slate-900 dark:text-white'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  feedback.type === 'success'
                    ? 'bg-emerald-500 text-white shadow-sm shadow-emerald-500/30'
                    : 'bg-rose-500 text-white shadow-sm shadow-rose-500/30'
                }`}
              >
                {feedback.type === 'success' ? (
                  <CheckCircle className="w-5 h-5" />
                ) : (
                  <AlertCircle className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0 flex-1 pt-0.5">
                <div
                  className={`text-xs font-black uppercase tracking-wider ${
                    feedback.type === 'success'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {feedback.type === 'success'
                    ? (isAr ? 'تم بنجاح' : 'Succès')
                    : (isAr ? 'تنبيه' : 'Erreur')}
                </div>
                <p className="text-xs sm:text-[13px] font-bold text-slate-800 dark:text-slate-100 leading-snug mt-0.5">
                  {feedback.text}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0 transition-colors"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
              <div
                className={`absolute bottom-0 left-0 right-0 h-1 sahatn-toast-bar ${
                  feedback.type === 'success' ? 'bg-emerald-500' : 'bg-rose-500'
                }`}
              />
            </div>
          </div>
        </>,
        document.body
      )}

      {/* Modern Maw3idi Delete Confirmation Modal */}
      {confirmDeleteSec && typeof document !== 'undefined' && createPortal(
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          className="fixed inset-0 z-[1100] bg-slate-950/60 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={(e) => {
            if (e.target === e.currentTarget && busyUuid !== confirmDeleteSec.uuid) {
              setConfirmDeleteSec(null);
            }
          }}
        >
          <div className="w-full max-w-md rounded-[26px] overflow-hidden bg-white dark:bg-[#081326] border border-rose-200 dark:border-rose-900/70 shadow-[0_28px_80px_-14px_rgba(225,29,72,0.4)] animate-in zoom-in-95 duration-200">
            {/* Top accent bar */}
            <div className="h-1.5 w-full bg-gradient-to-r from-rose-500 via-red-600 to-rose-500" />

            <div className="p-6 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/70 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-slate-900 dark:text-white">
                      {isAr ? 'حذف حساب السكرتارية' : 'Supprimer le compte secrétariat'}
                    </h3>
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
                      {isAr ? 'هذا الإجراء نهائي ولا يمكن التراجع عنه' : 'Action définitive et irréversible'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyUuid === confirmDeleteSec.uuid}
                  onClick={() => setConfirmDeleteSec(null)}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                  aria-label="Fermer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Secretary Preview Card */}
              <div className="p-3.5 rounded-2xl bg-rose-50/60 dark:bg-rose-950/25 border border-rose-200/80 dark:border-rose-900/50 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-rose-500 to-red-600 text-white font-black text-sm flex items-center justify-center shrink-0">
                  {(confirmDeleteSec.name || 'S').slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-black text-slate-900 dark:text-white truncate">
                    {confirmDeleteSec.name}
                  </div>
                  {confirmDeleteSec.email && (
                    <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 truncate">
                      {confirmDeleteSec.email}
                    </div>
                  )}
                </div>
              </div>

              <p className="text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 leading-relaxed">
                {isAr
                  ? `سيتم إلغاء صلاحية الدخول فوراً لحساب "${confirmDeleteSec.name}" ولن يتمكن من الوصول إلى لوحة العيادة بعد الآن.`
                  : `L’accès au cabinet pour « ${confirmDeleteSec.name} » sera immédiatement révoqué. Les encaissements et historiques déjà enregistrés seront conservés.`}
              </p>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={busyUuid === confirmDeleteSec.uuid}
                  onClick={() => setConfirmDeleteSec(null)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-extrabold cursor-pointer transition-colors"
                >
                  {isAr ? 'إلغاء' : 'Annuler'}
                </button>
                <button
                  type="button"
                  disabled={busyUuid === confirmDeleteSec.uuid}
                  onClick={executeConfirmDelete}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-700 hover:to-red-700 active:scale-95 text-white text-xs font-black flex items-center gap-1.5 shadow-md shadow-rose-600/25 cursor-pointer disabled:opacity-60 transition-all"
                >
                  {busyUuid === confirmDeleteSec.uuid ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  <span>{isAr ? 'حذف نهائياً' : 'Supprimer définitivement'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
