import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';

const MONTHS_FR = [
  'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
  'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'
];
const MONTHS_AR = [
  'جانفي', 'فيفري', 'مارس', 'أفريل', 'ماي', 'جوان',
  'جويلية', 'أوت', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
];

const WEEKDAYS_FR = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const WEEKDAYS_AR = ['إثن', 'ثلا', 'أرب', 'خمي', 'جمع', 'سبت', 'أحد'];

// JS Date.getDay(): 0=dimanche, 1=lundi ... 6=samedi
const JS_DAY_TO_KEY = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

function toIsoLocal(year, month, day) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function isDateInLeave(doctorSchedule, iso) {
  const leaves = doctorSchedule?.leaves || doctorSchedule?.conges || [];
  if (!Array.isArray(leaves) || !leaves.length) return false;
  return leaves.some((lv) => {
    const start = String(lv.startDate || lv.start || '').slice(0, 10);
    const end = String(lv.endDate || lv.end || start).slice(0, 10);
    return start && end && iso >= start && iso <= end;
  });
}

export default function BookingMonthCalendarModal({
  isOpen,
  onClose,
  selectedDateIso,
  onSelectDate,
  doctorSchedule = null,
  doctorReplacements = [],
  isAr = false
}) {
  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);
  const todayIso = useMemo(
    () => toIsoLocal(today.getFullYear(), today.getMonth(), today.getDate()),
    [today]
  );

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const touchStartXRef = useRef(null);

  // Sync displayed month to the currently selected date when opened
  useEffect(() => {
    if (!isOpen) return;
    if (selectedDateIso && /^\d{4}-\d{2}-\d{2}/.test(selectedDateIso)) {
      const [y, m] = selectedDateIso.slice(0, 10).split('-').map(Number);
      if (y && m) {
        setViewYear(y);
        setViewMonth(m - 1);
        return;
      }
    }
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth());
  }, [isOpen, selectedDateIso, today]);

  // Lock background scroll & intercept Android hardware Back button (Capacitor) + Escape key
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);

    let capBackListener = null;
    import('@capacitor/app')
      .then(({ App }) => {
        if (App && typeof App.addListener === 'function') {
          return App.addListener('backButton', () => {
            onClose();
          });
        }
        return null;
      })
      .then((handle) => {
        capBackListener = handle;
      })
      .catch(() => {});

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      if (capBackListener && typeof capBackListener.remove === 'function') {
        capBackListener.remove();
      }
    };
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const isPrevDisabled =
    viewYear < today.getFullYear() ||
    (viewYear === today.getFullYear() && viewMonth <= today.getMonth());

  const handlePrevMonth = () => {
    if (isPrevDisabled) return;
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  // Horizontal swipe gesture for native month switching (RTL-aware)
  const handleTouchStart = (e) => {
    if (e.touches && e.touches.length === 1) {
      touchStartXRef.current = e.touches[0].clientX;
    }
  };

  const handleTouchEnd = (e) => {
    if (touchStartXRef.current === null || !e.changedTouches?.length) return;
    const deltaX = e.changedTouches[0].clientX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(deltaX) < 48) return;
    const swipedLeft = deltaX < 0;
    if (isAr) {
      if (swipedLeft) handlePrevMonth();
      else handleNextMonth();
    } else {
      if (swipedLeft) handleNextMonth();
      else handlePrevMonth();
    }
  };

  const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
  // Monday-first grid offset (0 = Mon ... 6 = Sun)
  const leadingBlanks = (firstDayOfMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const cells = [];
  for (let i = 0; i < leadingBlanks; i++) {
    cells.push(null);
  }
  for (let day = 1; day <= daysInMonth; day++) {
    const cellDate = new Date(viewYear, viewMonth, day);
    cellDate.setHours(0, 0, 0, 0);
    const iso = toIsoLocal(viewYear, viewMonth, day);
    const isPast = cellDate < today;
    const dayKey = JS_DAY_TO_KEY[cellDate.getDay()];
    const dayCfg = doctorSchedule?.days?.[dayKey];
    const isClosed = dayCfg ? !dayCfg.isOpen : dayKey === 'dimanche';
    const onLeave = isDateInLeave(doctorSchedule, iso);
    const replacement = (doctorReplacements || []).find(
      (r) => r.startDate <= iso && r.endDate >= iso
    ) || null;

    cells.push({
      day,
      iso,
      date: cellDate,
      isPast,
      isToday: iso === todayIso,
      isSelected: iso === selectedDateIso,
      isClosed,
      onLeave,
      replacement
    });
  }

  const handlePickCell = (cell) => {
    if (!cell || cell.isPast) return;
    const diffDays = Math.round((cell.date - today) / 86400000);
    onSelectDate(Math.max(0, diffDays), cell.iso);
    onClose();
  };

  const handleQuickJump = (offsetDays) => {
    const target = new Date(today);
    target.setDate(target.getDate() + offsetDays);
    const iso = toIsoLocal(target.getFullYear(), target.getMonth(), target.getDate());
    onSelectDate(offsetDays, iso);
    onClose();
  };

  const quickChips = [
    { offset: 0, label: isAr ? 'اليوم' : "Aujourd'hui" },
    { offset: 1, label: isAr ? 'غداً' : 'Demain' },
    { offset: 7, label: isAr ? 'الأسبوع القادم' : 'Semaine pro.' },
    { offset: 14, label: isAr ? 'بعد أسبوعين' : 'Dans 2 sem.' }
  ];

  const monthLabel = `${(isAr ? MONTHS_AR : MONTHS_FR)[viewMonth]} ${viewYear}`;
  const weekdays = isAr ? WEEKDAYS_AR : WEEKDAYS_FR;

  return createPortal(
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      onClick={onClose}
      className="fixed inset-0 z-[9992] bg-slate-950/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fadeIn"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="w-full sm:max-w-md max-h-[92dvh] overflow-y-auto overscroll-contain bg-white dark:bg-[#0c1a2e] rounded-t-3xl sm:rounded-3xl border-t sm:border border-slate-200 dark:border-slate-800 shadow-2xl p-5 sm:p-6 pb-[max(1.75rem,env(safe-area-inset-bottom))] space-y-4 text-slate-900 dark:text-slate-100"
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden flex justify-center -mt-1.5 mb-0.5" aria-hidden="true">
          <span className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-[#0086cd]/10 dark:bg-cyan-500/15 text-[#0086cd] dark:text-cyan-400 flex items-center justify-center">
              <Calendar className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black leading-tight">
                {isAr ? 'اختر تاريخ الموعد' : 'Choisir une date'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isAr ? 'اسحب لتغيير الشهر أو انقر على أي يوم' : 'Glissez pour changer de mois ou touchez un jour'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer active:scale-95"
            aria-label={isAr ? 'إغلاق' : 'Fermer'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quick Jump Chips (1-tap shortcuts) */}
        <div className="grid grid-cols-4 gap-1.5">
          {quickChips.map((chip) => (
            <button
              key={chip.offset}
              type="button"
              onClick={() => handleQuickJump(chip.offset)}
              className="py-2 px-1.5 rounded-xl bg-slate-50 dark:bg-[#071322] hover:bg-[#0086cd]/10 dark:hover:bg-cyan-500/15 border border-slate-200/80 dark:border-slate-800 hover:border-[#0086cd]/40 text-[11px] font-black text-slate-700 dark:text-slate-200 hover:text-[#0086cd] dark:hover:text-cyan-300 cursor-pointer active:scale-95 transition-all truncate"
            >
              {chip.label}
            </button>
          ))}
        </div>

        {/* Month Switcher */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handlePrevMonth}
            disabled={isPrevDisabled}
            className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:border-[#0086cd] disabled:opacity-30 disabled:pointer-events-none cursor-pointer active:scale-95 transition-all"
            aria-label={isAr ? 'الشهر السابق' : 'Mois précédent'}
          >
            {isAr ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>

          <span className="text-sm sm:text-base font-black tracking-tight text-slate-900 dark:text-white">
            {monthLabel}
          </span>

          <button
            type="button"
            onClick={handleNextMonth}
            className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:border-[#0086cd] cursor-pointer active:scale-95 transition-all"
            aria-label={isAr ? 'الشهر التالي' : 'Mois suivant'}
          >
            {isAr ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>
        </div>

        {/* Weekday Headers */}
        <div className="grid grid-cols-7 gap-1 text-center">
          {weekdays.map((wd) => (
            <div
              key={wd}
              className="text-[11px] font-black uppercase text-slate-400 dark:text-slate-500 py-1"
            >
              {wd}
            </div>
          ))}
        </div>

        {/* Month Grid (Thumb-friendly 44px tap targets) */}
        <div className="grid grid-cols-7 gap-1.5 select-none">
          {cells.map((cell, idx) => {
            if (!cell) {
              return <div key={`blank-${idx}`} className="h-11" />;
            }
            const isRestOrLeave = cell.isClosed || cell.onLeave;
            return (
              <button
                key={cell.iso}
                type="button"
                disabled={cell.isPast}
                onClick={() => handlePickCell(cell)}
                className={`relative h-11 rounded-xl text-xs sm:text-sm font-black flex flex-col items-center justify-center transition-all ${
                  cell.isPast
                    ? 'text-slate-300 dark:text-slate-700 cursor-not-allowed'
                    : cell.isSelected
                      ? 'bg-[#0086cd] text-white shadow-md shadow-cyan-500/30 ring-2 ring-cyan-300/60 cursor-pointer'
                      : isRestOrLeave
                        ? 'bg-rose-50/80 dark:bg-rose-950/40 text-rose-500 dark:text-rose-400 border border-rose-200/70 dark:border-rose-900/60 hover:bg-rose-100 dark:hover:bg-rose-950/70 cursor-pointer active:scale-95'
                        : 'bg-slate-50 dark:bg-[#071322] text-slate-800 dark:text-slate-100 border border-slate-200/70 dark:border-slate-800 hover:border-[#0086cd] hover:bg-cyan-50/60 dark:hover:bg-slate-800 cursor-pointer active:scale-95'
                } ${cell.isToday && !cell.isSelected ? 'ring-2 ring-[#0086cd]/60' : ''}`}
                title={
                  cell.isPast
                    ? ''
                    : cell.onLeave
                      ? (isAr ? 'في عطلة' : 'En congé')
                      : cell.isClosed
                        ? (isAr ? 'مغلق (يوم راحة)' : 'Fermé (repos)')
                        : cell.replacement
                          ? (isAr ? `معوّض: ${cell.replacement.replacementName}` : `Remplaçant : ${cell.replacement.replacementName}`)
                          : (isAr ? 'متاح للحجز' : 'Disponible')
                }
              >
                <span className="leading-none">{cell.day}</span>
                {!cell.isPast && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full mt-1 ${
                      cell.isSelected
                        ? 'bg-white'
                        : cell.replacement && !isRestOrLeave
                          ? 'bg-indigo-500'
                          : isRestOrLeave
                            ? 'bg-rose-400'
                            : 'bg-emerald-500'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Legend */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-center gap-4 text-[11px] text-slate-500 dark:text-slate-400 font-semibold">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            {isAr ? 'متاح' : 'Ouvert'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-rose-400" />
            {isAr ? 'مغلق / عطلة' : 'Fermé / Congé'}
          </span>
          {doctorReplacements?.length > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-indigo-500" />
              {isAr ? 'معوّض' : 'Remplaçant'}
            </span>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
