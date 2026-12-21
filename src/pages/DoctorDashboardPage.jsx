import React, { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Shield, Lock, ArrowLeft, Home, LogOut, X, MessageSquare } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import api from '../services/api';

// Doctor Header & Navigation (eager)
import DoctorHeader from '../components/doctor/DoctorHeader';
import DoctorTabsNav from '../components/doctor/DoctorTabsNav';
import SecretaryCheckoutBanner from '../components/doctor/SecretaryCheckoutBanner';
import CabinetIntercomWidget from '../components/doctor/CabinetIntercomWidget';
import MobileDoctorHub from '../components/doctor/MobileDoctorHub';
import MobileDoctorProfileSheet from '../components/doctor/MobileDoctorProfileSheet';
import { DashboardSkeleton } from '../components/common/SkeletonLoader';
import { ENABLE_REVIEWS, ENABLE_TELECONSULTATION, ENABLE_CNAM_BULLETIN } from '../config/features';
import { isMobileApp, MOBILE_DOCTOR_TABS } from '../utils/mobilePlatform';

const DoctorProfileModal = lazy(() => import('../components/doctor/DoctorProfileModal'));

// Lazy-loaded Doctor Dashboard Tabs for fast loading
const DoctorCaisseTab = lazy(() => import('../components/doctor/DoctorCaisseTab'));
const DoctorEhrTab = lazy(() => import('../components/doctor/DoctorEhrTab'));
const DoctorCabinetTab = lazy(() => import('../components/doctor/DoctorCabinetTab'));
const DoctorWhatsappTab = lazy(() => import('../components/doctor/DoctorWhatsappTab'));
const DoctorAgendaTab = lazy(() => import('../components/doctor/DoctorAgendaTab'));
const DoctorBureauTab = lazy(() => import('../components/doctor/DoctorBureauTab'));
const DoctorOrdonnanceTab = lazy(() => import('../components/doctor/DoctorOrdonnanceTab'));
const DoctorCnamTab = lazy(() => import('../components/doctor/DoctorCnamTab'));
const DoctorRetardTab = lazy(() => import('../components/doctor/DoctorRetardTab'));
const DoctorLiaisonTab = lazy(() => import('../components/doctor/DoctorLiaisonTab'));
const DoctorReputationTab = lazy(() => import('../components/doctor/DoctorReputationTab'));
const DoctorTeleconsultTab = lazy(() => import('../components/doctor/DoctorTeleconsultTab'));
const DoctorSubscriptionTab = lazy(() => import('../components/doctor/DoctorSubscriptionTab'));
const DoctorGuidedTour = lazy(() => import('../components/doctor/DoctorGuidedTour'));

export default function DoctorDashboardPage() {
  const { user, loading, logout, setUser } = useAuth();
  const { queue, joinDoctor, socket, delayMinutes: socketDelayMinutes = 0 } = useSocket();
  const { isDark, toggleTheme } = useTheme();
  const { lang } = useLanguage();
  const isAr = lang === 'ar';
  const navigate = useNavigate();

  const mobileMode = isMobileApp();
  // Active Tab state: Hub grid (null) on mobile app, 'bureau' (Bureau Docteur) on desktop web (secretaries auto-redirect to 'agenda')
  const [activeTab, setActiveTab] = useState(() => (isMobileApp() ? null : 'bureau'));
  const [mobileProfileOpen, setMobileProfileOpen] = useState(false);
  const [mobileAdvancedProfileOpen, setMobileAdvancedProfileOpen] = useState(false);
  const [hubDelayMinutes, setHubDelayMinutes] = useState(0);

  // In mobile app mode, restrict activeTab to the 4 compact hub modules (or null for Hub)
  useEffect(() => {
    if (!ENABLE_CNAM_BULLETIN && activeTab === 'cnam') {
      setActiveTab(mobileMode ? null : 'agenda');
      return;
    }
    if (mobileMode && activeTab !== null && !MOBILE_DOCTOR_TABS.includes(activeTab)) {
      setActiveTab(null);
    }
  }, [mobileMode, activeTab]);
  const [appointments, setAppointments] = useState([]);
  const [doctorProfile, setDoctorProfile] = useState(null);
  const [tourOpen, setTourOpen] = useState(false);

  // Security Gate: Verify doctor / secretary authentication and role
  const normalizedRole = String(user?.role || '').toUpperCase();
  const isSecretary = normalizedRole === 'SECRETAIRE' || normalizedRole === 'SECRETARY';
  const secretaryAllowedTabs = useMemo(() => {
    if (!isSecretary) return null;
    const perms = user?.secretaryPermissions || {};
    const allowed = ['agenda'];
    if (perms.retard !== false) allowed.push('retard');
    if (perms.caisse) allowed.push('caisse');
    if (perms.whatsapp) allowed.push('whatsapp');
    if (perms.cabinet) allowed.push('cabinet');
    return allowed;
  }, [isSecretary, user?.secretaryPermissions]);

  const isDoctorAuthorized = Boolean(
    user && (
      normalizedRole === 'DOCTOR' ||
      normalizedRole === 'PRATICIEN' ||
      normalizedRole === 'SECRETAIRE' ||
      normalizedRole === 'SECRETARY' ||
      normalizedRole === 'ADMIN' ||
      normalizedRole === 'SUPER_ADMIN' ||
      Boolean(user.doctorId)
    )
  );

  const isLocked = typeof window !== 'undefined' && sessionStorage.getItem('sahatn_doctor_session_locked') === 'true';

  const hasCachedDoctorAuth = typeof window !== 'undefined' && (
    localStorage.getItem('sahatn_doctor_authenticated') === 'true' ||
    sessionStorage.getItem('sahatn_doctor_authenticated') === 'true'
  );

  useEffect(() => {
    if (!loading) {
      if (isDoctorAuthorized || hasCachedDoctorAuth) {
        if (typeof window !== 'undefined') {
          sessionStorage.removeItem('sahatn_doctor_session_locked');
          sessionStorage.setItem('sahatn_doctor_active_session', 'true');
        }
      } else {
        navigate('/doctor/auth?reason=locked', { replace: true });
      }
    }
  }, [loading, isDoctorAuthorized, hasCachedDoctorAuth, navigate]);

  // ════════ BROWSER BACK BUTTON CONFIRMATION GUARD (Option 1 — Zero Accidental Logout) ════════
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const allowLeaveRef = useRef(false);

  useEffect(() => {
    if (mobileMode) return;
    // Session is active and unlocked upon fresh dashboard entry
    sessionStorage.removeItem('sahatn_doctor_session_locked');
    sessionStorage.setItem('sahatn_doctor_active_session', 'true');

    // Push guard history entry so accidental browser Back is intercepted cleanly
    window.history.pushState({ doctorSessionActive: true }, '', window.location.href);

    const handleBrowserNavigation = () => {
      if (allowLeaveRef.current) return;
      // Keep the doctor safely on the dashboard & ask for confirmation instead of logging out
      window.history.pushState({ doctorSessionActive: true }, '', window.location.href);
      setShowLeaveModal(true);
    };

    window.addEventListener('popstate', handleBrowserNavigation);
    return () => {
      window.removeEventListener('popstate', handleBrowserNavigation);
    };
  }, [mobileMode]);

  useEffect(() => {
    if (!showLeaveModal) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setShowLeaveModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showLeaveModal]);

  const handleGoHomeStayingConnected = () => {
    allowLeaveRef.current = true;
    setShowLeaveModal(false);
    navigate('/');
  };

  const handleConfirmLogoutFromBack = () => {
    allowLeaveRef.current = true;
    setShowLeaveModal(false);
    sessionStorage.setItem('sahatn_doctor_session_locked', 'true');
    sessionStorage.removeItem('sahatn_doctor_active_session');
    sessionStorage.removeItem('sahatn_doctor_authenticated');
    localStorage.removeItem('sahatn_doctor_authenticated');
    localStorage.removeItem('sahatn_doctor_user');
    if (typeof logout === 'function') {
      try { logout(); } catch {}
    }
    navigate('/doctor/auth?reason=logged_out', { replace: true });
  };

  // Strict doctor identity resolution: non-admin doctors/secretaries are ALWAYS locked to their own JWT doctorId.
  // URL ?doctorId= overrides are ignored & stripped for non-admins to prevent IDOR access to other cabinets.
  const [searchParams, setSearchParams] = useSearchParams();
  const isAdminRole = ['ADMIN', 'SUPER_ADMIN'].includes(String(user?.role || '').toUpperCase());
  const queryDocId = searchParams.get('doctorId') || searchParams.get('doc');
  const ownDoctorId = user?.doctorId || (user?.role === 'DOCTOR' ? (user?.id || user?.uuid) : null);

  const doctorId = isAdminRole
    ? (queryDocId || ownDoctorId || 'doc-1')
    : (ownDoctorId || 'doc-1');

  // Strip any ?doctorId= or ?doc= query param for non-admin users so URL tampering never opens another doctor's space
  useEffect(() => {
    if (!isAdminRole && queryDocId) {
      const next = new URLSearchParams(searchParams);
      next.delete('doctorId');
      next.delete('doc');
      setSearchParams(next, { replace: true });
    }
  }, [isAdminRole, queryDocId, searchParams, setSearchParams]);

  // Load specific doctor's profile from database
  useEffect(() => {
    let isMounted = true;
    async function loadDoctorInfo() {
      if (!doctorId) {
        setDoctorProfile(null);
        return;
      }
      try {
        const res = await api.getDoctorById(doctorId).catch(() => null);
        if (isMounted && res?.data) {
          setDoctorProfile(res.data);
        }
      } catch (err) {
        console.warn('Doctor load profile notice:', err);
      }
    }
    loadDoctorInfo();
    return () => { isMounted = false; };
  }, [doctorId]);

  const doctorName = doctorProfile?.name || user?.name || (user?.role === 'DOCTOR' ? 'Dr. Praticien' : 'Dr. Selim Ben Ali');
  const doctorSpecialty = doctorProfile?.specialtyFr || doctorProfile?.specialty || user?.specialty || (user?.role === 'DOCTOR' ? 'Médecine Générale' : 'Cardiologue');
  const doctorAvatar = doctorProfile?.avatar || user?.avatar || '/images/default-doctor-avatar.svg';

  const [currentPatient, setCurrentPatient] = useState('');
  const [ehrTargetPatient, setEhrTargetPatient] = useState(null);

  useEffect(() => {
    setCurrentPatient('');
  }, [doctorId]);

  // Synchronize completion of sessions across tabs & child components
  useEffect(() => {
    const handleSessionCompleted = () => {
      setCurrentPatient('');
    };
    window.addEventListener('sahatn:session-completed', handleSessionCompleted);
    return () => window.removeEventListener('sahatn:session-completed', handleSessionCompleted);
  }, []);

  // Redirect from disabled or unauthorized tabs (strict secretary RBAC)
  useEffect(() => {
    if (isSecretary && secretaryAllowedTabs && activeTab && !secretaryAllowedTabs.includes(activeTab)) {
      setActiveTab('agenda');
      return;
    }
    if ((!ENABLE_REVIEWS && activeTab === 'reputation') || (!ENABLE_TELECONSULTATION && activeTab === 'teleconsult')) {
      setActiveTab('agenda');
    }
  }, [activeTab, isSecretary, secretaryAllowedTabs]);

  // ════════ REAL-TIME SECRETARY PERMISSIONS & REVOCATION SYNC (Zero Page Refresh) ════════
  useEffect(() => {
    if (!isSecretary || !user) return;
    const myUuid = String(user.uuid || user.id || '');
    const myEmail = String(user.email || '').toLowerCase();

    const matchesMe = (evt) => {
      if (!evt) return false;
      const evtUuid = String(evt.secretaryUuid || evt.uuid || '');
      const evtEmail = String(evt.secretaryEmail || evt.email || '').toLowerCase();
      return (myUuid && evtUuid && evtUuid === myUuid) || (myEmail && evtEmail && evtEmail === myEmail);
    };

    const forceSecretaryLogout = (reason) => {
      try { if (typeof logout === 'function') logout(); } catch {}
      navigate(`/doctor/auth?reason=${reason}`, { replace: true });
    };

    const applyLiveSecretaryUpdate = (evt) => {
      if (!matchesMe(evt)) return;
      if (String(evt.accountStatus || '').toUpperCase() === 'SUSPENDED') {
        forceSecretaryLogout('suspended');
        return;
      }
      const nextPerms = evt.permissions || evt.secretaryPermissions;
      if (nextPerms && typeof nextPerms === 'object' && typeof setUser === 'function') {
        setUser((prev) => {
          if (!prev) return prev;
          const updatedUser = {
            ...prev,
            name: evt.name || prev.name,
            accountStatus: evt.accountStatus || prev.accountStatus || 'ACTIVE',
            secretaryPermissions: nextPerms
          };
          try {
            localStorage.setItem('sahatn_user', JSON.stringify(updatedUser));
            localStorage.setItem('sahatn_doctor_user', JSON.stringify(updatedUser));
          } catch {}
          return updatedUser;
        });
      }
    };

    const handleSecretaryDeleted = (evt) => {
      if (!matchesMe(evt)) return;
      forceSecretaryLogout('revoked');
    };

    if (socket) {
      socket.on('secretary:updated', applyLiveSecretaryUpdate);
      socket.on('secretary:deleted', handleSecretaryDeleted);
    }

    // Silent fallback sync when returning to the browser tab or on socket reconnect
    const syncSecretaryMe = async () => {
      try {
        const res = await api.getMe();
        if (res?.success && res?.user && typeof setUser === 'function') {
          if (String(res.user.accountStatus || '').toUpperCase() === 'SUSPENDED') {
            forceSecretaryLogout('suspended');
            return;
          }
          setUser((prev) => {
            if (!prev) return res.user;
            const prevJson = JSON.stringify(prev.secretaryPermissions || {});
            const nextJson = JSON.stringify(res.user.secretaryPermissions || {});
            if (prevJson === nextJson && prev.accountStatus === res.user.accountStatus && prev.name === res.user.name) {
              return prev;
            }
            try {
              localStorage.setItem('sahatn_user', JSON.stringify(res.user));
              localStorage.setItem('sahatn_doctor_user', JSON.stringify(res.user));
            } catch {}
            return res.user;
          });
        }
      } catch (err) {
        const status = err?.status || err?.response?.status;
        if (status === 401 || status === 403) {
          forceSecretaryLogout('suspended');
        }
      }
    };

    const onVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') syncSecretaryMe();
    };
    window.addEventListener('focus', syncSecretaryMe);
    document.addEventListener('visibilitychange', onVisibilityOrFocus);
    if (socket) socket.on('connect', syncSecretaryMe);

    return () => {
      if (socket) {
        socket.off('secretary:updated', applyLiveSecretaryUpdate);
        socket.off('secretary:deleted', handleSecretaryDeleted);
        socket.off('connect', syncSecretaryMe);
      }
      window.removeEventListener('focus', syncSecretaryMe);
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
    };
  }, [isSecretary, user?.uuid, user?.id, user?.email, socket, setUser, logout, navigate]);

  const loadData = useCallback(async () => {
    if (!doctorId) return;
    try {
      // 1. Load completed session IDs set to persistently prevent completed consultations from resurrecting
      // IMPORTANT: Match strictly by ID — never by patient name alone so returning patients can book again.
      const docKey = doctorId || 'doc-1';
      const completedIds = new Set();
      try {
        const raw = localStorage.getItem(`sahatn_completed_sessions_${docKey}`) || localStorage.getItem('sahatn_completed_sessions');
        if (raw) {
          const list = JSON.parse(raw);
          if (Array.isArray(list)) {
            list.forEach(item => {
              if (item.id && !String(item.id).startsWith('SNC-')) completedIds.add(String(item.id));
              if (item.appointmentId) completedIds.add(String(item.appointmentId));
              if (item.recuId && !String(item.recuId).startsWith('REC-00')) completedIds.add(String(item.recuId));
              if (item.queueId) completedIds.add(String(item.queueId));
            });
          }
        }
      } catch (e) { }

      const res = await api.getQueue(doctorId).catch(() => null);
      const queueData = res?.appointments || res?.data || res?.queue || [];
      if (Array.isArray(queueData)) {
        const scoped = doctorId ? queueData.filter(a => !a.doctorId || a.doctorId === doctorId) : queueData;
        setAppointments(scoped);
        const inConsult = scoped.find(a => {
          const isConsulting = (
            a.status === 'EN_BUREAU' ||
            a.stage === 'EN_CONSULTATION' ||
            a.status === 'IN_CONSULTATION' ||
            a.status === 'IN_PROGRESS'
          );
          if (!isConsulting) return false;
          const pId = String(a.id || '');
          const uId = String(a.uuid || '');
          const aId = String(a.appointmentId || '');
          if ((pId && completedIds.has(pId)) || (uId && completedIds.has(uId)) || (aId && completedIds.has(aId))) {
            return false;
          }
          return true;
        });

        if (inConsult) {
          setCurrentPatient(inConsult.patient || inConsult.patientName || '');
        } else {
          setCurrentPatient('');
        }
      } else {
        setAppointments([]);
        setCurrentPatient('');
      }
    } catch (err) {
      console.warn('Doctor load queue notice:', err);
    }
  }, [doctorId]);

  useEffect(() => {
    if (joinDoctor && doctorId) {
      joinDoctor(doctorId);
    }
    // Keep Flutter native FCM token registration synced with the active doctorId
    try {
      const token = localStorage.getItem('sahatn_token');
      if (doctorId && token && typeof window !== 'undefined' && window.Maw2idiAuth?.postMessage) {
        window.Maw2idiAuth.postMessage(JSON.stringify({
          action: 'LOGIN',
          token,
          userId: user?.uuid || user?.id || null,
          role: user?.role || 'DOCTOR',
          doctorId,
          lang: localStorage.getItem('sahatn_lang') || 'fr'
        }));
      }
    } catch {
      // ignore outside Flutter
    }
    loadData();
  }, [doctorId, joinDoctor, loadData, user?.uuid, user?.id, user?.role]);

  // Live socket synchronization for new bookings & queue changes
  useEffect(() => {
    if (!socket || !doctorId) return;
    const handleSync = () => {
      loadData();
    };
    socket.on('appointment:new', handleSync);
    socket.on('appointment:cancelled', handleSync);
    socket.on('queue:updated', handleSync);
    return () => {
      socket.off('appointment:new', handleSync);
      socket.off('appointment:cancelled', handleSync);
      socket.off('queue:updated', handleSync);
    };
  }, [socket, doctorId, loadData]);

  // Audio Chime Generator using Web Audio API
  const playMedicalChime = () => {
    try {
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, audioCtx.currentTime); // D5
      osc.frequency.exponentialRampToValueAtTime(880, audioCtx.currentTime + 0.3); // A5
      gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.8);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.8);
    } catch (e) {
      console.warn('Web Audio error:', e);
    }
  };

  const handleCallNext = async () => {
    playMedicalChime();
    try {
      const res = await api.callNextPatient(doctorId).catch(() => null);
      if (res && res.success && res.calledPatient) {
        const pName = res.calledPatient.patientName || res.calledPatient.patient || 'Patient suivant';
        try {
          const docKey = doctorId || 'doc-1';
          const key = `sahatn_completed_sessions_${docKey}`;
          const raw = localStorage.getItem(key);
          if (raw) {
            const list = JSON.parse(raw);
            const filtered = list.filter(s => (s.patient || s.name || '').toLowerCase().trim() !== pName.toLowerCase().trim());
            localStorage.setItem(key, JSON.stringify(filtered));
          }
        } catch (e) { }
        setCurrentPatient(pName);
      }
    } catch (err) {
      console.warn('Call next patient error:', err);
    }
  };

  const handleCallSpecificPatient = (patientName) => {
    playMedicalChime();
    if (patientName) {
      try {
        const docKey = doctorId || 'doc-1';
        const key = `sahatn_completed_sessions_${docKey}`;
        const raw = localStorage.getItem(key);
        if (raw) {
          const list = JSON.parse(raw);
          const filtered = list.filter(s => (s.patient || s.name || '').toLowerCase().trim() !== patientName.toLowerCase().trim());
          localStorage.setItem(key, JSON.stringify(filtered));
        }
      } catch (e) { }
    }
    setCurrentPatient(patientName);
  };

  // Daily waiting count: strictly active patients in the waiting room TODAY, resetting to 0 each new day
  // Placed before early returns to comply with React Rules of Hooks
  const todayIso = new Date().toISOString().slice(0, 10);
  const waitingCount = useMemo(() => {
    const list = (appointments && appointments.length > 0) ? appointments : (queue || []);
    return list.filter(item => {
      const matchDoc = !doctorId || item.doctorId === doctorId || item.doctor === doctorName;
      if (!matchDoc) return false;
      const itemDate = item.dateIso || (item.createdAt ? item.createdAt.slice(0, 10) : null) || (item.date ? String(item.date).slice(0, 10) : null);
      const isToday = !itemDate || itemDate === todayIso;
      const isWaiting = item.status === 'EN_ATTENTE' || item.stage === 'SALLE_D_ATTENTE' || item.stage === 'ARRIVE';
      return isToday && isWaiting;
    }).length;
  }, [appointments, queue, doctorId, doctorName, todayIso]);

  // ════════ SECURITY GATES & LOADING RENDERS ════════
  if (loading) {
    return (
      <div className="min-h-screen bg-[#F0FAF9] dark:bg-[#071120] p-4">
        <DashboardSkeleton />
      </div>
    );
  }

  if (!isDoctorAuthorized && !hasCachedDoctorAuth) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#07131e] text-white p-6 space-y-4 text-center">
        <div className="w-16 h-16 rounded-3xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400">
          <Lock className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-black">Accès Sécurisé Réservé aux Praticiens</h2>
        <p className="text-sm text-slate-400 max-w-md">
          Cet espace de consultation et de gestion des dossiers médicaux est strictement confidentiel. Veuillez vous connecter avec votre compte praticien habilité.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={() => navigate('/', { replace: true })}
            className="bg-slate-800 hover:bg-slate-700 text-slate-200 px-5 py-2.5 rounded-xl font-bold text-sm cursor-pointer transition-all border border-slate-700"
          >
            Retour à l'accueil
          </button>
          <button
            onClick={() => navigate('/doctor/auth', { replace: true })}
            className="bg-[#0086cd] hover:bg-[#0074b3] text-white px-6 py-2.5 rounded-xl font-bold text-sm cursor-pointer transition-all shadow-md"
          >
            Se connecter à l'espace praticien
          </button>
        </div>
      </div>
    );
  }

  // Mobile Profile Sheet trigger from bottom nav ("Profil / حسابي") or ?openProfile=1
  useEffect(() => {
    if (!mobileMode) return;
    const handleOpenProfile = () => setMobileProfileOpen(true);
    const handleHubHome = () => setActiveTab(null);
    window.addEventListener('sahatn:open-doctor-profile', handleOpenProfile);
    window.addEventListener('sahatn:doctor-hub-home', handleHubHome);
    if (searchParams.get('openProfile') === '1') {
      setMobileProfileOpen(true);
    }
    return () => {
      window.removeEventListener('sahatn:open-doctor-profile', handleOpenProfile);
      window.removeEventListener('sahatn:doctor-hub-home', handleHubHome);
    };
  }, [mobileMode, searchParams]);

  const [doctorSubscription, setDoctorSubscription] = useState(null);

  // Fetch doctor's live subscription status & listen for real-time admin approval updates
  useEffect(() => {
    if (!doctorId) return;
    let cancelled = false;
    api.getMyPayments(doctorId)
      .then((res) => {
        if (!cancelled && res?.success && res?.data?.subscription) {
          setDoctorSubscription(res.data.subscription);
        }
      })
      .catch(() => {});

    const handlePayUpdate = (evt) => {
      if (evt?.subscription) setDoctorSubscription(evt.subscription);
    };
    if (socket) socket.on('payment:updated', handlePayUpdate);
    return () => {
      cancelled = true;
      if (socket) socket.off('payment:updated', handlePayUpdate);
    };
  }, [doctorId, socket]);

  // Sync live doctor delay for MobileDoctorHub stat card
  useEffect(() => {
    if (!mobileMode || !doctorId) return;
    api.getQueue(doctorId)
      .then((res) => {
        if (res && typeof res.delayMinutes === 'number') setHubDelayMinutes(res.delayMinutes);
      })
      .catch(() => {});
    const onLocalDelay = (e) => {
      if (e?.detail && (!e.detail.doctorId || e.detail.doctorId === doctorId)) {
        const val = typeof e.detail.delayMinutes === 'number' ? e.detail.delayMinutes : (typeof e.detail.minutes === 'number' ? e.detail.minutes : 0);
        setHubDelayMinutes(val);
      }
    };
    window.addEventListener('sahatn:delay-updated', onLocalDelay);
    return () => window.removeEventListener('sahatn:delay-updated', onLocalDelay);
  }, [mobileMode, doctorId]);

  const handleMobileLogout = async () => {
    try { await logout(); } catch {}
    localStorage.removeItem('sahatn_token');
    localStorage.removeItem('sahatn_user');
    localStorage.removeItem('sahatn_doctor_user');
    localStorage.removeItem('sahatn_doctor_authenticated');
    sessionStorage.clear();
    navigate('/doctor/auth?reason=logged_out', { replace: true });
  };

  const mobileSectionTitles = {
    bureau: isAr ? 'مكتب الطبيب' : 'Bureau Docteur',
    agenda: isAr ? 'الجدول وقائمة الانتظار' : 'Agenda & File d\'Attente',
    retard: isAr ? 'تأخير العيادة' : 'Retard Cabinet',
    caisse: isAr ? 'الصندوق والمداخيل' : 'Caisse & Recettes',
    cabinet: isAr ? 'عيادتي وأوقات العمل' : 'Mon Cabinet & Horaires',
    abonnement: isAr ? 'الاشتراك والتجديد' : 'Mon Abonnement'
  };

  const confirmedCount = useMemo(() => {
    return (appointments || []).filter(
      (a) => a && a.status !== 'CANCELLED' && a.status !== 'ANNULE' && a.status !== 'BLOCKED'
    ).length;
  }, [appointments]);

  // ════════ MOBILE APP HUB MODE (4-Tile Home Grid -> Drill-Down View) ════════
  if (mobileMode && activeTab === null) {
    return (
      <>
        <MobileDoctorHub
          doctorId={doctorId}
          doctorName={doctorName}
          doctorSpecialty={doctorSpecialty}
          doctorAvatar={doctorAvatar}
          confirmedCount={confirmedCount}
          waitingCount={waitingCount}
          currentPatient={currentPatient}
          delayMinutes={hubDelayMinutes || socketDelayMinutes || 0}
          subscription={doctorSubscription}
          onSelectTab={(tabId) => setActiveTab(tabId)}
          onOpenProfile={() => setMobileProfileOpen(true)}
          onCallNext={handleCallNext}
        />
        <MobileDoctorProfileSheet
          isOpen={mobileProfileOpen}
          onClose={() => setMobileProfileOpen(false)}
          doctorId={doctorId}
          onDoctorUpdated={(updated) => {
            if (updated) setDoctorProfile(prev => ({ ...prev, ...updated }));
          }}
          onOpenAdvanced={() => setMobileAdvancedProfileOpen(true)}
          onLogout={handleMobileLogout}
        />
        {mobileAdvancedProfileOpen && (
          <Suspense fallback={null}>
            <DoctorProfileModal
              isOpen={mobileAdvancedProfileOpen}
              onClose={() => setMobileAdvancedProfileOpen(false)}
              doctorId={doctorId}
              onDoctorUpdated={(updated) => {
                if (updated) setDoctorProfile(prev => ({ ...prev, ...updated }));
              }}
            />
          </Suspense>
        )}
      </>
    );
  }

  return (
    <div className={`min-h-screen w-full flex flex-col transition-colors duration-300 ${isDark ? 'dark bg-[#071120] text-slate-100' : 'bg-[#F0FAF9] text-slate-800'}`}>

      {/* ════════════════ TOP HEADER: Compact Drill-Down Back Bar on Mobile App, Full DoctorHeader on Desktop ════════════════ */}
      {mobileMode ? (
        <header className="sticky top-0 z-40 bg-gradient-to-r from-[#00897B] to-[#00A896] text-white px-3 py-3 shadow-sm flex items-center justify-between gap-2" dir={isAr ? 'rtl' : 'ltr'}>
          <button
            type="button"
            onClick={() => setActiveTab(null)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-black active:scale-95 transition-transform cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
            <span>{isAr ? 'رجوع' : 'Retour'}</span>
          </button>
          <h1 className="text-sm font-black text-white truncate flex-1 text-center">
            {mobileSectionTitles[activeTab] || ''}
          </h1>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('sahatn:open-intercom', { detail: { mode: isSecretary ? 'TASK' : 'CHAT' } }))}
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white shrink-0 cursor-pointer"
            title={isAr ? 'الإنتركوم ومهام الممرضة' : 'Intercom & Soins'}
          >
            <MessageSquare className="w-4 h-4" />
          </button>
        </header>
      ) : (
        <DoctorHeader
          doctorId={doctorId}
          onResetTab={() => setActiveTab(isSecretary ? 'agenda' : 'bureau')}
          onSelectTab={setActiveTab}
          doctorName={doctorName}
          specialty={doctorSpecialty}
          avatar={doctorAvatar}
          cabinetStatus={currentPatient ? `En consultation: ${currentPatient}` : "Cabinet: Salle Libre"}
          waitingCount={waitingCount}
          onCallNext={handleCallNext}
          isDark={isDark}
          onToggleTheme={toggleTheme}
          isSecretary={isSecretary}
          secretaryName={user?.name || ''}
          onDoctorUpdated={(updated) => {
            if (updated) setDoctorProfile(prev => ({ ...prev, ...updated }));
          }}
        />
      )}

      {/* Mobile Profile Sheet also reachable while inside a section */}
      {mobileMode && (
        <>
          <MobileDoctorProfileSheet
            isOpen={mobileProfileOpen}
            onClose={() => setMobileProfileOpen(false)}
            doctorId={doctorId}
            onDoctorUpdated={(updated) => {
              if (updated) setDoctorProfile(prev => ({ ...prev, ...updated }));
            }}
            onOpenAdvanced={() => setMobileAdvancedProfileOpen(true)}
            onLogout={handleMobileLogout}
          />
          {mobileAdvancedProfileOpen && (
            <Suspense fallback={null}>
              <DoctorProfileModal
                isOpen={mobileAdvancedProfileOpen}
                onClose={() => setMobileAdvancedProfileOpen(false)}
                doctorId={doctorId}
                onDoctorUpdated={(updated) => {
                  if (updated) setDoctorProfile(prev => ({ ...prev, ...updated }));
                }}
              />
            </Suspense>
          )}
        </>
      )}

      {/* ════════════════ MAIN BODY CONTAINER ════════════════ */}
      <main className="flex-1 w-full max-w-[1780px] mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-5 space-y-5">

        {/* ════════ HORIZONTAL SCROLLABLE TABS BAR (Desktop Web only — Mobile uses Hub Grid) ════════ */}
        {!mobileMode && (
          <DoctorTabsNav
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            onOpenTour={isSecretary ? undefined : () => setTourOpen(true)}
            allowedTabs={secretaryAllowedTabs}
          />
        )}

        {/* ════════ LIVE DOCTOR -> SECRETARY CHECKOUT HANDOFF ("À Encaisser") ════════ */}
        <SecretaryCheckoutBanner doctorId={doctorId} isSecretary={isSecretary} />

        {/* ════════ CABINET INTERCOM & NURSING TASKS (Médecin <-> Secrétaire / Infirmier) ════════ */}
        <CabinetIntercomWidget
          doctorId={doctorId}
          doctorName={doctorName}
          isSecretary={isSecretary}
          currentPatient={currentPatient}
          appointments={appointments}
        />

        {/* ════════ ACTIVE TAB CONTENT ════════ */}
        <Suspense fallback={<DashboardSkeleton compact />}>
        {!isSecretary && activeTab === 'bureau' && (
          <DoctorBureauTab
            key={`bureau-${doctorId}`}
            doctorId={doctorId}
            doctorName={doctorName}
            doctorSpecialty={doctorSpecialty}
            doctorProfile={doctorProfile}
            queue={appointments}
            currentPatient={currentPatient}
            onCallPatient={handleCallSpecificPatient}
            onEndConsultation={() => setCurrentPatient('')}
            playChime={playMedicalChime}
            onSelectTab={setActiveTab}
            onOpenPatientEhr={(patientData) => {
              setEhrTargetPatient(patientData ? { ...patientData, _reqTs: Date.now() } : null);
              setActiveTab('ehr');
            }}
          />
        )}

        {activeTab === 'agenda' && (
          <DoctorAgendaTab
            key={`agenda-${doctorId}`}
            queue={appointments}
            currentPatient={currentPatient}
            onCallPatient={handleCallSpecificPatient}
            onEndConsultation={() => setCurrentPatient('')}
            playChime={playMedicalChime}
            onSelectTab={setActiveTab}
            onOpenPatientEhr={isSecretary ? undefined : (patientData) => {
              setEhrTargetPatient(patientData ? { ...patientData, _reqTs: Date.now() } : null);
              setActiveTab('ehr');
            }}
            doctorId={doctorId}
            doctorName={doctorName}
            doctorSpecialty={doctorSpecialty}
            doctorProfile={doctorProfile}
            isSecretary={isSecretary}
            allowedTabs={secretaryAllowedTabs}
          />
        )}

          {activeTab === 'caisse' && (!isSecretary || secretaryAllowedTabs?.includes('caisse')) && (
            <DoctorCaisseTab key={`caisse-${doctorId}`} doctorId={doctorId} doctorName={doctorName} />
          )}

          {!isSecretary && activeTab === 'ehr' && (
            <DoctorEhrTab
              key={`ehr-${doctorId}`}
              doctorId={doctorId}
              doctorName={doctorName}
              appointments={appointments}
              targetPatient={ehrTargetPatient}
              onClearTargetPatient={() => setEhrTargetPatient(null)}
            />
          )}

          {activeTab === 'cabinet' && (!isSecretary || secretaryAllowedTabs?.includes('cabinet')) && (
            <DoctorCabinetTab
              key={`cabinet-${doctorId}`}
              doctorId={doctorId}
              doctorName={doctorName}
              doctorSpecialty={doctorSpecialty}
              doctorProfile={doctorProfile}
            />
          )}

          {activeTab === 'whatsapp' && (!isSecretary || secretaryAllowedTabs?.includes('whatsapp')) && (
            <DoctorWhatsappTab
              key={`whatsapp-${doctorId}`}
              doctorId={doctorId}
              doctorName={doctorName}
              doctorSpecialty={doctorSpecialty}
              currentPatient={currentPatient}
              queue={appointments}
            />
          )}

          {!isSecretary && activeTab === 'ordonnance' && (
            <DoctorOrdonnanceTab
              key={`ordonnance-${doctorId}`}
              doctorId={doctorId}
              doctorName={doctorName}
              doctorSpecialty={doctorSpecialty}
              doctorProfile={doctorProfile}
              currentPatient={currentPatient}
            />
          )}

          {!isSecretary && ENABLE_CNAM_BULLETIN && activeTab === 'cnam' && (
            <DoctorCnamTab
              key={`cnam-${doctorId}`}
              doctorId={doctorId}
              doctorName={doctorName}
              doctorProfile={doctorProfile}
            />
          )}

          {activeTab === 'retard' && (!isSecretary || secretaryAllowedTabs?.includes('retard')) && (
            <DoctorRetardTab key={`retard-${doctorId}`} doctorId={doctorId} doctorName={doctorName} />
          )}

          {!isSecretary && activeTab === 'liaison' && (
            <DoctorLiaisonTab
              key={`liaison-${doctorId}`}
              doctorId={doctorId}
              doctorName={doctorName}
              doctorSpecialty={doctorSpecialty}
              doctorProfile={doctorProfile}
            />
          )}

          {!isSecretary && ENABLE_REVIEWS && activeTab === 'reputation' && (
            <DoctorReputationTab key={`reputation-${doctorId}`} doctorId={doctorId} doctorName={doctorName} />
          )}

          {!isSecretary && activeTab === 'teleconsult' && (
            <DoctorTeleconsultTab key={`teleconsult-${doctorId}`} doctorName={doctorName} />
          )}

          {!isSecretary && activeTab === 'abonnement' && (
            <DoctorSubscriptionTab key={`abonnement-${doctorId}`} doctorId={doctorId} doctorName={doctorName} />
          )}
        </Suspense>

      </main>

      {/* ════════ ACCIDENTAL BACK BUTTON CONFIRMATION MODAL ════════ */}
      {showLeaveModal && (
        <div
          className="fixed inset-0 z-[99999] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowLeaveModal(false);
          }}
        >
          <div className="bg-white dark:bg-[#0c162d] w-full max-w-md rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-[#00A896] to-teal-700 text-white">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center">
                  <Shield className="w-5 h-5" />
                </div>
                <h3 className="text-sm sm:text-base font-black">
                  {lang === 'ar' ? 'مغادرة فضاء الطبيب؟' : 'Quitter votre espace médecin ?'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowLeaveModal(false)}
                className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed font-medium">
                {lang === 'ar'
                  ? 'لقد ضغطت على زر الرجوع. حسابك لا يزال متصلاً بأمان ولم يتم تسجيل خروجك.'
                  : 'Vous avez appuyé sur le bouton Retour. Votre session médecin reste active et aucune donnée n\'a été perdue.'}
              </p>

              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setShowLeaveModal(false)}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#00A896] hover:bg-[#008F80] text-white text-xs sm:text-sm font-black shadow-sm transition-all cursor-pointer"
                >
                  {lang === 'ar' ? 'البقاء في فضاء الطبيب' : 'Rester dans mon espace médecin'}
                </button>

                <button
                  type="button"
                  onClick={handleGoHomeStayingConnected}
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <Home className="w-4 h-4 text-teal-600" />
                  <span>{lang === 'ar' ? 'الذهاب إلى الرئيسية (مع البقاء متصلاً)' : 'Aller à l\'Accueil (rester connecté)'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleConfirmLogoutFromBack}
                  className="w-full py-2.5 px-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>{lang === 'ar' ? 'تسجيل الخروج' : 'Se déconnecter'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ════════ GUIDED ANIMATED TOUR ════════ */}
      {tourOpen && (
        <Suspense fallback={null}>
          <DoctorGuidedTour
            activeTab={activeTab}
            isOpen={tourOpen}
            onClose={() => setTourOpen(false)}
            onFinish={() => setTourOpen(false)}
          />
        </Suspense>
      )}

    </div>
  );
}
