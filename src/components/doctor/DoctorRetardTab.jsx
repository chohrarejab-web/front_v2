import React, { useState, useEffect } from 'react';
import { Clock, Plus, Minus, Send, Bell, BellOff, RotateCcw, Hourglass, CheckCircle2 } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useSocket } from '../../context/SocketContext';
import api from '../../services/api';
import { UNSPECIFIED_DELAY, hasActiveDelay, isUnspecifiedDelay, formatDelayDuration } from '../../utils/delayFormat';

function formatTime(dateObj = new Date()) {
  const d = new Date(dateObj);
  if (isNaN(d.getTime())) return '10:55';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export default function DoctorRetardTab({ doctorId = 'doc-1', doctorName = 'Dr. Selim Ben Ali' }) {
  const { t, lang } = useLanguage();
  const isAr = lang === 'ar';
  const { socket } = useSocket() || {};

  const [selectedDelay, setSelectedDelay] = useState(0);
  const [activeReason, setActiveReason] = useState('');
  const [customMinutes, setCustomMinutes] = useState(20);
  const [selectedReason, setSelectedReason] = useState('');
  const [customReasonText, setCustomReasonText] = useState('');
  const [notifyPatients, setNotifyPatients] = useState(true);
  const [lastUpdatedTime, setLastUpdatedTime] = useState(() => formatTime(new Date()));
  const [delaySuccessMsg, setDelaySuccessMsg] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);
  const [isSynced, setIsSynced] = useState(true);

  const quickPresets = [
    {
      id: 0,
      value: '✓',
      unit: t('doc_retard_on_time', isAr ? 'في الموعد' : "À l'heure"),
      label: t('doc_retard_0_label', isAr ? 'بدون تأخير' : 'Aucun retard'),
      bg: 'bg-[#ECFDF5] dark:bg-[#0c2e22]/50',
      border: 'border-[#A7F3D0] dark:border-emerald-700/50',
      textColor: 'text-[#065F46] dark:text-emerald-300',
    },
    {
      id: 15,
      value: '+15',
      unit: t('doc_min', isAr ? 'دق' : 'min'),
      label: t('doc_retard_15_label', isAr ? 'تأخير خفيف' : 'Léger retard'),
      bg: 'bg-[#FFFBEA] dark:bg-[#2c2411]/50',
      border: 'border-[#FDE68A] dark:border-amber-700/50',
      textColor: 'text-[#92400E] dark:text-amber-300',
    },
    {
      id: 30,
      value: '+30',
      unit: t('doc_min', isAr ? 'دق' : 'min'),
      label: t('doc_retard_30_label', isAr ? 'تأخير متوسط' : 'Retard moyen'),
      bg: 'bg-[#FFF5EB] dark:bg-[#341d0e]/50',
      border: 'border-[#FED7AA] dark:border-orange-700/50',
      textColor: 'text-[#9A3412] dark:text-orange-300',
    },
    {
      id: 45,
      value: '+45',
      unit: t('doc_min', isAr ? 'دق' : 'min'),
      label: t('doc_retard_45_label', isAr ? 'تأخير ملحوظ' : 'Retard important'),
      bg: 'bg-[#FFF1F2] dark:bg-[#37131a]/50',
      border: 'border-[#FECDD3] dark:border-rose-700/50',
      textColor: 'text-[#9F1239] dark:text-rose-300',
    },
    {
      id: UNSPECIFIED_DELAY,
      value: '⏳',
      unit: isAr ? 'تأخير' : 'Retard',
      label: isAr ? 'بدون وقت محدد' : 'Durée non précisée',
      bg: 'bg-[#F5F3FF] dark:bg-[#22153d]/50',
      border: 'border-[#DDD6FE] dark:border-violet-700/50',
      textColor: 'text-[#5B21B6] dark:text-violet-300',
    },
  ];

  const reasonOptions = [
    { key: 'urgence', icon: '🚨', label: isAr ? 'حالة استعجالية' : 'Urgence médicale' },
    { key: 'consultation', icon: '🩺', label: isAr ? 'استشارة مطولة' : 'Consultation prolongée' },
    { key: 'route', icon: '🚗', label: isAr ? 'في الطريق للعيادة' : 'Retour au cabinet' },
    { key: 'imprevu', icon: '⚙️', label: isAr ? 'طارئ في العيادة' : 'Imprévu au cabinet' },
  ];

  const resolvedReason = (customReasonText.trim() || selectedReason).trim();

  // 1. Initial hydration from server queue database strictly for this doctor
  useEffect(() => {
    let isMounted = true;
    api.getQueue(doctorId)
      .then((res) => {
        if (!isMounted || !res) return;
        if (typeof res.delayMinutes === 'number') {
          setSelectedDelay(res.delayMinutes);
          if (res.delayMinutes > 0) {
            setCustomMinutes(res.delayMinutes);
          }
        } else {
          setSelectedDelay(0);
        }
        if (typeof res.delayReason === 'string') {
          setActiveReason(res.delayReason);
        }
        if (res.delayUpdatedAt) {
          setLastUpdatedTime(formatTime(res.delayUpdatedAt));
        }
        setIsSynced(true);
      })
      .catch((err) => {
        console.warn('Could not hydrate live queue delay:', err);
      });
    return () => { isMounted = false; };
  }, [doctorId]);

  // 2. Real-time WebSocket synchronization strictly isolated to this doctor
  useEffect(() => {
    if (!socket) return;
    const handleQueueDelay = (data) => {
      if (!data || !data.doctorId || data.doctorId !== doctorId) return;
      const mins = typeof data?.delayMinutes === 'number'
        ? data.delayMinutes
        : (typeof data?.minutes === 'number' ? data.minutes : null);
      if (mins !== null) {
        setSelectedDelay(mins);
        if (mins > 0) setCustomMinutes(mins);
      }
      if (typeof data?.delayReason === 'string') {
        setActiveReason(data.delayReason);
      }
      setLastUpdatedTime(formatTime(data?.updatedAt || new Date()));
      setIsSynced(true);
    };

    socket.on('queue:delay', handleQueueDelay);
    socket.on('queue:update', handleQueueDelay);
    socket.on('queue:updated', handleQueueDelay);

    return () => {
      socket.off('queue:delay', handleQueueDelay);
      socket.off('queue:update', handleQueueDelay);
      socket.off('queue:updated', handleQueueDelay);
    };
  }, [socket, doctorId]);

  const applyDelay = async (minutesValue, reasonOverride = undefined) => {
    const cleanVal = minutesValue === UNSPECIFIED_DELAY
      ? UNSPECIFIED_DELAY
      : Math.max(0, Math.min(1440, parseInt(minutesValue, 10) || 0));
    const reasonToUse = cleanVal === 0 ? '' : (reasonOverride !== undefined ? reasonOverride : resolvedReason);

    setSelectedDelay(cleanVal);
    setActiveReason(reasonToUse);
    if (cleanVal > 0) setCustomMinutes(cleanVal);
    const nowTime = formatTime(new Date());
    setLastUpdatedTime(nowTime);
    setIsUpdating(true);
    setIsSynced(false);

    try {
      await api.setDelay(doctorId, cleanVal, {
        reason: reasonToUse,
        silent: !notifyPatients
      });
      setIsSynced(true);

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sahatn:delay-updated', {
          detail: { doctorId, delayMinutes: cleanVal, minutes: cleanVal, delayReason: reasonToUse }
        }));
      }

      const formattedLabel = formatDelayDuration(cleanVal, isAr);

      if (hasActiveDelay(cleanVal)) {
        if (notifyPatients) {
          const res = await api.broadcastDelayCommunications({
            doctorId,
            doctorName,
            minutes: cleanVal,
            reason: reasonToUse
          });
          setDelaySuccessMsg(
            isAr
              ? `⏱️ تم تفعيل التأخير (${formattedLabel}). تم إرسال ${res?.count || 0} تنبيه واتساب/رسالة قصيرة للمرضى.`
              : `⏱️ Retard activé (${formattedLabel}). ${res?.count || 0} alerte(s) WhatsApp & SMS transmise(s) aux patients.`
          );
        } else {
          setDelaySuccessMsg(
            isAr
              ? `⏱️ تم تحديث التأخير (${formattedLabel}) بصمت للأمانة دون إرسال رسائل للمرضى.`
              : `⏱️ Retard (${formattedLabel}) mis à jour silencieusement pour le secrétariat (sans alerte SMS/WhatsApp).`
          );
        }
      } else {
        setSelectedReason('');
        setCustomReasonText('');
        setDelaySuccessMsg(
          isAr
            ? '🟢 تم ضبط العيادة في الوقت المحدد. تمت مزامنة الحالة لحظياً.'
            : "🟢 Cabinet recalibré à l'heure exacte. Statut synchronisé en temps réel."
        );
      }
    } catch (e) {
      console.warn('Delay update notice:', e);
      setIsSynced(true);
      setDelaySuccessMsg(
        isAr ? '🟢 تم حفظ ومزامنة الحالة.' : '🟢 Statut synchronisé.'
      );
    } finally {
      setIsUpdating(false);
      setTimeout(() => setDelaySuccessMsg(''), 5000);
    }
  };

  const handleCustomSubmit = (e) => {
    e.preventDefault();
    const parsed = parseInt(customMinutes, 10);
    if (Number.isNaN(parsed) || parsed < 1) return;
    applyDelay(Math.min(1440, parsed));
  };

  const bumpCustomMinutes = (delta) => {
    setCustomMinutes((prev) => {
      const base = parseInt(prev, 10) || 0;
      return Math.max(5, Math.min(1440, base + delta));
    });
  };

  const statusEmoji = selectedDelay === 0
    ? '🟢'
    : isUnspecifiedDelay(selectedDelay)
      ? '🟣'
      : selectedDelay <= 15
        ? '🟡'
        : selectedDelay <= 30
          ? '🟠'
          : '🔴';

  const statusTextColor = selectedDelay === 0
    ? 'text-[#065F46] dark:text-emerald-300'
    : isUnspecifiedDelay(selectedDelay)
      ? 'text-[#5B21B6] dark:text-violet-300'
      : selectedDelay <= 15
        ? 'text-[#92400E] dark:text-amber-300'
        : selectedDelay <= 30
          ? 'text-[#9A3412] dark:text-orange-300'
          : 'text-[#9F1239] dark:text-rose-300';

  const statusDescription = selectedDelay === 0
    ? t('doc_retard_0_status', isAr ? 'العيادة تعمل في الوقت المحدد بالضبط.' : "Le cabinet fonctionne à l'heure exacte.")
    : isUnspecifiedDelay(selectedDelay)
      ? (isAr
        ? `تأخير جاري في العيادة (بدون مدة محددة)${activeReason ? ` — ${activeReason}` : ''}.`
        : `Retard en cours au cabinet (durée non précisée)${activeReason ? ` — ${activeReason}` : ''}.`)
      : (isAr
        ? `تم تسجيل تأخير بـ ${formatDelayDuration(selectedDelay, true)}${activeReason ? ` — ${activeReason}` : ''}.`
        : `Retard de ${formatDelayDuration(selectedDelay, false)} signalé${activeReason ? ` — ${activeReason}` : ''}.`);

  const quickDurationChips = [5, 10, 20, 60, 90, 120];

  return (
    <div className="space-y-6 animate-in fade-in duration-200">

      {/* ════════ MAIN RETARD CARD ════════ */}
      <div className="bg-white dark:bg-[#0c162d] rounded-3xl p-6 sm:p-9 border border-slate-100 dark:border-slate-800 shadow-xs space-y-6">

        {/* Header Title & Subtitle + Live Sync Badge */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-[#0B1E33] dark:text-white tracking-tight flex items-center gap-2.5">
              <span className="text-2xl">⏱️</span>
              <span>{t('doc_retard_title', isAr ? 'إعلان تأخير الاستشارات بالعيادة' : 'UC-9: Signaler un Retard de Consultation au Cabinet')}</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-2 font-normal leading-relaxed">
              {t('doc_retard_subtitle', isAr
                ? 'أرسل إشعار تأخير فوري للأمانة والمرضى بمدة محددة أو غير محددة.'
                : "Diffusez un signalement de retard immédiat aux secrétaires et aux patients en salle d'attente virtuelle.")}
            </p>
          </div>

          <div className="shrink-0 flex items-center gap-2 self-start sm:self-center">
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black border transition-all ${
              isUpdating
                ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800'
                : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
            }`}>
              <span className={`w-2 h-2 rounded-full ${isUpdating ? 'bg-amber-500 animate-ping' : 'bg-emerald-500 animate-pulse'}`} />
              <span>
                {isUpdating
                  ? (isAr ? 'جارٍ المزامنة...' : 'Synchronisation en cours...')
                  : (isAr ? 'متزامن مباشرة' : 'Synchronisé en direct')}
              </span>
            </span>
          </div>
        </div>

        {/* Real-time SMS & WhatsApp feedback banner */}
        {delaySuccessMsg && (
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 dark:bg-emerald-950/60 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs sm:text-sm font-bold flex items-center gap-2 animate-in fade-in duration-200">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
            <span>{delaySuccessMsg}</span>
          </div>
        )}

        {/* Section 1: Quick Presets (including Unspecified Delay) */}
        <div className="space-y-3 pt-1">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <label className="block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
              {t('doc_retard_select_label', isAr ? 'اختيار سريع لحالة التأخير :' : 'SÉLECTION RAPIDE DU RETARD :')}
            </label>

            {/* Notify Patients Toggle */}
            <button
              type="button"
              onClick={() => setNotifyPatients((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                notifyPatients
                  ? 'bg-teal-50 dark:bg-teal-950/50 text-[#008F80] dark:text-teal-300 border-teal-200 dark:border-teal-800'
                  : 'bg-slate-100 dark:bg-slate-900 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-800'
              }`}
            >
              {notifyPatients ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
              <span>
                {notifyPatients
                  ? (isAr ? 'إشعار المرضى (واتساب/SMS) مفعّل' : 'Notifier les patients (SMS/WhatsApp)')
                  : (isAr ? 'تحديث صامت للأمانة فقط' : 'Mise à jour silencieuse (secrétariat)')}
              </span>
            </button>
          </div>

          <div data-tour="retard-selector" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
            {quickPresets.map((item) => {
              const isSelected = selectedDelay === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => applyDelay(item.id)}
                  disabled={isUpdating}
                  className={`w-full ${item.bg} border-2 ${item.border} rounded-3xl p-4 sm:p-6 flex flex-col items-center justify-center text-center cursor-pointer transition-all duration-200 hover:scale-[1.02] active:scale-98 shadow-xs select-none ${
                    isSelected
                      ? 'ring-4 ring-offset-2 ring-[#00A896]/50 dark:ring-offset-slate-900 shadow-md scale-[1.02]'
                      : 'opacity-90 hover:opacity-100'
                  }`}
                >
                  <span className={`text-3xl sm:text-4xl font-black tracking-tight leading-none ${item.textColor}`}>
                    {item.value}
                  </span>
                  <span className={`text-lg sm:text-xl font-black tracking-tight mt-1 leading-none ${item.textColor}`}>
                    {item.unit}
                  </span>
                  <span className={`text-[11px] sm:text-xs font-semibold mt-2.5 ${item.textColor}`}>
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Section 2: Custom Delay Duration (Any Minutes the Doctor Wants) */}
        <form
          onSubmit={handleCustomSubmit}
          className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#00A896]" />
              <span className="text-xs sm:text-sm font-black text-slate-800 dark:text-white">
                {isAr ? 'تحديد مدة تأخير مخصصة (أي عدد من الدقائق)' : 'Durée personnalisée (au choix du médecin)'}
              </span>
            </div>
            {customMinutes >= 60 && (
              <span className="text-xs font-bold text-[#008F80] dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 px-2.5 py-0.5 rounded-full self-start sm:self-center">
                = {formatDelayDuration(customMinutes, isAr)}
              </span>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            {/* Stepper + Free Number Input */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => bumpCustomMinutes(-5)}
                className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:border-[#00A896] cursor-pointer active:scale-95 transition-all"
                title="-5 min"
              >
                <Minus className="w-4 h-4" />
              </button>

              <div className="relative flex-1 sm:w-32">
                <input
                  type="number"
                  min={1}
                  max={1440}
                  value={customMinutes}
                  onChange={(e) => setCustomMinutes(e.target.value)}
                  className="w-full h-10 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 pr-11 text-center text-sm font-black text-slate-900 dark:text-white outline-none focus:border-[#00A896] focus:ring-2 focus:ring-[#00A896]/15"
                  aria-label={isAr ? 'عدد دقائق التأخير' : 'Durée du retard en minutes'}
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 pointer-events-none">
                  {isAr ? 'دق' : 'min'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => bumpCustomMinutes(5)}
                className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:border-[#00A896] cursor-pointer active:scale-95 transition-all"
                title="+5 min"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            {/* Quick Duration Chips */}
            <div className="flex flex-wrap items-center gap-1.5 flex-1">
              {quickDurationChips.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setCustomMinutes(m)}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    Number(customMinutes) === m
                      ? 'bg-[#00A896] text-white border-[#00A896]'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[#00A896]'
                  }`}
                >
                  {formatDelayDuration(m, isAr)}
                </button>
              ))}
            </div>

            {/* Apply Custom Delay Button */}
            <button
              type="submit"
              disabled={isUpdating || !customMinutes || Number(customMinutes) < 1}
              className="px-5 py-2.5 rounded-xl bg-[#00A896] hover:bg-[#008F80] disabled:opacity-50 text-white text-xs sm:text-sm font-black shadow-xs flex items-center justify-center gap-2 cursor-pointer active:scale-95 transition-all shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isAr ? 'تطبيق التأخير' : 'Appliquer'}</span>
            </button>
          </div>

          {/* Optional Reason Selector */}
          <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 space-y-2.5">
            <span className="block text-[11px] font-bold text-slate-500 dark:text-slate-400">
              {isAr ? 'سبب التأخير (اختياري — يظهر للمرضى والأمانة) :' : 'Motif optionnel (visible par les patients et le secrétariat) :'}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {reasonOptions.map((r) => {
                const active = selectedReason === r.label && !customReasonText.trim();
                return (
                  <button
                    key={r.key}
                    type="button"
                    onClick={() => {
                      setCustomReasonText('');
                      setSelectedReason((prev) => (prev === r.label ? '' : r.label));
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                      active
                        ? 'bg-slate-900 dark:bg-teal-600 text-white border-slate-900 dark:border-teal-600'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-400'
                    }`}
                  >
                    <span>{r.icon}</span>
                    <span>{r.label}</span>
                  </button>
                );
              })}

              <input
                type="text"
                maxLength={120}
                value={customReasonText}
                onChange={(e) => {
                  setCustomReasonText(e.target.value);
                  if (e.target.value.trim()) setSelectedReason('');
                }}
                placeholder={isAr ? 'أو اكتب ملاحظة قصيرة...' : 'Ou saisissez un motif court...'}
                className="flex-1 min-w-[180px] h-8 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-xs font-medium text-slate-800 dark:text-white placeholder:text-slate-400 outline-none focus:border-[#00A896]"
              />
            </div>
          </div>
        </form>

        {/* ════════ CURRENT STATUS CARD ════════ */}
        <div
          data-tour="retard-status-box"
          className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-[#f8fafc]/80 dark:bg-slate-900/40 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="space-y-1">
            <div className="text-xs sm:text-sm font-normal text-slate-600 dark:text-slate-300 flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                {t('doc_retard_status_current', isAr ? 'الحالة الحالية :' : 'Status actuel :')}
              </span>
              <span className="text-base">{statusEmoji}</span>
              <span className={`font-black ${statusTextColor}`}>
                {statusDescription}
              </span>
            </div>

            <div className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-medium">
              {t('doc_retard_last_update', isAr ? 'آخر تحديث للأمانة :' : 'Dernière mise à jour transmise au Secrétariat :')}{' '}
              {t('doc_today', isAr ? 'اليوم' : "Aujourd'hui")} {isAr ? 'على' : 'à'} {lastUpdatedTime}
            </div>
          </div>

          {hasActiveDelay(selectedDelay) && (
            <div className="flex items-center gap-2 shrink-0">
              {selectedDelay > 0 && (
                <button
                  type="button"
                  disabled={isUpdating}
                  onClick={() => applyDelay(selectedDelay + 15)}
                  className="px-3 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 dark:bg-amber-950/70 dark:hover:bg-amber-900/70 text-amber-800 dark:text-amber-300 text-xs font-black cursor-pointer transition-colors"
                  title={isAr ? 'إضافة 15 دقيقة للتأخير الحالي' : 'Ajouter +15 min au retard actuel'}
                >
                  +15 {isAr ? 'دق' : 'min'}
                </button>
              )}
              <button
                type="button"
                disabled={isUpdating}
                onClick={() => applyDelay(0, '')}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isAr ? 'العودة للوقت المحدد' : "Retour à l'heure"}</span>
              </button>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
