import React, { useState, useEffect, useRef, useMemo, lazy, Suspense } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { Stethoscope, Bell, LogOut, Volume2, Camera, Edit2, Home, X, Sun, Moon, MessageSquare, Syringe } from 'lucide-react';
import DayNightToggle from '../common/DayNightToggle';
import { isMobileApp } from '../../utils/mobilePlatform';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useSocket } from '../../context/SocketContext';
import MobileDoctorProfileSheet from './MobileDoctorProfileSheet';
import DoctorBrandLogo from './DoctorBrandLogo';
import api from '../../services/api';
import { resolveDoctorNotificationTarget } from '../../utils/notificationRouter';
import { hasActiveDelay, formatDelayDuration } from '../../utils/delayFormat';

const DoctorProfileModal = lazy(() => import('./DoctorProfileModal'));
import {
  getNotificationTitle,
  getNotificationMessage,
  formatExactNotificationTime,
  getExactNotificationFull
} from '../../locales/notificationTranslator';
import { resolveDoctorSpecialty, resolveDoctorCity, resolveDoctorName } from '../../utils/i18nHelper';

function resolveDoctorAvatar(avatar) {
  if (!avatar) return '/images/default-doctor-avatar.svg';
  if (avatar.startsWith('http://') || avatar.startsWith('https://') || avatar.startsWith('data:')) return avatar;
  const cleaned = avatar.replace(/^(\.\.\/)+/, '').replace(/^\/?images\//, '');
  return `/images/${cleaned}`;
}

export default function DoctorHeader({
  onResetTab,
  onSelectTab,
  doctorName = 'Dr. Selim Ben Ali',
  specialty = 'Cardiologue',
  cabinetStatus = 'Cabinet: Salle Libre',
  waitingCount = 0,
  onCallNext,
  isDark,
  onToggleTheme,
  avatar = null,
  onDoctorUpdated,
  onSwitchDoctor,
  doctorId = null,
  isSecretary = false,
  secretaryName = ''
}) {
  const { user, logout } = useAuth();
  const { lang, toggleLanguage, t } = useLanguage();
  const { notifications = [], unreadCount = 0, markAsRead, markAllAsRead, markAllAsUnread, clearNotifications, refreshNotifications, delayMinutes = 0, socket } = useSocket() || {};
  const [currentDoctorDelay, setCurrentDoctorDelay] = useState(0);
  const [activeReplacement, setActiveReplacement] = useState(null);
  const navigate = useNavigate();
  const [notifOpen, setNotifOpen] = useState(false);
  const [intercomBadge, setIntercomBadge] = useState({ pendingTasks: 0, unreadChat: 0, totalBadge: 0 });
  const [animatingLang, setAnimatingLang] = useState(false);

  useEffect(() => {
    const onBadge = (e) => {
      if (e?.detail) setIntercomBadge(e.detail);
    };
    window.addEventListener('sahatn:intercom-badge', onBadge);
    return () => window.removeEventListener('sahatn:intercom-badge', onBadge);
  }, []);
  const notifRef = useRef(null);
  const doctorSwitcherRef = useRef(null);
  const mobileMode = isMobileApp();
  const canSwitchDoctors = !mobileMode || user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';

  const activeDocId = doctorId || (typeof localStorage !== 'undefined' ? localStorage.getItem('sahatn_active_doctor_id') : null) || user?.doctorId || user?.doctor_id || (user?.role === 'DOCTOR' ? user?.id : null) || 'doc-1';
  const activeDocName = (doctorName || user?.name || '').toLowerCase().replace(/^(dr\.?|docteur)\s*/i, '').trim();

  // Strict isolation of notifications for this active doctor
  const doctorNotifications = useMemo(() => {
    return notifications.filter(n => {
      if (!n) return false;
      // Doctor space check
      if (n.space && n.space !== 'doctor' && n.space !== 'all' && n.space !== 'public') return false;

      // If notification has a specific doctorId, it must match activeDocId
      if (n.doctorId) {
        return n.doctorId === activeDocId;
      }

      // If notification has a specific doctorName, it must match activeDocName
      if (n.doctorName && activeDocName) {
        const nDoc = n.doctorName.toLowerCase().replace(/^(dr\.?|docteur)\s*/i, '').trim();
        return nDoc.includes(activeDocName) || activeDocName.includes(nDoc);
      }

      // Doctor-specific categories (patient, rdv, avis, queue, liaison)
      const isDoctorCategory = n.category === 'patient' || n.category === 'rdv' || n.category === 'avis' || n.category === 'queue' || n.category === 'liaison';
      const hasRdvTitle = n.title && (n.title.includes('Rendez-vous') || n.title.includes('RDV') || n.title.includes('Avis') || n.title.includes('Salle d\'Attente'));
      if (isDoctorCategory || hasRdvTitle) {
        return activeDocId === 'doc-1';
      }

      // Welcome/activation messages intended for other doctors
      if (n.title === 'Compte Praticien Activé' || (n.message && n.message.includes('Bienvenue Dr.'))) {
        const msg = (n.message || '').toLowerCase();
        if (activeDocName && !msg.includes(activeDocName)) return false;
        if (activeDocId && n.doctorId && n.doctorId !== activeDocId) return false;
      }

      return true;
    });
  }, [notifications, activeDocId, activeDocName]);

  const doctorUnreadCount = useMemo(() => {
    return doctorNotifications.filter(n => !n.read).length;
  }, [doctorNotifications]);

  // When active doctor changes, trigger a synchronized re-fetch of notifications
  useEffect(() => {
    if (typeof refreshNotifications === 'function') {
      refreshNotifications({
        space: 'doctor',
        doctorId: activeDocId,
        doctorName: activeDocName
      });
    }
  }, [activeDocId, activeDocName, refreshNotifications]);

  // Live fetch active doctor's delay from queue database
  useEffect(() => {
    let isMounted = true;
    if (activeDocId) {
      api.getQueue(activeDocId)
        .then(res => {
          if (isMounted && res && typeof res.delayMinutes === 'number') {
            setCurrentDoctorDelay(res.delayMinutes);
          }
        })
        .catch(err => console.warn('Could not fetch doctor delay:', err));
    }
    return () => { isMounted = false; };
  }, [activeDocId]);

  // Synchronize live WebSocket delay events strictly for this active doctor
  useEffect(() => {
    if (!socket) return;
    const handleDelayEvent = (data) => {
      if (data && data.doctorId === activeDocId) {
        const val = typeof data.delayMinutes === 'number' ? data.delayMinutes : (typeof data.minutes === 'number' ? data.minutes : 0);
        setCurrentDoctorDelay(val);
      }
    };
    socket.on('queue:delay', handleDelayEvent);
    socket.on('queue:update', handleDelayEvent);
    socket.on('queue:updated', handleDelayEvent);
    return () => {
      socket.off('queue:delay', handleDelayEvent);
      socket.off('queue:update', handleDelayEvent);
      socket.off('queue:updated', handleDelayEvent);
    };
  }, [socket, activeDocId]);

  // Synchronize with local custom events across dashboard tabs
  useEffect(() => {
    const handleLocalDelay = (e) => {
      if (e?.detail && (!e.detail.doctorId || e.detail.doctorId === activeDocId)) {
        const val = typeof e.detail.delayMinutes === 'number' ? e.detail.delayMinutes : (typeof e.detail.minutes === 'number' ? e.detail.minutes : 0);
        setCurrentDoctorDelay(val);
      }
    };
    window.addEventListener('sahatn:delay-updated', handleLocalDelay);
    return () => window.removeEventListener('sahatn:delay-updated', handleLocalDelay);
  }, [activeDocId]);

  // Fetch & sync active replacement doctor pill
  useEffect(() => {
    let mounted = true;
    if (activeDocId) {
      api.getDoctorReplacements(activeDocId)
        .then((res) => {
          if (mounted) setActiveReplacement(res?.activeReplacement || null);
        })
        .catch(() => {});
    }
    const handleLocalRep = (e) => {
      if (e?.detail && (!e.detail.doctorId || String(e.detail.doctorId) === String(activeDocId))) {
        setActiveReplacement(e.detail.activeReplacement || null);
      }
    };
    const handleSocketRep = (data) => {
      if (data && String(data.doctorId) === String(activeDocId)) {
        setActiveReplacement(data.activeReplacement || null);
      }
    };
    window.addEventListener('sahatn:replacement-updated', handleLocalRep);
    if (socket) socket.on('doctor:replacement-updated', handleSocketRep);
    return () => {
      mounted = false;
      window.removeEventListener('sahatn:replacement-updated', handleLocalRep);
      if (socket) socket.off('doctor:replacement-updated', handleSocketRep);
    };
  }, [activeDocId, socket]);

  const handleMarkAllAsRead = async () => {
    if (typeof markAllAsRead === 'function') {
      await markAllAsRead({
        space: 'doctor',
        doctorId: activeDocId,
        doctorName: activeDocName
      });
    }
  };

  const handleMarkAllAsUnread = async () => {
    if (typeof markAllAsUnread === 'function') {
      await markAllAsUnread({
        space: 'doctor',
        doctorId: activeDocId,
        doctorName: activeDocName
      });
    }
  };

  const handleClearNotifications = async () => {
    if (typeof clearNotifications === 'function') {
      await clearNotifications({
        space: 'doctor',
        doctorId: activeDocId,
        doctorName: activeDocName
      });
    }
  };

  // Close dropdowns on click outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (notifRef.current && !notifRef.current.contains(event.target)) {
        setNotifOpen(false);
      }
      if (doctorSwitcherRef.current && !doctorSwitcherRef.current.contains(event.target)) {
        setDoctorSwitcherOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Doctor List for multi-doctor switching
  const [doctorList, setDoctorList] = useState([]);
  const [doctorSwitcherOpen, setDoctorSwitcherOpen] = useState(false);

  useEffect(() => {
    let isMounted = true;
    api.getDoctors({ limit: 50 }).then((res) => {
      if (isMounted && res?.data && Array.isArray(res.data)) {
        const hasDoc1 = res.data.some(d => d.id === 'doc-1');
        const list = hasDoc1 ? res.data : [
          { id: 'doc-1', name: 'Dr. Selim Ben Ali', specialty: 'Cardiologie & Maladies Vasculaires', specialtyFr: 'Cardiologie & Maladies Vasculaires', city: 'Tunis', avatar: '/images/default-doctor-avatar.svg' },
          ...res.data
        ];
        setDoctorList(list);
      }
    }).catch(() => {});
    return () => { isMounted = false; };
  }, []);

  // Doctor Profile modal state
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showAdvancedProfileModal, setShowAdvancedProfileModal] = useState(false);
  const location = useLocation();

  useEffect(() => {
    const handleOpenProfile = () => setShowProfileModal(true);
    window.addEventListener('sahatn:open-doctor-profile', handleOpenProfile);
    const params = new URLSearchParams(location.search);
    if (params.get('openProfile') === '1') {
      setShowProfileModal(true);
    }
    return () => window.removeEventListener('sahatn:open-doctor-profile', handleOpenProfile);
  }, [location.search]);
  const [currentDoctorName, setCurrentDoctorName] = useState(doctorName);
  const [currentSpecialty, setCurrentSpecialty] = useState(specialty);
  const [currentAvatar, setCurrentAvatar] = useState(avatar || user?.avatar || '/images/default-doctor-avatar.svg');

  useEffect(() => {
    if (doctorName) setCurrentDoctorName(doctorName);
  }, [doctorName]);

  useEffect(() => {
    if (specialty) setCurrentSpecialty(specialty);
  }, [specialty]);

  useEffect(() => {
    if (avatar || user?.avatar) setCurrentAvatar(avatar || user?.avatar);
  }, [avatar, user?.avatar]);

  const handleLogout = async () => {
    try {
      await logout();
    } catch (e) {
      console.warn('Logout notice:', e);
    }
    localStorage.removeItem('sahatn_token');
    localStorage.removeItem('sahatn_user');
    localStorage.removeItem('sahatn_doctor_user');
    localStorage.removeItem('sahatn_doctor_authenticated');
    sessionStorage.clear();
    sessionStorage.setItem('sahatn_doctor_session_locked', 'true');
    navigate('/doctor/auth?reason=logged_out', { replace: true });
  };

  const handleToggleLang = () => {
    setAnimatingLang(true);
    toggleLanguage();
    setTimeout(() => setAnimatingLang(false), 300);
  };

  const handleDoctorUpdated = (updatedDoc) => {
    if (updatedDoc) {
      if (updatedDoc.name) setCurrentDoctorName(updatedDoc.name);
      if (updatedDoc.specialty) setCurrentSpecialty(updatedDoc.specialty);
      if (updatedDoc.avatar || updatedDoc.image) setCurrentAvatar(updatedDoc.avatar || updatedDoc.image);
    }
    if (onDoctorUpdated) {
      onDoctorUpdated(updatedDoc);
    }
  };

  const resolvedCabinetText = t('doc_cabinet_free', cabinetStatus);
  const compactCabinetText = typeof resolvedCabinetText === 'string'
    ? resolvedCabinetText.replace(/^(Cabinet|العيادة)\s*:\s*/i, '')
    : resolvedCabinetText;

  return (
    <header className="w-full max-w-full bg-gradient-to-r from-[#061524] via-[#081c30] to-[#061524] dark:from-[#030d18] dark:via-[#051424] dark:to-[#030d18] text-white border-b border-white/10 px-3 sm:px-4 lg:px-5 py-2 transition-colors sticky top-0 z-50 shadow-lg shadow-slate-950/25 select-none backdrop-blur-xl">
      <div className="w-full max-w-[1780px] mx-auto flex flex-wrap xl:flex-nowrap items-center justify-between gap-x-3 gap-y-2">

        {/* ════════ 1A. BRAND LOGO (Desktop & Mobile Browser only — Row 1 Left) ════════ */}
        {!mobileMode && (
          <div className="flex items-center gap-3 shrink-0 order-1">
            <Link
              to="/doctor/dashboard"
              id="doctor-brand-logo-link"
              onClick={() => onResetTab && onResetTab()}
              className="flex items-center gap-2 shrink-0 group hover:opacity-90 transition-opacity cursor-pointer"
              title={lang === 'ar' ? "لوحة تحكم الطبيب (الصفحة الرئيسية)" : "Espace Praticien — Tableau de bord (Page principale)"}
            >
              <DoctorBrandLogo lang={lang} size="sm" theme="dark" showProBadge={true} />
            </Link>
            <div className="h-6 w-px bg-white/15 hidden md:block"></div>
          </div>
        )}

        {/* ════════ Mobile Browser Line Break between Row 1 (Logo + Utility Icons) & Row 2 (Profile + Logout) ════════ */}
        {!mobileMode && (
          <div className="w-full border-t border-white/10 md:hidden order-3" aria-hidden="true" />
        )}

        {/* ════════ 1B. INTERACTIVE DOCTOR PROFILE (Row 2 Left on phone browser, Row 1 on md+ & mobileMode) ════════ */}
        <div className={`flex items-center min-w-0 flex-1 xl:flex-initial ${mobileMode ? 'order-1' : 'order-4 md:order-2 xl:order-2'}`}>
          <button
            type="button"
            id="doctor-profile-pic-btn"
            onClick={() => { if (!isSecretary) setShowProfileModal(true); }}
            className={`group flex items-center gap-2.5 px-1.5 py-1 rounded-2xl min-w-0 max-w-full overflow-hidden transition-all text-left rtl:text-right focus:outline-none ${isSecretary ? 'cursor-default' : 'hover:bg-white/[0.06] active:scale-[0.98] cursor-pointer'}`}
            title={isSecretary
              ? (lang === 'ar' ? `حساب السكرتيرة: ${secretaryName || user?.name || ''}` : `Session Secrétariat : ${secretaryName || user?.name || ''}`)
              : (lang === 'ar' ? 'انقر لتعديل الملف الشخصي للطبيب' : 'Cliquez pour voir et modifier le profil du praticien')}
          >
            {/* Clickable Profile Picture with Camera Overlay */}
            <div className="relative shrink-0">
              <img
                src={resolveDoctorAvatar(currentAvatar || user?.avatar)}
                onError={(e) => { e.currentTarget.src = '/images/default-doctor-avatar.svg'; }}
                alt={currentDoctorName}
                className="w-9 h-9 rounded-full object-cover ring-2 ring-teal-400/80 group-hover:ring-teal-300 shadow-sm transition-all"
              />
              <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-400 ring-2 ring-[#071a2b] rounded-full" />

              {/* Camera Icon on Hover (Doctor only) */}
              {!isSecretary && (
                <div className="absolute inset-0 bg-black/55 rounded-full opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                  <Camera className="w-3.5 h-3.5 text-white" />
                </div>
              )}
            </div>

            {/* Doctor Name & Specialty */}
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-xs sm:text-[13px] font-black text-white whitespace-nowrap truncate max-w-[150px] 2xl:max-w-[190px] group-hover:text-teal-300 transition-colors leading-tight">
                  {resolveDoctorName(currentDoctorName, lang)}
                </span>
                {isSecretary ? (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-400/40 text-indigo-200 text-[9px] font-black whitespace-nowrap shrink-0">
                    {lang === 'ar' ? 'السكرتارية' : 'Secrétariat'}
                  </span>
                ) : (
                  <Edit2 className="w-3 h-3 text-teal-400/70 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                )}
              </div>
              <span className="text-[10.5px] font-semibold text-teal-300/85 truncate max-w-[175px] 2xl:max-w-[220px] leading-tight mt-0.5">
                {isSecretary && (secretaryName || user?.name)
                  ? `${secretaryName || user?.name} · ${resolveDoctorSpecialty(currentSpecialty, lang)}`
                  : resolveDoctorSpecialty(currentSpecialty, lang)}
              </span>
            </div>
          </button>
        </div>

        {/* ════════ 2. RIGHT CONTROLS: SECRÉTARIAT + UTILITY CAPSULE + LOGOUT ════════ */}
        <div className={`flex items-center gap-2 shrink-0 ms-auto xl:ms-0 ${mobileMode ? 'order-2' : 'order-2 md:order-3 xl:order-4'}`}>

          {/* Prominent Secretary / Nursing Tasks & Intercom Pill (Clean inline badge, no overlap) */}
          <button
            type="button"
            id="doctor-header-intercom-btn"
            onClick={() => window.dispatchEvent(new CustomEvent('sahatn:open-intercom', {
              detail: { mode: 'TASK' }
            }))}
            className="h-9 px-3 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 border border-amber-300/40 flex items-center justify-center gap-1.5 text-white font-black shadow-sm shadow-amber-500/20 transition-all active:scale-95 cursor-pointer shrink-0"
            title={isSecretary
              ? (lang === 'ar' ? 'تعليمات الطبيب ومهام التمريض والرسائل' : 'Consignes du médecin, soins infirmiers & chat direct')
              : (lang === 'ar' ? 'إرسال مهمة تمريض أو رسالة إلى السكرتيرة' : 'Envoyer une consigne de soin ou un message à la secrétaire / infirmière')}
          >
            <Syringe className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden lg:inline text-xs font-black whitespace-nowrap">
              {isSecretary
                ? (lang === 'ar' ? 'مهام الطبيب' : 'Consignes')
                : (lang === 'ar' ? 'السكرتيرة' : 'Secrétariat')}
            </span>
            {intercomBadge.totalBadge > 0 && (
              <span className="min-w-[18px] h-[18px] px-1 bg-rose-600 text-white rounded-full text-[10px] font-black flex items-center justify-center shadow-xs">
                {intercomBadge.totalBadge > 9 ? '9+' : intercomBadge.totalBadge}
              </span>
            )}
          </button>

          {/* Grouped Utility Capsule: Accueil · Notifications · Theme · FR/AR */}
          <div className="h-9 px-1 rounded-full bg-white/[0.06] border border-white/10 flex items-center gap-0.5 shrink-0">

            {/* Return to Public Landing Page */}
            {!mobileMode && (
              <Link
                to="/"
                id="doctor-header-home-btn"
                className="h-7 px-2 rounded-full hover:bg-white/10 text-slate-200 hover:text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
                title={lang === 'ar' ? "العودة إلى الصفحة الرئيسية للموقع Maw3idi" : "Retour à l'accueil Maw3idi"}
              >
                <Home className="w-3.5 h-3.5 text-teal-300 shrink-0" />
                <span className="hidden 2xl:inline whitespace-nowrap">{lang === 'ar' ? 'الرئيسية' : 'Accueil'}</span>
              </Link>
            )}

            {/* Notifications Bell with Synchronized Live Badge */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen(!notifOpen)}
                className="w-7 h-7 rounded-full flex items-center justify-center text-slate-200 hover:text-white hover:bg-white/10 transition-colors relative cursor-pointer"
                title={t('doc_notif_title', 'Notifications Praticien')}
              >
                <Bell className="w-3.5 h-3.5" />
                {doctorUnreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 bg-rose-500 text-white rounded-full text-[9px] font-black flex items-center justify-center shadow-xs ring-2 ring-[#071a2b]">
                    {doctorUnreadCount > 9 ? '9+' : doctorUnreadCount}
                  </span>
                )}
              </button>

            {/* Mobile backdrop when notifications panel is open */}
            {notifOpen && (
              <div
                onClick={() => setNotifOpen(false)}
                className="fixed inset-0 bg-slate-950/40 backdrop-blur-[1px] z-[55] sm:hidden"
              />
            )}

            {/* Synchronized Dropdown Menu — centered modal sheet on mobile, right-aligned dropdown on desktop */}
            {notifOpen && (
              <div
                className="fixed inset-x-3 top-[64px] w-auto max-w-md mx-auto sm:mx-0 sm:inset-x-auto sm:top-auto sm:absolute sm:right-0 sm:rtl:right-auto sm:rtl:left-0 sm:mt-2 sm:w-96 bg-white dark:bg-[#0c162d] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-3 text-slate-800 dark:text-white z-[60] text-xs space-y-2 animate-in fade-in zoom-in-95"
                dir={lang === 'ar' ? 'rtl' : 'ltr'}
              >
                <div className="flex items-center justify-between gap-2 font-bold border-b border-slate-100 dark:border-slate-800 pb-2">
                  <span className="flex items-center gap-1.5 font-black text-slate-900 dark:text-white text-xs truncate">
                    <span>🔔</span> {lang === 'ar' ? `إشعارات الطبيب (${doctorNotifications.length})` : `${t('doc_notif_title', 'Notifications')} (${doctorNotifications.length})`}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    {doctorUnreadCount > 0 && (
                      <span className="text-[10px] bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 font-black px-1.5 py-0.5 rounded-full">
                        {doctorUnreadCount} {lang === 'ar' ? 'غير مقروءة' : t('doc_notif_unread', 'non lues')}
                      </span>
                    )}
                    {doctorUnreadCount > 0 ? (
                      <button
                        type="button"
                        onClick={handleMarkAllAsRead}
                        className="text-[10px] text-teal-600 hover:text-teal-700 dark:text-teal-400 font-bold hover:underline cursor-pointer transition-colors"
                        title={lang === 'ar' ? 'تحديد الكل كمقروء' : 'Marquer toutes les notifications comme lues'}
                      >
                        {lang === 'ar' ? 'الكل مقروء' : t('doc_notif_mark_all', 'Tout lu')}
                      </button>
                    ) : doctorNotifications.length > 0 ? (
                      <button
                        type="button"
                        onClick={handleMarkAllAsUnread}
                        className="text-[10px] text-amber-600 hover:text-amber-700 dark:text-amber-400 font-bold hover:underline cursor-pointer transition-colors"
                        title={lang === 'ar' ? 'تحديد الكل كغير مقروء' : 'Marquer toutes les notifications comme non lues'}
                      >
                        {lang === 'ar' ? 'الكل غير مقروء' : 'Tout non lu'}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="sm:hidden p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
                      aria-label="Fermer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="max-h-[55vh] sm:max-h-72 overflow-y-auto space-y-2 py-1 pr-1">
                  {doctorNotifications.length === 0 ? (
                    <p className="text-center text-slate-400 dark:text-slate-500 py-4 font-semibold text-xs">
                      {lang === 'ar' ? 'لا توجد إشعارات حالياً.' : t('doc_notif_empty', 'Aucune notification pour le moment.')}
                    </p>
                  ) : (
                    doctorNotifications.map((n) => (
                      <div
                        key={n.id}
                        onClick={() => {
                          if (!n.read && markAsRead) markAsRead(n.id);
                          setNotifOpen(false);
                          const target = resolveDoctorNotificationTarget(n);
                          if (target?.tab) {
                            navigate(`/doctor/dashboard?tab=${target.tab}`);
                          }
                        }}
                        className={`p-2.5 rounded-xl border transition-all cursor-pointer ${
                          n.read
                            ? 'bg-slate-50/70 dark:bg-slate-900/60 border-slate-100 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                            : 'bg-teal-50/90 dark:bg-teal-950/40 border-teal-200 dark:border-teal-800/60 text-slate-900 dark:text-slate-100 font-semibold shadow-xs'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold text-[11px] text-slate-900 dark:text-white flex items-center gap-1.5 truncate">
                            {!n.read && <span className="w-1.5 h-1.5 rounded-full bg-teal-500 shrink-0" />}
                            <span>{n.icon || '🔔'}</span>
                            <span className="truncate">{getNotificationTitle(n, lang)}</span>
                          </span>
                          <span
                            className="text-[9px] sm:text-[10px] text-slate-500 dark:text-slate-400 shrink-0 font-bold"
                            title={getExactNotificationFull(n)}
                          >
                            {formatExactNotificationTime(n, lang)}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                          {getNotificationMessage(n, lang)}
                        </p>
                      </div>
                    ))
                  )}
                </div>

                {doctorNotifications.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-right rtl:text-left">
                    <button
                      type="button"
                      onClick={handleClearNotifications}
                      className="text-[10px] font-bold text-rose-500 hover:text-rose-700 cursor-pointer"
                    >
                      {lang === 'ar' ? 'مسح السجل' : t('doc_notif_clear', "Effacer l'historique")}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Theme Toggle: Sleek unified dark-glass Sun/Moon button */}
          {!mobileMode && (
            <button
              type="button"
              onClick={onToggleTheme}
              className="w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              title={isDark ? (lang === 'ar' ? 'الوضع النهاري' : 'Passer en Mode Jour') : (lang === 'ar' ? 'الوضع الليلي' : 'Passer en Mode Nuit')}
              aria-label={isDark ? 'Passer en Mode Jour' : 'Passer en Mode Nuit'}
            >
              {isDark ? (
                <Sun className="w-3.5 h-3.5 text-amber-300" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-sky-200" />
              )}
            </button>
          )}

          <div className="h-4 w-px bg-white/15 mx-0.5" />

          {/* Clean Segmented FR / AR Language Pill */}
          <button
            type="button"
            onClick={handleToggleLang}
            id="doctor-lang-btn"
            className={`h-7 px-2 rounded-full bg-white/10 hover:bg-white/15 text-[11px] font-black flex items-center gap-1 transition-all cursor-pointer shrink-0 ${animatingLang ? 'scale-95' : ''}`}
            data-lang={lang}
            title={lang === 'fr' ? 'Passer en Arabe (العربية)' : 'Passer en Français'}
          >
            <span className={lang === 'fr' ? 'text-teal-300' : 'text-slate-400'}>FR</span>
            <span className="text-white/25">/</span>
            <span className={lang === 'ar' ? 'text-teal-300' : 'text-slate-400'}>AR</span>
          </button>
          </div>
        </div>

        {/* ════════ 2B. LOGOUT BUTTON (Subtle refined red pill) ════════ */}
        {!mobileMode && (
          <button
            type="button"
            onClick={handleLogout}
            id="doctor-header-logout-btn"
            className="h-9 px-3 rounded-full bg-rose-500/15 hover:bg-rose-600 active:scale-95 text-rose-300 hover:text-white border border-rose-500/30 hover:border-rose-500 font-extrabold text-xs flex items-center gap-1.5 transition-all cursor-pointer shrink-0 whitespace-nowrap order-5 md:order-4 xl:order-5"
            title={t('doc_logout', "Déconnexion de l'espace praticien")}
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden md:inline font-bold tracking-tight">{t('doc_logout', 'Déconnexion')}</span>
          </button>
        )}

        {/* ════════ 3. CENTER: UNIFIED CABINET STATUS & CALL NEXT PILL ════════ */}
        <div className={`w-full xl:w-auto flex items-center justify-between sm:justify-center gap-2.5 bg-white/[0.06] backdrop-blur-md px-3 py-1 rounded-full border border-white/10 shadow-inner shrink-0 ${mobileMode ? 'order-3' : 'order-6 md:order-6 xl:order-3 xl:mx-auto'}`}>
          <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-[11px] sm:text-xs font-bold text-slate-200 min-w-0 flex-1 xl:flex-initial">
            <span className="inline-flex items-center gap-1.5 min-w-0">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0"></span>
              <span className="truncate max-w-[160px] text-white font-extrabold">{compactCabinetText}</span>
            </span>
            <span className="h-3.5 w-px bg-white/15" />
            <span className="shrink-0 flex items-center gap-1.5 text-slate-300">
              <span>{t('doc_waiting', 'En Attente')}</span>
              <strong className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-500/20 border border-rose-400/40 text-rose-300 font-mono text-[11px] font-black inline-flex items-center justify-center">
                {waitingCount}
              </strong>
            </span>
            <span className="h-3.5 w-px bg-white/15" />
            <button
              type="button"
              onClick={() => onSelectTab && onSelectTab('retard')}
              title={lang === 'ar' ? 'تعديل تأخير العيادة' : 'Modifier le retard / décalage du cabinet'}
              className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-black cursor-pointer hover:brightness-110 active:scale-95 transition-all ${
                hasActiveDelay(currentDoctorDelay)
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                  : 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/35'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${hasActiveDelay(currentDoctorDelay) ? 'bg-amber-400' : 'bg-emerald-400'}`} />
              <span>
                {hasActiveDelay(currentDoctorDelay)
                  ? formatDelayDuration(currentDoctorDelay, lang === 'ar', { compact: true })
                  : (lang === 'ar' ? 'في الموعد' : "À l'heure")}
              </span>
            </button>
            {activeReplacement && (
              <>
                <span className="h-3.5 w-px bg-white/15" />
                <button
                  type="button"
                  onClick={() => onSelectTab && onSelectTab('cabinet')}
                  title={lang === 'ar' ? 'إدارة الطبيب المعوّض' : 'Gérer le médecin remplaçant'}
                  className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black cursor-pointer bg-indigo-500/20 text-indigo-200 border border-indigo-400/40 hover:bg-indigo-500/30 transition-all"
                >
                  <span>{lang === 'ar' ? `معوّض: ${activeReplacement.replacementName}` : `Remplaçant : ${activeReplacement.replacementName}`}</span>
                </button>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onCallNext}
            className="h-7 bg-gradient-to-r from-[#00A896] to-teal-500 hover:from-[#009686] hover:to-teal-400 active:scale-95 text-white font-black text-xs px-3 rounded-full flex items-center gap-1.5 transition-all cursor-pointer shadow-sm shadow-teal-500/25 shrink-0 whitespace-nowrap"
            title={t('doc_call_next', 'Appeler le patient suivant')}
          >
            <Volume2 className="w-3.5 h-3.5 shrink-0" />
            <span>{t('doc_next', 'Suivant')}</span>
          </button>
        </div>

      </div>

      {/* ════════ DOCTOR PROFILE & EDIT MODAL (Simple sheet on mobile, full modal on desktop/advanced) ════════ */}
      {mobileMode ? (
        <>
          <MobileDoctorProfileSheet
            isOpen={showProfileModal}
            onClose={() => setShowProfileModal(false)}
            doctorId={doctorId || user?.doctorId || 'doc-1'}
            onDoctorUpdated={handleDoctorUpdated}
            onOpenAdvanced={() => setShowAdvancedProfileModal(true)}
            onLogout={handleLogout}
          />
          {showAdvancedProfileModal && (
            <Suspense fallback={null}>
              <DoctorProfileModal
                isOpen={showAdvancedProfileModal}
                onClose={() => setShowAdvancedProfileModal(false)}
                doctorId={doctorId || user?.doctorId || 'doc-1'}
                onDoctorUpdated={handleDoctorUpdated}
              />
            </Suspense>
          )}
        </>
      ) : (
        showProfileModal && (
          <Suspense fallback={null}>
            <DoctorProfileModal
              isOpen={showProfileModal}
              onClose={() => setShowProfileModal(false)}
              doctorId={doctorId || user?.doctorId || 'doc-1'}
              onDoctorUpdated={handleDoctorUpdated}
            />
          </Suspense>
        )
      )}
    </header>
  );
}
