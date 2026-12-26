import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  DoorOpen,
  User,
  Clock,
  Phone,
  Stethoscope,
  FileText,
  Folder,
  Syringe,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  RefreshCw,
  Save,
  Zap,
  HeartPulse,
  ClipboardList,
  ArrowRight
} from 'lucide-react';
import api from '../../services/api';
import { useLanguage } from '../../context/LanguageContext';
import { useSocket } from '../../context/SocketContext';
import VoiceMicButton from '../common/VoiceMicButton';
import CompleteSessionModal from './CompleteSessionModal';
import QuickCertificateModal from './QuickCertificateModal';
import QuickPrescriptionModal from './QuickPrescriptionModal';
import { resolvePatientName, resolveActName, getSmartInitials } from '../../utils/i18nHelper';

const QUICK_VITAL_CHIPS = [
  { id: 'ta', label: 'TA: 12/8 ', text: 'TA: 12/8 cmHg · ' },
  { id: 'temp', label: 'T°: 37°C', text: 'T°: 37.0°C · ' },
  { id: 'poids', label: 'Poids', text: 'Poids: __ kg · ' },
  { id: 'gly', label: 'Glycémie', text: 'Glycémie: __ g/L · ' },
  { id: 'spo2', label: 'SpO2', text: 'SpO2: 98% · ' }
];

const POST_VISIT_PRESETS = [
  { id: 'Injection IM / IV', icon: '💉', fr: 'Injection', ar: 'حقنة' },
  { id: 'Pansement', icon: '🩹', fr: 'Pansement', ar: 'تضميد' },
  { id: 'Prise de Tension (TA)', icon: '🩺', fr: 'Contrôle TA', ar: 'قياس الضغط' },
  { id: 'Aérosol / Nébuliseur', icon: '💨', fr: 'Aérosol', ar: 'جلسة بخار' },
  { id: 'Glycémie Capillaire', icon: '🩸', fr: 'Glycémie', ar: 'تحليل السكري' },
  { id: 'CNAM / Document', icon: '📄', fr: 'CNAM / Doc', ar: 'الكنام / وثيقة' }
];

function normalizePhone8(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.length >= 8 ? digits.slice(-8) : digits;
}

function getTodayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getInitials(name = '') {
  const clean = String(name || 'P').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}

function formatTimer(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function DoctorBureauTab({
  doctorId = 'doc-1',
  doctorName = 'Dr. Selim Ben Ali',
  doctorSpecialty = '',
  doctorProfile = null,
  queue = [],
  currentPatient = '',
  onCallPatient,
  onEndConsultation,
  playChime,
  onSelectTab,
  onOpenPatientEhr
}) {
  const { lang } = useLanguage();
  const isAr = lang === 'ar';
  const { socket } = useSocket() || {};
  const docKey = doctorId || 'doc-1';

  const [appointments, setAppointments] = useState(Array.isArray(queue) ? queue : []);
  const [queueItems, setQueueItems] = useState(Array.isArray(queue) ? queue : []);
  const [intercomItems, setIntercomItems] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [activeAptOverride, setActiveAptOverride] = useState(null);
  const [bureauClearedAt, setBureauClearedAt] = useState(0);
  const [finishedIdsLocal, setFinishedIdsLocal] = useState(() => new Set());
  const [startedAtMs, setStartedAtMs] = useState(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  // Quick consultation note (Option A)
  const [consultNote, setConsultNote] = useState('');
  const [noteSavedForId, setNoteSavedForId] = useState(null);

  // Post-visit nurse presets (Column 3)
  const [postVisitPresets, setPostVisitPresets] = useState([]);
  const [postVisitNote, setPostVisitNote] = useState('');

  // CompleteSessionModal state
  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const autoCallNextRef = useRef(false);
  const [toast, setToast] = useState(null);

  const showToast = useCallback((msg, tone = 'emerald') => {
    setToast({ msg, tone, ts: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  // Sync queue prop from DoctorDashboardPage (live api.getQueue)
  useEffect(() => {
    if (Array.isArray(queue)) {
      setQueueItems(queue);
    }
  }, [queue]);

  const todayIso = getTodayIso();

  const fetchLiveData = useCallback(async (silent = true) => {
    if (!docKey) return;
    if (!silent) setRefreshing(true);
    try {
      const [queueRes, aptRes, icRes] = await Promise.all([
        api.getQueue(docKey).catch(() => null),
        api.getAppointments({ doctorId: docKey, date: todayIso }).catch(() => null),
        api.getCabinetIntercom(docKey).catch(() => null)
      ]);
      const qList = queueRes?.appointments || queueRes?.data || queueRes?.queue || [];
      if (Array.isArray(qList)) {
        setQueueItems(qList);
      }
      if (aptRes?.success && Array.isArray(aptRes.data)) {
        setAppointments(aptRes.data);
      }
      if (icRes?.success && Array.isArray(icRes.data)) {
        setIntercomItems(icRes.data);
      }
    } finally {
      if (!silent) setRefreshing(false);
    }
  }, [docKey, todayIso]);

  useEffect(() => {
    fetchLiveData(true);
  }, [fetchLiveData]);

  // Real-time Socket.IO sync
  useEffect(() => {
    if (!socket || !docKey) return;
    const refresh = () => fetchLiveData(true);
    const onIcCreated = (item) => {
      if (item && String(item.doctorId) === String(docKey)) {
        setIntercomItems((prev) => (prev.some((x) => x.id === item.id) ? prev : [item, ...prev]));
      }
    };
    const onIcUpdated = (item) => {
      if (item && String(item.doctorId) === String(docKey)) {
        setIntercomItems((prev) => prev.map((x) => (x.id === item.id ? item : x)));
      }
    };
    socket.on('appointment:new', refresh);
    socket.on('appointment:updated', refresh);
    socket.on('appointment:cancelled', refresh);
    socket.on('queue:update', refresh);
    socket.on('queue:updated', refresh);
    socket.on('intercom:created', onIcCreated);
    socket.on('intercom:updated', onIcUpdated);
    return () => {
      socket.off('appointment:new', refresh);
      socket.off('appointment:updated', refresh);
      socket.off('appointment:cancelled', refresh);
      socket.off('queue:update', refresh);
      socket.off('queue:updated', refresh);
      socket.off('intercom:created', onIcCreated);
      socket.off('intercom:updated', onIcUpdated);
    };
  }, [socket, docKey, fetchLiveData]);

  // Derive active consultation patient & live DB waiting room STRICTLY for TODAY
  const { activePatient, waitingList } = useMemo(() => {
    // Load completed IDs so finished sessions never resurrect
    const completedIds = new Set(finishedIdsLocal);
    try {
      const raw = localStorage.getItem(`sahatn_completed_sessions_${docKey}`);
      if (raw) {
        const list = JSON.parse(raw);
        if (Array.isArray(list)) {
          list.forEach((item) => {
            if (item?.appointmentId) completedIds.add(String(item.appointmentId));
            if (item?.recuId && !String(item.recuId).startsWith('REC-00')) completedIds.add(String(item.recuId));
            if (item?.id && !String(item.id).startsWith('SNC-')) completedIds.add(String(item.id));
          });
        }
      }
    } catch {}

    const isDoneStatus = (st, stage) =>
      ['COMPLETED', 'TERMINE', 'TERMINÉ', 'DONE', 'CANCELLED', 'ANNULE', 'ANNULÉ'].includes(st) ||
      ['TERMINE', 'TERMINÉ', 'CANCELLED'].includes(stage);

    const isItemDone = (a) => {
      const st = String(a?.status || '').toUpperCase();
      const stage = String(a?.stage || '').toUpperCase();
      if (isDoneStatus(st, stage)) return true;
      const ids = [a?.id, a?.uuid, a?.appointmentId].filter(Boolean).map(String);
      return ids.some((id) => completedIds.has(id));
    };

    // Merge live DB queue (api.getQueue) + today's DB appointments
    const mergedById = new Map();
    const ingest = (list) => {
      (Array.isArray(list) ? list : []).forEach((a) => {
        if (!a) return;
        const aDoc = a.doctorId || a.doctor_id;
        if (aDoc && String(aDoc) !== String(docKey)) return;
        const key = String(a.appointmentId || a.id || a.uuid || '');
        if (!key) return;
        const prev = mergedById.get(key) || {};
        mergedById.set(key, { ...prev, ...a });
      });
    };
    ingest(appointments);
    ingest(queueItems);

    const allTodayDb = Array.from(mergedById.values()).filter((a) => {
      if (isItemDone(a)) return false;
      const iso = a.dateIso || a.date_iso || (a.createdAt ? String(a.createdAt).slice(0, 10) : '');
      return !iso || iso === todayIso;
    });

    // 1. Active patient in Bureau
    let active = activeAptOverride;
    if (!active && !bureauClearedAt) {
      active = allTodayDb.find((a) => {
        const st = String(a.status || '').toUpperCase();
        const stage = String(a.stage || '').toUpperCase();
        return st === 'EN_BUREAU' || st === 'IN_CONSULTATION' || st === 'IN_PROGRESS' || stage === 'EN_CONSULTATION';
      }) || null;
    }
    if (!active && !bureauClearedAt && currentPatient) {
      const normCur = String(currentPatient).trim().toLowerCase();
      active = allTodayDb.find(
        (a) => String(a.patientName || a.patient || a.name || '').trim().toLowerCase() === normCur
      ) || {
        id: `cur-${normCur}`,
        patientName: currentPatient,
        patientPhone: '',
        time: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
        motif: `Consultation ${doctorSpecialty || ''}`.trim()
      };
    }

    // 2. Live Salle d'Attente: STRICTLY patients checked into waiting room TODAY (DB EN_ATTENTE / SALLE_D_ATTENTE / ARRIVE + daily Pointage cache)
    const activeIds = new Set([active?.id, active?.uuid, active?.appointmentId].filter(Boolean).map(String));
    const activeNameNorm = String(active?.patientName || active?.patient || active?.name || '').trim().toLowerCase();

    const waitMap = new Map();
    const addWaiter = (w) => {
      if (!w) return;
      if (isItemDone(w)) return;
      const wid = String(w.appointmentId || w.id || w.uuid || '');
      const wName = String(w.patientName || w.patient || w.name || '').trim();
      if (!wName) return;
      if (wid && activeIds.has(wid)) return;
      if (activeNameNorm && wName.toLowerCase() === activeNameNorm) return;
      const mapKey = wid || `${wName.toLowerCase()}_${w.time || ''}`;
      if (!waitMap.has(mapKey)) {
        waitMap.set(mapKey, {
          ...w,
          id: w.id || w.appointmentId || mapKey,
          appointmentId: w.appointmentId || w.id || null,
          patientName: wName,
          patientPhone: w.patientPhone || w.phone || '',
          time: w.time || '10:00',
          motif: w.motif || w.act || w.acte || w.type || `Consultation ${doctorSpecialty || ''}`.trim()
        });
      }
    };

    // Live DB waiting room entries (strictly waiting-room statuses/stages for TODAY)
    allTodayDb.forEach((a) => {
      const st = String(a.status || '').toUpperCase();
      const stage = String(a.stage || '').toUpperCase();
      const isWaitingRoom =
        st === 'EN_ATTENTE' ||
        st === 'WAITING' ||
        stage === 'SALLE_D_ATTENTE' ||
        stage === 'ARRIVE' ||
        stage === 'EN_ATTENTE';
      if (isWaitingRoom) addWaiter(a);
    });

    // Also include today's daily Pointage Comptoir cache (synced with DoctorAgendaTab)
    try {
      const waitKey = `sahatn_waiting_patients_${docKey}_${todayIso}`;
      const cachedWait = JSON.parse(localStorage.getItem(waitKey) || '[]');
      if (Array.isArray(cachedWait)) {
        cachedWait.forEach((p) => addWaiter(p));
      }
    } catch {}

    // FIFO order by check-in createdAt / appointment time
    const finalWaiting = Array.from(waitMap.values()).sort((a, b) => {
      const ca = a.createdAt || a.created_at || '';
      const cb = b.createdAt || b.created_at || '';
      if (ca && cb && ca !== cb) return String(ca).localeCompare(String(cb));
      return String(a.time || '09:00').localeCompare(String(b.time || '09:00'));
    });

    return { activePatient: active, waitingList: finalWaiting };
  }, [appointments, queueItems, docKey, activeAptOverride, bureauClearedAt, finishedIdsLocal, currentPatient, doctorSpecialty, todayIso]);

  // Live consultation timer
  useEffect(() => {
    if (!activePatient) {
      setStartedAtMs(null);
      setElapsedSec(0);
      return;
    }
    const baseMs = activePatient.calledAt
      ? new Date(activePatient.calledAt).getTime()
      : (startedAtMs || Date.now());
    const validMs = Number.isFinite(baseMs) ? baseMs : Date.now();
    if (!startedAtMs) setStartedAtMs(validMs);

    const tick = () => setElapsedSec(Math.max(0, Math.floor((Date.now() - validMs) / 1000)));
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [activePatient?.id, activePatient?.patientName]);

  // Auto-load EHR patient profile & recent records by mobile phone (fallback name)
  const [ehrTick, setEhrTick] = useState(0);
  const { ehrPatient, ehrRecords } = useMemo(() => {
    if (!activePatient) return { ehrPatient: null, ehrRecords: [] };
    try {
      const pName = String(activePatient.patientName || activePatient.patient || activePatient.name || '').trim().toLowerCase();
      const pPhone8 = normalizePhone8(activePatient.patientPhone || activePatient.phone || '');
      const rawPatients = localStorage.getItem(`sahatn_doctor_ehr_patients_${docKey}`);
      const rawRecords = localStorage.getItem(`sahatn_doctor_ehr_records_${docKey}`);
      const patientsList = rawPatients ? JSON.parse(rawPatients) : [];
      const recordsMap = rawRecords ? JSON.parse(rawRecords) : {};

      const matched = Array.isArray(patientsList)
        ? patientsList.find((p) => {
            if (pPhone8 && normalizePhone8(p?.phone || p?.telephone) === pPhone8) return true;
            if (pName && String(p?.name || '').trim().toLowerCase() === pName) return true;
            return false;
          }) || null
        : null;

      const recs = matched && Array.isArray(recordsMap[matched.id]) ? recordsMap[matched.id] : [];
      return { ehrPatient: matched, ehrRecords: recs };
    } catch {
      return { ehrPatient: null, ehrRecords: [] };
    }
  }, [activePatient, docKey, ehrTick]);

  // Helper: Find completed nurse vitals / intercom notes for a given patient
  const getNurseVitalsForPatient = useCallback((pName, pPhone) => {
    const nNorm = String(pName || '').trim().toLowerCase();
    const ph8 = normalizePhone8(pPhone);
    return intercomItems.filter((it) => {
      if (it.kind !== 'TASK') return false;
      const itName = String(it.patientName || '').trim().toLowerCase();
      const itPh8 = normalizePhone8(it.patientPhone);
      const matches = (ph8 && itPh8 && ph8 === itPh8) || (nNorm && itName && itName === nNorm);
      return matches && (it.secretaryNote || it.status === 'DONE');
    });
  }, [intercomItems]);

  const activePatientName = activePatient
    ? (activePatient.patientName || activePatient.patient || activePatient.name || 'Patient')
    : '';
  const activePatientPhone = activePatient
    ? (activePatient.patientPhone || activePatient.phone || ehrPatient?.phone || '')
    : '';

  const activeVitals = useMemo(
    () => (activePatient ? getNurseVitalsForPatient(activePatientName, activePatientPhone) : []),
    [activePatient, activePatientName, activePatientPhone, getNurseVitalsForPatient]
  );

  // 30-Second Clinical Cockpit modals & Last Prescription auto-detection
  const [showCertModal, setShowCertModal] = useState(false);
  const [showQuickRxModal, setShowQuickRxModal] = useState(false);
  const [autoRenewRx, setAutoRenewRx] = useState(false);
  const [lastPrescription, setLastPrescription] = useState(null);
  const [quickFeedback, setQuickFeedback] = useState('');

  const showQuickBanner = useCallback((msg) => {
    setQuickFeedback(msg);
    setTimeout(() => setQuickFeedback(''), 4000);
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!activePatient) {
      setLastPrescription(null);
      return;
    }
    const pId = activePatient.patientId || activePatient.bookerId || null;
    const pNameLower = String(activePatientName || '').trim().toLowerCase();

    api.getPrescriptions(pId ? { patientId: pId } : { doctorId: docKey })
      .then((res) => {
        if (cancelled) return;
        const list = res?.data || res?.prescriptions || [];
        if (!Array.isArray(list) || list.length === 0) {
          setLastPrescription(null);
          return;
        }
        const matched = list.find((rx) => {
          if (pId && rx.patientId && String(rx.patientId) === String(pId)) return true;
          const rxName = String(rx.patientName || '').trim().toLowerCase();
          return Boolean(pNameLower && rxName && (rxName === pNameLower || rxName.includes(pNameLower) || pNameLower.includes(rxName)));
        });
        setLastPrescription(matched || null);
      })
      .catch(() => {
        if (!cancelled) setLastPrescription(null);
      });

    return () => { cancelled = true; };
  }, [activePatient?.id, activePatient?.patientId, activePatientName, docKey]);

  // Column 1 Action: Bring patient into Doctor's Bureau
  const handleEnterBureau = useCallback(async (apt) => {
    if (!apt) return;
    if (playChime) playChime();
    const pName = apt.patientName || apt.patient || apt.name || 'Patient';
    const nowHM = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    const calledIso = new Date().toISOString();
    const updatedApt = {
      ...apt,
      status: 'EN_BUREAU',
      stage: 'EN_CONSULTATION',
      callTime: nowHM,
      calledAt: calledIso
    };
    setBureauClearedAt(0);
    setActiveAptOverride(updatedApt);
    setStartedAtMs(Date.now());
    setConsultNote('');
    setNoteSavedForId(null);
    setPostVisitPresets([]);
    setPostVisitNote('');

    // Remove from today's local waiting list cache so Agenda & Bureau stay 100% synced
    const aptId = apt.appointmentId || apt.id || apt.uuid;
    try {
      const waitKey = `sahatn_waiting_patients_${docKey}_${todayIso}`;
      const cachedWait = JSON.parse(localStorage.getItem(waitKey) || '[]');
      if (Array.isArray(cachedWait)) {
        const nextWait = cachedWait.filter((w) => {
          const wId = String(w?.appointmentId || w?.id || '');
          const wName = String(w?.name || w?.patientName || '').trim().toLowerCase();
          if (aptId && wId && wId === String(aptId)) return false;
          if (wName && wName === pName.trim().toLowerCase()) return false;
          return true;
        });
        localStorage.setItem(waitKey, JSON.stringify(nextWait));
      }
    } catch {}

    if (typeof onCallPatient === 'function') {
      onCallPatient(pName);
    }

    if (aptId && !String(aptId).startsWith('cur-')) {
      setAppointments((prev) =>
        prev.map((x) => (String(x.id || x.uuid) === String(aptId) ? updatedApt : x))
      );
      setQueueItems((prev) =>
        prev.map((x) => (String(x.appointmentId || x.id || x.uuid) === String(aptId) ? updatedApt : x))
      );
      await api.updateAppointment(aptId, {
        status: 'EN_BUREAU',
        stage: 'EN_CONSULTATION',
        callTime: nowHM,
        calledAt: calledIso,
        patientName: pName,
        patient: pName,
        doctorId: docKey
      }).catch(() => null);
    }
    showToast(
      isAr ? `تم استدعاء ${pName} للدخول إلى مكتب الطبيب` : `${pName} appelé(e) — entré(e) au bureau`,
      'teal'
    );
  }, [playChime, onCallPatient, docKey, todayIso, isAr, showToast]);

  // Column 2 Action: Save quick consultation note into patient's EHR
  const handleSaveQuickEhrNote = () => {
    if (!activePatient || !consultNote.trim()) return;
    try {
      const patientsKey = `sahatn_doctor_ehr_patients_${docKey}`;
      const recordsKey = `sahatn_doctor_ehr_records_${docKey}`;
      const patientsList = JSON.parse(localStorage.getItem(patientsKey) || '[]');
      const recordsMap = JSON.parse(localStorage.getItem(recordsKey) || '{}');

      let targetPatient = ehrPatient;
      if (!targetPatient) {
        targetPatient = {
          id: `PAT-${Date.now()}`,
          name: activePatientName,
          phone: activePatientPhone,
          age: activePatient.age || '',
          gender: activePatient.gender || '',
          bloodGroup: '',
          allergies: [],
          cnamNumber: activePatient.cnamCarnet || activePatient.cnamNumber || '',
          createdAt: new Date().toISOString()
        };
        patientsList.unshift(targetPatient);
        localStorage.setItem(patientsKey, JSON.stringify(patientsList));
      }

      const newRecord = {
        id: `REC-${Date.now()}`,
        date: new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' }),
        type: 'Consultation Bureau',
        title: activePatient.motif || activePatient.acte || 'Consultation médicale',
        summary: consultNote.trim(),
        doctor: doctorName,
        createdAt: new Date().toISOString()
      };

      const prevRecs = Array.isArray(recordsMap[targetPatient.id]) ? recordsMap[targetPatient.id] : [];
      recordsMap[targetPatient.id] = [newRecord, ...prevRecs];
      localStorage.setItem(recordsKey, JSON.stringify(recordsMap));

      setNoteSavedForId(activePatient.id || activePatientName);
      setConsultNote('');
      setEhrTick((v) => v + 1);
      showToast(isAr ? 'تم حفظ الملاحظة في الملف الطبي' : 'Note enregistrée dans le Dossier Médical (EHR)', 'emerald');
    } catch {
      showToast(isAr ? 'تعذر حفظ الملاحظة' : "Erreur lors de l'enregistrement de la note", 'rose');
    }
  };

  // Send selected post-visit nurse care presets if any
  const dispatchPostVisitCareIfAny = async (pName, pPhone, aptId) => {
    if (postVisitPresets.length === 0 && !postVisitNote.trim()) return;
    try {
      await api.createCabinetIntercomItem({
        doctorId: docKey,
        kind: 'TASK',
        patientName: pName,
        patientPhone: pPhone,
        appointmentId: aptId,
        presets: postVisitPresets,
        message: postVisitNote.trim(),
        timing: 'AFTER',
        priority: 'NORMAL'
      });
    } catch {}
  };

  // Finalize consultation (shared for Direct Collect & Send to Secretary)
  const finalizeBureauSession = async (billing, sentToSecretary = false) => {
    const target = activePatient;
    if (!target) return;
    const pName = target.patientName || target.patient || target.name || 'Patient';
    const pPhone = target.patientPhone || target.phone || ehrPatient?.phone || '';
    const aptId = target.id || target.uuid || null;
    const isRealApt = aptId && !String(aptId).startsWith('cur-');

    // 1. Send optional post-visit nurse task
    await dispatchPostVisitCareIfAny(pName, pPhone, isRealApt ? aptId : null);

    // 2. If sent to secretary, create checkout handoff
    if (sentToSecretary) {
      await api.createSecretaryCheckout({
        doctorId: docKey,
        appointmentId: isRealApt ? aptId : null,
        patientName: pName,
        patientPhone: pPhone,
        acte: billing.acte,
        baseFee: billing.baseFee,
        extraActs: billing.extraActs || [],
        total: billing.total,
        cnam: Boolean(billing.cnam),
        partCnam: billing.partCnam || 0,
        partPatient: billing.total,
        isFreeControl: Boolean(billing.isFreeControl),
        noteForSecretary: billing.noteForSecretary || ''
      });
    }

    // 3. Mark appointment TERMINE in backend
    const nowIso = new Date().toISOString();
    if (isRealApt) {
      await api.updateAppointment(aptId, {
        status: 'TERMINE',
        stage: 'TERMINE',
        completedAt: nowIso,
        acte: billing.acte,
        baseFee: billing.baseFee,
        extraActs: billing.extraActs || [],
        total: billing.total,
        partPatient: billing.total,
        partCnam: billing.partCnam || 0,
        mode: sentToSecretary ? 'En attente Secrétariat' : (billing.mode || 'Espèces'),
        paymentStatus: sentToSecretary ? 'PENDING' : (billing.mode === 'Impayé' ? 'UNPAID' : 'PAID'),
        paid: !sentToSecretary && billing.mode !== 'Impayé',
        doctorId: docKey
      }).catch(() => null);
    }

    // 4. Sync local completed sessions cache
    try {
      const sessKey = `sahatn_completed_sessions_${docKey}`;
      const prev = JSON.parse(localStorage.getItem(sessKey) || '[]');
      const todayDMY = new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
      prev.unshift({
        id: `SNC-${Date.now()}`,
        appointmentId: isRealApt ? aptId : null,
        recuId: isRealApt ? aptId : `REC-${Date.now()}`,
        doctorId: docKey,
        doctor: doctorName,
        date: todayDMY,
        dateIso: todayIso,
        heure: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
        patient: pName,
        telephone: pPhone,
        acte: billing.acte || 'Consultation',
        baseFee: billing.baseFee,
        extraActs: billing.extraActs || [],
        isFreeControl: Boolean(billing.isFreeControl),
        total: billing.total,
        partPatient: billing.total,
        partCnam: billing.partCnam || 0,
        mode: sentToSecretary ? 'En attente Secrétariat' : (billing.mode || 'Espèces'),
        paid: !sentToSecretary && billing.mode !== 'Impayé',
        paymentStatus: sentToSecretary ? 'PENDING' : (billing.mode === 'Impayé' ? 'UNPAID' : 'PAID'),
        validatedBy: sentToSecretary ? '' : doctorName,
        collectedBy: sentToSecretary ? '' : doctorName,
        completedAt: nowIso
      });
      localStorage.setItem(sessKey, JSON.stringify(prev.slice(0, 200)));
    } catch {}

    // 5. Clear active patient strictly so bureau becomes empty (unless Terminer & Appeler Suivant was clicked)
    if (isRealApt) {
      setFinishedIdsLocal((prev) => {
        const next = new Set(prev);
        next.add(String(aptId));
        return next;
      });
    }
    setAppointments((prev) =>
      prev.map((x) => (isRealApt && String(x.id || x.uuid) === String(aptId) ? { ...x, status: 'COMPLETED', stage: 'TERMINE' } : x))
    );
    setQueueItems((prev) =>
      prev.map((x) => (isRealApt && String(x.appointmentId || x.id || x.uuid) === String(aptId) ? { ...x, status: 'COMPLETED', stage: 'TERMINE' } : x))
    );
    setActiveAptOverride(null);
    setBureauClearedAt(Date.now());
    setPostVisitPresets([]);
    setPostVisitNote('');
    setConsultNote('');
    if (typeof onEndConsultation === 'function') onEndConsultation();

    showToast(
      sentToSecretary
        ? (isAr ? `تم إنهاء الفحص وإرسال المستحقات للسكرتيرة (${pName})` : `Séance terminée — bureau libéré (${pName})`)
        : (isAr ? `تم إنهاء الفحص وإفراغ المكتب (${pName})` : `Séance terminée — bureau libéré (${pName})`),
      'emerald'
    );

    if (autoCallNextRef.current && waitingList.length > 0) {
      autoCallNextRef.current = false;
      const nextUp = waitingList[0];
      setTimeout(() => {
        handleEnterBureau(nextUp);
      }, 350);
    } else {
      autoCallNextRef.current = false;
    }
  };

  const nextPatient = waitingList[0] || null;
  const remainingQueue = waitingList.slice(1);
  const nextPatientVitals = nextPatient
    ? getNurseVitalsForPatient(
        nextPatient.patientName || nextPatient.patient || nextPatient.name,
        nextPatient.patientPhone || nextPatient.phone
      )
    : [];

  const activeAllergies = Array.isArray(ehrPatient?.allergies)
    ? ehrPatient.allergies.filter(Boolean)
    : (typeof ehrPatient?.allergies === 'string' && ehrPatient.allergies.trim()
        ? ehrPatient.allergies.split(',').map((s) => s.trim()).filter(Boolean)
        : []);

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="space-y-4 pb-20 animate-in fade-in duration-200">
      {/* Live Feedback Toast */}
      {toast && (
        <div
          className={`px-4 py-3 rounded-2xl text-white text-xs sm:text-sm font-black shadow-lg flex items-center justify-between gap-2 ${
            toast.tone === 'rose' ? 'bg-rose-600' : toast.tone === 'teal' ? 'bg-[#00A896]' : 'bg-emerald-600'
          }`}
        >
          <span>{toast.msg}</span>
          <button type="button" onClick={() => setToast(null)} className="cursor-pointer opacity-80 hover:opacity-100">✕</button>
        </div>
      )}

      {/* Cockpit Top Strip */}
      <div data-tour="bureau-header" className="bg-white dark:bg-[#0c162d] rounded-3xl px-5 py-3.5 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#00A896] to-[#0086cd] text-white flex items-center justify-center shadow-sm">
            <Stethoscope className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <span>{isAr ? 'مكتب الطبيب — قاعة الفحص' : 'Bureau Docteur — Cockpit de Consultation'}</span>
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">
              {isAr
                ? 'إدارة سريعة ومباشرة للمريض التالي، ملف المريض الحالي وإنهاء الحصة'
                : 'Appelez le patient suivant, consultez son profil clinique et clôturez la séance depuis un seul écran.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => fetchLiveData(false)}
          className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>{isAr ? 'تحديث' : 'Actualiser'}</span>
        </button>
      </div>

      {/* ════════════════ 3 VERTICAL COLUMNS COCKPIT ════════════════ */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">

        {/* ════════ PART 1 (LEFT - 3 COLS): SALLE D'ATTENTE — PROCHAIN PATIENT ════════ */}
        <section data-tour="bureau-waiting" className="lg:col-span-3 bg-white dark:bg-[#0c162d] rounded-3xl p-4 sm:p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse" />
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                {isAr ? 'قاعة الانتظار' : "Salle d'Attente"}
              </h3>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[11px] font-black">
              {waitingList.length}
            </span>
          </div>

          {/* Featured #1 Next Patient Card */}
          {nextPatient ? (
            <div className="p-4 rounded-2xl bg-gradient-to-br from-teal-50/90 via-cyan-50/60 to-white dark:from-teal-950/40 dark:via-slate-900 dark:to-slate-900 border-2 border-[#00A896]/40 shadow-sm space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-[#00A896] text-white text-[10px] font-black uppercase">
                  {isAr ? 'المريض التالي #1' : 'Prochain #1'}
                </span>
                <span className="text-[11px] font-mono font-black text-slate-600 dark:text-slate-300 flex items-center gap-1">
                  <Clock className="w-3 h-3 text-[#00A896]" />
                  {nextPatient.time || '--:--'}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#00A896] to-[#0086cd] text-white font-black text-sm flex items-center justify-center shrink-0 shadow-xs">
                  {getSmartInitials(nextPatient.patientName || nextPatient.patient || nextPatient.name, lang)}
                </div>
                <div className="min-w-0">
                  <h4 className="text-sm font-black text-slate-900 dark:text-white truncate">
                    {resolvePatientName(nextPatient.patientName || nextPatient.patient || nextPatient.name || 'Patient', lang)}
                  </h4>
                  {(nextPatient.patientPhone || nextPatient.phone) && (
                    <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                      <Phone className="w-3 h-3 shrink-0" />
                      <bdi dir="ltr">{nextPatient.patientPhone || nextPatient.phone}</bdi>
                    </p>
                  )}
                </div>
              </div>

              <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 bg-white/80 dark:bg-slate-950/60 rounded-xl px-2.5 py-1.5 border border-slate-200/70 dark:border-slate-800 truncate">
                🩺 {resolveActName(nextPatient.motif || nextPatient.acte || nextPatient.type || `Consultation ${doctorSpecialty || ''}`, lang)}
              </div>

              {nextPatientVitals.length > 0 && (
                <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold text-emerald-800 dark:text-emerald-200">
                  📋 {nextPatientVitals[0].secretaryNote || (nextPatientVitals[0].presets || []).join(', ')}
                </div>
              )}

              <div className="flex items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => handleEnterBureau(nextPatient)}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-[#00A896] hover:bg-[#008F80] active:scale-98 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-md shadow-teal-500/20 cursor-pointer transition-all"
                >
                  <DoorOpen className="w-4 h-4 shrink-0" />
                  <span>{isAr ? 'دخول إلى المكتب' : 'Faire entrer au bureau'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent('sahatn:open-intercom', {
                    detail: {
                      mode: 'TASK',
                      patientName: nextPatient.patientName || nextPatient.patient || nextPatient.name || '',
                      patientPhone: nextPatient.patientPhone || nextPatient.phone || '',
                      appointmentId: nextPatient.id || nextPatient.uuid || null
                    }
                  }))}
                  className="p-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 cursor-pointer shrink-0"
                  title={isAr ? 'طلب قيس الضغط / السكري قبل الدخول' : 'Demander TA / soin avant entrée'}
                >
                  <Syringe className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-dashed border-slate-200 dark:border-slate-800 text-center space-y-2">
              <span className="text-2xl">☕</span>
              <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                {isAr ? 'لا يوجد مرضى في الانتظار حالياً' : "Aucun patient en salle d'attente"}
              </p>
            </div>
          )}

          {/* Remaining Queue */}
          {remainingQueue.length > 0 && (
            <div className="space-y-2 flex-1 min-h-0 flex flex-col">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                {isAr ? `المرضى التاليون (${remainingQueue.length})` : `Suivants (${remainingQueue.length})`}
              </span>
              <div className="space-y-2 max-h-[340px] overflow-y-auto pr-0.5">
                {remainingQueue.map((p, i) => {
                  const pName = p.patientName || p.patient || p.name || 'Patient';
                  return (
                    <div
                      key={p.id || p.uuid || i}
                      className="p-2.5 rounded-2xl bg-slate-50/90 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-mono font-black text-teal-600">#{i + 2}</span>
                          <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100 truncate">{resolvePatientName(pName, lang)}</span>
                        </div>
                        <div className="text-[10px] text-slate-400 font-semibold">{p.time || '--:--'}</div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => window.dispatchEvent(new CustomEvent('sahatn:open-intercom', {
                            detail: {
                              mode: 'TASK',
                              patientName: pName,
                              patientPhone: p.patientPhone || p.phone || '',
                              appointmentId: p.id || p.uuid || null
                            }
                          }))}
                          className="p-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 cursor-pointer"
                          title={isAr ? 'مهمة قبل الفحص' : 'Consigne pré-visite'}
                        >
                          <Syringe className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEnterBureau(p)}
                          className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 hover:bg-[#00A896] hover:text-white border border-slate-200 dark:border-slate-700 text-[10px] font-black cursor-pointer transition-colors"
                        >
                          {isAr ? 'دخول' : 'Entrer'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* ════════ PART 2 (CENTER - 6 COLS): PATIENT AU BUREAU (OPTION A: FULL CLINICAL PROFILE) ════════ */}
        <section data-tour="bureau-patient" className="lg:col-span-6 bg-white dark:bg-[#0c162d] rounded-3xl p-4 sm:p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <User className="w-4 h-4 text-[#0086cd]" />
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                {isAr ? 'المريض داخل المكتب' : 'Patient au Bureau (En Consultation)'}
              </h3>
            </div>
            {activePatient && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-mono font-black">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>{formatTimer(elapsedSec)}</span>
              </span>
            )}
          </div>

          {activePatient ? (
            <div className="space-y-4 flex-1 flex flex-col">
              {/* Patient Identity & Alerts Banner */}
              <div className="p-4 rounded-2xl bg-gradient-to-r from-[#071a2b] via-[#0c2740] to-[#005f73] text-white space-y-3 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 text-white font-black text-base flex items-center justify-center shrink-0">
                      {getSmartInitials(activePatientName, lang)}
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-base sm:text-lg font-black truncate">{resolvePatientName(activePatientName, lang)}</h4>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-teal-200 font-bold mt-0.5">
                        {activePatientPhone && (
                          <span className="flex items-center gap-1">
                            <Phone className="w-3 h-3" />
                            <bdi dir="ltr">{activePatientPhone}</bdi>
                          </span>
                        )}
                        {(ehrPatient?.age || activePatient.age) && (
                          <span>· {ehrPatient?.age || activePatient.age} {isAr ? 'سنة' : 'ans'}</span>
                        )}
                        {ehrPatient?.bloodGroup && (
                          <span className="px-1.5 py-0.5 rounded-md bg-rose-500/25 border border-rose-300/40 text-rose-100 text-[10px] font-black">
                            🩸 {ehrPatient.bloodGroup}
                          </span>
                        )}
                        {(ehrPatient?.cnamNumber || activePatient.cnamCarnet) && (
                          <span className="px-1.5 py-0.5 rounded-md bg-white/15 text-teal-100 text-[10px] font-black">
                            CNAM
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-xl bg-white/10 border border-white/15 text-[11px] font-mono font-bold shrink-0">
                    {activePatient.time || activePatient.callTime || '--:--'}
                  </span>
                </div>

                {/* Allergies & Medical Alerts */}
                {activeAllergies.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {activeAllergies.map((alg) => (
                      <span
                        key={alg}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black shadow-xs"
                      >
                        <AlertTriangle className="w-3 h-3" />
                        <span>{isAr ? `حساسية: ${alg}` : `Allergie : ${alg}`}</span>
                      </span>
                    ))}
                  </div>
                )}

                {ehrPatient?.history && (
                  <p className="text-[11px] text-slate-200 bg-black/20 rounded-xl px-3 py-1.5 border border-white/10">
                    <strong className="text-teal-300">{isAr ? 'السوابق المرضية:' : 'Antécédents :'}</strong> {ehrPatient.history}
                  </p>
                )}
              </div>

              {/* Nurse Vitals Logged via Intercom (if any) */}
              {activeVitals.length > 0 && (
                <div className="p-3 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800 space-y-1">
                  <div className="text-[11px] font-black text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                    <HeartPulse className="w-3.5 h-3.5" />
                    <span>{isAr ? 'ثوابت وملاحظات الممرضة' : 'Constantes & Retour Infirmier'}</span>
                  </div>
                  {activeVitals.slice(0, 2).map((v) => (
                    <p key={v.id} className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      • {(v.presets || []).join(', ')}{v.secretaryNote ? ` — ${v.secretaryNote}` : ''}
                    </p>
                  ))}
                </div>
              )}

              {/* Quick Consultation Note with Voice Dictation */}
              <div data-tour="bureau-notes" className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="text-xs font-black text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                    <ClipboardList className="w-4 h-4 text-[#00A896]" />
                    <span>{isAr ? 'ملاحظات الفحص السريعة (كتابة أو صوت)' : 'Note de Consultation Rapide (EHR)'}</span>
                  </label>
                  <VoiceMicButton value={consultNote} onChange={setConsultNote} compact />
                </div>
                {/* 1-Click Quick Vitals Chips */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {QUICK_VITAL_CHIPS.map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setConsultNote((prev) => `${prev ? `${prev.trim()} ` : ''}${chip.text}`)}
                      className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-950 hover:bg-teal-50 dark:hover:bg-teal-950/50 border border-slate-200 dark:border-slate-700 text-[10px] font-extrabold text-slate-600 dark:text-slate-300 hover:text-[#007F73] cursor-pointer transition-colors"
                    >
                      + {chip.label}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={3}
                  value={consultNote}
                  onChange={(e) => setConsultNote(e.target.value)}
                  placeholder={isAr
                    ? 'اكتب أو أملِ الأعراض، الفحص السريري، التشخيص أو الملاحظات...'
                    : 'Symptômes, examen clinique, tension, diagnostic ou conduite à tenir...'}
                  className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#00A896]/30 resize-none"
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold text-slate-400">
                    {noteSavedForId === (activePatient.id || activePatientName)
                      ? (isAr ? '✅ تم حفظ الملاحظة في الملف الطبي' : '✅ Enregistré dans le dossier patient')
                      : (ehrPatient
                          ? (isAr ? `ملف طبي موجود (${ehrRecords.length} سجل)` : `Dossier EHR trouvé (${ehrRecords.length} visite(s))`)
                          : (isAr ? 'سيتم إنشاء ملف جديد تلقائياً عند الحفظ' : 'Un dossier EHR sera créé automatiquement'))}
                  </span>
                  <button
                    type="button"
                    disabled={!consultNote.trim()}
                    onClick={handleSaveQuickEhrNote}
                    className="px-3.5 py-1.5 rounded-xl bg-[#0c2238] hover:bg-[#123354] disabled:opacity-40 text-white text-[11px] font-black flex items-center gap-1.5 cursor-pointer transition-all"
                  >
                    <Save className="w-3.5 h-3.5 text-teal-300" />
                    <span>{isAr ? 'حفظ في الملف الطبي' : 'Enregistrer (EHR)'}</span>
                  </button>
                </div>
              </div>

              {/* Recent EHR Visits Summary */}
              {ehrRecords.length > 0 && (
                <div className="space-y-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                    {isAr ? 'آخر الزيارات في الملف الطبي' : 'Dernières visites (EHR)'}
                  </span>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {ehrRecords.slice(0, 3).map((rec, idx) => (
                      <div
                        key={rec.id || idx}
                        className="p-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-black text-slate-800 dark:text-slate-100 truncate">{rec.title || rec.type || 'Visite'}</span>
                          <span className="text-[10px] font-mono text-slate-400 shrink-0">{rec.date || ''}</span>
                        </div>
                        {rec.summary && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">{rec.summary}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Quick Clinical Feedback Banner */}
              {quickFeedback && (
                <div className="px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs font-extrabold text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{quickFeedback}</span>
                </div>
              )}

              {/* 1-Click Renew Last Prescription Strip (when previous Rx found) */}
              {lastPrescription?.drugs?.length > 0 && (
                <div className="p-2.5 rounded-2xl bg-teal-50/80 dark:bg-teal-950/40 border border-teal-200/80 dark:border-teal-800 flex items-center justify-between gap-2">
                  <div className="min-w-0 text-[11px]">
                    <span className="font-black text-teal-900 dark:text-teal-100 block truncate">
                      🔄 {isAr
                        ? `آخر وصفة (${lastPrescription.date || ''}) · ${lastPrescription.drugs.length} أدوية`
                        : `Dernière ordonnance (${lastPrescription.date || ''}) · ${lastPrescription.drugs.length} médicament(s)`}
                    </span>
                    <span className="text-[10px] text-teal-700 dark:text-teal-300 truncate block">
                      {lastPrescription.drugs.map((d) => d.name || d.drug).filter(Boolean).join(', ')}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAutoRenewRx(true);
                      setShowQuickRxModal(true);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[#00A896] hover:bg-[#008F80] text-white text-[10px] font-black shrink-0 cursor-pointer flex items-center gap-1"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>{isAr ? 'تجديد فوري' : 'Renouveler'}</span>
                  </button>
                </div>
              )}

              {/* Zero-Tab-Switching Quick Clinical Action Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 mt-auto">
                <button
                  type="button"
                  onClick={() => {
                    setAutoRenewRx(false);
                    setShowQuickRxModal(true);
                  }}
                  className="py-2.5 px-2.5 rounded-xl bg-[#00A896] hover:bg-[#008F80] text-white font-extrabold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition-all shadow-xs"
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{isAr ? 'وصفة سريعة' : 'Ordonnance'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowCertModal(true)}
                  className="py-2.5 px-2.5 rounded-xl bg-[#0284c7] hover:bg-[#0369a1] text-white font-extrabold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition-all shadow-xs"
                >
                  <ClipboardList className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{isAr ? 'شهادة / تحليل' : 'Certificat / Bilan'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (typeof onOpenPatientEhr === 'function') {
                      onOpenPatientEhr({
                        id: activePatient.id || activePatient.uuid || '',
                        name: activePatientName,
                        phone: activePatientPhone,
                        age: ehrPatient?.age || activePatient.age || '',
                        gender: ehrPatient?.gender || activePatient.gender || '',
                        bloodGroup: ehrPatient?.bloodGroup || '',
                        allergies: activeAllergies.join(', '),
                        history: ehrPatient?.history || activePatient.motif || ''
                      });
                    } else if (onSelectTab) {
                      onSelectTab('ehr');
                    }
                  }}
                  className="py-2.5 px-2.5 rounded-xl bg-[#0c2238] hover:bg-[#122e4c] text-white font-extrabold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition-all"
                >
                  <Folder className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span className="truncate">{isAr ? 'الملف الكامل' : 'Dossier EHR'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent('sahatn:open-intercom', {
                    detail: {
                      mode: 'TASK',
                      patientName: activePatientName,
                      patientPhone: activePatientPhone,
                      appointmentId: activePatient.id || activePatient.uuid || null
                    }
                  }))}
                  className="py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition-all"
                >
                  <Syringe className="w-3.5 h-3.5 shrink-0" />
                  <span>{isAr ? 'رسالة للممرضة' : 'Consigne Infirmier'}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-14 px-6 rounded-2xl bg-slate-50/70 dark:bg-slate-900/40 border border-dashed border-slate-200 dark:border-slate-800 space-y-3">
              <div className="w-16 h-16 rounded-3xl bg-teal-50 dark:bg-teal-950/60 text-[#00A896] flex items-center justify-center">
                <Stethoscope className="w-8 h-8" />
              </div>
              <h4 className="text-base font-black text-slate-800 dark:text-white">
                {isAr ? 'مكتب الطبيب شاغر حالياً' : 'Bureau libre — Prêt pour la consultation'}
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                {isAr
                  ? 'اضغط على "دخول إلى المكتب" في قائمة الانتظار لعرض ملف المريض هنا والبدء فوراً.'
                  : 'Cliquez sur « Faire entrer au bureau » dans la salle d’attente pour afficher le profil clinique du patient ici.'}
              </p>
              {nextPatient && (
                <button
                  type="button"
                  onClick={() => handleEnterBureau(nextPatient)}
                  className="mt-1 px-5 py-2.5 rounded-xl bg-[#00A896] hover:bg-[#008F80] text-white text-xs font-black flex items-center gap-2 shadow-md cursor-pointer"
                >
                  <DoorOpen className="w-4 h-4" />
                  <span>
                    {isAr
                      ? `إدخال ${resolvePatientName(nextPatient.patientName || nextPatient.patient || nextPatient.name, lang)}`
                      : `Faire entrer ${resolvePatientName(nextPatient.patientName || nextPatient.patient || nextPatient.name, lang)}`}
                  </span>
                </button>
              )}
            </div>
          )}
        </section>

        {/* ════════ PART 3 (RIGHT - 3 COLS): CLÔTURE & FIN DE SÉANCE ════════ */}
        <section data-tour="bureau-finish" className="lg:col-span-3 bg-white dark:bg-[#0c162d] rounded-3xl p-4 sm:p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                {isAr ? 'إنهاء الحصة' : 'Fin de Séance'}
              </h3>
            </div>
            <Sparkles className="w-3.5 h-3.5 text-teal-500" />
          </div>

          {/* Active Session Summary */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 font-bold">{isAr ? 'المريض:' : 'Patient :'}</span>
              <span className="font-black text-slate-900 dark:text-white truncate max-w-[140px]">
                {activePatient ? resolvePatientName(activePatientName, lang) : '—'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 font-bold">{isAr ? 'المدة:' : 'Durée :'}</span>
              <span className="font-mono font-black text-teal-700 dark:text-teal-300">
                {activePatient ? formatTimer(elapsedSec) : '00:00'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 font-bold">{isAr ? 'في الانتظار:' : 'En attente :'}</span>
              <span className="font-mono font-black text-amber-600 dark:text-amber-400">
                {waitingList.length}
              </span>
            </div>
          </div>

          {/* Optional Post-Visit Nurse Care Presets */}
          <div className="space-y-2">
            <span className="block text-[10px] font-black uppercase tracking-wider text-slate-400">
              {isAr ? 'عناية بعد الفحص للممرضة (اختياري)' : 'Soin infirmier post-visite (optionnel)'}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {POST_VISIT_PRESETS.map((p) => {
                const selected = postVisitPresets.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={!activePatient}
                    onClick={() => setPostVisitPresets((prev) =>
                      prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id]
                    )}
                    className={`px-2 py-1 rounded-full text-[10.5px] font-bold border transition-all cursor-pointer disabled:opacity-45 ${
                      selected
                        ? 'bg-amber-500 text-white border-amber-500 shadow-xs'
                        : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-amber-400'
                    }`}
                  >
                    {p.icon} {isAr ? p.ar : p.fr}
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              disabled={!activePatient}
              value={postVisitNote}
              onChange={(e) => setPostVisitNote(e.target.value)}
              placeholder={isAr ? 'ملاحظة للممرضة عند الخروج...' : 'Précision pour la sortie...'}
              className="w-full px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold focus:outline-none focus:ring-2 focus:ring-amber-400/30 disabled:opacity-50"
            />
          </div>

          {/* Finish Buttons */}
          <div className="space-y-2.5 mt-auto pt-2">
            <button
              type="button"
              disabled={!activePatient}
              onClick={() => {
                autoCallNextRef.current = false;
                setShowCompleteModal(true);
              }}
              className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-emerald-600 to-[#00A896] hover:from-emerald-700 hover:to-[#008F80] disabled:from-slate-300 disabled:to-slate-300 dark:disabled:from-slate-800 dark:disabled:to-slate-800 disabled:text-slate-500 text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/20 cursor-pointer active:scale-98 disabled:cursor-not-allowed transition-all"
            >
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>{isAr ? 'إنهاء الحصة' : 'Terminer la Séance'}</span>
            </button>

            {nextPatient && (
              <button
                type="button"
                disabled={!activePatient}
                onClick={() => {
                  autoCallNextRef.current = true;
                  setShowCompleteModal(true);
                }}
                className="w-full py-2.5 px-3 rounded-xl bg-[#0c2238] hover:bg-[#133354] disabled:opacity-40 text-white font-extrabold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer active:scale-98 disabled:cursor-not-allowed transition-all"
              >
                <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>{isAr ? 'إنهاء وإدخال المريض التالي' : 'Terminer & Appeler Suivant'}</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0 rtl:rotate-180" />
              </button>
            )}
          </div>
        </section>
      </div>

      {/* Quick Medical Certificate & Lab Request Modal (Zero-Tab-Switching) */}
      <QuickCertificateModal
        isOpen={showCertModal && Boolean(activePatient)}
        onClose={() => setShowCertModal(false)}
        patientName={activePatientName || 'Patient'}
        patientId={activePatient?.patientId || activePatient?.id || null}
        patientPhone={activePatientPhone}
        doctorName={doctorName}
        doctorSpecialty={doctorSpecialty}
        orderNumber={doctorProfile?.orderNumber || doctorProfile?.ordreNumber || '14092'}
        cabinetAddress={doctorProfile?.address || ''}
        cabinetPhone={doctorProfile?.phone || ''}
        cabinetCity={doctorProfile?.city || 'Tunis'}
        doctorSignature={doctorProfile?.signature || doctorProfile?.signatureUrl || null}
        doctorStamp={doctorProfile?.stamp || doctorProfile?.stampUrl || null}
        isAr={isAr}
        onArchived={({ title, summary, notes }) => {
          // Also index into local EHR records so it immediately appears in Column 2
          try {
            const recordsKey = `sahatn_doctor_ehr_records_${docKey}`;
            const pKey = ehrPatient?.id || activePatient?.patientId || activePatient?.id;
            if (pKey) {
              const allRecs = JSON.parse(localStorage.getItem(recordsKey) || '{}');
              const nextRec = {
                id: `cert-${Date.now()}`,
                date: new Date().toLocaleDateString('fr-FR'),
                title,
                summary,
                result: notes,
                lab: `Cabinet ${doctorName}`
              };
              allRecs[pKey] = [nextRec, ...(Array.isArray(allRecs[pKey]) ? allRecs[pKey] : [])];
              localStorage.setItem(recordsKey, JSON.stringify(allRecs));
              setEhrTick((n) => n + 1);
            }
          } catch {}
          showQuickBanner(isAr ? `تم تحميل ${title} وأرشفته في الملف الطبي.` : `${title} téléchargé en PDF et archivé dans le dossier.`);
        }}
      />

      {/* Quick Prescription Modal with 1-Click Renew & Saved Doctor Protocols */}
      <QuickPrescriptionModal
        isOpen={showQuickRxModal && Boolean(activePatient)}
        onClose={() => setShowQuickRxModal(false)}
        autoRenew={autoRenewRx}
        lastPrescription={lastPrescription}
        patientName={activePatientName || 'Patient'}
        patientId={activePatient?.patientId || activePatient?.bookerId || activePatient?.id || null}
        patientPhone={activePatientPhone}
        doctorId={docKey}
        doctorName={doctorName}
        doctorSpecialty={doctorSpecialty}
        orderNumber={doctorProfile?.orderNumber || doctorProfile?.ordreNumber || '14092'}
        cabinetAddress={doctorProfile?.address || ''}
        cabinetPhone={doctorProfile?.phone || ''}
        cabinetCity={doctorProfile?.city || 'Tunis'}
        doctorSignature={doctorProfile?.signature || doctorProfile?.signatureUrl || null}
        doctorStamp={doctorProfile?.stamp || doctorProfile?.stampUrl || null}
        isAr={isAr}
        onPrescriptionSaved={(created) => {
          setLastPrescription(created);
          showQuickBanner(isAr
            ? `تم إصدار الوصفة الطبية (${created?.drugs?.length || 0} أدوية) وإرسالها للمريض.`
            : `Ordonnance enregistrée (${created?.drugs?.length || 0} médicament(s)) et transmise au patient.`);
        }}
      />

      {/* Real CompleteSessionModal (Fees, Extra Acts & Live Secretary Handoff) */}
      <CompleteSessionModal
        isOpen={showCompleteModal && Boolean(activePatient)}
        onClose={() => {
          setShowCompleteModal(false);
          autoCallNextRef.current = false;
        }}
        doctorId={docKey}
        isSecretary={false}
        patientName={activePatientName || 'Patient'}
        appointmentTime={activePatient?.callTime || activePatient?.time || ''}
        baseAct={activePatient?.motif || activePatient?.acte || `Consultation ${doctorSpecialty || ''}`.trim()}
        defaultFee={activePatient?.fee ?? doctorProfile?.fee ?? 70}
        defaultCnam={doctorProfile?.cnam !== false}
        doctorSpecialty={doctorSpecialty}
        onConfirm={async (billing) => {
          setShowCompleteModal(false);
          await finalizeBureauSession(billing, false);
        }}
        onSendToSecretary={async (billing) => {
          setShowCompleteModal(false);
          await finalizeBureauSession(billing, true);
        }}
      />
    </div>
  );
}
