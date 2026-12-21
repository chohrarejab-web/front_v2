import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Stethoscope,
  MessageSquare,
  Send,
  CheckCircle2,
  Clock,
  AlertTriangle,
  X,
  ChevronDown,
  ChevronUp,
  Search,
  Syringe,
  Trash2,
  Pencil,
  Check,
  Ban,
  Loader2,
  Sparkles,
  User
} from 'lucide-react';
import api from '../../services/api';
import { useLanguage } from '../../context/LanguageContext';
import { useSocket } from '../../context/SocketContext';
import VoiceMicButton from '../common/VoiceMicButton';

const NURSING_PRESETS = [
  { id: 'Prise de Tension (TA)', icon: '🩺', labelFr: 'Prise de TA', labelAr: 'قياس الضغط' },
  { id: 'Glycémie Capillaire', icon: '🩸', labelFr: 'Glycémie', labelAr: 'تحليل السكري' },
  { id: 'Injection IM / IV', icon: '💉', labelFr: 'Injection IM/IV', labelAr: 'حقنة' },
  { id: 'Pansement', icon: '🩹', labelFr: 'Pansement', labelAr: 'تضميد' },
  { id: 'Aérosol / Nébuliseur', icon: '💨', labelFr: 'Aérosol', labelAr: 'جلسة بخار' },
  { id: 'ECG', icon: '📈', labelFr: 'ECG', labelAr: 'تخطيط القلب' },
  { id: 'Température / Poids', icon: '🌡️', labelFr: 'T° / Poids', labelAr: 'الحرارة والوزن' },
  { id: 'CNAM / Document', icon: '📄', labelFr: 'CNAM / Doc', labelAr: 'الكنام / وثيقة' }
];

const DOCTOR_CHAT_CHIPS = [
  { fr: 'Fais entrer le patient suivant', ar: 'أدخلي المريض التالي' },
  { fr: 'Retiens le patient 5 min', ar: 'أمهلي المريض 5 دقائق' },
  { fr: "Prépare l'ordonnance / CNAM", ar: 'جهّزي الوصفة / الكنام' },
  { fr: 'Appelle-moi sur ma ligne', ar: 'اتصلي بي' }
];

const SECRETARY_CHAT_CHIPS = [
  { fr: "Patient prêt en salle d'attente", ar: 'المريض جاهز في قاعة الانتظار' },
  { fr: 'TA / constantes prises', ar: 'تم أخذ الضغط والثوابت' },
  { fr: 'Patient parti après soin', ar: 'غادر المريض بعد العناية' },
  { fr: 'Appel urgent au comptoir', ar: 'مكالمة عاجلة في الاستقبال' }
];

function playIntercomChime(urgent = false) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = urgent ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(urgent ? 780 : 587, now);
    osc.frequency.setValueAtTime(urgent ? 1046 : 880, now + 0.11);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.33);
  } catch {}
}

function formatTimeHM(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

function getChatDayKey(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatWhatsAppDateLabel(iso, isAr = false) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfMsg = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = Math.round((startOfToday - startOfMsg) / 86400000);

  if (diffDays === 0) return isAr ? 'اليوم' : "Aujourd'hui";
  if (diffDays === 1) return isAr ? 'أمس' : 'Hier';
  if (diffDays > 1 && diffDays < 7) {
    return d.toLocaleDateString(isAr ? 'ar-TN' : 'fr-FR', { weekday: 'long' });
  }
  return d.toLocaleDateString(isAr ? 'ar-TN' : 'fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
}

function renderHighlightedText(text, query) {
  const raw = String(text || '');
  const q = String(query || '').trim();
  if (!q) return raw;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = raw.split(new RegExp(`(${escaped})`, 'gi'));
  return parts.map((part, idx) =>
    part.toLowerCase() === q.toLowerCase() ? (
      <mark key={idx} className="bg-amber-300 text-slate-900 rounded px-0.5 font-extrabold">
        {part}
      </mark>
    ) : (
      part
    )
  );
}

export default function CabinetIntercomWidget({
  doctorId,
  doctorName = '',
  isSecretary = false,
  currentPatient = '',
  appointments = []
}) {
  const { lang } = useLanguage();
  const isAr = lang === 'ar';
  const { socket } = useSocket() || {};

  const [items, setItems] = useState([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeTab, setActiveTab] = useState(isSecretary ? 'TASK' : 'TASK'); // 'TASK' | 'CHAT'
  const [bannerCollapsed, setBannerCollapsed] = useState(!isSecretary);
  const [unreadChat, setUnreadChat] = useState(0);
  const [toast, setToast] = useState(null);

  // Task composer state (Doctor)
  const [taskPatient, setTaskPatient] = useState('');
  const [taskPhone, setTaskPhone] = useState('');
  const [taskAppointmentId, setTaskAppointmentId] = useState(null);
  const [taskPresets, setTaskPresets] = useState([]);
  const [taskMessage, setTaskMessage] = useState('');
  const [taskTiming, setTaskTiming] = useState('AFTER');
  const [taskPriority, setTaskPriority] = useState('NORMAL');
  const [sendingTask, setSendingTask] = useState(false);

  // Chat composer state (Both)
  const [chatMessage, setChatMessage] = useState('');
  const [sendingChat, setSendingChat] = useState(false);

  // Inline chat edit & delete state (Option C — own messages only)
  const [editingMsgId, setEditingMsgId] = useState(null);
  const [editingText, setEditingText] = useState('');
  const [savingEditId, setSavingEditId] = useState(null);
  const [deletingMsgId, setDeletingMsgId] = useState(null);

  // WhatsApp-style conversation search (Option A — jump-to-match)
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const [secretaryNames, setSecretaryNames] = useState([]);
  const messageRefs = useRef({});
  const searchInputRef = useRef(null);

  // Secretary inline vitals / reply notes keyed by task id
  const [vitalNotes, setVitalNotes] = useState({});
  const [busyIds, setBusyIds] = useState({});

  // Urgent task center-modal snooze state (re-opens every 5s until marked DONE)
  const [urgentSnoozed, setUrgentSnoozed] = useState(false);
  const urgentSnoozeTimerRef = useRef(null);

  const chatEndRef = useRef(null);
  const drawerOpenRef = useRef(drawerOpen);
  const activeTabRef = useRef(activeTab);
  drawerOpenRef.current = drawerOpen;
  activeTabRef.current = activeTab;

  const myRole = isSecretary ? 'SECRETAIRE' : 'DOCTOR';

  const showToast = useCallback((text, tone = 'teal') => {
    setToast({ text, tone, ts: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  // Chat unread persistence key (so unread pill stays visible across refreshes until opened)
  const chatReadStorageKey = `sahatn_chat_read_${doctorId || 'default'}_${isSecretary ? 'sec' : 'doc'}`;
  const markChatReadNow = useCallback(() => {
    setUnreadChat(0);
    try {
      localStorage.setItem(chatReadStorageKey, String(Date.now()));
    } catch {}
  }, [chatReadStorageKey]);

  const fetchIntercom = useCallback(async () => {
    if (!doctorId) return;
    try {
      const res = await api.getCabinetIntercom(doctorId);
      if (res?.success && Array.isArray(res.data)) {
        setItems(res.data);
        // Compute persisted unread chats from the other role since last read timestamp
        try {
          const lastRead = Number(localStorage.getItem(chatReadStorageKey) || 0);
          if (lastRead > 0 && (!drawerOpenRef.current || activeTabRef.current !== 'CHAT')) {
            const count = res.data.filter(
              (x) =>
                x.kind === 'CHAT' &&
                !x.isDeleted &&
                x.status !== 'DELETED' &&
                x.senderRole !== myRole &&
                new Date(x.createdAt).getTime() > lastRead
            ).length;
            setUnreadChat(count);
          } else if (!lastRead) {
            localStorage.setItem(chatReadStorageKey, String(Date.now()));
          }
        } catch {}
      }
    } catch {}
  }, [doctorId, chatReadStorageKey, myRole]);

  useEffect(() => {
    fetchIntercom();
  }, [fetchIntercom]);

  // Fetch cabinet secretaries' real names (for Doctor header display)
  useEffect(() => {
    if (!doctorId || isSecretary) return;
    let mounted = true;
    api.getSecretaries(doctorId)
      .then((res) => {
        if (!mounted) return;
        const list = Array.isArray(res?.secretaries) ? res.secretaries : (Array.isArray(res?.data) ? res.data : []);
        const names = list.map((s) => String(s?.name || '').trim()).filter(Boolean);
        if (names.length > 0) setSecretaryNames(names);
      })
      .catch(() => {});
    return () => { mounted = false; };
  }, [doctorId, isSecretary]);

  // Listen to custom open event from DoctorHeader or DoctorAgendaTab
  useEffect(() => {
    const handleOpen = (e) => {
      const detail = e?.detail || {};
      const mode = detail.mode === 'CHAT' ? 'CHAT' : 'TASK';
      setActiveTab(mode);
      if (mode === 'TASK') {
        if (detail.patientName !== undefined) setTaskPatient(String(detail.patientName || ''));
        else if (!taskPatient && currentPatient) setTaskPatient(currentPatient);
        if (detail.patientPhone !== undefined) setTaskPhone(String(detail.patientPhone || ''));
        if (detail.appointmentId !== undefined) setTaskAppointmentId(detail.appointmentId || null);
      }
      if (mode === 'CHAT') {
        markChatReadNow();
      }
      setDrawerOpen(true);
    };
    window.addEventListener('sahatn:open-intercom', handleOpen);
    return () => window.removeEventListener('sahatn:open-intercom', handleOpen);
  }, [currentPatient, taskPatient]);

  // Escape cancels inline edit first, then search bar, otherwise closes drawer
  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (editingMsgId) {
          setEditingMsgId(null);
          setEditingText('');
        } else if (searchOpen) {
          setSearchOpen(false);
          setSearchQuery('');
        } else {
          setDrawerOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen, editingMsgId, searchOpen]);

  // Socket.IO live sync strictly scoped to doctorId
  useEffect(() => {
    if (!socket || !doctorId) return;

    const onCreated = (item) => {
      if (!item || String(item.doctorId) !== String(doctorId)) return;
      setItems((prev) => (prev.some((x) => x.id === item.id) ? prev : [item, ...prev]));

      if (item.senderRole !== myRole) {
        playIntercomChime(item.priority === 'URGENT');
        if (item.kind === 'TASK') {
          if (isSecretary) {
            setBannerCollapsed(false);
            if (item.priority === 'URGENT') {
              if (urgentSnoozeTimerRef.current) {
                clearTimeout(urgentSnoozeTimerRef.current);
                urgentSnoozeTimerRef.current = null;
              }
              setUrgentSnoozed(false);
            }
          }
        } else {
          if (!drawerOpenRef.current || activeTabRef.current !== 'CHAT') {
            setUnreadChat((c) => c + 1);
          } else {
            markChatReadNow();
          }
        }
      }
    };

    const onUpdated = (item) => {
      if (!item || String(item.doctorId) !== String(doctorId)) return;
      setItems((prev) => prev.map((x) => (x.id === item.id ? item : x)));
      if (!isSecretary && item.status === 'DONE') {
        playIntercomChime(false);
        showToast(
          `✅ ${item.patientName ? `${item.patientName} — ` : ''}${isAr ? 'تم تنفيذ المهمة' : 'Soin terminé'}${item.secretaryNote ? ` (${item.secretaryNote})` : ''}`,
          'emerald'
        );
      }
    };

    const onDeleted = (evt) => {
      if (!evt || (evt.doctorId && String(evt.doctorId) !== String(doctorId))) return;
      setItems((prev) => prev.filter((x) => x.id !== evt.id));
    };

    socket.on('intercom:created', onCreated);
    socket.on('intercom:updated', onUpdated);
    socket.on('intercom:deleted', onDeleted);
    socket.on('connect', fetchIntercom);

    return () => {
      socket.off('intercom:created', onCreated);
      socket.off('intercom:updated', onUpdated);
      socket.off('intercom:deleted', onDeleted);
      socket.off('connect', fetchIntercom);
    };
  }, [socket, doctorId, myRole, isSecretary, isAr, fetchIntercom, showToast]);

  const tasks = useMemo(() => items.filter((x) => x.kind === 'TASK'), [items]);
  const pendingTasks = useMemo(() => tasks.filter((x) => x.status !== 'DONE'), [tasks]);
  const urgentPendingTasks = useMemo(
    () => pendingTasks.filter((x) => x.priority === 'URGENT'),
    [pendingTasks]
  );
  const activeUrgentTask = isSecretary && urgentPendingTasks.length > 0 ? urgentPendingTasks[0] : null;
  const showUrgentModal = Boolean(activeUrgentTask && !urgentSnoozed);

  // Re-open urgent modal every 5 seconds if snoozed while still not DONE
  useEffect(() => {
    if (!activeUrgentTask) {
      setUrgentSnoozed(false);
      if (urgentSnoozeTimerRef.current) {
        clearTimeout(urgentSnoozeTimerRef.current);
        urgentSnoozeTimerRef.current = null;
      }
      return;
    }
    if (urgentSnoozed) {
      urgentSnoozeTimerRef.current = setTimeout(() => {
        setUrgentSnoozed(false);
        playIntercomChime(true);
      }, 5000);
      return () => {
        if (urgentSnoozeTimerRef.current) {
          clearTimeout(urgentSnoozeTimerRef.current);
          urgentSnoozeTimerRef.current = null;
        }
      };
    }
  }, [activeUrgentTask, urgentSnoozed]);

  // Lock background scroll while urgent center modal is open
  useEffect(() => {
    if (!showUrgentModal) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [showUrgentModal]);

  const handleSnoozeUrgent = () => {
    setUrgentSnoozed(true);
  };
  const chats = useMemo(
    () => [...items.filter((x) => x.kind === 'CHAT')].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)),
    [items]
  );

  // Real secretary name fallback from chat history if getSecretaries returned empty
  const displaySecretaryLabel = useMemo(() => {
    if (secretaryNames.length > 0) return secretaryNames.join(', ');
    const lastSecMsg = [...chats].reverse().find((m) => m.senderRole === 'SECRETAIRE' && m.senderName);
    if (lastSecMsg?.senderName) return lastSecMsg.senderName;
    return isAr ? 'السكرتيرة / الممرضة' : 'Secrétaire / Infirmier';
  }, [secretaryNames, chats, isAr]);

  // Search matches (newest-to-oldest or chronological, jump with ▲ / ▼)
  const searchMatchIds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return chats
      .filter((m) => {
        if (m.isDeleted || m.status === 'DELETED') return false;
        const msgText = String(m.message || '').toLowerCase();
        const sender = String(m.senderName || '').toLowerCase();
        return msgText.includes(q) || sender.includes(q);
      })
      .map((m) => m.id);
  }, [chats, searchQuery]);

  // Reset active match to latest match whenever query changes
  useEffect(() => {
    if (searchMatchIds.length > 0) {
      setActiveMatchIdx(searchMatchIds.length - 1);
    } else {
      setActiveMatchIdx(0);
    }
  }, [searchQuery, searchMatchIds.length]);

  const activeMatchId = searchMatchIds.length > 0 ? searchMatchIds[activeMatchIdx] : null;

  useEffect(() => {
    if (!searchOpen || !activeMatchId) return;
    const el = messageRefs.current[activeMatchId];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [searchOpen, activeMatchId]);

  const handleJumpMatch = (delta) => {
    if (searchMatchIds.length === 0) return;
    setActiveMatchIdx((prev) => (prev + delta + searchMatchIds.length) % searchMatchIds.length);
  };

  // Sync badge counts to DoctorHeader
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('sahatn:intercom-badge', {
        detail: {
          pendingTasks: pendingTasks.length,
          unreadChat,
          totalBadge: pendingTasks.length + unreadChat
        }
      })
    );
  }, [pendingTasks.length, unreadChat]);

  useEffect(() => {
    if (drawerOpen && activeTab === 'CHAT') {
      markChatReadNow();
      setTimeout(() => {
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    }
  }, [drawerOpen, activeTab, chats.length, markChatReadNow]);

  const patientOptions = useMemo(() => {
    const seen = new Set();
    const list = [];
    if (currentPatient) {
      seen.add(currentPatient.trim().toLowerCase());
      list.push({ name: currentPatient.trim(), phone: '', id: null });
    }
    (Array.isArray(appointments) ? appointments : []).forEach((a) => {
      const name = String(a?.patientName || a?.name || '').trim();
      if (!name) return;
      const key = name.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      list.push({
        name,
        phone: a?.patientPhone || a?.phone || '',
        id: a?.id || a?.uuid || null
      });
    });
    return list;
  }, [currentPatient, appointments]);

  const togglePreset = (presetId) => {
    setTaskPresets((prev) =>
      prev.includes(presetId) ? prev.filter((p) => p !== presetId) : [...prev, presetId]
    );
  };

  const handleSendTask = async (e) => {
    if (e) e.preventDefault();
    if (sendingTask) return;
    if (taskPresets.length === 0 && !taskMessage.trim()) return;
    setSendingTask(true);
    try {
      const res = await api.createCabinetIntercomItem({
        doctorId,
        kind: 'TASK',
        patientName: taskPatient.trim(),
        patientPhone: taskPhone.trim(),
        appointmentId: taskAppointmentId,
        presets: taskPresets,
        message: taskMessage.trim(),
        timing: taskTiming,
        priority: taskPriority
      });
      if (res?.success && res.data) {
        setItems((prev) => (prev.some((x) => x.id === res.data.id) ? prev : [res.data, ...prev]));
        setTaskPresets([]);
        setTaskMessage('');
        setTaskPriority('NORMAL');
        showToast(isAr ? 'تم إرسال المهمة إلى الممرضة/السكرتيرة' : 'Consigne envoyée à l’infirmière / secrétaire', 'teal');
      }
    } catch (err) {
      showToast(err?.message || 'Erreur envoi', 'rose');
    } finally {
      setSendingTask(false);
    }
  };

  const handleSendChat = async (overrideMsg = null) => {
    const text = String(overrideMsg !== null ? overrideMsg : chatMessage).trim();
    if (!text || sendingChat) return;
    setSendingChat(true);
    try {
      const res = await api.createCabinetIntercomItem({
        doctorId,
        kind: 'CHAT',
        message: text
      });
      if (res?.success && res.data) {
        setItems((prev) => (prev.some((x) => x.id === res.data.id) ? prev : [res.data, ...prev]));
        if (overrideMsg === null) setChatMessage('');
      }
    } catch (err) {
      showToast(err?.message || 'Erreur envoi message', 'rose');
    } finally {
      setSendingChat(false);
    }
  };

  const handleUpdateTaskStatus = async (task, nextStatus) => {
    if (!task || busyIds[task.id]) return;
    setBusyIds((p) => ({ ...p, [task.id]: true }));
    const note = vitalNotes[task.id] !== undefined ? vitalNotes[task.id] : task.secretaryNote;
    try {
      const res = await api.updateCabinetIntercomStatus(task.id, nextStatus, note);
      if (res?.success && res.data) {
        setItems((prev) => prev.map((x) => (x.id === res.data.id ? res.data : x)));
      }
    } catch {}
    setBusyIds((p) => ({ ...p, [task.id]: false }));
  };

  const handleDeleteItem = async (id) => {
    try {
      await api.deleteCabinetIntercomItem(id);
      setItems((prev) => prev.filter((x) => x.id !== id));
    } catch {}
  };

  const handleStartEditChat = (msg) => {
    if (!msg || msg.senderRole !== myRole || msg.isDeleted || msg.status === 'DELETED') return;
    setEditingMsgId(msg.id);
    setEditingText(msg.message || '');
  };

  const handleCancelEditChat = () => {
    setEditingMsgId(null);
    setEditingText('');
  };

  const handleSaveEditChat = async (msg) => {
    const trimmed = String(editingText || '').trim();
    if (!msg || !trimmed || savingEditId === msg.id) return;
    if (trimmed === String(msg.message || '').trim()) {
      handleCancelEditChat();
      return;
    }
    setSavingEditId(msg.id);
    try {
      const res = await api.updateCabinetIntercomMessage(msg.id, trimmed);
      if (res?.success && res.data) {
        setItems((prev) => prev.map((x) => (x.id === res.data.id ? res.data : x)));
      }
      handleCancelEditChat();
    } catch (err) {
      showToast(err?.message || (isAr ? 'خطأ أثناء التعديل' : 'Erreur lors de la modification'), 'rose');
    } finally {
      setSavingEditId(null);
    }
  };

  const handleDeleteChatMessage = async (msg) => {
    if (!msg || msg.senderRole !== myRole || msg.isDeleted || msg.status === 'DELETED' || deletingMsgId === msg.id) return;
    setDeletingMsgId(msg.id);
    try {
      const res = await api.deleteCabinetIntercomItem(msg.id);
      if (res?.success && res.data) {
        setItems((prev) => prev.map((x) => (x.id === res.data.id ? res.data : x)));
      } else {
        setItems((prev) =>
          prev.map((x) =>
            x.id === msg.id ? { ...x, status: 'DELETED', message: '', isDeleted: true, deletedAt: new Date().toISOString() } : x
          )
        );
      }
      if (editingMsgId === msg.id) handleCancelEditChat();
    } catch (err) {
      showToast(err?.message || (isAr ? 'خطأ أثناء الحذف' : 'Erreur lors de la suppression'), 'rose');
    } finally {
      setDeletingMsgId(null);
    }
  };

  const timingLabel = (tVal) => {
    if (tVal === 'BEFORE') return isAr ? 'قبل الفحص' : 'Avant visite';
    if (tVal === 'DURING') return isAr ? 'أثناء الفحص' : 'Pendant';
    return isAr ? 'بعد الفحص' : 'Après visite';
  };

  if (typeof document === 'undefined' || !doctorId) return null;

  const toastToneClasses = {
    teal: 'bg-[#00A896] border-teal-300/60',
    emerald: 'bg-emerald-600 border-emerald-300/60',
    rose: 'bg-rose-600 border-rose-300/60',
    indigo: 'bg-indigo-600 border-indigo-300/60'
  };

  const portalContent = (
    <>
      {/* 1. Floating Corner Widget (Opposite corner from SecretaryCheckoutBanner!) */}
      {(pendingTasks.length > 0 || unreadChat > 0 || toast) && (
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          className={`fixed bottom-4 sm:bottom-6 z-[88] flex flex-col gap-2.5 pointer-events-none max-w-[calc(100vw-2rem)] ${
            isAr ? 'right-4 sm:right-6 items-end' : 'left-4 sm:left-6 items-start'
          }`}
        >
          {/* Instant Toast Notification (Non-urgent feedback only — red urgent toast removed) */}
          {toast && toast.tone !== 'rose' && (
            <div
              onClick={() => setDrawerOpen(true)}
              className={`pointer-events-auto cursor-pointer px-3.5 py-2.5 rounded-2xl text-white text-xs font-extrabold border shadow-xl flex items-center gap-2 max-w-xs sm:max-w-sm animate-in fade-in slide-in-from-bottom-2 ${
                toastToneClasses[toast.tone] || toastToneClasses.teal
              }`}
            >
              <Syringe className="w-4 h-4 shrink-0" />
              <span className="leading-snug line-clamp-2">{toast.text}</span>
            </div>
          )}

          {/* Persistent WhatsApp/Checkout-Style Floating Pill for Unread Chat Messages */}
          {unreadChat > 0 && (() => {
            const latestIncoming = [...chats]
              .reverse()
              .find((m) => m.senderRole !== myRole && !m.isDeleted && m.status !== 'DELETED');
            const senderLabel =
              (latestIncoming?.senderName && latestIncoming.senderName.trim()) ||
              (isSecretary ? (doctorName || (isAr ? 'الطبيب' : 'Médecin')) : displaySecretaryLabel);
            const previewText = latestIncoming?.message
              ? `${senderLabel}: ${latestIncoming.message}`
              : (isAr ? 'افتح محادثة العيادة' : 'Ouvrir Chat Cabinet');
            return (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('CHAT');
                  markChatReadNow();
                  setDrawerOpen(true);
                }}
                className="pointer-events-auto group flex items-center gap-3 pl-2.5 pr-4 py-2 rounded-full bg-white/95 dark:bg-[#081326]/95 backdrop-blur-xl border border-teal-300/75 dark:border-teal-500/45 shadow-[0_14px_34px_-10px_rgba(0,168,150,0.38)] hover:-translate-y-0.5 transition-all cursor-pointer max-w-[270px]"
                title={isAr ? 'فتح محادثة العيادة' : 'Ouvrir les nouveaux messages du cabinet'}
              >
                <div className="relative w-10 h-10 rounded-full bg-gradient-to-br from-[#00A896] via-[#0284c7] to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                  <span className="absolute inset-0 rounded-full bg-teal-400/35 animate-ping" />
                  <MessageSquare className="w-4.5 h-4.5 relative z-10" />
                </div>
                <div className="text-start min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs sm:text-[13px] font-black text-slate-900 dark:text-white leading-tight">
                      {isAr ? 'رسائل جديدة' : 'Messages'}
                    </span>
                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-indigo-600 text-white text-[11px] font-black flex items-center justify-center tabular-nums shadow-xs">
                      {unreadChat}
                    </span>
                  </div>
                  <div className="text-[11px] font-extrabold text-[#00A896] dark:text-teal-400 truncate max-w-[175px] mt-0.5">
                    {previewText}
                  </div>
                </div>
              </button>
            );
          })()}

          {/* Secretary Expanded Floating Nursing Tasks Card OR Compact Pill */}
          {pendingTasks.length > 0 && (
            !isSecretary || bannerCollapsed ? (
              <button
                type="button"
                onClick={() => {
                  if (isSecretary && pendingTasks.length > 0) {
                    setBannerCollapsed(false);
                  } else {
                    setActiveTab('TASK');
                    setDrawerOpen(true);
                  }
                }}
                className="pointer-events-auto group flex items-center gap-2.5 pl-3 pr-4 py-2.5 rounded-full bg-white/92 dark:bg-[#081326]/95 backdrop-blur-xl border border-teal-400/50 dark:border-teal-500/40 shadow-[0_16px_40px_-10px_rgba(3,43,67,0.35)] hover:-translate-y-0.5 transition-all cursor-pointer"
              >
                <div className="relative w-8 h-8 rounded-full bg-gradient-to-br from-rose-500 to-amber-500 text-white flex items-center justify-center shrink-0">
                  {pendingTasks.some((t) => t.priority === 'URGENT') && (
                    <span className="absolute inset-0 rounded-full bg-rose-500/50 animate-ping" />
                  )}
                  <Syringe className="w-4 h-4 relative z-10" />
                </div>
                <div className="text-start">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-black text-slate-900 dark:text-white">
                      {isSecretary
                        ? (isAr ? 'مهام العناية' : 'Soins à faire')
                        : (isAr ? 'تعليمات للممرضة' : 'Soins en cours')}
                    </span>
                    {pendingTasks.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black tabular-nums">
                        {pendingTasks.length}
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] font-bold text-teal-600 dark:text-teal-400">
                    {isSecretary
                      ? (isAr ? 'انقري لتأكيد التنفيذ' : 'Cliquer pour valider')
                      : (isAr ? 'انقر لفتح الإنتركوم' : 'Ouvrir Intercom Cabinet')}
                  </div>
                </div>
                {isSecretary && pendingTasks.length > 0 && (
                  <ChevronUp className="w-4 h-4 text-slate-400 group-hover:text-teal-600 ms-1" />
                )}
              </button>
            ) : (
              /* Secretary Expanded Floating Nurse Care Card */
              <div className="pointer-events-auto w-[calc(100vw-2rem)] sm:w-[390px] rounded-[24px] overflow-hidden bg-white/95 dark:bg-[#081326]/95 backdrop-blur-2xl border border-teal-300/60 dark:border-slate-700 shadow-[0_24px_60px_-14px_rgba(3,43,67,0.38)]">
                <div className="h-1.5 w-full bg-gradient-to-r from-rose-500 via-amber-500 to-[#00A896]" />
                <div className="px-4 py-3 flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-rose-500 to-teal-600 text-white flex items-center justify-center shrink-0">
                      <Syringe className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate">
                          {isAr ? 'مهام العناية والتمريض' : 'Soins & Consignes Médecin'}
                        </h4>
                        <span className="px-1.5 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 text-[10px] font-black">
                          {pendingTasks.length}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 font-semibold truncate">
                        {isAr ? 'مباشر من مكتب الطبيب' : 'En direct du cabinet médical'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('CHAT');
                        setDrawerOpen(true);
                      }}
                      className="px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-black cursor-pointer hover:bg-indigo-100"
                    >
                      💬 {unreadChat > 0 ? unreadChat : 'Chat'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setBannerCollapsed(true)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                      title={isAr ? 'تصغير' : 'Réduire'}
                    >
                      <ChevronDown className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="p-3 space-y-2.5 max-h-[55vh] overflow-y-auto">
                  {pendingTasks.map((task) => {
                    const isBusy = Boolean(busyIds[task.id]);
                    return (
                      <div
                        key={task.id}
                        className={`p-3 rounded-2xl border space-y-2 ${
                          task.priority === 'URGENT'
                            ? 'bg-rose-50/80 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800'
                            : 'bg-slate-50/90 dark:bg-slate-900/70 border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-xs font-black text-slate-900 dark:text-white truncate">
                              {task.patientName || (isAr ? 'مريض عام' : 'Consigne générale')}
                            </span>
                            {task.priority === 'URGENT' && (
                              <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[9px] font-black uppercase">
                                Urgent
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] font-bold text-slate-400 shrink-0 tabular-nums">
                            {timingLabel(task.timing)} · {formatTimeHM(task.createdAt)}
                          </span>
                        </div>

                        {Array.isArray(task.presets) && task.presets.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {task.presets.map((p) => (
                              <span
                                key={p}
                                className="px-2 py-0.5 rounded-full bg-teal-500/15 text-teal-800 dark:text-teal-200 border border-teal-500/30 text-[10px] font-black"
                              >
                                {p}
                              </span>
                            ))}
                          </div>
                        )}

                        {task.message && (
                          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white/80 dark:bg-slate-950/50 rounded-xl px-2.5 py-1.5 border border-slate-200/70 dark:border-slate-800">
                            {task.message}
                          </p>
                        )}

                        <div className="flex items-center gap-1.5 pt-0.5">
                          <input
                            type="text"
                            value={vitalNotes[task.id] ?? ''}
                            onChange={(e) => setVitalNotes((v) => ({ ...v, [task.id]: e.target.value }))}
                            placeholder={isAr ? 'النتيجة (مثال: TA 13/8)...' : 'Résultat / TA (ex: 13/8)...'}
                            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                          />
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleUpdateTaskStatus(task, 'DONE')}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black flex items-center gap-1 cursor-pointer shrink-0 active:scale-95 disabled:opacity-60"
                          >
                            {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                            <span>{isAr ? 'تم' : 'Fait'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )
          )}
        </div>
      )}

      {/* 2. Slide-Over Cabinet Intercom & Nursing Tasks Drawer */}
      {drawerOpen && (
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          className="fixed inset-0 z-[1000] bg-slate-950/50 backdrop-blur-[2px] flex justify-end"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <div className="w-full max-w-md h-full bg-white dark:bg-[#081326] shadow-2xl border-s border-slate-200 dark:border-slate-800 flex flex-col animate-in slide-in-from-right duration-200">
            {/* Drawer Header */}
            <div className="px-4 py-3.5 bg-gradient-to-r from-[#071a2b] via-[#0c2740] to-[#005f73] text-white flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-teal-400/20 border border-teal-300/35 flex items-center justify-center shrink-0">
                  <Stethoscope className="w-4.5 h-4.5 text-teal-300" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-black truncate">
                    {activeTab === 'CHAT'
                      ? (isSecretary
                          ? (doctorName || (isAr ? 'الطبيب' : 'Médecin'))
                          : displaySecretaryLabel)
                      : (isAr ? 'الإنتركوم ومهام الممرضة' : 'Intercom & Soins Cabinet')}
                  </h3>
                  <p className="text-[10px] text-teal-200/85 font-semibold flex items-center gap-1.5 truncate">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                    <span className="truncate">
                      {activeTab === 'CHAT'
                        ? (isSecretary
                            ? (isAr ? 'محادثة مباشرة مع الطبيب' : 'Chat direct avec le médecin')
                            : (isAr ? 'السكرتارية / التمريض · مباشر' : 'Secrétariat / Infirmier · En direct'))
                        : (isAr ? 'متزامن لحظياً مع المكتب والاستقبال' : 'Sync direct Médecin ↔ Secrétaire / Infirmier')}
                    </span>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (activeTab !== 'CHAT') {
                      setActiveTab('CHAT');
                      setUnreadChat(0);
                      setSearchOpen(true);
                    } else {
                      setSearchOpen((prev) => {
                        const next = !prev;
                        if (!next) setSearchQuery('');
                        return next;
                      });
                    }
                    setTimeout(() => searchInputRef.current?.focus(), 60);
                  }}
                  className={`p-1.5 rounded-xl transition-colors cursor-pointer ${
                    searchOpen && activeTab === 'CHAT'
                      ? 'bg-teal-400/30 text-teal-200 ring-1 ring-teal-300/60'
                      : 'bg-white/10 hover:bg-white/20 text-white'
                  }`}
                  title={isAr ? 'بحث في المحادثة' : 'Rechercher dans la conversation'}
                  aria-label={isAr ? 'بحث في المحادثة' : 'Rechercher dans la conversation'}
                >
                  <Search className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  aria-label="Fermer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Tabs Switch */}
            <div className="p-2 bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 grid grid-cols-2 gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('TASK')}
                className={`py-2 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                  activeTab === 'TASK'
                    ? 'bg-[#00A896] text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                }`}
              >
                <Syringe className="w-3.5 h-3.5" />
                <span>{isAr ? 'مهام العناية' : 'Tâches Soins'}</span>
                {pendingTasks.length > 0 && (
                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${activeTab === 'TASK' ? 'bg-white/25 text-white' : 'bg-rose-500 text-white'}`}>
                    {pendingTasks.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('CHAT');
                  setUnreadChat(0);
                }}
                className={`py-2 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                  activeTab === 'CHAT'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>{isAr ? 'رسائل مباشرة' : 'Chat Cabinet'}</span>
                {unreadChat > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px]">
                    {unreadChat}
                  </span>
                )}
              </button>
            </div>

            {/* TAB 1: CARE TASKS (Option 1) */}
            {activeTab === 'TASK' && (
              <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
                {/* Doctor Task Composer */}
                {!isSecretary && (
                  <form
                    onSubmit={handleSendTask}
                    className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-[#00A896]" />
                        {isAr ? 'إسناد مهمة للممرضة / السكرتيرة' : 'Nouvelle Consigne Infirmier / Secrétaire'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setTaskPriority((p) => (p === 'URGENT' ? 'NORMAL' : 'URGENT'))}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black cursor-pointer border transition-all ${
                          taskPriority === 'URGENT'
                            ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                            : 'bg-white dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {taskPriority === 'URGENT' ? '🔴 Urgent' : '⚪ Normal'}
                      </button>
                    </div>

                    {/* Patient Picker + Timing */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="relative">
                        <User className="w-3.5 h-3.5 text-slate-400 absolute top-2.5 start-2.5 pointer-events-none" />
                        <input
                          type="text"
                          list="intercom-patient-list"
                          value={taskPatient}
                          onChange={(e) => {
                            const val = e.target.value;
                            setTaskPatient(val);
                            const match = patientOptions.find((p) => p.name.toLowerCase() === val.trim().toLowerCase());
                            if (match) {
                              setTaskPhone(match.phone || '');
                              setTaskAppointmentId(match.id || null);
                            }
                          }}
                          placeholder={isAr ? 'اسم المريض (اختياري)...' : 'Patient (ou général)...'}
                          className="w-full ps-8 pe-2.5 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[#00A896]/30"
                        />
                        <datalist id="intercom-patient-list">
                          {patientOptions.map((p) => (
                            <option key={p.name} value={p.name} />
                          ))}
                        </datalist>
                      </div>

                      <select
                        value={taskTiming}
                        onChange={(e) => setTaskTiming(e.target.value)}
                        className="px-2.5 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[#00A896]/30"
                      >
                        <option value="BEFORE">{isAr ? '⏱️ قبل دخول المريض' : '⏱️ Avant la visite'}</option>
                        <option value="DURING">{isAr ? '🩺 أثناء الفحص' : '🩺 Pendant la visite'}</option>
                        <option value="AFTER">{isAr ? '💉 بعد الفحص' : '💉 Après la visite'}</option>
                      </select>
                    </div>

                    {/* 1-Click Nursing Presets */}
                    <div>
                      <span className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">
                        {isAr ? 'إجراءات سريعة (نقرة واحدة)' : 'Soins rapides (1 clic)'}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {NURSING_PRESETS.map((p) => {
                          const active = taskPresets.includes(p.id);
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => togglePreset(p.id)}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all cursor-pointer ${
                                active
                                  ? 'bg-[#00A896] text-white border-[#00A896] shadow-xs'
                                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-teal-400'
                              }`}
                            >
                              {p.icon} {isAr ? p.labelAr : p.labelFr}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Custom Note + Voice Dictation */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                          {isAr ? 'تعليمات أو رسالة (كتابة أو صوت)' : 'Précisions / Message (texte ou voix)'}
                        </label>
                        <VoiceMicButton value={taskMessage} onChange={setTaskMessage} compact />
                      </div>
                      <textarea
                        rows={2}
                        value={taskMessage}
                        onChange={(e) => setTaskMessage(e.target.value)}
                        placeholder={isAr ? 'مثال: حقنة فولتارين + قيس الضغط قبل المغادرة...' : 'Ex: Injection Voltarène IM + contrôler tension avant départ...'}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#00A896]/30 resize-none"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={sendingTask || (taskPresets.length === 0 && !taskMessage.trim())}
                      className="w-full py-2.5 rounded-xl bg-[#00A896] hover:bg-[#008F80] disabled:opacity-50 text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-sm cursor-pointer transition-all"
                    >
                      {sendingTask ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                      <span>{isAr ? 'إرسال المهمة فوراً' : 'Envoyer à l’infirmière / secrétaire'}</span>
                    </button>
                  </form>
                )}

                {/* Task Feed */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                      {isAr ? `قائمة المهام (${tasks.length})` : `Suivi des soins (${tasks.length})`}
                    </span>
                  </div>

                  {tasks.length === 0 ? (
                    <div className="text-center py-8 px-4 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-400">
                      {isAr ? 'لا توجد مهام عناية مسجلة حالياً.' : 'Aucune consigne de soin envoyée pour le moment.'}
                    </div>
                  ) : (
                    tasks.map((task) => {
                      const isDone = task.status === 'DONE';
                      const isBusy = Boolean(busyIds[task.id]);
                      return (
                        <div
                          key={task.id}
                          className={`p-3 rounded-2xl border space-y-2 transition-all ${
                            isDone
                              ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200/80 dark:border-emerald-900/50'
                              : task.priority === 'URGENT'
                                ? 'bg-rose-50/75 dark:bg-rose-950/25 border-rose-300 dark:border-rose-800'
                                : 'bg-white dark:bg-slate-900/70 border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-black text-slate-900 dark:text-white">
                                  {task.patientName || (isAr ? 'مهمة عامة' : 'Consigne cabinet')}
                                </span>
                                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold">
                                  {timingLabel(task.timing)}
                                </span>
                                {task.priority === 'URGENT' && !isDone && (
                                  <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-rose-600 text-white font-black uppercase">
                                    Urgent
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-slate-400 font-semibold mt-0.5 flex items-center gap-1">
                                <Clock className="w-2.5 h-2.5" />
                                <span>{formatTimeHM(task.createdAt)}</span>
                                {isDone && task.completedBy && (
                                  <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                                    · ✅ {task.completedBy} ({formatTimeHM(task.completedAt)})
                                  </span>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleDeleteItem(task.id)}
                              className="p-1 rounded-lg text-slate-400 hover:text-rose-500 cursor-pointer"
                              title={isAr ? 'حذف' : 'Supprimer'}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {Array.isArray(task.presets) && task.presets.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {task.presets.map((p) => (
                                <span
                                  key={p}
                                  className="px-2 py-0.5 rounded-full bg-teal-500/12 text-teal-800 dark:text-teal-300 border border-teal-500/25 text-[10px] font-black"
                                >
                                  {p}
                                </span>
                              ))}
                            </div>
                          )}

                          {task.message && (
                            <p className="text-xs text-slate-700 dark:text-slate-200 font-medium leading-snug">
                              {task.message}
                            </p>
                          )}

                          {isDone ? (
                            task.secretaryNote ? (
                              <div className="px-2.5 py-1.5 rounded-xl bg-emerald-100/80 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 text-[11px] font-bold">
                                📋 {isAr ? 'النتيجة / ملاحظة:' : 'Retour infirmier :'} {task.secretaryNote}
                              </div>
                            ) : null
                          ) : (
                            <div className="flex items-center gap-1.5 pt-1">
                              <input
                                type="text"
                                value={vitalNotes[task.id] ?? ''}
                                onChange={(e) => setVitalNotes((v) => ({ ...v, [task.id]: e.target.value }))}
                                placeholder={isAr ? 'النتيجة (TA، السكري...)' : 'Note / Constantes (ex: TA 12/8)...'}
                                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold"
                              />
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleUpdateTaskStatus(task, 'DONE')}
                                className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black flex items-center gap-1 cursor-pointer shrink-0"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>{isAr ? 'تم' : 'Fait'}</span>
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: TWO-WAY CABINET INTERCOM CHAT (Option 3) */}
            {activeTab === 'CHAT' && (
              <div className="flex-1 flex flex-col min-h-0">
                {/* WhatsApp-style Jump-to-Match Search Bar */}
                {searchOpen && (
                  <div className="px-3 py-2 bg-slate-100/95 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1.5 shrink-0">
                    <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      autoFocus
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleJumpMatch(e.shiftKey ? 1 : -1);
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          e.stopPropagation();
                          setSearchOpen(false);
                          setSearchQuery('');
                        }
                      }}
                      placeholder={isAr ? 'ابحث في المحادثة...' : 'Rechercher dans la conversation...'}
                      className="flex-1 min-w-0 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/35"
                    />
                    {searchQuery.trim() && (
                      <span className="text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400 tabular-nums shrink-0 px-1">
                        {searchMatchIds.length > 0 ? `${activeMatchIdx + 1}/${searchMatchIds.length}` : '0/0'}
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={searchMatchIds.length === 0}
                      onClick={() => handleJumpMatch(-1)}
                      className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 disabled:opacity-35 cursor-pointer"
                      title={isAr ? 'النتيجة السابقة' : 'Résultat précédent'}
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={searchMatchIds.length === 0}
                      onClick={() => handleJumpMatch(1)}
                      className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 disabled:opacity-35 cursor-pointer"
                      title={isAr ? 'النتيجة التالية' : 'Résultat suivant'}
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        setSearchQuery('');
                      }}
                      className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
                      title={isAr ? 'إغلاق البحث' : 'Fermer la recherche'}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
                  {chats.length === 0 ? (
                    <div className="text-center py-10 px-4 text-xs font-semibold text-slate-400 space-y-1.5">
                      <MessageSquare className="w-7 h-7 mx-auto text-slate-300 dark:text-slate-600" />
                      <p>
                        {isAr
                          ? 'راسل السكرتيرة / الممرضة مباشرة هنا في سرية تامة.'
                          : 'Échangez des messages instantanés privés entre le médecin et le secrétariat.'}
                      </p>
                    </div>
                  ) : (
                    chats.map((msg, idx) => {
                      const isMine = msg.senderRole === myRole;
                      const isDeleted = Boolean(msg.isDeleted || msg.status === 'DELETED');
                      const isEditing = editingMsgId === msg.id;
                      const isSavingEdit = savingEditId === msg.id;
                      const isDeleting = deletingMsgId === msg.id;
                      const isActiveMatch = searchOpen && activeMatchId === msg.id;

                      const currDayKey = getChatDayKey(msg.createdAt);
                      const prevDayKey = idx > 0 ? getChatDayKey(chats[idx - 1].createdAt) : '';
                      const showDatePill = Boolean(currDayKey && currDayKey !== prevDayKey);

                      const senderDisplayName =
                        (msg.senderName && msg.senderName.trim()) ||
                        (msg.senderRole === 'DOCTOR'
                          ? (doctorName || (isAr ? 'الطبيب' : 'Médecin'))
                          : (secretaryNames[0] || (isAr ? 'السكرتيرة' : 'Secrétariat')));

                      return (
                        <React.Fragment key={msg.id}>
                          {showDatePill && (
                            <div className="flex justify-center my-2">
                              <span className="px-3 py-0.5 rounded-full bg-slate-200/80 dark:bg-slate-800/90 text-slate-600 dark:text-slate-300 text-[10px] font-bold shadow-2xs capitalize">
                                {formatWhatsAppDateLabel(msg.createdAt, isAr)}
                              </span>
                            </div>
                          )}

                          {isDeleted ? (
                            <div className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                              <div className="max-w-[85%] px-3 py-1.5 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-900/60 text-slate-400 dark:text-slate-500 text-[11px] italic flex items-center gap-1.5 select-none">
                                <Ban className="w-3 h-3 shrink-0 opacity-75" />
                                <span>{isAr ? 'تم حذف هذه الرسالة' : 'Message supprimé'}</span>
                                <span className="text-[9px] not-italic opacity-75 ms-1">{formatTimeHM(msg.createdAt)}</span>
                              </div>
                            </div>
                          ) : (
                            <div
                              ref={(el) => {
                                if (el) messageRefs.current[msg.id] = el;
                              }}
                              className={`group flex items-center gap-1.5 ${isMine ? 'justify-end' : 'justify-start'}`}
                            >
                              {isMine && !isEditing && (
                                <div className="flex items-center gap-0.5 opacity-75 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handleStartEditChat(msg)}
                                    className="p-1.5 rounded-full text-slate-400 hover:text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-950/60 transition-colors cursor-pointer"
                                    title={isAr ? 'تعديل الرسالة' : 'Modifier'}
                                    aria-label={isAr ? 'تعديل الرسالة' : 'Modifier'}
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isDeleting}
                                    onClick={() => handleDeleteChatMessage(msg)}
                                    className="p-1.5 rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/60 transition-colors cursor-pointer disabled:opacity-50"
                                    title={isAr ? 'حذف الرسالة' : 'Supprimer'}
                                    aria-label={isAr ? 'حذف الرسالة' : 'Supprimer'}
                                  >
                                    {isDeleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                                  </button>
                                </div>
                              )}

                              <div
                                className={`max-w-[82%] px-3 py-2 rounded-2xl text-xs font-semibold shadow-xs transition-all ${
                                  isMine
                                    ? 'bg-[#00A896] text-white rounded-be-sm'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-bs-sm border border-slate-200 dark:border-slate-700'
                                } ${isActiveMatch ? 'ring-2 ring-amber-400 ring-offset-2 dark:ring-offset-[#081326]' : ''}`}
                              >
                                <div className={`text-[9px] font-black mb-0.5 flex items-center gap-1 flex-wrap ${isMine ? 'text-teal-100' : 'text-indigo-500 dark:text-indigo-300'}`}>
                                  <span>{senderDisplayName}</span>
                                  <span>·</span>
                                  <span>{formatTimeHM(msg.createdAt)}</span>
                                  {msg.editedAt && (
                                    <span className={`italic font-semibold opacity-90 ${isMine ? 'text-teal-50' : 'text-slate-400 dark:text-slate-400'}`}>
                                      · {isAr ? `معدّل ${formatTimeHM(msg.editedAt)}` : `Modifié à ${formatTimeHM(msg.editedAt)}`}
                                    </span>
                                  )}
                                </div>

                                {isEditing ? (
                                  <div className="flex items-center gap-1 mt-1">
                                    <input
                                      type="text"
                                      autoFocus
                                      value={editingText}
                                      onChange={(e) => setEditingText(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter' && !e.shiftKey) {
                                          e.preventDefault();
                                          handleSaveEditChat(msg);
                                        } else if (e.key === 'Escape') {
                                          e.preventDefault();
                                          e.stopPropagation();
                                          handleCancelEditChat();
                                        }
                                      }}
                                      className="flex-1 min-w-[140px] px-2 py-1 rounded-lg bg-white text-slate-900 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-white/70"
                                    />
                                    <button
                                      type="button"
                                      disabled={isSavingEdit || !editingText.trim()}
                                      onClick={() => handleSaveEditChat(msg)}
                                      className="p-1 rounded-lg bg-white/20 hover:bg-white/30 text-white cursor-pointer disabled:opacity-50"
                                      title={isAr ? 'حفظ' : 'Enregistrer'}
                                    >
                                      {isSavingEdit ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={handleCancelEditChat}
                                      className="p-1 rounded-lg bg-white/10 hover:bg-white/25 text-white cursor-pointer"
                                      title={isAr ? 'إلغاء' : 'Annuler'}
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ) : (
                                  <p className="leading-snug whitespace-pre-wrap break-words">
                                    {searchOpen && searchQuery.trim()
                                      ? renderHighlightedText(msg.message, searchQuery)
                                      : msg.message}
                                  </p>
                                )}
                              </div>
                            </div>
                          )}
                        </React.Fragment>
                      );
                    })
                  )}
                  <div ref={chatEndRef} />
                </div>

                {/* Quick Chips + Input Bar */}
                <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/70 space-y-2 shrink-0">
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    {(isSecretary ? SECRETARY_CHAT_CHIPS : DOCTOR_CHAT_CHIPS).map((c) => {
                      const label = isAr ? c.ar : c.fr;
                      return (
                        <button
                          key={label}
                          type="button"
                          onClick={() => handleSendChat(label)}
                          className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap cursor-pointer shrink-0 transition-colors"
                        >
                          ⚡ {label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <VoiceMicButton value={chatMessage} onChange={setChatMessage} compact />
                    <input
                      type="text"
                      value={chatMessage}
                      onChange={(e) => setChatMessage(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSendChat();
                        }
                      }}
                      placeholder={isAr ? 'اكتب رسالة سريعة...' : 'Écrire un message au cabinet...'}
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                    />
                    <button
                      type="button"
                      disabled={sendingChat || !chatMessage.trim()}
                      onClick={() => handleSendChat()}
                      className="p-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white cursor-pointer shrink-0"
                      title={isAr ? 'إرسال' : 'Envoyer'}
                    >
                      {sendingChat ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      {/* 3. Centered Full-Screen Blurred Urgent Alert Modal (Re-appears every 5s until marked DONE) */}
      {showUrgentModal && activeUrgentTask && (
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          className="fixed inset-0 z-[1100] bg-slate-950/65 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-150"
        >
          <div className="w-full max-w-lg rounded-[28px] overflow-hidden bg-white dark:bg-[#081326] border-2 border-rose-500 shadow-[0_32px_90px_-12px_rgba(225,29,72,0.55)] animate-in zoom-in-95 duration-200">
            {/* Urgent Crimson Header */}
            <div className="px-6 py-4 bg-gradient-to-r from-rose-600 via-red-600 to-rose-700 text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative w-11 h-11 rounded-2xl bg-white/20 border border-white/30 flex items-center justify-center shrink-0">
                  <span className="absolute inset-0 rounded-2xl bg-white/30 animate-ping" />
                  <AlertTriangle className="w-6 h-6 text-white relative z-10" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full bg-white text-rose-700 text-[10px] font-black uppercase tracking-wider">
                      {isAr ? 'عاجل جداً' : 'URGENT'}
                    </span>
                    {urgentPendingTasks.length > 1 && (
                      <span className="px-2 py-0.5 rounded-full bg-black/25 text-white text-[10px] font-black">
                        +{urgentPendingTasks.length - 1} {isAr ? 'أخرى' : 'autre(s)'}
                      </span>
                    )}
                  </div>
                  <h3 className="text-base sm:text-lg font-black truncate mt-0.5">
                    {isAr ? 'تعليمة عاجلة من الطبيب' : 'Consigne Urgente du Médecin'}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={handleSnoozeUrgent}
                className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer shrink-0 transition-colors"
                title={isAr ? 'تذكير بعد 5 ثوانٍ' : 'Rappeler dans 5 secondes'}
                aria-label="Rappeler dans 5 secondes"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-4">
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-slate-500 dark:text-slate-400">
                <span className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <User className="w-4 h-4 text-rose-500 shrink-0" />
                  <span>{activeUrgentTask.patientName || (isAr ? 'تعليمة عامة' : 'Consigne générale')}</span>
                </span>
                <span className="px-2.5 py-1 rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[11px] font-black tabular-nums shrink-0">
                  {timingLabel(activeUrgentTask.timing)} · {formatTimeHM(activeUrgentTask.createdAt)}
                </span>
              </div>

              {Array.isArray(activeUrgentTask.presets) && activeUrgentTask.presets.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {activeUrgentTask.presets.map((p) => (
                    <span
                      key={p}
                      className="px-3 py-1 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-200 border border-rose-400/40 text-xs font-black"
                    >
                      💉 {p}
                    </span>
                  ))}
                </div>
              )}

              {activeUrgentTask.message && (
                <div className="p-4 rounded-2xl bg-rose-50/80 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-800/70 text-base sm:text-lg font-black text-slate-900 dark:text-white leading-snug whitespace-pre-wrap break-words">
                  {activeUrgentTask.message}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                  {isAr ? 'ملاحظة / النتيجة (اختياري)' : 'Résultat / Constantes (optionnel)'}
                </label>
                <input
                  type="text"
                  value={vitalNotes[activeUrgentTask.id] ?? ''}
                  onChange={(e) => setVitalNotes((v) => ({ ...v, [activeUrgentTask.id]: e.target.value }))}
                  placeholder={isAr ? 'مثال: TA 13/8، تم التنفيذ...' : 'Ex: TA 13/8, injection faite...'}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-rose-500/35"
                />
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={Boolean(busyIds[activeUrgentTask.id])}
                  onClick={() => handleUpdateTaskStatus(activeUrgentTask, 'DONE')}
                  className="flex-1 py-3.5 px-5 rounded-2xl bg-gradient-to-r from-emerald-600 to-[#00A896] hover:from-emerald-700 hover:to-[#008F80] active:scale-[0.99] text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/25 cursor-pointer disabled:opacity-60 transition-all"
                >
                  {busyIds[activeUrgentTask.id] ? (
                    <Loader2 className="w-4.5 h-4.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-5 h-5" />
                  )}
                  <span>{isAr ? 'تم التنفيذ (تأكيد)' : 'Fait — Valider la consigne'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleSnoozeUrgent}
                  className="py-3.5 px-4 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors shrink-0"
                >
                  <Clock className="w-4 h-4 text-rose-500" />
                  <span>{isAr ? 'تذكير بعد 5 ثوانٍ' : 'Rappeler (5s)'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );

  return createPortal(portalContent, document.body);
}
