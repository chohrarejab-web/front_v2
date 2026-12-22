import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  X, CheckCircle, Plus, Banknote, CreditCard, FileText, AlertCircle,
  Lock, Receipt, Sparkles, Search, MessageSquare, Stethoscope, Loader2, Trash2
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

const MODES = [
  { id: 'Espèces', labelFr: 'Espèces', labelAr: 'نقداً', icon: Banknote },
  { id: 'Carte Bancaire', labelFr: 'Carte', labelAr: 'بطاقة', icon: CreditCard },
  { id: 'Chèque', labelFr: 'Chèque', labelAr: 'شيك', icon: FileText },
  { id: 'Impayé', labelFr: 'Impayé', labelAr: 'غير مدفوع', icon: AlertCircle }
];

const DEFAULT_NURSING_ACTS = (isAr) => [
  { label: isAr ? 'تغيير ضمادة (فاصمة)' : 'Pansement (Fasma)', price: 10 },
  { label: isAr ? 'حقنة / إبرة' : 'Injection / Seringue', price: 10 },
  { label: isAr ? 'قياس ضغط الدم' : 'Prise de tension', price: 5 },
  { label: isAr ? 'قياس السكري' : 'Glycémie capillaire', price: 5 },
  { label: isAr ? 'سيروم / تقطير' : 'Perfusion', price: 20 },
  { label: isAr ? 'نزع الغرز' : 'Ablation de fils', price: 15 }
];

function normalizeActKey(label = '') {
  return String(label || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function formatActLabel(label = '') {
  const cleaned = String(label || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1).toLowerCase();
}

function getSecActsStorageKey(doctorId) {
  return `maw3idi_secretary_nursing_acts_${doctorId || 'default'}`;
}

function loadSavedSecActs(doctorId) {
  try {
    const raw = localStorage.getItem(getSecActsStorageKey(doctorId));
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((a) => a && typeof a.label === 'string' && a.label.trim())
      .map((a) => ({ label: a.label.trim(), price: Math.max(0, Number(a.price) || 0), isCustom: true }));
  } catch {
    return [];
  }
}

function saveSecActs(doctorId, list) {
  try {
    localStorage.setItem(getSecActsStorageKey(doctorId), JSON.stringify(list.slice(0, 30)));
  } catch {}
}

function getSecHiddenActsKey(doctorId) {
  return `maw3idi_secretary_hidden_acts_${doctorId || 'default'}`;
}

function loadSecHiddenActs(doctorId) {
  try {
    const raw = localStorage.getItem(getSecHiddenActsKey(doctorId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map((s) => String(s || '').toLowerCase()) : [];
  } catch {
    return [];
  }
}

function saveSecHiddenActs(doctorId, list) {
  try {
    localStorage.setItem(getSecHiddenActsKey(doctorId), JSON.stringify(list));
  } catch {}
}

export default function SecretaryCheckoutDetailModal({
  item,
  initialMode = 'Espèces',
  onClose,
  onConfirm
}) {
  const { lang } = useLanguage();
  const isAr = lang === 'ar';
  const currency = isAr ? 'د.ت' : 'TND';
  const isOpen = Boolean(item);
  const doctorId = item?.doctorId || '';

  const [paymentMode, setPaymentMode] = useState(initialMode || 'Espèces');
  const [paySplitMode, setPaySplitMode] = useState('full'); // 'full' | 'half' | 'custom'
  const [customPaidInput, setCustomPaidInput] = useState('');
  const [paymentDueDate, setPaymentDueDate] = useState('');
  const [secretaryActs, setSecretaryActs] = useState([]);
  const [actSearch, setActSearch] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const [savedCustomActs, setSavedCustomActs] = useState(() => loadSavedSecActs(doctorId));
  const [hiddenDefaultActs, setHiddenDefaultActs] = useState(() => loadSecHiddenActs(doctorId));
  const [editMode, setEditMode] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const customPriceRef = useRef(null);
  const longPressTimerRef = useRef(null);
  const longPressTriggeredRef = useRef(false);

  // Reset state whenever a new item is opened
  useEffect(() => {
    if (isOpen) {
      setPaymentMode(initialMode || 'Espèces');
      setPaySplitMode('full');
      setCustomPaidInput('');
      setPaymentDueDate('');
      setSecretaryActs([]);
      setActSearch('');
      setShowAddForm(false);
      setCustomName('');
      setCustomPrice('');
      setEditMode(false);
      setSubmitting(false);
      setSavedCustomActs(loadSavedSecActs(doctorId));
      setHiddenDefaultActs(loadSecHiddenActs(doctorId));
    }
  }, [isOpen, item?.id, initialMode, doctorId]);

  // Lock background scroll & interaction completely while modal is open
  useEffect(() => {
    if (!isOpen) return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyTouch = document.body.style.touchAction;
    const rootEl = document.getElementById('root');

    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    document.body.style.touchAction = 'none';
    if (rootEl) rootEl.setAttribute('inert', '');

    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.touchAction = prevBodyTouch;
      if (rootEl) rootEl.removeAttribute('inert');
    };
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    };
  }, []);

  const nursingPresets = useMemo(() => {
    const defaults = DEFAULT_NURSING_ACTS(isAr);
    const hiddenSet = new Set(hiddenDefaultActs.map((s) => normalizeActKey(s)));
    const visibleDefaults = defaults.filter((d) => !hiddenSet.has(normalizeActKey(d.label)));
    const defaultKeySet = new Set(visibleDefaults.map((d) => normalizeActKey(d.label)));
    const uniqueCustom = savedCustomActs
      .filter((a) => !defaultKeySet.has(normalizeActKey(a.label)) && !hiddenSet.has(normalizeActKey(a.label)))
      .map((a) => ({ ...a, label: formatActLabel(a.label) }));
    return [...uniqueCustom, ...visibleDefaults];
  }, [isAr, savedCustomActs, hiddenDefaultActs]);

  const trimmedSearch = actSearch.trim();
  const filteredPresets = useMemo(() => {
    if (!trimmedSearch) return nursingPresets;
    const q = normalizeActKey(trimmedSearch);
    return nursingPresets.filter((p) => normalizeActKey(p.label).includes(q));
  }, [nursingPresets, trimmedSearch]);

  const hasExactMatch = useMemo(() => {
    if (!trimmedSearch) return true;
    const q = normalizeActKey(trimmedSearch);
    return nursingPresets.some((p) => normalizeActKey(p.label) === q);
  }, [nursingPresets, trimmedSearch]);

  const formRef = useRef(null);

  // Keyboard shortcuts: Escape closes sub-state or modal; Enter triggers confirmation
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (showAddForm) {
          setShowAddForm(false);
          return;
        }
        if (editMode) {
          setEditMode(false);
          return;
        }
        if (!submitting && typeof onClose === 'function') {
          onClose();
        }
        return;
      }
      if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.defaultPrevented || submitting || showAddForm) return;
        const tag = (document.activeElement?.tagName || '').toLowerCase();
        if (tag === 'textarea' || tag === 'button' || tag === 'a') return;
        e.preventDefault();
        if (formRef.current && typeof formRef.current.requestSubmit === 'function') {
          formRef.current.requestSubmit();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, showAddForm, editMode, submitting, onClose]);

  if (!isOpen) return null;

  const doctorExtraActs = Array.isArray(item.extraActs) ? item.extraActs : [];
  const doctorTotal = Number(item.total ?? 0);
  const doctorExtraSum = doctorExtraActs.reduce((s, a) => s + (Number(a?.price) || 0), 0);
  const doctorBaseFee = item.baseFee !== undefined && item.baseFee !== null
    ? Number(item.baseFee)
    : Math.max(0, doctorTotal - doctorExtraSum);

  const secExtraSum = secretaryActs.reduce((s, a) => s + (Math.max(0, Number(a.price) || 0)), 0);
  const grandTotal = Math.round((doctorTotal + secExtraSum) * 100) / 100;
  const totalLinesCount = 1 + doctorExtraActs.length + secretaryActs.length;

  const upsertSavedSecAct = (label, price) => {
    const clean = label.trim();
    if (!clean) return;
    setSavedCustomActs((prev) => {
      const idx = prev.findIndex((a) => a.label.toLowerCase() === clean.toLowerCase());
      const entry = { label: clean, price: Math.max(0, Number(price) || 0), isCustom: true };
      const next = idx >= 0
        ? [entry, ...prev.filter((_, i) => i !== idx)]
        : [entry, ...prev];
      saveSecActs(doctorId, next);
      return next;
    });
  };

  const handleToggleSecAct = (preset) => {
    const price = Math.max(0, Number(preset.price) || 0);
    const existsIdx = secretaryActs.findIndex((a) => a.label.toLowerCase() === preset.label.toLowerCase());
    if (existsIdx >= 0) {
      setSecretaryActs((prev) => prev.filter((_, i) => i !== existsIdx));
    } else {
      setSecretaryActs((prev) => [...prev, { id: `sec-${Date.now()}-${Math.random()}`, label: preset.label, price }]);
    }
    if (actSearch) setActSearch('');
    if (showAddForm) setShowAddForm(false);
  };

  const handleOpenAddForm = (prefill = '') => {
    setCustomName(String(prefill || trimmedSearch || '').trim());
    setCustomPrice('');
    setShowAddForm(true);
    setTimeout(() => {
      if (customPriceRef.current && String(prefill || trimmedSearch || '').trim()) {
        customPriceRef.current.focus();
      }
    }, 40);
  };

  const handleAddCustomSecAct = () => {
    const label = formatActLabel(customName);
    const labelKey = normalizeActKey(label);
    const price = Math.max(0, Number(customPrice) || 0);
    if (!label) return;

    const existingPreset = nursingPresets.find((p) => normalizeActKey(p.label) === labelKey);
    if (existingPreset) {
      handleToggleSecAct(existingPreset);
      setCustomName('');
      setCustomPrice('');
      setActSearch('');
      setShowAddForm(false);
      return;
    }

    setSecretaryActs((prev) => {
      const idx = prev.findIndex((a) => normalizeActKey(a.label) === labelKey);
      if (idx >= 0) return prev.map((a, i) => (i === idx ? { ...a, label, price } : a));
      return [...prev, { id: `sec-${Date.now()}-${Math.random()}`, label, price }];
    });
    upsertSavedSecAct(label, price);
    setCustomName('');
    setCustomPrice('');
    setActSearch('');
    setShowAddForm(false);
  };

  const handleDeleteSavedSecAct = (e, preset) => {
    e.stopPropagation();
    const label = typeof preset === 'string' ? preset : preset?.label;
    const lower = String(label || '').toLowerCase();
    setSecretaryActs((prev) => prev.filter((a) => a.label.toLowerCase() !== lower));
    if (typeof preset === 'object' && preset?.isCustom) {
      setSavedCustomActs((prev) => {
        const next = prev.filter((a) => a.label.toLowerCase() !== lower);
        saveSecActs(doctorId, next);
        return next;
      });
    } else {
      setHiddenDefaultActs((prev) => {
        if (prev.includes(lower)) return prev;
        const next = [...prev, lower];
        saveSecHiddenActs(doctorId, next);
        return next;
      });
    }
  };

  const handlePointerDown = () => {
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    longPressTriggeredRef.current = false;
    longPressTimerRef.current = setTimeout(() => {
      longPressTriggeredRef.current = true;
      setEditMode(true);
      try { if (navigator.vibrate) navigator.vibrate(25); } catch {}
    }, 520);
  };

  const handlePointerEnd = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const effectiveAmountPaid = useMemo(() => {
    if (paymentMode === 'Impayé') return 0;
    if (paySplitMode === 'full') return grandTotal;
    if (paySplitMode === 'half') return Math.round((grandTotal / 2) * 100) / 100;
    const n = Number(customPaidInput);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(grandTotal, Math.round(n * 100) / 100));
  }, [paymentMode, paySplitMode, customPaidInput, grandTotal]);

  const effectiveRemaining = Math.max(0, Math.round((grandTotal - effectiveAmountPaid) * 100) / 100);
  const isPartialCheckout = paymentMode !== 'Impayé' && effectiveAmountPaid > 0 && effectiveRemaining > 0;

  const handleConfirmClick = async (e) => {
    if (e) e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      await onConfirm(
        item,
        paymentMode,
        secretaryActs.map((a) => ({ label: a.label, price: Math.max(0, Number(a.price) || 0) })),
        {
          amountPaid: effectiveAmountPaid,
          paymentDueDate: effectiveRemaining > 0 && paymentDueDate ? paymentDueDate : null
        }
      );
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[99999] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4 overflow-hidden overscroll-contain"
      dir={isAr ? 'rtl' : 'ltr'}
      role="dialog"
      aria-modal="true"
      onWheel={(e) => e.stopPropagation()}
      onTouchMove={(e) => e.stopPropagation()}
    >
      <form
        ref={formRef}
        onSubmit={handleConfirmClick}
        className="w-full max-w-4xl rounded-3xl bg-white dark:bg-[#0B172A] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-auto"
      >
        {/* Slim Teal Header (matches Doctor CompleteSessionModal) */}
        <div className="px-6 py-4 bg-gradient-to-r from-[#005f73] to-[#00A896] text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
              <CheckCircle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-black tracking-tight truncate">
                {isAr ? 'تفاصيل الفاتورة وتأكيد الاستخلاص' : 'Détails & Confirmation d’Encaissement'}
              </h3>
              <div className="flex items-center gap-2 text-xs text-white/85 font-semibold mt-0.5">
                <span className="truncate">{item.patientName}</span>
                <span className="px-2 py-0.5 rounded-full bg-white/15 text-[10.5px] font-bold shrink-0">
                  {isAr ? 'السكرتارية' : 'Secrétariat'}
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 2-Column Desktop Body */}
        <div className="grid grid-cols-1 md:grid-cols-12 max-h-[80vh] overflow-y-auto md:overflow-visible">
          {/* LEFT COLUMN: 1. Locked Doctor Billing + 2. Optional Secretary Nursing Acts */}
          <div className="md:col-span-7 p-6 space-y-5 md:max-h-[76vh] md:overflow-y-auto maw3idi-visible-scroll">
            {/* Section 1: Doctor's Consultation & Acts (Strictly Read-Only / Locked) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Stethoscope className="w-3.5 h-3.5 text-[#00A896]" />
                  {isAr ? '1. أتعاب الطبيب (للعرض فقط)' : '1. Honoraires du Médecin (Lecture seule)'}
                </label>
                <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-black text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <Lock className="w-3 h-3" />
                  {isAr ? 'مغلق' : 'Verrouillé'}
                </span>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200">
                  <span>{item.isFreeControl ? (isAr ? 'مراقبة مجانية' : 'Contrôle gratuit') : (isAr ? 'الفحص الأساسي' : 'Consultation de base')}</span>
                  <span className="font-black text-slate-900 dark:text-white tabular-nums">{doctorBaseFee} {currency}</span>
                </div>
                {doctorExtraActs.length > 0 && (
                  <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap gap-1.5">
                    {doctorExtraActs.map((act, idx) => (
                      <span
                        key={`${act.label}-${idx}`}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200"
                      >
                        <Lock className="w-2.5 h-2.5 text-slate-400 shrink-0" />
                        <span>{act.label}</span>
                        <span className="font-black text-[#00A896] tabular-nums">{Number(act.price) || 0} {currency}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {item.noteForSecretary && (
                <div className="px-3.5 py-2.5 rounded-xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 text-amber-900 dark:text-amber-200 text-xs font-bold flex items-start gap-2">
                  <MessageSquare className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <span className="leading-snug">{item.noteForSecretary}</span>
                </div>
              )}
            </div>

            {/* Section 2: Optional Nursing / Secretary Acts (Fasma, Injection, etc.) */}
            <div className="space-y-3 pt-1 border-t border-slate-100 dark:border-slate-800/80">
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <label className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5 shrink-0">
                  <Sparkles className="w-3.5 h-3.5 text-[#00A896]" />
                  {isAr ? '2. عناية إضافية (فاصمة، حقنة...)' : '2. Soin / Acte Secrétariat'}
                </label>

                <div className="flex items-center gap-1.5 flex-1 sm:flex-initial justify-end">
                  {editMode && (
                    <button
                      type="button"
                      onClick={() => setEditMode(false)}
                      className="px-2.5 py-1 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[10.5px] font-black cursor-pointer shrink-0"
                    >
                      {isAr ? 'تم' : 'Terminé'}
                    </button>
                  )}

                  {/* Compact Inline Search Bar next to Title */}
                  <div className="relative w-full sm:w-48">
                    <Search className="w-3 h-3 text-slate-400 absolute left-2.5 rtl:left-auto rtl:right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={actSearch}
                      onChange={(e) => {
                        setActSearch(e.target.value);
                        if (showAddForm) setShowAddForm(false);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          if (filteredPresets.length === 1) {
                            handleToggleSecAct(filteredPresets[0]);
                          } else if (trimmedSearch && !hasExactMatch) {
                            handleOpenAddForm(trimmedSearch);
                          }
                        }
                      }}
                      placeholder={isAr ? 'بحث (فاصمة، حقنة...)' : 'Rechercher un soin...'}
                      className="w-full pl-7 pr-6 rtl:pl-6 rtl:pr-7 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00A896]"
                    />
                    {actSearch && (
                      <button
                        type="button"
                        onClick={() => { setActSearch(''); setShowAddForm(false); }}
                        className="absolute right-1.5 rtl:right-auto rtl:left-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded-md text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Filtered Grid (max 10 visible, visible scrollbar if > 10) */}
              {filteredPresets.length > 0 ? (
                <div className={`grid grid-cols-2 auto-rows-max content-start gap-2 pt-1.5 min-h-[148px] ${filteredPresets.length > 6 ? 'max-h-[148px] overflow-y-auto maw3idi-visible-scroll pe-1.5' : ''}`}>
                  {filteredPresets.map((preset) => {
                    const selected = secretaryActs.some((a) => a.label.toLowerCase() === preset.label.toLowerCase());
                    const isDeletable = editMode;
                    return (
                      <div
                        key={preset.label}
                        role="button"
                        tabIndex={0}
                        onPointerDown={() => handlePointerDown()}
                        onPointerUp={handlePointerEnd}
                        onPointerLeave={handlePointerEnd}
                        onPointerCancel={handlePointerEnd}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          setEditMode(true);
                        }}
                        onClick={() => {
                          if (longPressTriggeredRef.current) {
                            longPressTriggeredRef.current = false;
                            return;
                          }
                          if (editMode) return;
                          handleToggleSecAct(preset);
                        }}
                        className={`relative px-3 py-2.5 rounded-xl text-xs font-extrabold border transition-all cursor-pointer flex items-center justify-between gap-2 text-start select-none ${
                          isDeletable ? 'maw3idi-jiggle ring-2 ring-rose-400/50' : ''
                        } ${
                          selected
                            ? 'bg-[#00A896] text-white border-[#00A896] shadow-xs'
                            : preset.isCustom
                              ? 'bg-teal-50/70 dark:bg-teal-950/35 text-slate-800 dark:text-teal-100 border-teal-300/80 dark:border-teal-700/80 hover:border-[#00A896]'
                              : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#00A896]'
                        }`}
                      >
                        {isDeletable && (
                          <button
                            type="button"
                            onClick={(e) => handleDeleteSavedSecAct(e, preset)}
                            className="absolute -top-1.5 -right-1.5 rtl:-right-auto rtl:-left-1.5 w-5 h-5 rounded-full bg-rose-500 hover:bg-rose-600 text-white shadow-md flex items-center justify-center cursor-pointer z-10 border-2 border-white dark:border-[#0B172A]"
                          >
                            <X className="w-3 h-3 stroke-[3]" />
                          </button>
                        )}
                        <span className="truncate flex items-center gap-1 min-w-0">
                          <span className="shrink-0">{selected ? '✓' : '+'}</span>
                          <span className="truncate">{preset.label}</span>
                        </span>
                        <span className={`text-[10.5px] font-black shrink-0 ${selected ? 'text-white/90' : 'text-slate-400'}`}>
                          {preset.price} {currency}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                !showAddForm && (
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-dashed border-slate-300 dark:border-slate-700 flex flex-col items-center justify-center gap-2 text-center">
                    <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                      {isAr ? `« ${trimmedSearch} » غير مسجل بعد` : `« ${trimmedSearch} » n'est pas encore dans la liste`}
                    </p>
                    <button
                      type="button"
                      onClick={() => handleOpenAddForm(trimmedSearch)}
                      className="px-4 py-2 rounded-xl bg-[#00A896] hover:bg-[#008F80] text-white text-xs font-black flex items-center gap-1.5 shadow-xs cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isAr ? `إضافة « ${trimmedSearch} »` : `Ajouter « ${trimmedSearch} »`}</span>
                    </button>
                  </div>
                )
              )}

              {filteredPresets.length > 0 && trimmedSearch && !hasExactMatch && !showAddForm && (
                <button
                  type="button"
                  onClick={() => handleOpenAddForm(trimmedSearch)}
                  className="w-full py-2 px-3 rounded-xl bg-teal-50/80 dark:bg-teal-950/40 hover:bg-teal-100/80 border border-dashed border-teal-400/70 text-[#008F80] dark:text-teal-300 text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isAr ? `إضافة « ${trimmedSearch} » كعمل جديد` : `Ajouter « ${trimmedSearch} » comme nouveau soin`}</span>
                </button>
              )}

              {showAddForm && (
                <div className="p-3 rounded-2xl bg-teal-50/70 dark:bg-teal-950/35 border border-teal-300/80 dark:border-teal-800 space-y-2.5 animate-in fade-in duration-150">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black text-teal-800 dark:text-teal-200 flex items-center gap-1.5">
                      <Plus className="w-3.5 h-3.5" />
                      {isAr ? 'إضافة عناية جديدة' : 'Nouveau soin / acte'}
                    </span>
                    <button type="button" onClick={() => setShowAddForm(false)} className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={customName}
                      onChange={(e) => setCustomName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && customName.trim()) {
                          e.preventDefault();
                          handleAddCustomSecAct();
                        }
                      }}
                      placeholder={isAr ? 'اسم العناية (فاصمة، حقنة...)' : 'Nom du soin (Fasma, Injection...)'}
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#00A896]"
                    />
                    <div className="relative w-24 shrink-0">
                      <input
                        ref={customPriceRef}
                        type="number"
                        min="0"
                        max="10000"
                        value={customPrice}
                        onChange={(e) => {
                          if (e.target.value === '') { setCustomPrice(''); return; }
                          const n = Number(e.target.value);
                          setCustomPrice(Number.isFinite(n) ? Math.min(10000, Math.max(0, n)) : 0);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && customName.trim()) {
                            e.preventDefault();
                            handleAddCustomSecAct();
                          }
                        }}
                        placeholder="0"
                        className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-black text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#00A896]"
                      />
                      <span className={`absolute top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400 ${isAr ? 'left-2' : 'right-2'}`}>
                        {currency}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddCustomSecAct}
                      disabled={!customName.trim()}
                      className="px-3.5 py-2 rounded-xl bg-[#00A896] hover:bg-[#008F80] text-white text-xs font-black flex items-center gap-1 disabled:opacity-40 cursor-pointer shrink-0"
                    >
                      <CheckCircle className="w-3.5 h-3.5" />
                      <span>{isAr ? 'حفظ' : 'Valider'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN: Scrollable Récapitulatif + Mode + Pinned TOTAL + Confirmer Button */}
          <div className={`md:col-span-5 p-5 sm:p-6 bg-slate-50/90 dark:bg-slate-900/75 border-t md:border-t-0 ${isAr ? 'md:border-r' : 'md:border-l'} border-slate-200/80 dark:border-slate-800 flex flex-col gap-3.5 md:max-h-[76vh] min-h-0`}>
            {/* Top Flex Card: Récapitulatif */}
            <div className="flex-1 min-h-0 flex flex-col p-4 rounded-2xl bg-white dark:bg-[#0B172A] border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
              <div className="shrink-0 pb-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="text-[10.5px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Receipt className="w-3.5 h-3.5 text-[#00A896]" />
                  {isAr ? 'ملخص الفاتورة' : 'Récapitulatif'}
                </div>
                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                  {totalLinesCount} {isAr ? 'عناصر' : (totalLinesCount > 1 ? 'actes' : 'acte')}
                </span>
              </div>

              {/* Scrollable List: max 6 items visible, visible scrollbar if > 6, hover-to-delete for secretary acts */}
              <div className={`min-h-[206px] max-h-[206px] pt-2.5 space-y-1.5 text-sm ${totalLinesCount > 6 ? 'overflow-y-auto maw3idi-visible-scroll pe-1.5' : 'overflow-y-hidden'}`}>
                {/* Locked Doctor Base Consultation */}
                <div className="flex items-center justify-between gap-2 px-2 py-1 text-slate-700 dark:text-slate-200 font-semibold">
                  <span className="truncate flex items-center gap-1.5">
                    <Lock className="w-3 h-3 text-slate-400 shrink-0" />
                    <span className="truncate">{item.isFreeControl ? (isAr ? 'مراقبة مجانية' : 'Contrôle gratuit') : (isAr ? 'الفحص الأساسي' : 'Consultation')}</span>
                  </span>
                  <span className="font-black text-slate-900 dark:text-white shrink-0 tabular-nums">{doctorBaseFee} {currency}</span>
                </div>

                {/* Locked Doctor Extra Acts */}
                {doctorExtraActs.map((act, idx) => (
                  <div key={`doc-${act.label}-${idx}`} className="flex items-center justify-between gap-2 px-2 py-1 text-slate-700 dark:text-slate-200 font-semibold">
                    <span className="truncate flex items-center gap-1.5">
                      <Lock className="w-3 h-3 text-slate-400 shrink-0" />
                      <span className="truncate">+ {act.label}</span>
                    </span>
                    <span className="font-black text-slate-900 dark:text-white shrink-0 tabular-nums">{Number(act.price) || 0} {currency}</span>
                  </div>
                ))}

                {/* Secretary-Added Nursing Acts (Hover to reveal Supprimer) */}
                {secretaryActs.map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => setSecretaryActs((prev) => prev.filter((a) => a.id !== act.id))}
                    className="group w-full flex items-center justify-between gap-2 px-2 py-1 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/45 transition-colors text-teal-700 dark:text-teal-300 font-bold cursor-pointer text-start"
                    title={isAr ? 'انقر لحذف هذه العناية' : 'Cliquer pour supprimer ce soin'}
                  >
                    <span className="truncate group-hover:text-rose-600 dark:group-hover:text-rose-300 transition-colors">+ {act.label}</span>
                    <span className="shrink-0">
                      <span className="font-black tabular-nums group-hover:hidden">
                        {Number(act.price) || 0} {currency}
                      </span>
                      <span className="hidden group-hover:inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-500 text-white text-[11px] font-black shadow-2xs">
                        <Trash2 className="w-3 h-3" />
                        <span>{isAr ? 'حذف' : 'Supprimer'}</span>
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Bottom Pinned Block: Mode + TOTAL + Confirmer */}
            <div className="shrink-0 space-y-3">
              <div>
                <label className="block text-[10.5px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                  {isAr ? 'طريقة الدفع' : 'Mode de règlement'}
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {MODES.map((m) => {
                    const Icon = m.icon;
                    const active = paymentMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setPaymentMode(m.id)}
                        className={`px-2.5 py-2 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                          active
                            ? (m.id === 'Impayé'
                              ? 'bg-amber-500 text-white border-amber-500 shadow-xs'
                              : 'bg-[#00A896] text-white border-[#00A896] shadow-xs')
                            : 'bg-white dark:bg-[#0B172A] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-teal-400'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{isAr ? m.labelAr : m.labelFr}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Montant encaissé (Tout / Moitié / Autre montant) */}
              {paymentMode !== 'Impayé' && grandTotal > 0 && (
                <div className="p-3 rounded-2xl bg-white dark:bg-[#0B172A] border border-slate-200/90 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {isAr ? 'المبلغ المستخلص الآن' : 'Montant encaissé'}
                    </span>
                    <div className="flex items-center gap-1">
                      {[
                        { id: 'full', label: isAr ? 'الكل' : '100%' },
                        { id: 'half', label: isAr ? 'النصف' : '50%' },
                        { id: 'custom', label: isAr ? 'مبلغ آخر' : 'Autre' }
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setPaySplitMode(opt.id);
                            if (opt.id === 'custom' && !customPaidInput) {
                              setCustomPaidInput(String(Math.round((grandTotal / 2) * 100) / 100));
                            }
                          }}
                          className={`px-2 py-0.5 rounded-lg text-[10.5px] font-black transition-all cursor-pointer ${
                            paySplitMode === opt.id
                              ? (opt.id === 'full'
                                ? 'bg-[#00A896] text-white'
                                : 'bg-amber-500 text-white')
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {paySplitMode === 'custom' && (
                    <div className="relative">
                      <input
                        type="number"
                        min="0"
                        max={grandTotal}
                        step="0.5"
                        value={customPaidInput}
                        onChange={(e) => setCustomPaidInput(e.target.value)}
                        placeholder={String(Math.round((grandTotal / 2) * 100) / 100)}
                        className="w-full px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-black text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500 tabular-nums"
                      />
                      <span className={`absolute top-1/2 -translate-y-1/2 text-xs font-extrabold text-slate-400 ${isAr ? 'left-3' : 'right-3'}`}>
                        {currency}
                      </span>
                    </div>
                  )}

                  {effectiveRemaining > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <div className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 text-[11px] font-bold">
                        <span className="text-amber-800 dark:text-amber-200">
                          {isAr ? `الباقي لاحقاً :` : `Reste à payer :`}
                        </span>
                        <span className="font-black text-amber-700 dark:text-amber-300 tabular-nums">
                          {effectiveRemaining} {currency}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[10.5px]">
                        <span className="font-bold text-slate-400 shrink-0">
                          {isAr ? 'تاريخ السداد (اختياري):' : 'Échéance (optionnel) :'}
                        </span>
                        <input
                          type="date"
                          value={paymentDueDate}
                          onChange={(e) => setPaymentDueDate(e.target.value)}
                          className="px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Fixed TOTAL */}
              <div className="px-4 py-3 rounded-2xl bg-white dark:bg-[#0B172A] border border-slate-200/90 dark:border-slate-800 shadow-2xs flex items-baseline justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {isPartialCheckout ? (isAr ? 'مستخلص الآن / الإجمالي' : 'Reçu / Total') : (isAr ? 'الإجمالي' : 'Total')}
                </span>
                <span className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                  {isPartialCheckout ? (
                    <>
                      <span className="text-amber-600 dark:text-amber-400">{effectiveAmountPaid}</span>
                      <span className="text-sm font-extrabold text-slate-400"> / {grandTotal} {currency}</span>
                    </>
                  ) : (
                    <>
                      {grandTotal} <span className="text-sm font-extrabold text-slate-400">{currency}</span>
                    </>
                  )}
                </span>
              </div>

              {/* Confirmer Button */}
              <div className="space-y-1.5">
                <button
                  type="submit"
                  disabled={submitting}
                  className={`w-full py-3 px-4 rounded-2xl text-white text-sm font-black flex items-center justify-center gap-2 shadow-sm cursor-pointer active:scale-[0.99] transition-all disabled:opacity-60 ${
                    paymentMode === 'Impayé' || isPartialCheckout
                      ? 'bg-amber-500 hover:bg-amber-600'
                      : 'bg-[#059669] hover:bg-[#047857]'
                  }`}
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                  <span>
                    {submitting
                      ? (isAr ? 'جاري التأكيد...' : 'Confirmation...')
                      : paymentMode === 'Impayé'
                        ? (isAr ? `تأكيد كغير مدفوع (${grandTotal} ${currency})` : `Confirmer impayé (${grandTotal} ${currency})`)
                        : isPartialCheckout
                          ? (isAr ? `تأكيد تسبيق (${effectiveAmountPaid} ${currency} • الباقي ${effectiveRemaining})` : `Encaisser acompte (${effectiveAmountPaid} ${currency} • Reste ${effectiveRemaining})`)
                          : (isAr ? `تأكيد (${grandTotal} ${currency})` : `Confirmer (${grandTotal} ${currency})`)}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  disabled={submitting}
                  className="w-full py-1.5 rounded-xl text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  {isAr ? 'إلغاء' : 'Annuler'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </form>
    </div>,
    document.body
  );
}
