import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { X, Camera, Save, LogOut, Check, ChevronRight, SlidersHorizontal } from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { resolveDoctorName, resolveDoctorSpecialty } from '../../utils/i18nHelper';

function resolveAvatar(avatar) {
  if (!avatar || typeof avatar !== 'string') return '/images/default-doctor-avatar.svg';
  if (avatar.startsWith('http://') || avatar.startsWith('https://') || avatar.startsWith('data:')) return avatar;
  const cleaned = avatar.replace(/^(\.\.\/)+/, '').replace(/^\/?images\//, '');
  return `/images/${cleaned}`;
}

export default function MobileDoctorProfileSheet({
  isOpen,
  onClose,
  doctorId = 'doc-1',
  onDoctorUpdated,
  onOpenAdvanced,
  onLogout
}) {
  const { user, updateProfile } = useAuth();
  const { lang } = useLanguage();
  const isAr = lang === 'ar';
  const fileRef = useRef(null);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [photoChanged, setPhotoChanged] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    name: user?.name || 'Dr. Praticien',
    specialty: user?.specialty || 'Médecine Générale',
    avatar: user?.avatar || '/images/default-doctor-avatar.svg'
  });

  useEffect(() => {
    if (!isOpen || !doctorId) return;
    let active = true;
    setLoading(true);
    setError('');
    setPhotoChanged(false);
    setSavedToast(false);
    api.getDoctorById(doctorId)
      .then((res) => {
        if (!active || !res?.data) return;
        const d = res.data;
        setForm({
          name: d.name || user?.name || '',
          specialty: d.specialtyFr || d.specialty || '',
          avatar: d.avatar || user?.avatar || '/images/default-doctor-avatar.svg'
        });
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [isOpen, doctorId, user?.name, user?.avatar]);

  if (!isOpen) return null;

  const handlePhotoChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => ({ ...prev, avatar: reader.result }));
        setPhotoChanged(true);
        setError('');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSavePhoto = async (e) => {
    e.preventDefault();
    if (!photoChanged) return;
    setSaving(true);
    setError('');
    try {
      const payload = { avatar: form.avatar };
      const res = await api.updateDoctor(doctorId, payload);
      if (updateProfile && user) {
        updateProfile({ avatar: payload.avatar }).catch(() => {});
      }
      if (onDoctorUpdated) {
        onDoctorUpdated(res?.data || payload);
      }
      setPhotoChanged(false);
      setSavedToast(true);
      setTimeout(() => {
        setSavedToast(false);
        onClose();
      }, 650);
    } catch (err) {
      setError(err?.message || (isAr ? 'تعذر حفظ الصورة' : 'Impossible de sauvegarder la photo'));
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-end justify-center bg-slate-950/55"
      onClick={onClose}
      dir={isAr ? 'rtl' : 'ltr'}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-white dark:bg-[#0c162d] rounded-t-3xl shadow-2xl border-t border-slate-200 dark:border-slate-800 max-h-[88vh] flex flex-col overflow-hidden gpu-sheet"
      >
        {/* Drag Handle + Header */}
        <div className="pt-2.5 pb-3 px-5 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3" />
          <div className="flex items-center justify-between">
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              {isAr ? 'الملف الشخصي للطبيب' : 'Mon Profil Praticien'}
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center active:scale-95"
              aria-label="Fermer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Content: 1. Coordonnées médecin -> 2. Paramètres avancés -> 3. Enregistrer (si photo modifiée) -> 4. Sortie */}
        <form onSubmit={handleSavePhoto} className="overflow-y-auto px-5 py-4 space-y-3.5 flex-1">
          {/* 1. Coordonnées du médecin (Photo modifiable + Nom + Spécialité) */}
          <div className="flex items-center gap-3.5 bg-slate-50 dark:bg-slate-900/70 p-4 rounded-2xl border border-slate-100 dark:border-slate-800">
            <div className="relative shrink-0">
              <img
                src={resolveAvatar(form.avatar)}
                onError={(e) => { e.currentTarget.src = '/images/default-doctor-avatar.svg'; }}
                alt={form.name}
                className="w-16 h-16 rounded-2xl object-cover border-2 border-teal-400"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#00A896] text-white flex items-center justify-center shadow-md active:scale-95"
                title={isAr ? 'تغيير الصورة' : 'Changer la photo'}
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
              <input ref={fileRef} type="file" accept="image/*" onChange={handlePhotoChange} className="hidden" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-base font-black text-slate-900 dark:text-white truncate">
                {resolveDoctorName(form.name, lang)}
              </div>
              <div className="text-xs font-bold text-[#00A896] truncate mt-0.5">
                {resolveDoctorSpecialty(form.specialty, lang)}
              </div>
              {loading && (
                <div className="text-[11px] text-slate-400 mt-1">
                  {isAr ? 'جاري التحميل...' : 'Chargement...'}
                </div>
              )}
            </div>
          </div>

          {error && (
            <div className="p-2.5 rounded-xl bg-rose-50 text-rose-600 text-xs font-bold border border-rose-200">
              {error}
            </div>
          )}

          {/* 2. Paramètres avancés (ouvre tous les autres paramètres) */}
          {onOpenAdvanced && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAdvanced();
              }}
              className="w-full p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 hover:bg-slate-100 dark:hover:bg-slate-800/80 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3 active:scale-[0.98] transition-all"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/50 text-[#00A896] flex items-center justify-center shrink-0">
                  <SlidersHorizontal className="w-5 h-5" />
                </div>
                <div className="text-start min-w-0">
                  <div className="text-sm font-black text-slate-900 dark:text-white truncate">
                    {isAr ? 'إعدادات متقدمة' : 'Paramètres avancés'}
                  </div>
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                    {isAr
                      ? 'الهاتف، التعريفة، العنوان، الكنام، الشهادات، الخريطة'
                      : 'Téléphone, tarif, adresse, CNAM, CV, carte'}
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 rtl:rotate-180" />
            </button>
          )}

          {/* 3. Bouton Enregistrer (affiché uniquement si la photo de profil a été modifiée) */}
          {(photoChanged || savedToast) && (
            <button
              type="submit"
              disabled={saving || savedToast}
              className="w-full py-3 rounded-2xl bg-[#00A896] hover:bg-[#008F80] active:scale-[0.98] text-white font-black text-sm flex items-center justify-center gap-2 shadow-sm disabled:opacity-70 transition-all"
            >
              {savedToast ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>{isAr ? 'تم حفظ الصورة بنجاح' : 'Photo enregistrée'}</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>{saving ? (isAr ? 'جاري الحفظ...' : 'Enregistrement...') : (isAr ? 'حفظ التغييرات' : 'Enregistrer')}</span>
                </>
              )}
            </button>
          )}

          {/* 4. En bas : Bouton de sortie / Déconnexion */}
          {onLogout && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onLogout();
                }}
                className="w-full py-3 rounded-2xl text-sm font-black text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-950/60 border border-rose-200/70 dark:border-rose-900/50 flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
              >
                <LogOut className="w-4 h-4" />
                <span>{isAr ? 'خروج' : 'Déconnexion'}</span>
              </button>
            </div>
          )}

          {/* Legal Links */}
          <div className="pt-1 flex items-center justify-center gap-3 text-[11px] font-semibold text-slate-400">
            <Link to="/legal/terms" onClick={onClose} className="hover:text-[#00897B]">
              {isAr ? 'شروط الاستخدام' : 'CGU'}
            </Link>
            <span>•</span>
            <Link to="/legal/privacy" onClick={onClose} className="hover:text-[#00897B]">
              {isAr ? 'سياسة الخصوصية' : 'Confidentialité'}
            </Link>
            <span>•</span>
            <Link to="/legal/mentions" onClick={onClose} className="hover:text-[#00897B]">
              {isAr ? 'البيانات القانونية' : 'Mentions'}
            </Link>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
