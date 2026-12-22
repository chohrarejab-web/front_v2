import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Banknote,
  CreditCard,
  FileText,
  AlertCircle,
  CheckCircle2,
  BellRing,
  MessageSquare,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  Loader2,
  Sparkles,
  Clock
} from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useSocket } from '../../context/SocketContext';
import SecretaryCheckoutDetailModal from './SecretaryCheckoutDetailModal';

const MODES = [
  { id: 'Espèces', labelFr: 'Espèces', labelAr: 'نقداً', icon: Banknote },
  { id: 'Carte Bancaire', labelFr: 'Carte', labelAr: 'بطاقة', icon: CreditCard },
  { id: 'Chèque', labelFr: 'Chèque', labelAr: 'شيك', icon: FileText },
  { id: 'Impayé', labelFr: 'Impayé', labelAr: 'غير مدفوع', icon: AlertCircle }
];

function playDeskChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {}
}

function syncCollectedToLocalCaisse(item, mode) {
  if (!item || !item.doctorId) return;
  const docKey = item.doctorId;
  const totalVal = Number(item.total ?? 0);
  const amountPaidVal = item.amountPaid !== undefined && item.amountPaid !== null
    ? Number(item.amountPaid)
    : (mode === 'Impayé' ? 0 : totalVal);
  const remainingVal = item.remainingAmount !== undefined && item.remainingAmount !== null
    ? Number(item.remainingAmount)
    : Math.max(0, Math.round((totalVal - amountPaidVal) * 100) / 100);
  const payStatus = item.paymentStatus || (mode === 'Impayé' || (totalVal > 0 && amountPaidVal <= 0) ? 'UNPAID' : (remainingVal > 0 ? 'PARTIAL' : 'PAID'));
  const isUnpaid = payStatus === 'UNPAID';
  const isPartial = payStatus === 'PARTIAL';
  const todayDMY = new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const todayIso = new Date().toISOString().split('T')[0];
  const nowHM = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

  try {
    const encKey = `sahatn_encaissements_${docKey}`;
    const curEnc = JSON.parse(localStorage.getItem(encKey) || '[]');
    const recId = item.appointmentId || item.id;
    const newEnc = {
      id: recId,
      appointmentId: item.appointmentId || null,
      doctorId: docKey,
      date: todayDMY,
      dateIso: todayIso,
      heure: nowHM,
      patient: item.patientName || 'Patient',
      acte: item.acte || 'Consultation',
      baseFee: Number(item.baseFee ?? item.total ?? 0),
      extraActs: Array.isArray(item.extraActs) ? item.extraActs : [],
      isFreeControl: Boolean(item.isFreeControl),
      collectedBy: item.collectedBy || item.validatedBy || 'Secrétariat',
      validatedBy: item.collectedBy || item.validatedBy || 'Secrétariat',
      completedAt: item.collectedAt || new Date().toISOString(),
      mode,
      partPatient: Number(item.partPatient ?? item.total ?? 0),
      partCnam: Number(item.partCnam ?? 0),
      total: totalVal,
      amountPaid: amountPaidVal,
      remainingAmount: remainingVal,
      paymentStatus: payStatus,
      paymentDueDate: item.paymentDueDate || null,
      paymentHistory: Array.isArray(item.paymentHistory) ? item.paymentHistory : [],
      statut: isUnpaid ? 'Impayé' : (isPartial ? 'Partiel' : 'Réglé')
    };
    const patNorm = String(item.patientName || '').trim().toLowerCase();
    const nextEnc = [
      newEnc,
      ...curEnc.filter((e) => {
        if (String(e.id) === String(recId)) return false;
        const isQueueDup = String(e.id || '').startsWith('q-') && patNorm && String(e.patient || '').trim().toLowerCase() === patNorm && (e.date === todayDMY || e.dateIso === todayIso);
        return !isQueueDup;
      })
    ];
    localStorage.setItem(encKey, JSON.stringify(nextEnc));
  } catch {}

  try {
    const sessKey = `sahatn_completed_sessions_${docKey}`;
    const curSess = JSON.parse(localStorage.getItem(sessKey) || '[]');
    const updatedSess = curSess.map((s) => {
      const match = (item.appointmentId && (String(s.appointmentId) === String(item.appointmentId) || String(s.recuId) === String(item.appointmentId)))
        || (s.patient && item.patientName && s.patient.trim().toLowerCase() === item.patientName.trim().toLowerCase() && s.mode === 'En attente Secrétariat');
      if (!match) return s;
      return {
        ...s,
        acte: item.acte || s.acte,
        baseFee: Number(item.baseFee ?? s.baseFee ?? item.total ?? 0),
        extraActs: Array.isArray(item.extraActs) ? item.extraActs : (s.extraActs || []),
        isFreeControl: item.isFreeControl !== undefined ? Boolean(item.isFreeControl) : Boolean(s.isFreeControl),
        total: Number(item.total ?? s.total ?? 0),
        partPatient: Number(item.partPatient ?? item.total ?? s.total ?? 0),
        partCnam: Number(item.partCnam ?? s.partCnam ?? 0),
        mode,
        paid: payStatus === 'PAID',
        paymentStatus: payStatus,
        amountPaid: amountPaidVal,
        remainingAmount: remainingVal,
        paymentDueDate: item.paymentDueDate || null,
        paymentHistory: Array.isArray(item.paymentHistory) ? item.paymentHistory : [],
        statut: isUnpaid ? 'Terminée (Impayé)' : (isPartial ? `Paiement Partiel (${amountPaidVal}/${totalVal} TND)` : 'Terminée & Réglée'),
        collectedBy: item.collectedBy || item.validatedBy || 'Secrétariat',
        validatedBy: item.collectedBy || item.validatedBy || 'Secrétariat'
      };
    });
    localStorage.setItem(sessKey, JSON.stringify(updatedSess));
  } catch {}

  window.dispatchEvent(new CustomEvent('sahatn:session-completed', {
    detail: { doctorId: docKey, patient: item.patientName, checkoutId: item.id }
  }));
}

function getInitials(name = 'P') {
  const parts = String(name || 'P').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return String(parts[0] || 'P').slice(0, 2).toUpperCase();
}

function formatShortTime(ts) {
  if (!ts) return '';
  try {
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export default function SecretaryCheckoutBanner({ doctorId, isSecretary = false }) {
  const { user } = useAuth();
  const { lang } = useLanguage();
  const isAr = lang === 'ar';
  const currency = isAr ? 'د.ت' : 'TND';
  const { socket } = useSocket() || {};

  const [pending, setPending] = useState([]);
  const [selectedModes, setSelectedModes] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [toastMsg, setToastMsg] = useState('');
  const [collapsed, setCollapsed] = useState(true);
  const [detailItem, setDetailItem] = useState(null);

  const fetchPending = useCallback(async () => {
    if (!doctorId) return;
    try {
      const res = await api.getSecretaryCheckouts(doctorId, 'PENDING');
      if (res?.success && Array.isArray(res.data)) {
        setPending(res.data);
      }
    } catch {}
  }, [doctorId]);

  useEffect(() => {
    fetchPending();
  }, [fetchPending]);

  // Real-time Socket.IO listeners
  useEffect(() => {
    if (!socket || !doctorId) return;

    const handleCreated = (item) => {
      if (!item || String(item.doctorId) !== String(doctorId)) return;
      setPending((prev) => {
        if (prev.some((x) => x.id === item.id)) return prev;
        return [item, ...prev];
      });
      if (isSecretary) {
        playDeskChime();
      }
    };

    const handlePaid = (item) => {
      if (!item || String(item.doctorId) !== String(doctorId)) return;
      setPending((prev) => prev.filter((x) => x.id !== item.id));
      syncCollectedToLocalCaisse(item, item.paymentMode || 'Espèces');
    };

    const handleCancelled = (evt) => {
      if (!evt || (evt.doctorId && String(evt.doctorId) !== String(doctorId))) return;
      setPending((prev) => prev.filter((x) => x.id !== evt.id));
    };

    socket.on('checkout:created', handleCreated);
    socket.on('checkout:paid', handlePaid);
    socket.on('checkout:cancelled', handleCancelled);
    socket.on('connect', fetchPending);

    return () => {
      socket.off('checkout:created', handleCreated);
      socket.off('checkout:paid', handlePaid);
      socket.off('checkout:cancelled', handleCancelled);
      socket.off('connect', fetchPending);
    };
  }, [socket, doctorId, isSecretary, fetchPending]);

  const handleCollect = async (item, overrideMode = null, secretaryActs = [], paymentMeta = {}) => {
    if (!item || busyId) return;
    const mode = overrideMode || selectedModes[item.id] || 'Espèces';
    setBusyId(item.id);
    try {
      const res = await api.collectSecretaryCheckout(item.id, mode, secretaryActs, paymentMeta);
      const cleanSecActs = Array.isArray(secretaryActs)
        ? secretaryActs
            .filter((a) => a && String(a.label || '').trim())
            .map((a) => ({
              label: String(a.label).trim(),
              price: Math.max(0, Number(a.price) || 0),
              addedBy: 'SECRETARY'
            }))
        : [];
      const secSum = cleanSecActs.reduce((s, a) => s + a.price, 0);
      const baseExtraActs = Array.isArray(item.extraActs) ? item.extraActs : [];
      const mergedClientActs = [...baseExtraActs, ...cleanSecActs];
      const expectedTotal = Math.round((Number(item.total ?? 0) + secSum) * 100) / 100;
      const expectedActe = cleanSecActs.length > 0
        ? `${item.acte || 'Consultation'} + ${cleanSecActs.map((a) => a.label).join(' + ')}`
        : (item.acte || 'Consultation');

      const serverData = res?.data && typeof res.data === 'object' ? res.data : null;
      const serverAlreadyMerged = serverData
        && Array.isArray(serverData.extraActs)
        && serverData.extraActs.some((a) => a?.addedBy === 'SECRETARY');

      const resolvedCollector = serverData?.collectedBy || item.collectedBy || user?.name || 'Secrétariat';
      const resolvedPaid = serverData?.amountPaid !== undefined
        ? Number(serverData.amountPaid)
        : (paymentMeta?.amountPaid !== undefined ? Number(paymentMeta.amountPaid) : (mode === 'Impayé' ? 0 : expectedTotal));
      const resolvedRem = serverData?.remainingAmount !== undefined
        ? Number(serverData.remainingAmount)
        : Math.max(0, Math.round((expectedTotal - resolvedPaid) * 100) / 100);
      const resolvedPayStatus = serverData?.paymentStatus || (mode === 'Impayé' || (expectedTotal > 0 && resolvedPaid <= 0) ? 'UNPAID' : (resolvedRem > 0 ? 'PARTIAL' : 'PAID'));

      const collected = serverData
        ? {
            ...serverData,
            collectedBy: resolvedCollector,
            validatedBy: resolvedCollector,
            baseFee: serverData.baseFee ?? item.baseFee,
            extraActs: (cleanSecActs.length > 0 && !serverAlreadyMerged) ? mergedClientActs : (Array.isArray(serverData.extraActs) ? serverData.extraActs : mergedClientActs),
            acte: (cleanSecActs.length > 0 && !serverAlreadyMerged) ? expectedActe : (serverData.acte || expectedActe),
            total: (cleanSecActs.length > 0 && !serverAlreadyMerged) ? expectedTotal : Number(serverData.total ?? expectedTotal),
            partPatient: (cleanSecActs.length > 0 && !serverAlreadyMerged) ? expectedTotal : Number(serverData.partPatient ?? serverData.total ?? expectedTotal),
            amountPaid: resolvedPaid,
            remainingAmount: resolvedRem,
            paymentStatus: resolvedPayStatus,
            paymentDueDate: serverData.paymentDueDate || paymentMeta?.paymentDueDate || null,
            paymentMode: mode
          }
        : {
            ...item,
            collectedBy: resolvedCollector,
            validatedBy: resolvedCollector,
            extraActs: mergedClientActs,
            acte: expectedActe,
            total: expectedTotal,
            partPatient: expectedTotal,
            amountPaid: resolvedPaid,
            remainingAmount: resolvedRem,
            paymentStatus: resolvedPayStatus,
            paymentDueDate: paymentMeta?.paymentDueDate || null,
            status: 'PAID',
            paymentMode: mode
          };

      setPending((prev) => prev.filter((x) => x.id !== item.id));
      syncCollectedToLocalCaisse(collected, mode);
      const collectedAmount = Number(collected.total ?? expectedTotal);
      setToastMsg(
        resolvedPayStatus === 'PARTIAL'
          ? (isAr
            ? `تم استخلاص تسبيق: ${item.patientName} • ${resolvedPaid} / ${collectedAmount} ${currency} (الباقي ${resolvedRem})`
            : `Acompte encaissé : ${item.patientName} • ${resolvedPaid} / ${collectedAmount} ${currency} (Reste ${resolvedRem})`)
          : (isAr
            ? `تم التأكيد والاستخلاص: ${item.patientName} • ${collectedAmount} ${currency} (${mode})`
            : `Confirmé : ${item.patientName} • ${collectedAmount} ${currency} (${mode})`)
      );
      setTimeout(() => setToastMsg(''), 3800);
    } catch (err) {
      console.warn('Collect checkout error:', err);
    } finally {
      setBusyId(null);
    }
  };

  if (pending.length === 0 && !toastMsg) return null;
  if (typeof document === 'undefined') return null;

  const totalPendingAmount = pending.reduce(
    (sum, item) => sum + Number(item.total ?? 0),
    0
  );

  // For Doctor: keep ONLY the compact floating pill (image 2) — never expand into secretary encaissement card
  const showCompactPillOnly = !isSecretary || collapsed;

  const popupContent = (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className={`fixed bottom-4 sm:bottom-6 z-[90] flex flex-col gap-2.5 pointer-events-none max-w-[calc(100vw-2rem)] ${
        isAr ? 'left-4 sm:left-6 items-start' : 'right-4 sm:right-6 items-end'
      }`}
    >
      {/* Floating Glass Success Toast */}
      {toastMsg && (
        <div className="pointer-events-auto gpu-sheet px-4 py-3 rounded-2xl bg-emerald-600/95 dark:bg-emerald-900/95 backdrop-blur-xl border border-emerald-400/50 text-white text-xs font-extrabold flex items-center gap-2.5 shadow-[0_14px_34px_-8px_rgba(5,150,105,0.55)]">
          <div className="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-3.5 h-3.5 text-white" />
          </div>
          <span className="leading-snug">{toastMsg}</span>
        </div>
      )}

      {/* Floating Glass Checkout Popup */}
      {pending.length > 0 && (
        showCompactPillOnly ? (
          /* Minimized Floating Glass Pill (Doctor always sees this compact pill only) */
          <div
            role={isSecretary ? 'button' : undefined}
            tabIndex={isSecretary ? 0 : undefined}
            onClick={isSecretary ? () => setCollapsed(false) : undefined}
            onKeyDown={isSecretary ? (e) => { if (e.key === 'Enter' || e.key === ' ') setCollapsed(false); } : undefined}
            className={`pointer-events-auto gpu-sheet group flex items-center gap-3 pl-3 pr-4 py-2.5 rounded-full bg-white/90 dark:bg-[#081326]/92 backdrop-blur-2xl border border-teal-400/45 dark:border-teal-500/40 shadow-[0_18px_45px_-12px_rgba(3,43,67,0.35)] transition-all ${
              isSecretary ? 'hover:shadow-[0_22px_50px_-10px_rgba(0,168,150,0.45)] hover:-translate-y-0.5 cursor-pointer' : ''
            }`}
          >
            <div className="relative flex items-center justify-center w-9 h-9 rounded-full bg-gradient-to-br from-[#00A896] via-[#0086cd] to-indigo-600 text-white shadow-sm shrink-0">
              <span className="absolute inset-0 rounded-full bg-[#00A896]/40 animate-ping" />
              <BellRing className="w-4 h-4 relative z-10" />
            </div>
            <div className="text-start">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-black text-slate-900 dark:text-white">
                  {isSecretary
                    ? (isAr ? 'بانتظار الاستخلاص' : 'À encaisser')
                    : (isAr ? 'لدى السكرتارية' : 'En attente')}
                </span>
                <span className="px-1.5 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-black tabular-nums">
                  {pending.length}
                </span>
              </div>
              <div className="text-[11px] font-extrabold text-[#00A896] dark:text-teal-400 tabular-nums">
                {totalPendingAmount} {currency}
              </div>
            </div>
            {isSecretary && (
              <ChevronUp className="w-4 h-4 text-slate-400 group-hover:text-[#00A896] transition-colors ms-1" />
            )}
          </div>
        ) : (
          /* Expanded Floating Glass Card */
          <div className="pointer-events-auto gpu-sheet w-[calc(100vw-2rem)] sm:w-[440px] rounded-[28px] overflow-hidden bg-white/88 dark:bg-[#081326]/92 backdrop-blur-2xl border border-white/70 dark:border-slate-700/75 shadow-[0_24px_64px_-16px_rgba(3,43,67,0.32),0_0_0_1px_rgba(0,168,150,0.16)] dark:shadow-[0_28px_70px_-14px_rgba(0,0,0,0.75),0_0_0_1px_rgba(45,212,191,0.16)]">
            {/* Luminous Top Accent Bar */}
            <div className="h-1.5 w-full bg-gradient-to-r from-[#00A896] via-[#0086cd] to-indigo-500" />

            {/* Popup Header */}
            <div className="px-4 pt-3.5 pb-3 flex items-center justify-between gap-2.5 border-b border-slate-200/70 dark:border-slate-800/80 bg-gradient-to-b from-slate-50/70 to-transparent dark:from-white/[0.03] dark:to-transparent">
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative w-10 h-10 rounded-2xl bg-gradient-to-br from-[#00A896] via-[#0086cd] to-indigo-600 text-white flex items-center justify-center shadow-md shadow-teal-500/25 shrink-0">
                  <span className="absolute -inset-0.5 rounded-2xl bg-[#00A896]/30 animate-pulse" />
                  <BellRing className="w-4.5 h-4.5 relative z-10" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-[13px] sm:text-sm font-black text-slate-900 dark:text-white truncate">
                      {isSecretary
                        ? (isAr ? 'مستحقات بانتظار الاستخلاص' : 'À Encaisser au Comptoir')
                        : (isAr ? 'في انتظار السكرتارية' : 'En attente au Secrétariat')}
                    </h3>
                    <span className="px-2 py-0.5 rounded-full bg-indigo-600/12 dark:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20 text-[10px] font-black tabular-nums shrink-0">
                      {pending.length}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold truncate mt-0.5 flex items-center gap-1.5">
                    <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                    <span className="truncate">
                      {isSecretary
                        ? (isAr ? 'مرسل مباشرة من مكتب الطبيب' : 'Envoyé en direct par le médecin')
                        : (isAr ? 'يختفي تلقائياً بعد الاستخلاص' : 'Synchronisé en direct avec le comptoir')}
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {pending.length > 1 && (
                  <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-xl bg-teal-500/10 dark:bg-teal-400/15 border border-teal-500/20 text-[11px] font-black text-[#008f80] dark:text-teal-300 tabular-nums">
                    {totalPendingAmount} {currency}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setCollapsed(true)}
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
                  title={isAr ? 'تصغير' : 'Réduire'}
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Pending Checkouts List */}
            <div className="p-3.5 space-y-3 max-h-[68vh] overflow-y-auto">
              {pending.map((item) => {
                const currentMode = selectedModes[item.id] || 'Espèces';
                const isBusy = busyId === item.id;
                const displayAmount = Number(item.total ?? 0);
                const createdTime = formatShortTime(item.createdAt);

                return (
                  <div
                    key={item.id}
                    onClick={() => setDetailItem(item)}
                    title={isAr ? 'انقر لعرض التفاصيل أو إضافة عناية' : 'Cliquer pour voir les détails ou ajouter un soin'}
                    className="group relative p-3.5 rounded-2xl bg-white/95 dark:bg-slate-900/80 border border-slate-200/85 dark:border-slate-800 shadow-[0_6px_20px_-8px_rgba(15,23,42,0.12)] hover:border-teal-400/80 dark:hover:border-teal-500/60 transition-all flex flex-col gap-3 cursor-pointer"
                  >
                    {/* Patient Identity */}
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-teal-500/15 via-cyan-500/15 to-indigo-500/20 dark:from-teal-500/25 dark:to-indigo-500/25 border border-teal-500/25 text-[#032b43] dark:text-teal-200 font-black text-xs flex items-center justify-center shrink-0">
                          {getInitials(item.patientName)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-sm font-black text-slate-900 dark:text-white truncate">
                              {item.patientName}
                            </span>
                            {item.isFreeControl && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 text-[10px] font-black">
                                <Sparkles className="w-2.5 h-2.5" />
                                {isAr ? 'مراقبة مجانية' : 'Contrôle gratuit'}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 mt-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            <span className="truncate">{item.acte || 'Consultation'}</span>
                            {createdTime && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] text-slate-400 shrink-0 tabular-nums">
                                <Clock className="w-2.5 h-2.5" />
                                {createdTime}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Elevated Amount Summary Strip */}
                    <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-slate-900 via-[#032b43] to-[#004e64] dark:from-slate-800/95 dark:via-[#0b2239] dark:to-[#0d3b4c] text-white shadow-inner">
                      <div className="min-w-0">
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-teal-200/85">
                          {isAr ? 'المبلغ المطلوب' : 'Montant à régler'}
                        </span>
                      </div>
                      <div className="text-end shrink-0">
                        <span className="text-lg font-black tracking-tight tabular-nums">
                          {displayAmount}
                        </span>
                        <span className="text-xs font-extrabold text-teal-300 ms-1">
                          {currency}
                        </span>
                      </div>
                    </div>

                    {/* Administrative Note from Doctor */}
                    {item.noteForSecretary && (
                      <div className="px-3 py-2 rounded-xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 text-amber-900 dark:text-amber-200 text-[11px] font-bold flex items-start gap-2">
                        <MessageSquare className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                        <span className="leading-snug">{item.noteForSecretary}</span>
                      </div>
                    )}

                    {/* Payment Mode Segmented Picker */}
                    <div
                      className="grid grid-cols-4 gap-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {MODES.map((m) => {
                        const Icon = m.icon;
                        const active = currentMode === m.id;
                        const isUnpaid = m.id === 'Impayé';
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedModes((prev) => ({ ...prev, [item.id]: m.id }));
                            }}
                            className={`px-1.5 py-2 rounded-xl text-[10.5px] font-extrabold border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                              active
                                ? (isUnpaid
                                  ? 'bg-amber-500 text-white border-amber-500 shadow-sm shadow-amber-500/30'
                                  : 'bg-[#00A896] text-white border-[#00A896] shadow-sm shadow-teal-500/30')
                                : 'bg-slate-50/90 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-slate-200/90 dark:border-slate-700/80 hover:border-teal-400/70 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate max-w-full">{isAr ? m.labelAr : m.labelFr}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* 1-Click Primary Confirm Button */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCollect(item);
                      }}
                      disabled={isBusy}
                      className={`w-full py-2.5 px-4 rounded-xl text-white text-xs font-black flex items-center justify-center gap-2 shadow-md cursor-pointer active:scale-[0.98] transition-all disabled:opacity-55 ${
                        currentMode === 'Impayé'
                          ? 'bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 shadow-amber-500/25'
                          : 'bg-gradient-to-r from-emerald-500 via-[#00A896] to-[#028090] hover:from-emerald-600 hover:via-[#008f80] hover:to-[#026c7a] shadow-teal-500/25'
                      }`}
                    >
                      {isBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                      )}
                      <span className="tabular-nums">
                        {isBusy
                          ? (isAr ? 'جاري التأكيد...' : 'Confirmation...')
                          : currentMode === 'Impayé'
                            ? (isAr ? `تأكيد غير مدفوع · ${displayAmount} ${currency}` : `Confirmer impayé · ${displayAmount} ${currency}`)
                            : (isAr ? `تأكيد · ${displayAmount} ${currency}` : `Confirmer · ${displayAmount} ${currency}`)}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )
      )}
    </div>
  );

  return (
    <>
      {createPortal(popupContent, document.body)}
      <SecretaryCheckoutDetailModal
        item={detailItem}
        initialMode={detailItem ? (selectedModes[detailItem.id] || 'Espèces') : 'Espèces'}
        onClose={() => setDetailItem(null)}
        onConfirm={(it, mode, secActs, paymentMeta) => handleCollect(it, mode, secActs, paymentMeta)}
      />
    </>
  );
}
