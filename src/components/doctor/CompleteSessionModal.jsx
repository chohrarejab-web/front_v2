import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  X, CheckCircle, Plus, Trash2, ShieldCheck, Banknote, CreditCard,
  FileText, AlertCircle, Sparkles, Gift, Stethoscope, Receipt, Send, Search
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

// Specialty-aware quick-add medical acts (TND)
function getPresetActsForSpecialty(specialty = '', isAr = false) {
  const s = String(specialty || '').toLowerCase();

  if (s.includes('dent') || s.includes('stomato') || s.includes('orthodont')) {
    return [
      { label: isAr ? 'أشعة بانورامية' : 'Radio panoramique', price: 40 },
      { label: isAr ? 'تنظيف الأسنان' : 'Détartrage', price: 60 },
      { label: isAr ? 'علاج تسوس' : 'Soin carie', price: 80 },
      { label: isAr ? 'قلع سن' : 'Extraction', price: 70 },
      { label: isAr ? 'سكانير أسنان' : 'Scanner dentaire', price: 150 },
      { label: isAr ? 'تبييض الأسنان' : 'Blanchiment', price: 200 }
    ];
  }
  if (s.includes('cardio')) {
    return [
      { label: 'ECG', price: 30 },
      { label: isAr ? 'إيكو القلب' : 'Écho cardiaque', price: 90 },
      { label: isAr ? 'هولتر 24 ساعة' : 'Holter ECG / MAPA', price: 120 },
      { label: isAr ? 'اختبار جهد' : "Épreuve d'effort", price: 140 },
      { label: isAr ? 'سكانير صدري' : 'Scanner', price: 250 },
      { label: isAr ? 'شهادة طبية' : 'Certificat', price: 20 }
    ];
  }
  if (s.includes('radio') || s.includes('imagerie')) {
    return [
      { label: isAr ? 'إيكوغرافي' : 'Échographie', price: 80 },
      { label: isAr ? 'أشعة سينية' : 'Radiographie', price: 50 },
      { label: isAr ? 'سكانير' : 'Scanner', price: 250 },
      { label: 'IRM', price: 400 },
      { label: isAr ? 'دوبلر' : 'Écho-Doppler', price: 110 },
      { label: isAr ? 'ماموغرافي' : 'Mammographie', price: 120 }
    ];
  }
  if (s.includes('gyn') || s.includes('obst')) {
    return [
      { label: isAr ? 'إيكوغرافي حمل' : 'Écho obstétricale', price: 80 },
      { label: isAr ? 'إيكو الحوض' : 'Écho pelvienne', price: 70 },
      { label: isAr ? 'مسحة عنق الرحم' : 'Frottis', price: 50 },
      { label: isAr ? 'متابعة حمل' : 'Monitoring fœtal', price: 40 }
    ];
  }
  if (s.includes('ophtal')) {
    return [
      { label: isAr ? 'فحص قاع العين' : "Fond d'œil", price: 30 },
      { label: 'OCT', price: 120 },
      { label: isAr ? 'قياس ضغط العين' : 'Tonométrie', price: 25 },
      { label: isAr ? 'حقل بصري' : 'Champ visuel', price: 70 }
    ];
  }

  return [
    { label: isAr ? 'إيكوغرافي' : 'Échographie', price: 80 },
    { label: isAr ? 'سكانير' : 'Scanner', price: 250 },
    { label: 'ECG', price: 30 },
    { label: isAr ? 'أشعة' : 'Radiographie', price: 50 },
    { label: isAr ? 'تضميد / حقنة' : 'Soin / Pansement', price: 25 },
    { label: isAr ? 'شهادة طبية' : 'Certificat médical', price: 20 }
  ];
}

// Normalize act key (case-insensitive, accent-insensitive, collapsed spaces) to prevent duplicates/overrides
function normalizeActKey(label = '') {
  return String(label || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

// Consistent casing for all saved acts (first letter capitalized, clean spacing)
function formatActLabel(label = '') {
  const cleaned = String(label || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1).toLowerCase();
}

function getDoctorHiddenActsStorageKey(doctorId) {
  return `maw3idi_doctor_hidden_acts_${doctorId || 'default'}`;
}

function loadDoctorHiddenActs(doctorId) {
  try {
    const raw = localStorage.getItem(getDoctorHiddenActsStorageKey(doctorId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map((s) => String(s || '').toLowerCase()) : [];
  } catch {
    return [];
  }
}

function saveDoctorHiddenActs(doctorId, list) {
  try {
    localStorage.setItem(getDoctorHiddenActsStorageKey(doctorId), JSON.stringify(list));
  } catch {}
}

const MAX_SINGLE_FEE = 10000;
const MAX_TOTAL_FEE = 100000;

function clampFee(val, max = MAX_SINGLE_FEE) {
  if (val === '' || val === null || val === undefined) return '';
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(max, Math.round(n * 100) / 100);
}

const PAYMENT_MODES = [
  { id: 'Espèces', labelFr: 'Espèces', labelAr: 'نقداً', icon: Banknote },
  { id: 'Carte Bancaire', labelFr: 'Carte', labelAr: 'بطاقة', icon: CreditCard },
  { id: 'Chèque', labelFr: 'Chèque', labelAr: 'شيك', icon: FileText },
  { id: 'Impayé', labelFr: 'Impayé', labelAr: 'غير مدفوع', icon: AlertCircle }
];

const getDoctorCustomActsKey = (doctorId) => `sahatn_doctor_custom_acts_${doctorId || 'default'}`;

function loadDoctorCustomActs(doctorId) {
  if (typeof window === 'undefined' || !doctorId) return [];
  try {
    const raw = localStorage.getItem(getDoctorCustomActsKey(doctorId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const cleaned = parsed
      .filter((item) => {
        if (!item || typeof item.label !== 'string' || item.label.trim().length === 0) return false;
        const p = Number(item.price);
        return Number.isFinite(p) && p >= 0 && p <= MAX_SINGLE_FEE;
      })
      .map((item) => ({
        label: item.label.trim(),
        price: Math.max(0, Math.min(MAX_SINGLE_FEE, Number(item.price) || 0)),
        usageCount: Math.max(1, Number(item.usageCount) || 1),
        lastUsedAt: Number(item.lastUsedAt) || 0,
        isCustom: true
      }))
      .sort((a, b) => (b.lastUsedAt - a.lastUsedAt) || (b.usageCount - a.usageCount));
    if (cleaned.length !== parsed.length) {
      saveDoctorCustomActs(doctorId, cleaned);
    }
    return cleaned;
  } catch {
    return [];
  }
}

function saveDoctorCustomActs(doctorId, list) {
  if (typeof window === 'undefined' || !doctorId) return;
  try {
    localStorage.setItem(getDoctorCustomActsKey(doctorId), JSON.stringify(list.slice(0, 24)));
  } catch {}
}

export default function CompleteSessionModal({
  isOpen,
  onClose,
  onConfirm,
  onSendToSecretary = null,
  doctorId = null,
  isSecretary = false,
  patientName = 'Patient',
  appointmentTime = '',
  baseAct = 'Consultation',
  defaultFee = 70,
  defaultCnam = true,
  doctorSpecialty = ''
}) {
  const { lang } = useLanguage();
  const isAr = lang === 'ar';

  const parsedDefaultFee = useMemo(() => {
    const n = Number(String(defaultFee ?? 70).replace(/[^\d.]/g, ''));
    return Number.isFinite(n) && n >= 0 ? n : 70;
  }, [defaultFee]);

  const [baseFee, setBaseFee] = useState(parsedDefaultFee);
  const [isFreeControl, setIsFreeControl] = useState(false);
  const [extraActs, setExtraActs] = useState([]);
  const [actSearch, setActSearch] = useState('');
  const [showAddActForm, setShowAddActForm] = useState(false);
  const [editCustomActsMode, setEditCustomActsMode] = useState(false);
  const [customActName, setCustomActName] = useState('');
  const [customActPrice, setCustomActPrice] = useState('');
  const [cnamEnabled, setCnamEnabled] = useState(Boolean(defaultCnam));
  const [customCnamPart, setCustomCnamPart] = useState(null);
  const [paymentMode, setPaymentMode] = useState('Espèces');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [savedCustomActs, setSavedCustomActs] = useState(() => loadDoctorCustomActs(doctorId));
  const [hiddenPresetLabels, setHiddenPresetLabels] = useState(() => loadDoctorHiddenActs(doctorId));

  const feeInputRef = useRef(null);
  const customPriceInputRef = useRef(null);
  const longPressTimerRef = useRef(null);
  const longPressTriggeredRef = useRef(false);

  useEffect(() => {
    setSavedCustomActs(loadDoctorCustomActs(doctorId));
    setHiddenPresetLabels(loadDoctorHiddenActs(doctorId));
  }, [doctorId, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyTouchAction = document.body.style.touchAction;
    const rootEl = document.getElementById('root');

    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    document.body.style.touchAction = 'none';
    if (rootEl) rootEl.setAttribute('inert', '');

    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.touchAction = prevBodyTouchAction;
      if (rootEl) rootEl.removeAttribute('inert');
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      setBaseFee(parsedDefaultFee);
      setIsFreeControl(false);
      setExtraActs([]);
      setActSearch('');
      setShowAddActForm(false);
      setEditCustomActsMode(false);
      setCustomActName('');
      setCustomActPrice('');
      setCnamEnabled(Boolean(defaultCnam));
      setCustomCnamPart(null);
      setPaymentMode('Espèces');
      setNotes('');
      setSubmitting(false);
      setTimeout(() => {
        if (feeInputRef.current) {
          feeInputRef.current.focus();
          feeInputRef.current.select();
        }
      }, 60);
    }
  }, [isOpen, parsedDefaultFee, defaultCnam, patientName]);

  const presets = useMemo(() => {
    const specialtyPresets = getPresetActsForSpecialty(doctorSpecialty, isAr);
    const hiddenSet = new Set(hiddenPresetLabels.map((s) => normalizeActKey(s)));
    const visibleSpecialty = specialtyPresets.filter((p) => !hiddenSet.has(normalizeActKey(p.label)));
    const specialtyKeySet = new Set(visibleSpecialty.map((p) => normalizeActKey(p.label)));
    // Prevent custom acts from silently overwriting visible built-in presets (like Scanner 250 TND)
    const uniqueCustom = savedCustomActs
      .filter((a) => !specialtyKeySet.has(normalizeActKey(a.label)) && !hiddenSet.has(normalizeActKey(a.label)))
      .map((a) => ({ ...a, label: formatActLabel(a.label) }));
    return [...uniqueCustom, ...visibleSpecialty];
  }, [doctorSpecialty, isAr, savedCustomActs, hiddenPresetLabels]);

  const trimmedActSearch = actSearch.trim();
  const filteredPresets = useMemo(() => {
    if (!trimmedActSearch) return presets;
    const q = normalizeActKey(trimmedActSearch);
    return presets.filter((p) => normalizeActKey(p.label).includes(q));
  }, [presets, trimmedActSearch]);

  const hasExactPresetMatch = useMemo(() => {
    if (!trimmedActSearch) return true;
    const q = normalizeActKey(trimmedActSearch);
    return presets.some((p) => normalizeActKey(p.label) === q);
  }, [presets, trimmedActSearch]);

  const extraTotal = useMemo(
    () => extraActs.reduce((sum, item) => sum + (Math.max(0, Number(item.price) || 0)), 0),
    [extraActs]
  );

  const effectiveBaseFee = isFreeControl ? 0 : Math.max(0, Number(baseFee) || 0);
  const total = Math.round((effectiveBaseFee + extraTotal) * 100) / 100;

  // En Tunisie (cabinet privé), le patient paie 100% des honoraires au cabinet,
  // puis se fait rembourser par la CNAM avec son bulletin de soins.
  const autoCnamPart = cnamEnabled && total > 0 ? Math.round(total * 0.7) : 0;
  const partCnam = cnamEnabled && total > 0
    ? Math.min(total, Math.max(0, customCnamPart !== null ? Number(customCnamPart) || 0 : autoCnamPart))
    : 0;
  const partPatient = total;

  const handleToggleFreeControl = () => {
    const next = !isFreeControl;
    setIsFreeControl(next);
    setCustomCnamPart(null);
    if (next) {
      setExtraActs([]);
      setCnamEnabled(false);
    } else {
      setBaseFee(parsedDefaultFee);
      setCnamEnabled(Boolean(defaultCnam));
    }
  };

  const upsertDoctorCustomAct = (label, price) => {
    if (!doctorId || !label) return;
    const cleanLabel = formatActLabel(label);
    const cleanKey = normalizeActKey(cleanLabel);
    if (!cleanLabel) return;
    // Un-hide if user explicitly re-creates a previously hidden preset
    setHiddenPresetLabels((prev) => {
      if (!prev.some((s) => normalizeActKey(s) === cleanKey)) return prev;
      const next = prev.filter((s) => normalizeActKey(s) !== cleanKey);
      saveDoctorHiddenActs(doctorId, next);
      return next;
    });
    const now = Date.now();
    setSavedCustomActs((prev) => {
      const idx = prev.findIndex((a) => normalizeActKey(a.label) === cleanKey);
      let next;
      if (idx >= 0) {
        const existing = prev[idx];
        const updated = {
          ...existing,
          label: cleanLabel,
          price: Math.max(0, Number(price) || 0),
          usageCount: (existing.usageCount || 1) + 1,
          lastUsedAt: now,
          isCustom: true
        };
        next = [updated, ...prev.filter((_, i) => i !== idx)];
      } else {
        next = [
          { label: cleanLabel, price: Math.max(0, Number(price) || 0), usageCount: 1, lastUsedAt: now, isCustom: true },
          ...prev
        ];
      }
      saveDoctorCustomActs(doctorId, next);
      return next;
    });
  };

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearLongPressTimer();
  }, []);

  const handleActPointerDown = () => {
    clearLongPressTimer();
    longPressTriggeredRef.current = false;
    longPressTimerRef.current = setTimeout(() => {
      longPressTriggeredRef.current = true;
      setEditCustomActsMode(true);
      try { if (navigator.vibrate) navigator.vibrate(25); } catch {}
    }, 520);
  };

  const handleActPointerUpOrLeave = () => {
    clearLongPressTimer();
  };

  const handleDeleteSavedCustomAct = (e, preset) => {
    e.stopPropagation();
    const label = typeof preset === 'string' ? preset : preset?.label;
    const targetLower = String(label || '').toLowerCase();
    // Remove from currently selected extraActs so stale entries never linger
    setExtraActs((prev) => prev.filter((a) => String(a.label || '').toLowerCase() !== targetLower));
    if (!doctorId) return;
    if (typeof preset === 'object' && preset?.isCustom) {
      setSavedCustomActs((prev) => {
        const next = prev.filter((a) => a.label.toLowerCase() !== targetLower);
        saveDoctorCustomActs(doctorId, next);
        return next;
      });
    } else {
      setHiddenPresetLabels((prev) => {
        if (prev.includes(targetLower)) return prev;
        const next = [...prev, targetLower];
        saveDoctorHiddenActs(doctorId, next);
        return next;
      });
    }
  };

  const handleTogglePreset = (preset) => {
    if (isFreeControl) setIsFreeControl(false);
    setCustomCnamPart(null);
    const presetPrice = Math.max(0, Number(preset.price) || 0);
    const existsIdx = extraActs.findIndex(a => a.label.toLowerCase() === preset.label.toLowerCase());
    if (existsIdx >= 0) {
      setExtraActs(prev => prev.filter((_, i) => i !== existsIdx));
    } else {
      setExtraActs(prev => [...prev, { id: `act-${Date.now()}-${Math.random()}`, label: preset.label, price: presetPrice }]);
      if (preset.isCustom) {
        upsertDoctorCustomAct(preset.label, presetPrice);
      }
    }
    // Automatically reset search bar after checking/unchecking an act
    if (actSearch) setActSearch('');
    if (showAddActForm) setShowAddActForm(false);
  };

  const handleOpenAddActForm = (prefillName = '') => {
    setCustomActName(String(prefillName || trimmedActSearch || '').trim());
    setCustomActPrice('');
    setShowAddActForm(true);
    setTimeout(() => {
      if (customPriceInputRef.current && String(prefillName || trimmedActSearch || '').trim()) {
        customPriceInputRef.current.focus();
      }
    }, 40);
  };

  const handleAddCustomAct = () => {
    const label = formatActLabel(customActName);
    const labelKey = normalizeActKey(label);
    const price = Math.min(MAX_SINGLE_FEE, Math.max(0, Number(customActPrice) || 0));
    if (!label) return;

    // Never overwrite an already-existing act (e.g. "scanner" when "Scanner 250 TND" already exists)
    const existingPreset = presets.find((p) => normalizeActKey(p.label) === labelKey);
    if (existingPreset) {
      handleTogglePreset(existingPreset);
      setCustomActName('');
      setCustomActPrice('');
      setActSearch('');
      setShowAddActForm(false);
      return;
    }

    if (isFreeControl) setIsFreeControl(false);
    setCustomCnamPart(null);
    setExtraActs(prev => {
      const idx = prev.findIndex(a => normalizeActKey(a.label) === labelKey);
      if (idx >= 0) {
        return prev.map((a, i) => (i === idx ? { ...a, label, price } : a));
      }
      return [...prev, { id: `act-${Date.now()}-${Math.random()}`, label, price }];
    });
    upsertDoctorCustomAct(label, price);
    setCustomActName('');
    setCustomActPrice('');
    setActSearch('');
    setShowAddActForm(false);
  };

  const handleUpdateActPrice = (id, val) => {
    setCustomCnamPart(null);
    const num = val === '' ? '' : Math.max(0, Number(val) || 0);
    setExtraActs(prev => prev.map(a => a.id === id ? { ...a, price: num } : a));
  };

  const handleRemoveAct = (id) => {
    setCustomCnamPart(null);
    setExtraActs(prev => prev.filter(a => a.id !== id));
  };

  const buildCombinedActLabel = () => {
    if (isFreeControl && extraActs.length === 0) {
      return isAr ? 'مراقبة مجانية' : 'Contrôle gratuit';
    }
    const baseLabel = effectiveBaseFee > 0 ? (baseAct || 'Consultation') : '';
    const extraLabels = extraActs.map(a => a.label).filter(Boolean);
    const parts = [baseLabel, ...extraLabels].filter(Boolean);
    return parts.length > 0 ? parts.join(' + ') : (baseAct || 'Consultation');
  };

  const buildBillingPayload = () => {
    const isUnpaid = paymentMode === 'Impayé';
    return {
      baseFee: effectiveBaseFee,
      extraActs: extraActs.map(a => ({ label: a.label, price: Math.max(0, Number(a.price) || 0) })),
      total,
      cnam: false,
      partCnam: 0,
      partPatient: total,
      mode: paymentMode,
      paymentStatus: isUnpaid ? 'UNPAID' : 'PAID',
      paid: !isUnpaid,
      statut: isUnpaid
        ? (isAr ? 'منتهية (غير مدفوعة)' : 'Terminée (Impayé)')
        : (isAr ? 'منتهية ومدفوعة' : 'Terminée & Réglée'),
      acte: buildCombinedActLabel(),
      isFreeControl,
      notes: notes.trim()
    };
  };

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    if (!isSecretary && typeof onSendToSecretary === 'function') {
      await handleSendDesk();
      return;
    }
    if (submitting) return;
    setSubmitting(true);
    try {
      await onConfirm(buildBillingPayload());
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendDesk = async () => {
    if (submitting || typeof onSendToSecretary !== 'function') return;
    setSubmitting(true);
    try {
      await onSendToSecretary({
        ...buildBillingPayload(),
        mode: 'En attente Secrétariat',
        paymentStatus: 'UNPAID',
        paid: false,
        statut: isAr ? 'مرسلة إلى السكرتارية للاستخلاص' : 'Envoyée à la caisse (Secrétaire)',
        sentToSecretary: true
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Keyboard shortcuts: Escape closes sub-state or modal; Enter submits primary action
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (showAddActForm) {
          setShowAddActForm(false);
          return;
        }
        if (editCustomActsMode) {
          setEditCustomActsMode(false);
          return;
        }
        if (!submitting && typeof onClose === 'function') {
          onClose();
        }
        return;
      }
      if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.defaultPrevented || submitting || showAddActForm) return;
        const tag = (document.activeElement?.tagName || '').toLowerCase();
        if (tag === 'textarea' || tag === 'button' || tag === 'a') return;
        e.preventDefault();
        handleSubmit();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, showAddActForm, editCustomActsMode, submitting, onClose, handleSubmit]);

  if (!isOpen) return null;

  const currency = isAr ? 'د.ت' : 'TND';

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
        onSubmit={handleSubmit}
        className="w-full max-w-4xl rounded-3xl bg-white dark:bg-[#0B172A] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-auto"
      >
        {/* Slim Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-[#005f73] to-[#00A896] text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
              <CheckCircle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-black tracking-tight truncate">
                {isAr ? 'إنهاء الحصة وتحديد الأتعاب' : 'Clôture & Honoraires de la Séance'}
              </h3>
              <div className="flex items-center gap-2 text-xs text-white/85 font-semibold mt-0.5">
                <span className="truncate">{patientName}</span>
                {appointmentTime && (
                  <span className="px-2 py-0.5 rounded-full bg-white/15 text-[10.5px] font-bold shrink-0">
                    {appointmentTime}
                  </span>
                )}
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
          {/* LEFT COLUMN: Consultation & Medical Acts */}
          <div className="md:col-span-7 p-6 space-y-5 md:max-h-[76vh] md:overflow-y-auto">
            {/* Section 1: Base Consultation */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Stethoscope className="w-3.5 h-3.5 text-[#00A896]" />
                  {isAr ? '1. الفحص الأساسي' : '1. Consultation de base'}
                </label>
                <button
                  type="button"
                  onClick={handleToggleFreeControl}
                  className={`px-3 py-1 rounded-full border text-[11px] font-extrabold flex items-center gap-1.5 transition-all cursor-pointer ${
                    isFreeControl
                      ? 'bg-emerald-500 text-white border-emerald-500 shadow-xs'
                      : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-400 hover:text-emerald-600'
                  }`}
                >
                  <Gift className="w-3.5 h-3.5" />
                  <span>{isAr ? 'مراقبة مجانية (0 د.ت)' : 'Contrôle gratuit (0 TND)'}</span>
                </button>
              </div>

              <div className="relative">
                <input
                  ref={feeInputRef}
                  type="number"
                  min="0"
                  max="5000"
                  step="1"
                  disabled={isFreeControl}
                  value={isFreeControl ? 0 : baseFee}
                  onChange={(e) => {
                    setCustomCnamPart(null);
                    setBaseFee(clampFee(e.target.value, MAX_SINGLE_FEE));
                  }}
                  className="w-full px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xl font-black text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#00A896] disabled:opacity-45"
                />
                <span className={`absolute top-1/2 -translate-y-1/2 text-xs font-black text-slate-400 ${isAr ? 'left-4' : 'right-4'}`}>
                  {currency}
                </span>
              </div>
            </div>

            {/* Section 2: Extra Acts */}
            <div className="space-y-3 pt-1 border-t border-slate-100 dark:border-slate-800/80">
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <label className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5 shrink-0">
                  <Sparkles className="w-3.5 h-3.5 text-[#00A896]" />
                  {isAr ? '2. أعمال طبية إضافية' : '2. Actes complémentaires'}
                </label>

                <div className="flex items-center gap-1.5 flex-1 sm:flex-initial justify-end">
                  {editCustomActsMode && (
                    <button
                      type="button"
                      onClick={() => setEditCustomActsMode(false)}
                      className="px-2.5 py-1 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[10.5px] font-black cursor-pointer shadow-xs active:scale-95 transition-transform shrink-0"
                    >
                      {isAr ? 'تم' : 'Terminé'}
                    </button>
                  )}

                  {/* Compact Inline Search Bar next to Title */}
                  <div className="relative w-full sm:w-52">
                    <Search className="w-3 h-3 text-slate-400 absolute left-2.5 rtl:left-auto rtl:right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={actSearch}
                      onChange={(e) => {
                        setActSearch(e.target.value);
                        if (showAddActForm) setShowAddActForm(false);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          if (filteredPresets.length === 1) {
                            handleTogglePreset(filteredPresets[0]);
                          } else if (trimmedActSearch && !hasExactPresetMatch) {
                            handleOpenAddActForm(trimmedActSearch);
                          }
                        }
                      }}
                      placeholder={isAr ? 'بحث عن عمل...' : 'Rechercher un acte...'}
                      className="w-full pl-7 pr-6 rtl:pl-6 rtl:pr-7 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00A896]"
                    />
                    {actSearch && (
                      <button
                        type="button"
                        onClick={() => {
                          setActSearch('');
                          setShowAddActForm(false);
                        }}
                        className="absolute right-1.5 rtl:right-auto rtl:left-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded-md text-slate-400 hover:text-slate-600 cursor-pointer"
                        aria-label="Effacer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Acts Zone: Filtered Grid OR "Not Found -> + Ajouter" Button + Inline Mini-Form */}
              {filteredPresets.length > 0 ? (
                <div className={`grid grid-cols-2 auto-rows-max content-start gap-2 pt-1.5 min-h-[148px] ${filteredPresets.length > 6 ? 'max-h-[148px] overflow-y-auto maw3idi-visible-scroll pe-1.5' : ''}`}>
                  {filteredPresets.map((preset) => {
                    const selected = extraActs.some(a => a.label.toLowerCase() === preset.label.toLowerCase());
                    const isDeletableNow = editCustomActsMode;
                    return (
                      <div
                        key={preset.label}
                        role="button"
                        tabIndex={0}
                        onPointerDown={() => handleActPointerDown()}
                        onPointerUp={handleActPointerUpOrLeave}
                        onPointerLeave={handleActPointerUpOrLeave}
                        onPointerCancel={handleActPointerUpOrLeave}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          setEditCustomActsMode(true);
                        }}
                        onClick={() => {
                          if (longPressTriggeredRef.current) {
                            longPressTriggeredRef.current = false;
                            return;
                          }
                          if (editCustomActsMode) return;
                          handleTogglePreset(preset);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            if (!editCustomActsMode) handleTogglePreset(preset);
                          }
                        }}
                        title={!editCustomActsMode
                          ? (isAr ? 'اضغط مطولاً للحذف' : 'Appui long pour supprimer')
                          : undefined}
                        className={`relative group px-3 py-2.5 rounded-xl text-xs font-extrabold border transition-all cursor-pointer flex items-center justify-between gap-2 text-start select-none ${
                          isDeletableNow ? 'maw3idi-jiggle ring-2 ring-rose-400/50' : ''
                        } ${
                          selected
                            ? 'bg-[#00A896] text-white border-[#00A896] shadow-xs'
                            : preset.isCustom
                              ? 'bg-teal-50/70 dark:bg-teal-950/35 text-slate-800 dark:text-teal-100 border-teal-300/80 dark:border-teal-700/80 hover:border-[#00A896]'
                              : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#00A896]'
                        }`}
                      >
                        {isDeletableNow && (
                          <button
                            type="button"
                            onClick={(e) => handleDeleteSavedCustomAct(e, preset)}
                            title={isAr ? 'حذف هذا العمل' : 'Supprimer cet acte'}
                            className="absolute -top-1.5 -right-1.5 rtl:-right-auto rtl:-left-1.5 w-5 h-5 rounded-full bg-rose-500 hover:bg-rose-600 text-white shadow-md flex items-center justify-center cursor-pointer z-10 border-2 border-white dark:border-[#0B172A] active:scale-90 transition-transform"
                          >
                            <X className="w-3 h-3 stroke-[3]" />
                          </button>
                        )}
                        <span className="truncate flex items-center gap-1 min-w-0">
                          <span className="shrink-0">{selected ? '✓' : '+'}</span>
                          <span className="truncate">{preset.label}</span>
                        </span>
                        <span className={`text-[10.5px] font-black shrink-0 ${selected ? 'text-white/90' : (preset.isCustom ? 'text-[#008f80] dark:text-teal-300' : 'text-slate-400')}`}>
                          {preset.price} {currency}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                !showAddActForm && (
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-dashed border-slate-300 dark:border-slate-700 flex flex-col items-center justify-center gap-2 text-center">
                    <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                      {isAr
                        ? `لم يتم العثور على "${trimmedActSearch}" في قائمة أعمالك`
                        : `« ${trimmedActSearch} » n'est pas encore dans vos actes`}
                    </p>
                    <button
                      type="button"
                      onClick={() => handleOpenAddActForm(trimmedActSearch)}
                      className="px-4 py-2 rounded-xl bg-[#00A896] hover:bg-[#008F80] text-white text-xs font-black flex items-center gap-1.5 shadow-xs cursor-pointer active:scale-95 transition-all"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>
                        {isAr ? `إضافة "${trimmedActSearch}"` : `Ajouter « ${trimmedActSearch} »`}
                      </span>
                    </button>
                  </div>
                )
              )}

              {/* If search has partial matches but not exact match, offer quick "+ Ajouter" button */}
              {filteredPresets.length > 0 && trimmedActSearch && !hasExactPresetMatch && !showAddActForm && (
                <button
                  type="button"
                  onClick={() => handleOpenAddActForm(trimmedActSearch)}
                  className="w-full py-2 px-3 rounded-xl bg-teal-50/80 dark:bg-teal-950/40 hover:bg-teal-100/80 border border-dashed border-teal-400/70 text-[#008F80] dark:text-teal-300 text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>
                    {isAr ? `إضافة "${trimmedActSearch}" كعمل جديد` : `Ajouter « ${trimmedActSearch} » comme nouvel acte`}
                  </span>
                </button>
              )}

              {/* Compact Inline Mini-Form (Name + Price) opened when user clicks "+ Ajouter" */}
              {showAddActForm && (
                <div className="p-3 rounded-2xl bg-teal-50/70 dark:bg-teal-950/35 border border-teal-300/80 dark:border-teal-800 space-y-2.5 animate-in fade-in duration-150">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black text-teal-800 dark:text-teal-200 flex items-center gap-1.5">
                      <Plus className="w-3.5 h-3.5" />
                      {isAr ? 'إضافة عمل طبي جديد' : 'Nouvel acte médical'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAddActForm(false)}
                      className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={customActName}
                      onChange={(e) => setCustomActName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && customActName.trim()) {
                          e.preventDefault();
                          handleAddCustomAct();
                        }
                      }}
                      placeholder={isAr ? 'اسم العمل الطبي' : "Nom de l'acte"}
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#00A896]"
                    />
                    <div className="relative w-24 shrink-0">
                      <input
                        ref={customPriceInputRef}
                        type="number"
                        min="0"
                        max="10000"
                        value={customActPrice}
                        onChange={(e) => setCustomActPrice(clampFee(e.target.value, MAX_SINGLE_FEE))}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && customActName.trim()) {
                            e.preventDefault();
                            handleAddCustomAct();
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
                      onClick={handleAddCustomAct}
                      disabled={!customActName.trim()}
                      className="px-3.5 py-2 rounded-xl bg-[#00A896] hover:bg-[#008F80] text-white text-xs font-black flex items-center gap-1 disabled:opacity-40 cursor-pointer shrink-0 shadow-xs"
                    >
                      <CheckCircle className="w-3.5 h-3.5" />
                      <span>{isAr ? 'حفظ' : 'Valider'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Section 3: Optional Note */}
            <div className="pt-1 border-t border-slate-100 dark:border-slate-800/80">
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={isAr ? 'ملاحظة اختيارية للخزينة (مثال: مراقبة بعد 15 يوماً...)' : 'Note rapide optionnelle pour la caisse (ex: contrôle dans 15j...)'}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#00A896]"
              />
            </div>
          </div>

          {/* RIGHT COLUMN: Scrollable Récapitulatif + Pinned Total directly above Send Button */}
          <div className={`md:col-span-5 p-5 sm:p-6 bg-slate-50/90 dark:bg-slate-900/75 border-t md:border-t-0 ${isAr ? 'md:border-r' : 'md:border-l'} border-slate-200/80 dark:border-slate-800 flex flex-col gap-3.5 md:max-h-[76vh] min-h-0`}>
            {/* Top Flex Card: Fixed Header + Scrollable Acts List */}
            <div className="flex-1 min-h-0 flex flex-col p-4 rounded-2xl bg-white dark:bg-[#0B172A] border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
              <div className="shrink-0 pb-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="text-[10.5px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Receipt className="w-3.5 h-3.5 text-[#00A896]" />
                  {isAr ? 'ملخص الفاتورة' : 'Récapitulatif'}
                </div>
                <div className="flex items-center gap-1.5">
                  {extraActs.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setCustomCnamPart(null);
                        setExtraActs([]);
                      }}
                      className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/60 transition-colors cursor-pointer"
                      title={isAr ? 'إلغاء تحديد جميع الأعمال' : 'Décocher tous les actes'}
                    >
                      {isAr ? 'إلغاء الكل' : 'Tout décocher'}
                    </button>
                  )}
                  <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                    {1 + extraActs.length} {isAr ? 'عناصر' : (extraActs.length > 0 ? 'actes' : 'acte')}
                  </span>
                </div>
              </div>

              {/* Scrollable List: max 6 items visible with clearly visible scrollbar if > 6 + hover-to-delete */}
              <div className={`min-h-[206px] max-h-[206px] pt-2.5 space-y-1.5 text-sm ${1 + extraActs.length > 6 ? 'overflow-y-auto maw3idi-visible-scroll pe-1.5' : 'overflow-y-hidden'}`}>
                <div className="flex items-center justify-between gap-2 px-2 py-1 text-slate-700 dark:text-slate-200 font-semibold">
                  <span className="truncate">{isFreeControl ? (isAr ? 'مراقبة مجانية' : 'Contrôle gratuit') : (isAr ? 'الفحص الأساسي' : 'Consultation')}</span>
                  <span className="font-black text-slate-900 dark:text-white shrink-0 tabular-nums">{effectiveBaseFee} {currency}</span>
                </div>
                {extraActs.map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => handleRemoveAct(act.id)}
                    className="group w-full flex items-center justify-between gap-2 px-2 py-1 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/45 transition-colors text-slate-700 dark:text-slate-200 font-semibold cursor-pointer text-start"
                    title={isAr ? 'انقر لحذف هذا العمل' : 'Cliquer pour supprimer cet acte'}
                  >
                    <span className="truncate group-hover:text-rose-600 dark:group-hover:text-rose-300 transition-colors">+ {act.label}</span>
                    <span className="shrink-0">
                      <span className="font-black text-slate-900 dark:text-white tabular-nums group-hover:hidden">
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

            {/* Bottom Pinned Block: Payment Mode (Secretary) + Fixed TOTAL + Action Buttons */}
            <div className="shrink-0 space-y-3">
              {/* Payment Mode 2x2 (Secretary only — hidden for Doctor) */}
              {isSecretary && (
                <div>
                  <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                    {isAr ? 'طريقة الدفع' : 'Mode de règlement'}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {PAYMENT_MODES.map((m) => {
                      const Icon = m.icon;
                      const active = paymentMode === m.id;
                      const isUnpaidBtn = m.id === 'Impayé';
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setPaymentMode(m.id)}
                          className={`px-3 py-2.5 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                            active
                              ? (isUnpaidBtn
                                ? 'bg-amber-500 text-white border-amber-500 shadow-xs'
                                : 'bg-[#00A896] text-white border-[#00A896] shadow-xs')
                              : 'bg-white dark:bg-[#0B172A] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{isAr ? m.labelAr : m.labelFr}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Fixed TOTAL directly above Send Button */}
              <div className="px-4 py-3 rounded-2xl bg-white dark:bg-[#0B172A] border border-slate-200/90 dark:border-slate-800 shadow-2xs flex items-baseline justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {isAr ? 'الإجمالي' : 'Total'}
                </span>
                <span className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                  {total} <span className="text-sm font-extrabold text-slate-400">{currency}</span>
                </span>
              </div>

              {/* Action Buttons */}
              <div className="space-y-1.5">
                {!isSecretary && typeof onSendToSecretary === 'function' ? (
                  <button
                    type="button"
                    onClick={handleSendDesk}
                    disabled={submitting}
                    className="w-full py-3 px-4 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-black flex items-center justify-center gap-2 shadow-sm cursor-pointer active:scale-[0.99] transition-all disabled:opacity-60"
                  >
                    <Send className="w-4 h-4 shrink-0" />
                    <span className="truncate">
                      {submitting
                        ? (isAr ? 'جاري الإرسال...' : 'Envoi en cours...')
                        : (isAr
                          ? `إرسال للسكرتيرة للاستخلاص (${total} ${currency})`
                          : `Envoyer à la Secrétaire (${total} ${currency})`)}
                    </span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 px-4 rounded-2xl bg-[#059669] hover:bg-[#047857] text-white text-sm font-black flex items-center justify-center gap-2 shadow-sm cursor-pointer active:scale-[0.99] transition-all disabled:opacity-60"
                  >
                    <CheckCircle className="w-4 h-4" />
                    <span>
                      {submitting
                        ? (isAr ? 'جاري التسجيل...' : 'Enregistrement...')
                        : (isAr ? `تأكيد وإنهاء (${total} ${currency})` : `Encaisser & Terminer (${total} ${currency})`)}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  disabled={submitting}
                  className="w-full py-2 rounded-xl text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white text-xs font-bold transition-colors cursor-pointer"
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
