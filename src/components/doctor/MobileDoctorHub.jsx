import React, { useState, useMemo } from 'react';
import { Bell, Calendar, Users, Clock, ChevronRight, Volume2, X } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useSocket } from '../../context/SocketContext';
import { resolveDoctorName, resolveDoctorSpecialty } from '../../utils/i18nHelper';
import { getSubscriptionCountdown } from '../../data/subscriptionsData';
import {
  getNotificationTitle,
  getNotificationMessage,
  formatExactNotificationTime
} from '../../locales/notificationTranslator';
import { resolveDoctorNotificationTarget } from '../../utils/notificationRouter';

function resolveDoctorAvatar(avatar) {
  if (!avatar) return '/images/doctor_selim.avif';
  if (avatar.startsWith('http://') || avatar.startsWith('https://') || avatar.startsWith('data:')) return avatar;
  const cleaned = avatar.replace(/^(\.\.\/)+/, '').replace(/^\/?images\//, '');
  return `/images/${cleaned}`;
}

export default function MobileDoctorHub({
  doctorId,
  doctorName,
  doctorSpecialty,
  doctorAvatar,
  confirmedCount = 0,
  waitingCount = 0,
  currentPatient = '',
  delayMinutes = 0,
  subscription = null,
  onSelectTab,
  onOpenProfile,
  onCallNext
}) {
  const { lang, toggleLanguage } = useLanguage();
  const isAr = lang === 'ar';
  const { notifications = [], markAsRead, markAllAsRead, clearNotifications } = useSocket() || {};
  const [notifOpen, setNotifOpen] = useState(false);

  const doctorNotifications = useMemo(() => {
    return notifications.filter((n) => {
      if (!n) return false;
      if (n.space && n.space !== 'doctor' && n.space !== 'all' && n.space !== 'public') return false;
      if (n.doctorId && doctorId && n.doctorId !== doctorId) return false;
      return true;
    });
  }, [notifications, doctorId]);

  const unreadCount = useMemo(
    () => doctorNotifications.filter((n) => !n.read).length,
    [doctorNotifications]
  );

  const tiles = [
    {
      id: 'agenda',
      title: isAr ? 'الجدول وقائمة الانتظار' : 'Agenda & File 24/7',
      subtitle: currentPatient
        ? (isAr ? `الآن: ${currentPatient}` : `En cours : ${currentPatient}`)
        : (isAr ? `${confirmedCount} مواعيد مؤكدة` : `${confirmedCount} RDV confirmés`),
      bg: 'bg-[#e6f6f4] dark:bg-teal-950/50',
      border: 'border-teal-300/70 dark:border-teal-800',
      icon: (
        <svg viewBox="0 0 64 64" className="w-14 h-14">
          <rect x="10" y="14" width="44" height="40" rx="10" fill="#00897B" />
          <rect x="10" y="24" width="44" height="30" rx="8" fill="#ffffff" />
          <rect x="20" y="8" width="5" height="11" rx="2.5" fill="#004D40" />
          <rect x="39" y="8" width="5" height="11" rx="2.5" fill="#004D40" />
          <text x="32" y="42" textAnchor="middle" fontSize="13" fontWeight="900" fill="#00897B">24/7</text>
          <circle cx="48" cy="48" r="9" fill="#00A896" stroke="#ffffff" strokeWidth="2.5" />
          <path d="M48 44v4l3 2" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" fill="none" />
        </svg>
      )
    },
    {
      id: 'retard',
      title: isAr ? 'تأخير العيادة' : 'Retard Cabinet',
      subtitle: delayMinutes > 0
        ? (isAr ? `تأخير حالي: +${delayMinutes} دق` : `Décalage actuel : +${delayMinutes} min`)
        : (isAr ? 'العيادة في الموعد' : "Cabinet à l'heure"),
      bg: 'bg-[#fff6e8] dark:bg-amber-950/40',
      border: 'border-amber-200/80 dark:border-amber-900',
      icon: (
        <svg viewBox="0 0 64 64" className="w-14 h-14">
          <circle cx="32" cy="34" r="20" fill="#F59E0B" opacity="0.18" />
          <circle cx="32" cy="34" r="16" fill="#ffffff" stroke="#F59E0B" strokeWidth="3.5" />
          <rect x="27" y="10" width="10" height="4" rx="2" fill="#D97706" />
          <path d="M32 25v9l6 4" stroke="#D97706" strokeWidth="3" strokeLinecap="round" fill="none" />
        </svg>
      )
    },
    {
      id: 'caisse',
      title: isAr ? 'الصندوق والمداخيل' : 'Caisse & Recettes',
      subtitle: isAr ? 'متابعة الفواتير والمداخيل' : 'Recettes & paiements du jour',
      bg: 'bg-[#eef3fc] dark:bg-indigo-950/40',
      border: 'border-indigo-200/70 dark:border-indigo-900',
      icon: (
        <svg viewBox="0 0 64 64" className="w-14 h-14">
          <rect x="10" y="20" width="44" height="30" rx="7" fill="#3B4F7A" />
          <rect x="10" y="27" width="44" height="6" fill="#1E293B" />
          <rect x="16" y="38" width="14" height="4" rx="2" fill="#94A3B8" />
          <circle cx="44" cy="40" r="4" fill="#38BDF8" />
          <circle cx="32" cy="18" r="7" fill="#EF4444" stroke="#ffffff" strokeWidth="2" />
          <rect x="29.5" y="17" width="5" height="4" rx="1" fill="#ffffff" />
        </svg>
      )
    },
    {
      id: 'cabinet',
      title: isAr ? 'عيادتي وأوقات العمل' : 'Mon Cabinet',
      subtitle: isAr ? 'الأوقات، العطل والحجوزات' : 'Horaires, congés & créneaux',
      bg: 'bg-[#eaf7ef] dark:bg-emerald-950/40',
      border: 'border-emerald-200/80 dark:border-emerald-900',
      icon: (
        <svg viewBox="0 0 64 64" className="w-14 h-14">
          <rect x="14" y="16" width="36" height="38" rx="6" fill="#10B981" />
          <rect x="20" y="22" width="24" height="18" rx="3" fill="#ffffff" />
          <path d="M32 25v12M26 31h12" stroke="#10B981" strokeWidth="3.5" strokeLinecap="round" />
          <rect x="27" y="44" width="10" height="10" rx="2" fill="#065F46" />
        </svg>
      )
    }
  ];

  return (
    <div className="min-h-screen bg-[#f4f9fa] dark:bg-[#071120] pb-24" dir={isAr ? 'rtl' : 'ltr'}>
      {/* ════════ 1. CURVED TEAL HERO HEADER ════════ */}
      <div className="bg-gradient-to-br from-[#00897B] via-[#009688] to-[#00A896] text-white rounded-b-[28px] px-4 pt-3.5 pb-12 shadow-md">
        {/* Top Row: Brand + Controls */}
        <div className="flex items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2.5">
            <img
              src="/images/logo.png"
              alt="Maw3idi"
              className="w-10 h-10 rounded-xl bg-white p-1 shadow-sm object-contain"
            />
            <div className="leading-tight">
              <div className="text-lg font-black tracking-tight text-white">Maw3idi</div>
              <div className="text-[11px] font-bold text-teal-100">موعدي</div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Language Pill */}
            <button
              type="button"
              onClick={toggleLanguage}
              className="h-9 px-2.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-black active:scale-95 transition-transform cursor-pointer"
            >
              {isAr ? 'FR' : 'AR'}
            </button>

            {/* Notifications Bell */}
            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center relative active:scale-95 transition-transform cursor-pointer"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4 text-white" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-rose-500 text-white rounded-full text-[10px] font-black flex items-center justify-center shadow-sm">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {/* Doctor Avatar -> Opens Profile Sheet */}
            <button
              type="button"
              onClick={onOpenProfile}
              className="relative w-9 h-9 rounded-full border-2 border-white/80 overflow-hidden shadow-sm active:scale-95 transition-transform cursor-pointer"
              aria-label="Profil"
            >
              <img
                src={resolveDoctorAvatar(doctorAvatar)}
                onError={(e) => { e.currentTarget.src = '/images/doctor_selim.avif'; }}
                alt={doctorName}
                className="w-full h-full object-cover"
              />
            </button>
          </div>
        </div>

        {/* Doctor Greeting */}
        <div className="space-y-0.5">
          <h1 className="text-lg font-black text-white leading-snug truncate">
            {isAr
              ? `فضاء العيادة · ${resolveDoctorName(doctorName, lang)}`
              : `Espace Cabinet · ${resolveDoctorName(doctorName, lang)}`}
          </h1>
          <p className="text-xs font-medium text-teal-50/90 truncate">
            {resolveDoctorSpecialty(doctorSpecialty, lang)} · {isAr ? 'إدارة المواعيد والعيادة' : 'Gérez vos disponibilités et vos rendez-vous'}
          </p>
          {subscription && (() => {
            const cd = getSubscriptionCountdown(subscription, isAr);
            if (cd.status === 'none') return null;
            const pillCls = cd.urgency === 'danger'
              ? 'bg-rose-500/90 text-white border-rose-300/60'
              : cd.urgency === 'warning'
              ? 'bg-amber-400 text-slate-950 border-amber-200'
              : 'bg-white/15 text-white border-white/25';
            return (
              <button
                type="button"
                onClick={() => onSelectTab('abonnement')}
                className={`mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-extrabold active:scale-95 transition-transform cursor-pointer ${pillCls}`}
              >
                <Clock className="w-3 h-3 shrink-0" />
                <span>{subscription.planName || (isAr ? 'الاشتراك' : 'Abonnement')}</span>
                <span>•</span>
                <span>{cd.shortLabel}</span>
              </button>
            );
          })()}
        </div>
      </div>

      {/* ════════ 2. FLOATING 3-METRIC SUMMARY CARD ════════ */}
      <div className="px-4 -mt-8 relative z-10">
        <div className="bg-white dark:bg-[#0c1a2e] rounded-2xl shadow-md border border-slate-100 dark:border-slate-800 py-3.5 px-2 grid grid-cols-3 divide-x rtl:divide-x-reverse divide-slate-100 dark:divide-slate-800">
          <button
            type="button"
            onClick={() => onSelectTab('agenda')}
            className="flex flex-col items-center justify-center gap-1 active:scale-95 transition-transform cursor-pointer"
          >
            <Calendar className="w-4 h-4 text-[#00897B]" />
            <span className="text-xl font-black text-[#032b43] dark:text-white leading-none">
              {String(confirmedCount).padStart(2, '0')}
            </span>
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              {isAr ? 'مواعيد مؤكدة' : 'RDV Confirmés'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('agenda')}
            className="flex flex-col items-center justify-center gap-1 active:scale-95 transition-transform cursor-pointer"
          >
            <Users className="w-4 h-4 text-[#00897B]" />
            <span className="text-xl font-black text-[#032b43] dark:text-white leading-none">
              {String(waitingCount).padStart(2, '0')}
            </span>
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              {isAr ? 'في القاعة' : 'En Salle'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('retard')}
            className="flex flex-col items-center justify-center gap-1 active:scale-95 transition-transform cursor-pointer"
          >
            <Clock className={`w-4 h-4 ${delayMinutes > 0 ? 'text-amber-500' : 'text-emerald-500'}`} />
            <span className={`text-lg font-black leading-none ${delayMinutes > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
              {delayMinutes > 0 ? `+${delayMinutes}m` : (isAr ? 'في الموعد' : "À l'heure")}
            </span>
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              {isAr ? 'حالة العيادة' : 'Statut'}
            </span>
          </button>
        </div>

        {/* Optional Quick Call-Next Bar when patients are waiting */}
        {waitingCount > 0 && onCallNext && (
          <button
            type="button"
            onClick={onCallNext}
            className="mt-3 w-full py-2.5 px-4 rounded-2xl bg-[#00897B] hover:bg-[#00796B] active:scale-[0.98] text-white font-black text-xs flex items-center justify-center gap-2 shadow-sm cursor-pointer"
          >
            <Volume2 className="w-4 h-4" />
            <span>{isAr ? `نداء المريض التالي (${waitingCount} في الانتظار)` : `Appeler le patient suivant (${waitingCount} en attente)`}</span>
          </button>
        )}
      </div>

      {/* ════════ 3. SECTION TITLE & 2x2 ACTION TILE GRID ════════ */}
      <div className="px-4 mt-5">
        <h2 className="text-base font-black text-[#032b43] dark:text-white mb-3.5">
          {isAr ? 'نشاطك الطبي' : 'Votre activité médicale'}
        </h2>

        <div className="grid grid-cols-2 gap-3.5">
          {tiles.map((tile) => (
            <button
              key={tile.id}
              type="button"
              onClick={() => onSelectTab(tile.id)}
              className={`bg-white dark:bg-[#0c1a2e] rounded-2xl border ${tile.border} shadow-xs overflow-hidden text-start flex flex-col active:scale-[0.97] transition-transform cursor-pointer`}
            >
              {/* Illustrated Pastel Top Box */}
              <div className={`${tile.bg} h-28 w-full flex items-center justify-center p-3`}>
                {tile.icon}
              </div>

              {/* Card Body + Circular Green Arrow */}
              <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                <div className="text-[13px] font-black text-[#032b43] dark:text-white leading-snug">
                  {tile.title}
                </div>
                <div className="flex items-end justify-between gap-1.5">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-tight line-clamp-2 flex-1">
                    {tile.subtitle}
                  </span>
                  <span className="w-7 h-7 rounded-full bg-[#00897B] text-white flex items-center justify-center shrink-0 shadow-xs">
                    <ChevronRight className="w-4 h-4 rtl:rotate-180" />
                  </span>
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* ════════ 4. CENTERED NOTIFICATIONS SHEET ════════ */}
      {notifOpen && (
        <div
          className="fixed inset-0 z-[9998] bg-slate-950/50 flex items-start justify-center pt-16 px-3"
          onClick={() => setNotifOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-[#0c162d] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5 gpu-sheet"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
              <span className="text-xs font-black text-slate-900 dark:text-white">
                🔔 {isAr ? `الإشعارات (${doctorNotifications.length})` : `Notifications (${doctorNotifications.length})`}
              </span>
              <div className="flex items-center gap-2">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => markAllAsRead && markAllAsRead({ space: 'doctor', doctorId })}
                    className="text-[11px] font-bold text-[#00897B]"
                  >
                    {isAr ? 'الكل مقروء' : 'Tout lu'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setNotifOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="max-h-[55vh] overflow-y-auto space-y-2">
              {doctorNotifications.length === 0 ? (
                <p className="text-center text-slate-400 py-6 text-xs font-semibold">
                  {isAr ? 'لا توجد إشعارات حالياً.' : 'Aucune notification pour le moment.'}
                </p>
              ) : (
                doctorNotifications.map((n) => (
                  <div
                    key={n.id}
                    onClick={() => {
                      if (!n.read && markAsRead) markAsRead(n.id);
                      setNotifOpen(false);
                      const target = resolveDoctorNotificationTarget(n);
                      if (onSelectTab && target?.tab) {
                        onSelectTab(target.tab);
                      }
                    }}
                    className={`p-2.5 rounded-xl border text-xs cursor-pointer active:scale-[0.98] transition-all ${
                      n.read
                        ? 'bg-slate-50 dark:bg-slate-900/60 border-slate-100 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                        : 'bg-teal-50/90 dark:bg-teal-950/40 border-teal-200 dark:border-teal-800 text-slate-900 dark:text-white font-semibold'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold truncate">{getNotificationTitle(n, lang)}</span>
                      <span className="text-[10px] text-slate-400 shrink-0">{formatExactNotificationTime(n, lang)}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      {getNotificationMessage(n, lang)}
                    </p>
                  </div>
                ))
              )}
            </div>

            {doctorNotifications.length > 0 && clearNotifications && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-end">
                <button
                  type="button"
                  onClick={() => clearNotifications({ space: 'doctor', doctorId })}
                  className="text-[11px] font-bold text-rose-500"
                >
                  {isAr ? 'مسح السجل' : "Effacer l'historique"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
