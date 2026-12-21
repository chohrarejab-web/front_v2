import QRCode from 'qrcode';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Calendar, Heart, FileText, Users, Clock, AlertCircle, RefreshCw, X,
  Check, MapPin, QrCode, Video, Plus, Shield, Printer, ExternalLink,
  Edit3, Trash2, Phone, Settings, ChevronDown, ChevronLeft, ChevronRight,
  Lock, LogIn, UserPlus, ArrowLeft,
  Bell, History, CheckCheck
} from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import { hasActiveDelay, isUnspecifiedDelay, formatDelayDuration } from '../utils/delayFormat';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useLanguage } from '../context/LanguageContext';
import TunisianPhoneInput from '../components/common/TunisianPhoneInput';
import { DashboardSkeleton } from '../components/common/SkeletonLoader';
import { ENABLE_TELECONSULTATION } from '../config/features';
import {
  getNotificationTitle,
  getNotificationMessage,
  formatExactNotificationTime,
  getExactNotificationFull
} from '../locales/notificationTranslator';

// Helper to robustly parse appointment date and time into a precise Date object
const parseAppointmentToDateTime = (apt) => {
  if (!apt) return null;
  const now = new Date();
  let year = now.getFullYear();
  let month = now.getMonth();
  let day = now.getDate();

  const rawDate = String(apt.dateIso || apt.date || '').trim();
  if (rawDate) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
      const [y, m, d] = rawDate.split('-').map(Number);
      year = y;
      month = m - 1;
      day = d;
    } else if (/^\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4}$/.test(rawDate)) {
      const parts = rawDate.split(/[\/\-]/).map(Number);
      day = parts[0];
      month = parts[1] - 1;
      year = parts[2];
    } else {
      const lower = rawDate.toLowerCase();
      if (lower.includes('demain') || lower.includes('غدا')) {
        const tmr = new Date(now);
        tmr.setDate(tmr.getDate() + 1);
        year = tmr.getFullYear();
        month = tmr.getMonth();
        day = tmr.getDate();
      } else if (!lower.includes('aujourd') && !lower.includes('اليوم')) {
        const numMatch = rawDate.match(/(\d{1,2})/);
        if (numMatch) day = parseInt(numMatch[1], 10);
        const months = {
          'janv': 0, 'janvier': 0, 'جانفي': 0,
          'févr': 1, 'fevr': 1, 'février': 1, 'فيفري': 1,
          'mars': 2, 'مارس': 2,
          'avr': 3, 'avril': 3, 'أفريل': 3,
          'mai': 4, 'ماي': 4,
          'juin': 5, 'جوان': 5,
          'juil': 6, 'juillet': 6, 'جويلية': 6,
          'août': 7, 'aout': 7, 'أوت': 7,
          'sept': 8, 'septembre': 8, 'سبتمبر': 8,
          'oct': 9, 'octobre': 9, 'أكتوبر': 9,
          'nov': 10, 'novembre': 10, 'نوفمبر': 10,
          'déc': 11, 'dec': 11, 'décembre': 11, 'ديسمبر': 11
        };
        for (const [key, mIdx] of Object.entries(months)) {
          if (lower.includes(key)) {
            month = mIdx;
            break;
          }
        }
      }
    }
  }

  let hours = 23;
  let minutes = 59;
  const timeStr = String(apt.time || '').trim();
  if (timeStr) {
    const timeMatch = timeStr.match(/(\d{1,2})[:hH](\d{2})?/);
    if (timeMatch) {
      hours = parseInt(timeMatch[1], 10);
      minutes = timeMatch[2] ? parseInt(timeMatch[2], 10) : 0;
    }
  }

  return new Date(year, month, day, hours, minutes, 0, 0);
};

// Minimum hours required before an appointment for a patient to cancel online
const CANCELLATION_MIN_HOURS = 4;

const isCompletedStatus = (status) => status === 'COMPLETED' || status === 'TERMINE' || status === 'TERMINÉ' || status === 'DONE';
const isCancelledStatus = (status) => status === 'CANCELLED' || status === 'ANNULE' || status === 'ANNULÉ' || status === 'ABSENT';

// Check if an appointment is expired (scheduled in the past)
const isAppointmentExpired = (apt) => {
  if (!apt) return true;
  if (apt.isExpired || isCompletedStatus(apt.status) || apt.status === 'EXPIRED') return true;
  if (apt.status === 'EN_ATTENTE' || apt.status === 'EN_BUREAU') return false;
  const dt = parseAppointmentToDateTime(apt);
  if (!dt) return false;
  return dt.getTime() < Date.now();
};

// Check if patient cancellation is allowed (>= 4 hours before appointment time)
const getCancellationEligibility = (apt) => {
  if (!apt) return { allowed: false, hoursRemaining: 0 };
  const dt = parseAppointmentToDateTime(apt);
  if (!dt) return { allowed: true, hoursRemaining: Infinity };
  const diffMs = dt.getTime() - Date.now();
  const hoursRemaining = diffMs / (1000 * 60 * 60);
  return {
    allowed: hoursRemaining >= CANCELLATION_MIN_HOURS,
    hoursRemaining: Math.max(0, hoursRemaining)
  };
};

export default function PatientDashboardPage({ onOpenLogin, onOpenSignup }) {
  const { user, isAuthenticated, loading: authLoading } = useAuth();
  const {
    queue,
    delayMinutes,
    socket,
    notifications = [],
    unreadCount = 0,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    clearNotifications,
    refreshNotifications
  } = useSocket();
  const { t, lang, isRtl } = useLanguage();
  const isAr = lang === 'ar';

  // Filters for new Past Appointments and Notifications views
  const [pastAptFilter, setPastAptFilter] = useState('all'); // 'all', 'completed', 'cancelled', 'teleconsult'
  const [notifFilter, setNotifFilter] = useState('all'); // 'all', 'unread', 'rdv'

  // Real-time SMS & WhatsApp incoming message state
  const [incomingMsgAlert, setIncomingMsgAlert] = useState(null);
  const [msgAcknowledged, setMsgAcknowledged] = useState(false);

  // Persistent activeTab across page refresh/reload
  const [activeTab, setActiveTabState] = useState(() => {
    try {
      return sessionStorage.getItem('sahatn_patient_tab') || 'rdv';
    } catch (e) {
      return 'rdv';
    }
  });

  const setActiveTab = (tab) => {
    setActiveTabState(tab);
    try {
      sessionStorage.setItem('sahatn_patient_tab', tab);
    } catch (e) { }
  };

  const [profileData, setProfileData] = useState(null);
  const [loading, setLoading] = useState(true);

  // Demo mode disabled in production
  const demoMode = false;

  // Persistent appointment filter across page refresh (defaults to 'upcoming' so past appointments don't clutter the main view)
  const [aptFilter, setAptFilterState] = useState(() => {
    try {
      const stored = sessionStorage.getItem('sahatn_apt_filter');
      if (!stored || stored === 'all') return 'upcoming';
      return stored;
    } catch (e) {
      return 'upcoming';
    }
  });

  const setAptFilter = (filter) => {
    setAptFilterState(filter);
    try {
      sessionStorage.setItem('sahatn_apt_filter', filter);
    } catch (e) { }
  };

  // Modals state
  const [selectedTicketApt, setSelectedTicketApt] = useState(null);
  // Scannable Appointment Ticket QR Code
  const [ticketQrDataUrl, setTicketQrDataUrl] = useState('');

  useEffect(() => {
    if (!selectedTicketApt) return;
    const ticketText = window.location.origin + '/ticket/' + (selectedTicketApt.id || 'apt-101') + '?ref=' + (selectedTicketApt.ticketNumber || '04') + '&doc=' + encodeURIComponent(selectedTicketApt.doctorName || 'Dr. Selim Ben Ali');
    QRCode.toDataURL(ticketText, { width: 220, margin: 1, color: { dark: '#071A2B', light: '#FFFFFF' } })
      .then(url => setTicketQrDataUrl(url))
      .catch(() => {});
  }, [selectedTicketApt]);
  const [cancelModalApt, setCancelModalApt] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState('');
  const [editCarnetOpen, setEditCarnetOpen] = useState(false);
  const [addDependentOpen, setAddDependentOpen] = useState(false);
  const [actionSuccessMsg, setActionSuccessMsg] = useState('');

  // Close modals on Escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        if (selectedTicketApt) setSelectedTicketApt(null);
        else if (cancelModalApt) setCancelModalApt(null);
        else if (editCarnetOpen) setEditCarnetOpen(false);
        else if (addDependentOpen) setAddDependentOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedTicketApt, cancelModalApt, editCarnetOpen, addDependentOpen]);

  // Real-Time SMS & WhatsApp incoming message listener via Socket.io
  useEffect(() => {
    if (!socket) return;
    const handleIncomingComm = (comm) => {
      if (!comm || comm.direction !== 'OUTBOUND') return;
      // Match if sent to current patient or public broadcast
      const myPhone = user?.phone?.replace(/[^0-9]/g, '') || '';
      const recPhone = comm.recipientPhone?.replace(/[^0-9]/g, '') || '';
      const isForMe = !comm.patientId || (user && comm.patientId === user.uuid) || (myPhone && recPhone && (myPhone.includes(recPhone) || recPhone.includes(myPhone)));

      if (isForMe || comm.template === 'retard_cabinet') {
        setIncomingMsgAlert(comm);
        setMsgAcknowledged(false);
      }
    };

    socket.on('communication:received', handleIncomingComm);
    socket.on('communication:broadcast', handleIncomingComm);

    return () => {
      socket.off('communication:received', handleIncomingComm);
      socket.off('communication:broadcast', handleIncomingComm);
    };
  }, [socket, user]);

  const handleAcknowledgeMsg = async () => {
    if (!incomingMsgAlert) return;
    try {
      await api.replyCommunication({
        communicationId: incomingMsgAlert.id,
        patientName: user?.name || incomingMsgAlert.recipientName || 'Patient',
        patientPhone: user?.phone || incomingMsgAlert.recipientPhone || '+216 98 123 456',
        doctorId: incomingMsgAlert.doctorId || 'doc-1',
        doctorName: incomingMsgAlert.doctorName || 'Dr. Selim Ben Ali',
        channel: incomingMsgAlert.channel || 'whatsapp',
        replyText: 'Accusé de réception confirmé : Bien reçu Docteur, merci !'
      });
      setMsgAcknowledged(true);
      setTimeout(() => setIncomingMsgAlert(null), 3000);
    } catch (e) {
      setIncomingMsgAlert(null);
    }
  };

  // Forms state
  const [carnetForm, setCarnetForm] = useState({
    bloodType: '',
    allergies: '',
    chronicDiseases: '',
    emergencyName: '',
    emergencyPhone: '',
    height: '',
    weight: ''
  });

  const [dependentForm, setDependentForm] = useState({
    name: '',
    relation: 'ENFANT',
    birthDate: '',
    gender: '',
    bloodType: 'O+'
  });

  const [depDateSheetOpen, setDepDateSheetOpen] = useState(false);
  const [depDraftDay, setDepDraftDay] = useState(15);
  const [depDraftMonth, setDepDraftMonth] = useState(6);
  const [depDraftYear, setDepDraftYear] = useState(2015);
  const DEP_MONTHS_FR = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
  const DEP_MONTHS_AR = ['جانفي', 'فيفري', 'مارس', 'أفريل', 'ماي', 'جوان', 'جويلية', 'أوت', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const BLOOD_TYPES = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];
  const depYearsList = Array.from({ length: 100 }, (_, i) => new Date().getFullYear() - i);
  const depDaysInMonth = new Date(depDraftYear, depDraftMonth, 0).getDate();
  const depDaysList = Array.from({ length: depDaysInMonth }, (_, i) => i + 1);

  const openDepDatePicker = () => {
    const raw = dependentForm.birthDate || '';
    const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (match) {
      setDepDraftYear(Number(match[1]));
      setDepDraftMonth(Number(match[2]));
      setDepDraftDay(Number(match[3]));
    } else {
      setDepDraftYear(2015);
      setDepDraftMonth(6);
      setDepDraftDay(15);
    }
    setDepDateSheetOpen(true);
  };

  const formattedDepBirthDate = (() => {
    const raw = dependentForm.birthDate || '';
    const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return isAr ? 'اختر تاريخ الولادة' : 'Choisir une date';
    const monthName = (isAr ? DEP_MONTHS_AR : DEP_MONTHS_FR)[Number(match[2]) - 1] || match[2];
    return `${match[3]} ${monthName} ${match[1]}`;
  })();

  // Fetch patient profile data with race condition protection and feedback
  const fetchProfile = async (targetUserId = null, isManual = false) => {
    if (!user && !demoMode) return;
    setLoading(true);
    try {
      const resolvedTargetId = demoMode
        ? 'usr-4410'
        : (targetUserId || user?.uuid || user?.id);

      if (!resolvedTargetId) {
        setLoading(false);
        return;
      }

      const res = await api.getPatientProfile({
        patientId: resolvedTargetId,
        demo: demoMode || resolvedTargetId === 'usr-4410',
        patientPhone: user?.phone || '',
        patientName: user?.name || ''
      });

      if (res && res.success && res.data) {
        setProfileData(res.data);
        if (res.data.healthRecord) {
          const hr = res.data.healthRecord;
          setCarnetForm({
            bloodType: hr.bloodType || '',
            allergies: Array.isArray(hr.allergies) ? hr.allergies.join(', ') : (hr.allergies || ''),
            chronicDiseases: Array.isArray(hr.chronicDiseases) ? hr.chronicDiseases.join(', ') : (hr.chronicDiseases || ''),
            emergencyName: hr.emergencyContact?.name || '',
            emergencyPhone: hr.emergencyContact?.phone || '',
            height: hr.height ? Number(hr.height) : '',
            weight: hr.weight ? Number(hr.weight) : ''
          });
        }
        if (isManual) {
          const nowStr = new Date().toLocaleTimeString(isAr ? 'ar-TN' : 'fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
          setActionSuccessMsg(
            isAr
              ? `تمت مزامنة بيانات ملفك الطبي بنجاح (${nowStr})`
              : `Données du dossier patient synchronisées avec succès (${nowStr})`
          );
          setTimeout(() => setActionSuccessMsg(''), 4000);
        }
      }
    } catch (err) {
      console.warn('Patient profile fetch notice:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Prevent duplicate fetch before auth token initialization finishes on page refresh
    if (authLoading || (!user && !demoMode)) return;
    let isCancelled = false;

    const runFetch = async () => {
      setLoading(true);
      try {
        const resolvedTargetId = demoMode
          ? 'usr-4410'
          : (user?.uuid || user?.id);

        if (!resolvedTargetId) {
          setLoading(false);
          return;
        }

        const res = await api.getPatientProfile({
          patientId: resolvedTargetId,
          demo: demoMode || resolvedTargetId === 'usr-4410',
          patientPhone: user?.phone || '',
          patientName: user?.name || ''
        });

        if (!isCancelled && res && res.success && res.data) {
          setProfileData(res.data);
          if (res.data.healthRecord) {
            const hr = res.data.healthRecord;
            setCarnetForm({
              bloodType: hr.bloodType || '',
              allergies: Array.isArray(hr.allergies) ? hr.allergies.join(', ') : (hr.allergies || ''),
              chronicDiseases: Array.isArray(hr.chronicDiseases) ? hr.chronicDiseases.join(', ') : (hr.chronicDiseases || ''),
              emergencyName: hr.emergencyContact?.name || '',
              emergencyPhone: hr.emergencyContact?.phone || '',
              height: hr.height ? Number(hr.height) : '',
              weight: hr.weight ? Number(hr.weight) : ''
            });
          }
        }
      } catch (err) {
        console.warn('Patient profile fetch notice:', err);
      } finally {
        if (!isCancelled) setLoading(false);
      }
    };

    runFetch();

    return () => {
      isCancelled = true;
    };
  }, [user?.uuid, user?.id, authLoading, demoMode]);

  // Fallback data if demoMode is active or real data is loaded
  const appointments = useMemo(() => {
    if (profileData?.appointments && profileData.appointments.length > 0) {
      const myUid = user?.uuid || user?.id;
      if (!myUid) return profileData.appointments;
      return profileData.appointments.filter((a) => {
        const pid = a.patientId || a.patient_id;
        const bid = a.bookerId || a.booker_id;
        return (pid && String(pid) === String(myUid)) || (bid && String(bid) === String(myUid));
      });
    }
    if (demoMode) {
      return [
        {
          id: 'apt-demo-1',
          doctorName: isAr ? 'د. سليم بن علي' : 'Dr. Selim Ben Ali',
          specialty: isAr ? 'أمراض القلب والشرايين' : 'Cardiologie & Maladies Vasculaires',
          date: isAr ? 'اليوم' : "Aujourd'hui",
          time: '11:00',
          status: 'CONFIRMED',
          ticketNumber: 4,
          type: 'CABINET',
          address: isAr ? '15 شارع الحبيب بورقيبة، تونس' : '15 Avenue Habib Bourguiba, Tunis',
          phone: '+216 71 888 999'
        },
        {
          id: 'apt-demo-2',
          doctorName: isAr ? 'د. وليد بن سالم' : 'Dr. Walid Ben Salem',
          specialty: isAr ? 'الطب العام' : 'Médecine Générale',
          date: isAr ? 'الجمعة 24 أكتوبر' : 'vendr. 24 oct.',
          time: '09:30',
          status: 'CONFIRMED',
          ticketNumber: 7,
          type: 'CABINET',
          address: isAr ? 'المركز الطبي ضفاف البحيرة، تونس' : 'Centre Médical Les Berges du Lac, Tunis',
          phone: '+216 71 222 333'
        },
        {
          id: 'apt-demo-3',
          doctorName: isAr ? 'د. آمال كراي' : 'Dr. Amel Karray',
          specialty: isAr ? 'أمراض الجلدية' : 'Dermatologie',
          date: isAr ? 'الإثنين 27 أكتوبر' : 'Lundi 27 oct.',
          time: '15:00',
          status: 'CONFIRMED',
          ticketNumber: 2,
          type: 'TELECONSULT',
          address: isAr ? 'استشارة طبية بالفيديو Maw3idi' : 'Téléconsultation Vidéo Maw3idi',
          phone: '+216 71 444 555'
        }
      ];
    }
    return [];
  }, [profileData, demoMode]);

  const healthRecord = useMemo(() => {
    if (profileData?.healthRecord) {
      return profileData.healthRecord;
    }
    if (demoMode) {
      return {
        bloodType: 'O+',
        allergies: [isAr ? 'حساسية البنسلين (طفح جلدي شديد)' : 'Pénicilline (Urticaire sévère)'],
        chronicDiseases: [isAr ? 'ارتفاع ضغط الدم (HTA)' : 'Hypertension Artérielle (HTA)', isAr ? 'مرض السكري النوع 2' : 'Diabète T2'],
        height: 168,
        weight: 64,
        emergencyContact: {
          name: isAr ? 'منصف بن عبدالله' : 'Moncef Ben Abdallah',
          relation: isAr ? 'الزوج' : 'Époux',
          phone: '+216 98 220 330'
        },
        vaccines: [
          { name: isAr ? 'الكزاز / شلل الأطفال' : 'Tétanos / Polio', date: '2023-04-12', validUntil: '2033-04-12' },
          { name: isAr ? 'كوفيد-19 (فايزر ثنائي التكافؤ)' : 'COVID-19 (Pfizer Bivalent)', date: '2022-11-05', dose: isAr ? 'جرعة تعزيزية 3' : 'Rappel 3' },
          { name: isAr ? 'النزلة الموسمية (الإنفلونزا)' : 'Grippe Saisonnière', date: '2025-10-15', dose: isAr ? 'سنوي' : 'Annuel' }
        ]
      };
    }
    return {
      bloodType: carnetForm.bloodType || 'O+',
      allergies: carnetForm.allergies ? [carnetForm.allergies] : [],
      chronicDiseases: carnetForm.chronicDiseases ? [carnetForm.chronicDiseases] : [],
      height: carnetForm.height ? Number(carnetForm.height) : null,
      weight: carnetForm.weight ? Number(carnetForm.weight) : null,
      emergencyContact: {
        name: carnetForm.emergencyName || '',
        relation: '',
        phone: carnetForm.emergencyPhone || ''
      },
      vaccines: []
    };
  }, [profileData, demoMode, carnetForm]);

  const prescriptions = useMemo(() => {
    if (profileData?.prescriptions && profileData.prescriptions.length > 0) {
      return profileData.prescriptions;
    }
    if (demoMode) {
      return [
        {
          id: 'ord-301',
          doctorName: isAr ? 'د. سليم بن علي' : 'Dr. Selim Ben Ali',
          specialty: isAr ? 'أمراض القلب' : 'Cardiologie',
          date: '18/10/2026',
          status: 'ACTIVE',
          qrHash: 'sha256-7fa981e4b3c2098d5f1a6c4b9e',
          drugs: [
            { name: 'Doliprane 1000mg', codePct: 'PCT-DOL-01', posology: isAr ? 'قرص واحد كل 8 ساعات عند الألم' : '1 comprimé toutes les 8h si douleur', duration: isAr ? '5 أيام' : '5 jours' },
            { name: 'Inexium 40mg', codePct: 'PCT-INX-04', posology: isAr ? 'كبسولة واحدة صباحاً على الريق' : '1 gélule le matin à jeun', duration: isAr ? '14 يوماً' : '14 jours' },
            { name: 'Kardegic 75mg', codePct: 'PCT-KRD-02', posology: isAr ? 'كيس واحد ظهراً أثناء وجبة الغداء' : '1 sachet le midi au cours du repas', duration: isAr ? '30 يوماً' : '30 jours' }
          ]
        }
      ];
    }
    return [];
  }, [profileData, demoMode]);

  const dependents = useMemo(() => {
    if (profileData?.dependents && profileData.dependents.length > 0) {
      return profileData.dependents;
    }
    if (demoMode) {
      return [
        { id: 'dep-501', name: isAr ? 'يوسف بن عبدالله' : 'Youssef Ben Abdallah', relation: 'ENFANT', birthDate: '14/09/2018', gender: 'M', bloodType: 'O+' },
        { id: 'dep-502', name: isAr ? 'خديجة منصور' : 'Khedija Mansour', relation: 'PARENT', birthDate: '22/03/1954', gender: 'F', bloodType: 'A+' }
      ];
    }
    return [];
  }, [profileData, demoMode]);

  // Active non-expired upcoming appointments
  const activeUpcomingAppointments = useMemo(() => {
    return (appointments || []).filter(a =>
      !isCancelledStatus(a.status) &&
      !isCompletedStatus(a.status) &&
      a.status !== 'EXPIRED' &&
      !isAppointmentExpired(a)
    );
  }, [appointments]);

  // Replacement periods by doctorId for upcoming appointments
  const [doctorReplacementsMap, setDoctorReplacementsMap] = useState({});

  useEffect(() => {
    let mounted = true;
    const docIds = Array.from(new Set(activeUpcomingAppointments.map(a => a.doctorId).filter(Boolean)));
    if (!docIds.length) return;
    Promise.all(
      docIds.map((docId) =>
        api.getDoctorReplacements(docId)
          .then((res) => [docId, Array.isArray(res?.replacements) ? res.replacements : []])
          .catch(() => [docId, []])
      )
    ).then((entries) => {
      if (!mounted) return;
      const map = {};
      entries.forEach(([docId, list]) => { map[docId] = list; });
      setDoctorReplacementsMap(map);
    });
    return () => { mounted = false; };
  }, [activeUpcomingAppointments]);

  const getAppointmentReplacement = (apt) => {
    const list = doctorReplacementsMap[apt?.doctorId];
    if (!Array.isArray(list) || !list.length) return null;
    const raw = String(apt?.date || apt?.appointmentDate || '').trim();
    let iso = '';
    if (/^\d{4}-\d{2}-\d{2}/.test(raw)) iso = raw.slice(0, 10);
    else {
      const m = raw.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
      if (m) iso = `${m[3]}-${m[2]}-${m[1]}`;
    }
    if (!iso) return null;
    return list.find(r => r.startDate <= iso && r.endDate >= iso) || null;
  };

  // Past appointments (completed, cancelled, expired, or date passed)
  const pastAppointments = useMemo(() => {
    return (appointments || []).filter(a =>
      isCompletedStatus(a.status) ||
      isCancelledStatus(a.status) ||
      a.status === 'EXPIRED' ||
      isAppointmentExpired(a)
    );
  }, [appointments]);

  // Filtered past appointments for the Historique view
  const filteredPastAppointments = useMemo(() => {
    if (pastAptFilter === 'completed') {
      return pastAppointments.filter(a => isCompletedStatus(a.status) || (!a.status && isAppointmentExpired(a)));
    }
    if (pastAptFilter === 'cancelled') {
      return pastAppointments.filter(a => isCancelledStatus(a.status));
    }
    if (pastAptFilter === 'teleconsult') {
      return pastAppointments.filter(a => a.type === 'TELECONSULT');
    }
    return pastAppointments;
  }, [pastAppointments, pastAptFilter]);

  // Scrollable tabs ref + scroll indicator state
  const tabsScrollRef = useRef(null);
  const tabsSectionRef = useRef(null);
  const scrollTabsBy = (delta) => {
    const el = tabsScrollRef.current;
    if (!el) return;
    el.scrollBy({ left: delta, behavior: 'smooth' });
  };
  const openTabAndScroll = (tabId) => {
    setActiveTab(tabId);
    setTimeout(() => {
      try {
        tabsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        const btn = document.getElementById('tab-btn-' + tabId);
        btn?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      } catch {}
    }, 60);
  };

  // Notifications for the current patient (strictly exclude pre-registration broadcasts & unrelated doctor delays)
  const patientNotifications = useMemo(() => {
    const myUid = user?.uuid || user?.id || null;
    const userCreatedAtMs = user?.createdAt || user?.created_at ? new Date(user.createdAt || user.created_at).getTime() : 0;
    const myDoctorIds = new Set(
      (appointments || []).map((a) => String(a.doctorId || a.doctor_id || '')).filter(Boolean)
    );

    const filtered = (notifications || []).filter((n) => {
      const nPid = n.patientId || n.patient_id;
      const nUid = n.userId || n.user_id;
      if (nPid && myUid && String(nPid) !== String(myUid)) return false;
      if (nUid && myUid && String(nUid) !== String(myUid)) return false;

      // Broadcast notification without explicit patientId/userId
      if (!nPid && !nUid) {
        const nMs = n.timeMs || (n.createdAt ? new Date(n.createdAt).getTime() : 0);
        if (userCreatedAtMs > 0 && (!nMs || nMs <= userCreatedAtMs)) return false;
        const isDelay = Boolean(n.doctorId) || /retard|تأخير/i.test(String(n.title || ''));
        if (isDelay && (!n.doctorId || !myDoctorIds.has(String(n.doctorId)))) return false;
      }
      return true;
    });

    if (filtered.length === 0 && myUid) {
      return [
        {
          id: `notif-welcome-${myUid}`,
          space: 'patient',
          category: 'system',
          type: 'INFO',
          patientId: myUid,
          userId: myUid,
          title: isAr ? 'مرحباً بك في موعدي!' : 'Bienvenue sur Maw3idi !',
          message: isAr
            ? 'حسابك جاهز الآن. يمكنك حجز أول موعد طبي عبر الإنترنت بكل سهولة.'
            : 'Votre compte patient est prêt. Réservez votre premier rendez-vous médical en ligne en toute simplicité.',
          read: false,
          createdAt: user?.createdAt || new Date().toISOString(),
          timeMs: userCreatedAtMs || Date.now()
        }
      ];
    }

    return filtered;
  }, [notifications, user?.uuid, user?.id, user?.createdAt, user?.created_at, appointments, isAr]);

  const effectiveUnreadCount = useMemo(() => {
    return patientNotifications.filter(n => !n.read).length;
  }, [patientNotifications]);

  // Filtered notifications for the Notifications view
  const filteredNotifications = useMemo(() => {
    if (notifFilter === 'unread') {
      return patientNotifications.filter(n => !n.read);
    }
    if (notifFilter === 'rdv') {
      return patientNotifications.filter(n => n.category === 'rdv' || n.category === 'appointment' || /rdv|rendez-vous|موعد/i.test(n.title || ''));
    }
    return patientNotifications;
  }, [patientNotifications, notifFilter]);

  // Next upcoming appointment (strictly non-expired and chronologically sorted)
  const nextAppointment = useMemo(() => {
    if (!activeUpcomingAppointments.length) return null;
    const sorted = [...activeUpcomingAppointments].sort((a, b) => {
      const aTime = parseAppointmentToDateTime(a)?.getTime() || 0;
      const bTime = parseAppointmentToDateTime(b)?.getTime() || 0;
      return aTime - bTime;
    });
    return sorted[0] || null;
  }, [activeUpcomingAppointments]);

  // Filtered appointments: expired/past appointments NEVER appear in 'upcoming', 'teleconsult', or 'all'
  const filteredAppointments = useMemo(() => {
    if (aptFilter === 'past') {
      return (appointments || []).filter(a =>
        isCompletedStatus(a.status) ||
        isCancelledStatus(a.status) ||
        a.status === 'EXPIRED' ||
        isAppointmentExpired(a)
      );
    }
    if (aptFilter === 'teleconsult') {
      return (appointments || []).filter(a =>
        a.type === 'TELECONSULT' &&
        !isCancelledStatus(a.status) &&
        !isCompletedStatus(a.status) &&
        a.status !== 'EXPIRED' &&
        !isAppointmentExpired(a)
      );
    }
    // 'upcoming' (and default view) — strictly upcoming active appointments
    return activeUpcomingAppointments;
  }, [appointments, aptFilter, activeUpcomingAppointments]);

  // BMI calculation (Poids / Taille^2) — returns null until height & weight are set
  const bmi = useMemo(() => {
    const rawH = Number(healthRecord?.height) || Number(carnetForm?.height) || 0;
    const rawW = Number(healthRecord?.weight) || Number(carnetForm?.weight) || 0;
    const h = rawH / 100;
    if (!h || h <= 0 || !rawW || rawW <= 0) return null;
    const val = (rawW / (h * h)).toFixed(1);
    return isNaN(val) ? null : val;
  }, [healthRecord, carnetForm]);

  // Handle Cancel Appointment
  const handleConfirmCancel = async () => {
    if (!cancelModalApt) return;
    setCancelError('');
    const eligibility = getCancellationEligibility(cancelModalApt);
    if (!eligibility.allowed) {
      setCancelError(
        isAr
          ? `لا يمكن إلغاء الموعد قبل أقل من ${CANCELLATION_MIN_HOURS} ساعات من توقيته. يرجى الاتصال مباشرة بعيادة الطبيب.`
          : `Annulation impossible à moins de ${CANCELLATION_MIN_HOURS} heures du rendez-vous. Veuillez contacter directement le cabinet du médecin.`
      );
      return;
    }

    setCancelling(true);
    try {
      await api.cancelAppointment(cancelModalApt.id);
      // Update local state after server confirms cancellation
      setProfileData(prev => {
        const base = prev || { appointments };
        return {
          ...base,
          appointments: (base.appointments || []).map(a => a.id === cancelModalApt.id ? { ...a, status: 'CANCELLED' } : a)
        };
      });
      setActionSuccessMsg(
        isAr
          ? `تم إلغاء موعدك مع ${cancelModalApt.doctorName || 'الطبيب'} بنجاح وتم إشعار الطبيب عبر البريد الإلكتروني.`
          : `Le rendez-vous avec ${cancelModalApt.doctorName || 'le médecin'} a été annulé avec succès. Le médecin a été notifié par email.`
      );
      setTimeout(() => setActionSuccessMsg(''), 5000);
      setCancelModalApt(null);
    } catch (err) {
      const msg = (isAr && err?.data?.messageAr)
        ? err.data.messageAr
        : (err?.message || (isAr ? 'تعذر إلغاء الموعد. يرجى المحاولة لاحقاً.' : 'Impossible d\'annuler ce rendez-vous.'));
      setCancelError(msg);
    } finally {
      setCancelling(false);
    }
  };

  // Handle Update Health Record
  const handleSaveCarnet = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        patientId: user?.uuid || 'usr-4410',
        bloodType: carnetForm.bloodType,
        allergies: carnetForm.allergies.split(',').map(s => s.trim()),
        chronicDiseases: carnetForm.chronicDiseases.split(',').map(s => s.trim()),
        height: parseInt(carnetForm.height),
        weight: parseInt(carnetForm.weight),
        emergencyContact: {
          name: carnetForm.emergencyName,
          phone: carnetForm.emergencyPhone,
          relation: 'Contact d\'Urgence'
        }
      };
      await api.updateHealthRecord(payload);
      setProfileData(prev => ({
        ...prev,
        healthRecord: {
          ...(prev?.healthRecord || {}),
          ...payload
        }
      }));
      setEditCarnetOpen(false);
      setActionSuccessMsg(
        isAr
          ? 'تم تحديث الدفتر الصحي الرقمي بنجاح.'
          : 'Votre carnet de santé numérique a été mis à jour avec succès.'
      );
      setTimeout(() => setActionSuccessMsg(''), 4000);
    } catch (err) {
      console.warn('Update health record notice:', err);
      setEditCarnetOpen(false);
    }
  };

  // Handle Add Dependent
  const handleSaveDependent = async (e) => {
    e.preventDefault();
    if (!dependentForm.name) return;
    try {
      const newDep = {
        id: `dep-${Date.now()}`,
        patientId: user?.uuid || 'usr-4410',
        name: dependentForm.name,
        relation: dependentForm.relation,
        birthDate: dependentForm.birthDate || '10/05/2019',
        gender: dependentForm.gender,
        bloodType: dependentForm.bloodType
      };
      if (api.addDependent) {
        await api.addDependent(newDep).catch(() => null);
      }
      setProfileData(prev => ({
        ...prev,
        dependents: [newDep, ...(prev?.dependents || dependents)]
      }));
      setAddDependentOpen(false);
      setDependentForm({ name: '', relation: 'ENFANT', birthDate: '', gender: '', bloodType: 'O+' });
      setActionSuccessMsg(
        isAr
          ? `تمت إضافة القريب ${newDep.name} بنجاح إلى حساب العائلة.`
          : `Le proche ${newDep.name} a été ajouté avec succès à votre compte famille.`
      );
      setTimeout(() => setActionSuccessMsg(''), 4000);
    } catch (err) {
      console.warn('Add dependent notice:', err);
    }
  };

  // 1. Loading state during auth initialization
  if (authLoading) {
    return (
      <div className="flex-1 min-h-[60vh]">
        <DashboardSkeleton />
      </div>
    );
  }

  // 2. Access Protection: BLOCK access if no user account is active
  if (!isAuthenticated || !user) {
    return (
      <div className="flex-1 max-w-2xl w-full mx-auto px-4 py-12 sm:py-20 flex flex-col items-center justify-center text-center">
        <div className="bg-white dark:bg-[#0c162d] p-8 sm:p-12 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl space-y-6 w-full animate-in fade-in zoom-in-95">
          {/* Security Shield Icon */}
          <div className="relative mx-auto w-20 h-20 rounded-3xl bg-gradient-to-tr from-[#00A896]/20 to-[#0086cd]/20 border border-[#00A896]/30 flex items-center justify-center text-[#00A896] shadow-lg shadow-teal-500/10">
            <Shield className="w-10 h-10 text-[#00A896]" />
            <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-amber-500 text-white flex items-center justify-center shadow-md">
              <Lock className="w-3.5 h-3.5" />
            </div>
          </div>

          {/* Badge */}
          <div>
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-teal-50 dark:bg-teal-950/60 text-[#00A896] text-xs font-black uppercase tracking-wider border border-teal-200 dark:border-teal-800">
              {isAr ? '🔒 فضاء المريض الخاص • حماية المعطيات INPDP' : '🔒 Espace Patient Privé • Protection INPDP'}
            </span>
          </div>

          {/* Heading & description */}
          <div className="space-y-2">
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
              {isAr ? 'تسجيل الدخول مطلوب' : 'Connexion Requise'}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto leading-relaxed">
              {isAr ? 'الوصول إلى لوحة التحكم، الدفتر الصحي الرقمي، تذاكر الانتظار والوصفات الطبية مخصص فقط للمرضى الذين يملكون حساباً نشطاً.' : 'L\'accès à votre tableau de bord, carnet de santé numérique, billets de file d\'attente et ordonnances électroniques est strictement réservé aux utilisateurs disposant d\'un compte patient actif.'}
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={onOpenLogin}
              className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-gradient-to-r from-[#00b4b6] to-[#0086cd] hover:from-[#009b9d] hover:to-[#0074b3] text-white font-extrabold text-sm shadow-md shadow-teal-500/20 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>{isAr ? 'تسجيل الدخول إلى حسابي' : 'Se connecter à mon compte'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenSignup}
              className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-extrabold text-sm border border-slate-200 dark:border-slate-700 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>{isAr ? 'إنشاء حساب مريض جديد' : 'Créer un compte patient'}</span>
            </button>
          </div>

          {/* Return to Home link */}
          <div className="pt-6 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-400">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 hover:text-teal-600 dark:hover:text-teal-400 transition-colors font-bold"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{isAr ? 'العودة إلى الصفحة الرئيسية' : 'Retour à l\'accueil'}</span>
            </Link>
            <span className="flex items-center gap-1 font-medium">
              <span>{isAr ? '🛡️ مطابق لقانون حماية المعطيات الشخصية بتونس عدد 2004-63' : '🛡️ Conforme loi INPDP Tunisie n° 2004-63'}</span>
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 text-slate-900 dark:text-slate-100 transition-colors duration-200">

      {/* PRACTITIONER / SECRETARY BANNER IF LOGGED IN AS DOCTOR OR SECRETARY */}
      {(() => {
        const upRole = String(user?.role || '').toUpperCase();
        const isDoc = upRole === 'DOCTOR' || upRole === 'PRATICIEN';
        const isSec = upRole === 'SECRETAIRE' || upRole === 'SECRETARY';
        if (!isDoc && !isSec) return null;
        return (
          <div className="p-4 rounded-2xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-sky-900 dark:text-sky-200 text-xs font-bold flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-lg">{isSec ? '👩‍💼' : '🩺'}</span>
              <span>
                {isSec
                  ? (isAr
                      ? <>أنتِ مسجلة الدخول حالياً بحساب سكرتارية العيادة (<strong>{user.name}</strong>).</>
                      : <>Vous êtes connecté(e) avec un compte Secrétariat (<strong>{user.name}</strong>). Retournez à votre espace de travail pour gérer l'agenda et l'accueil.</>)
                  : (isAr
                      ? <>🩺 أنت مسجل الدخول حالياً بحساب طبيب (<strong>{user.name}</strong>). أنت تتصفح فضاء المريض الشخصي الخاص بك.</>
                      : <>Vous êtes actuellement connecté avec un compte Médecin (<strong>{user.name}</strong>). Vous consultez votre espace patient personnel.</>)}
              </span>
            </div>
            <Link
              to="/doctor/dashboard"
              className="px-3.5 py-1.5 rounded-xl bg-[#0086cd] text-white hover:bg-[#0073af] transition-all whitespace-nowrap active:scale-95 text-center"
            >
              {isSec
                ? (isAr ? 'العودة إلى فضاء السكرتارية ‹' : 'Retour à mon Espace Secrétariat ›')
                : (isAr ? 'الانتقال إلى فضاء الطبيب ‹' : 'Aller à mon Espace Médecin ›')}
            </Link>
          </div>
        );
      })()}

      {/* ════════════════ TOP HEADER BAR & GREETING ════════════════ */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-[#0c162d] p-5 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
              {isAr ? 'مرحباً، ' : 'Bonjour, '}{user?.name || (demoMode ? (isAr ? 'فاطمة بن عبدالله' : 'Fatma Ben Abdallah') : (isAr ? 'مريض' : 'Patient'))} 👋
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            <span>{isAr ? 'ملف طبي رقمي محمي ومطابق لمعايير حماية المعطيات الشخصية بتونس (INPDP)' : 'Dossier Médical Numérique Protégé • Conforme loi INPDP Tunisie'}</span>
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-center flex-wrap">
          {/* Refresh button */}
          <button
            type="button"
            onClick={() => fetchProfile(null, true)}
            className="p-2 text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors cursor-pointer"
            title={isAr ? 'تحديث البيانات' : 'Rafraîchir les données'}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-teal-600' : ''}`} />
          </button>

          {/* Paramètres du compte patient */}
          <Link
            to="/parametres"
            className="p-2 text-slate-600 dark:text-slate-300 hover:text-teal-600 dark:hover:text-teal-400 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-bold"
            title={isAr ? 'إعدادات الحساب والملف الشخصي' : 'Paramètres du compte'}
          >
            <Settings className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            <span className="hidden md:inline">{isAr ? 'إعدادات الحساب' : 'Paramètres'}</span>
          </Link>

          {/* CTA: Prendre RDV */}
          <Link
            to="/search"
            className="bg-[#00A896] hover:bg-[#008F80] text-white font-black text-xs px-4 py-2.5 rounded-xl shadow-md transition-all active:scale-95 flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>{isAr ? 'حجز موعد طبي +' : 'Prendre un Rendez-vous'}</span>
          </Link>
        </div>
      </div>

      {/* SUCCESS ALERT BANNER */}
      {actionSuccessMsg && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-bold flex items-center justify-between gap-2 animate-in fade-in">
          <div className="flex items-center gap-2">
            <span>✅</span>
            <span>{actionSuccessMsg}</span>
          </div>
          <button onClick={() => setActionSuccessMsg('')} className="text-emerald-600 hover:text-emerald-800 cursor-pointer">✕</button>
        </div>
      )}

      {/* REAL-TIME SMS / WHATSAPP RECEIVED BANNER */}
      {incomingMsgAlert && (
        <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2 duration-300 shadow-md ${
          incomingMsgAlert.channel === 'whatsapp'
            ? 'bg-emerald-50 dark:bg-emerald-950/70 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-100'
            : 'bg-teal-50 dark:bg-teal-950/70 border-teal-300 dark:border-teal-700 text-teal-900 dark:text-teal-100'
        }`}>
          <div className="flex items-start gap-3">
            <span className="text-2xl shrink-0">{incomingMsgAlert.channel === 'whatsapp' ? '💬' : '📱'}</span>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-xs sm:text-sm">
                  {incomingMsgAlert.channel === 'whatsapp' ? 'Message WhatsApp Reçu' : 'SMS Médical Reçu'} · {incomingMsgAlert.doctorName}
                </span>
                <span className="text-[10px] bg-emerald-600 text-white font-bold px-2 py-0.5 rounded-full animate-pulse">
                  EN DIRECT
                </span>
              </div>
              <p className="text-xs mt-1 font-medium whitespace-pre-line text-slate-800 dark:text-slate-200">
                {incomingMsgAlert.message}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            {!msgAcknowledged ? (
              <button
                type="button"
                onClick={handleAcknowledgeMsg}
                className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1.5"
              >
                <span>✓</span>
                <span>Accusé de réception</span>
              </button>
            ) : (
              <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <span>✓✓</span>
                <span>Accusé transmis au cabinet !</span>
              </span>
            )}
            <button
              onClick={() => setIncomingMsgAlert(null)}
              className="text-xs p-1 text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* ════════════════ 1. TOP 4 KPI CARDS ════════════════ */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">

        {/* Card 1: Next Appointment */}
        <div className="bg-white dark:bg-[#0c162d] p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">{isAr ? 'الموعد القادم' : 'Prochain RDV'}</span>
          </div>
          <div>
            <h3 className="text-base font-black text-slate-900 dark:text-white truncate">
              {nextAppointment?.doctorName || (isAr ? 'لا يوجد أي موعد قادم' : 'Aucun RDV à venir')}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-bold truncate">
              {nextAppointment
                ? `${nextAppointment.specialty || 'Consultation'} • ${nextAppointment.date} à ${nextAppointment.time}`
                : (isAr ? 'احجز موعداً مع أحد أطبائنا المتعاقدين' : 'Consultez nos praticiens conventionnés')}
            </p>
          </div>
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
            {nextAppointment ? (
              <>
                <span className="text-[#0086cd] font-black">
                  {isAr ? 'تذكرة رقم ' : 'Ticket N° '}{nextAppointment.ticketNumber ? String(nextAppointment.ticketNumber).padStart(2, '0') : '04'}
                </span>
                <button
                  onClick={() => setSelectedTicketApt(nextAppointment)}
                  className="text-[11px] font-extrabold text-[#00a896] hover:underline cursor-pointer flex items-center gap-1"
                >
                  <span>{isAr ? 'متابعة التذكرة' : 'Suivre ticket'}</span>
                  <span>›</span>
                </button>
              </>
            ) : (
              <Link to="/search" className="text-[11px] font-extrabold text-[#00a896] hover:underline">
                {isAr ? '+ حجز موعد ‹' : '+ Prendre un RDV ›'}
              </Link>
            )}
          </div>
        </div>

        {/* Card 2: Live Queue Companion (Strictly scoped to the patient's active appointment's doctor) */}
        {(() => {
          const activeDocId = nextAppointment?.doctorId || nextAppointment?.doctor_id || null;
          const todayIso = new Date().toISOString().slice(0, 10);
          const doctorWaitingQueue = activeDocId
            ? (queue || []).filter((q) => {
                const qDocId = q.doctorId || q.doctor_id;
                if (String(qDocId || '') !== String(activeDocId)) return false;
                const st = String(q.status || 'EN_ATTENTE').toUpperCase();
                if (st === 'DONE' || st === 'COMPLETED' || st === 'TERMINE' || st === 'CANCELLED' || st === 'ANNULE' || st === 'ABSENT') return false;
                const qDate = String(q.dateIso || q.date || q.createdAt || '').slice(0, 10);
                if (qDate && /^\d{4}-\d{2}-\d{2}$/.test(qDate) && qDate !== todayIso) return false;
                return true;
              })
            : [];
          const aheadCount = doctorWaitingQueue.length;
          return (
            <div className="bg-gradient-to-br from-[#032b43] to-[#002b49] text-white p-5 rounded-3xl shadow-xs flex flex-col justify-between space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-teal-300">
                  {isAr ? 'قاعة الانتظار المباشرة' : "File d'Attente Live"}
                </span>
                <span className={`w-2 h-2 rounded-full ${activeDocId ? 'bg-emerald-400 animate-ping' : 'bg-slate-500'}`}></span>
              </div>
              <div>
                {activeDocId ? (
                  <>
                    <div className="text-2xl font-black text-white">
                      {aheadCount === 0
                        ? (isAr ? 'دورك قريب' : '0 patient')
                        : `${aheadCount} ${isAr ? 'مرضى' : (aheadCount === 1 ? 'patient' : 'patients')}`}
                    </div>
                    <p className="text-xs text-slate-300 font-medium">
                      {isAr ? 'قبل دوركم في العيادة اليوم' : "avant votre passage au cabinet aujourd'hui"}
                    </p>
                  </>
                ) : (
                  <>
                    <div className="text-lg font-black text-white">
                      {isAr ? 'لا يوجد موعد نشط' : 'Aucun RDV actif'}
                    </div>
                    <p className="text-xs text-slate-300 font-medium mt-0.5">
                      {isAr ? 'احجز موعداً لمتابعة قاعة الانتظار المباشرة' : "Prenez un RDV pour suivre la file d'attente"}
                    </p>
                  </>
                )}
              </div>
              <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs">
                <span className="text-emerald-300 text-[11px] font-bold">
                  {!activeDocId
                    ? (isAr ? '⚪ غير مرتبط بقاعة انتظار حالياً' : "⚪ Aucune file d'attente active")
                    : isUnspecifiedDelay(delayMinutes)
                      ? (isAr ? '⏳ يوجد تأخير في العيادة (بدون مدة محددة)' : '⏳ Retard en cours au cabinet (durée non précisée)')
                      : hasActiveDelay(delayMinutes)
                        ? (isAr ? `⏱️ التأخير المقدر: ${formatDelayDuration(delayMinutes, true)}` : `⏱️ Retard estimé: ${formatDelayDuration(delayMinutes, false)}`)
                        : (isAr ? '🟢 في الموعد المحدد (بدون تأخير)' : "🟢 À l'heure (Aucun retard)")}
                </span>
              </div>
            </div>
          );
        })()}

        {/* Card 3: Carnet de Santé */}
        <div
          onClick={() => openTabAndScroll('carnet')}
          className="bg-white dark:bg-[#0c162d] p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between space-y-3 cursor-pointer active:scale-[0.99] transition-transform"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">{isAr ? 'الدفتر الصحي' : 'Carnet de Santé'}</span>
          </div>
          <div>
            <h3 className="text-base font-black text-slate-900 dark:text-white">{isAr ? 'الملف الرقمي INPDP' : 'Dossier Numérique INPDP'}</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium truncate">
              {Array.isArray(healthRecord.allergies) && healthRecord.allergies.length > 0
                ? healthRecord.allergies.join(', ')
                : (typeof healthRecord.allergies === 'string' && healthRecord.allergies.trim()
                    ? healthRecord.allergies
                    : (isAr ? 'لم يتم تعبئة الملف بعد' : 'Dossier non encore complété'))}
            </p>
          </div>
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="text-emerald-600 dark:text-emerald-400 font-black">{isAr ? '✓ محمي وسري' : '✓ Sécurisé'}</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openTabAndScroll('carnet');
              }}
              className="text-[11px] font-extrabold text-[#0086cd] hover:underline cursor-pointer flex items-center gap-1"
            >
              <span>{isAr ? 'معاينة' : 'Consulter'}</span>
              <span>›</span>
            </button>
          </div>
        </div>

        {/* Card 4: Ordonnances Actives */}
        <div
          onClick={() => openTabAndScroll('ordonnances')}
          className="bg-white dark:bg-[#0c162d] p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between space-y-3 cursor-pointer active:scale-[0.99] transition-transform"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">{isAr ? 'الوصفات الطبية' : 'Ordonnances'}</span>
            <span className="bg-teal-50 dark:bg-teal-950/60 text-[#00A896] text-[10px] font-black px-2 py-0.5 rounded-full border border-teal-200 dark:border-teal-800">
              {isAr ? 'معتمد PCT' : 'Certifié PCT'}
            </span>
          </div>
          <div>
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              {prescriptions.length} {isAr ? 'وصفة طبية نشطة' : 'Ordonnance(s) Active(s)'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">{isAr ? 'رمز QR غير قابل للتزوير' : 'QR Code infalsifiable'}</p>
          </div>
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="text-slate-500 dark:text-slate-400 font-bold">{isAr ? 'الصيدلية المركزية' : 'Pharmacie Centrale'}</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openTabAndScroll('ordonnances');
              }}
              className="text-[11px] font-extrabold text-[#00a896] hover:underline cursor-pointer flex items-center gap-1"
            >
              <span>{isAr ? 'عرض' : 'Voir'}</span>
              <span>›</span>
            </button>
          </div>
        </div>

      </div>

      {/* ════════════════ 2. SEGMENTED NAVIGATION TABS WITH VISIBLE SCROLL ARROWS & BAR ════════════════ */}
      <div ref={tabsSectionRef} className="scroll-mt-20 bg-white dark:bg-[#0c162d] rounded-3xl p-2 sm:p-2.5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-1.5">
        <div className="relative flex items-center gap-1">
          {/* Scroll Left Arrow */}
          <button
            type="button"
            onClick={() => scrollTabsBy(-170)}
            aria-label={isAr ? 'التمرير لليسار' : 'Défiler à gauche'}
            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-teal-50 dark:hover:bg-teal-950/60 text-[#0086cd] dark:text-cyan-400 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center shrink-0 shadow-2xs active:scale-90 transition-transform cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4 stroke-[2.5]" />
          </button>

          {/* Scrollable Tab Strip with Visible Thin Scrollbar */}
          <div
            ref={tabsScrollRef}
            className="flex-1 flex items-center gap-2 overflow-x-auto pb-1.5 scroll-smooth"
            style={{ scrollbarWidth: 'thin', scrollbarColor: '#00A896 #e2e8f0' }}
          >
            {[
              { id: 'rdv', label: isAr ? '📅 مواعيدي ومتابعة العلاج' : '📅 Mes Rendez-vous & Suivi', count: activeUpcomingAppointments.length },
              { id: 'historique', label: isAr ? '⌛ المواعيد السابقة (السجل)' : '⌛ Rendez-vous Passés', count: pastAppointments.length },
              { id: 'notifications', label: isAr ? '🔔 الإشعارات' : '🔔 Notifications', count: effectiveUnreadCount > 0 ? effectiveUnreadCount : (patientNotifications.length > 0 ? patientNotifications.length : undefined), isAlert: effectiveUnreadCount > 0 },
              { id: 'carnet', label: isAr ? '🩸 الدفتر الصحي الرقمي' : '🩸 Carnet de Santé Numérique', badge: healthRecord.bloodType || undefined },
              { id: 'ordonnances', label: isAr ? '📝 محفظة الوصفات الطبية' : "📝 Portefeuille d'Ordonnances", count: prescriptions.length },
              { id: 'proches', label: isAr ? '👨‍👩‍👧‍👦 أفراد العائلة (الأقارب)' : '👨‍👩‍👧‍👦 Mes Proches (Famille)', count: dependents.length }
            ].map((tab) => (
              <button
                key={tab.id}
                id={'tab-btn-' + tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer whitespace-nowrap flex items-center gap-2 shrink-0 ${activeTab === tab.id
                    ? 'bg-gradient-to-r from-[#00b4b6] to-[#0086cd] text-white shadow-md shadow-teal-500/20'
                    : 'bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/60 dark:border-slate-800'
                  }`}
              >
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${activeTab === tab.id
                      ? 'bg-white/25 text-white'
                      : tab.isAlert
                      ? 'bg-rose-500 text-white animate-pulse'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}>
                    {tab.count}
                  </span>
                )}
                {tab.badge && tab.count === undefined && (
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${activeTab === tab.id ? 'bg-white/25 text-white' : 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'}`}>
                    {tab.badge}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Scroll Right Arrow */}
          <button
            type="button"
            onClick={() => scrollTabsBy(170)}
            aria-label={isAr ? 'التمرير لليمين' : 'Défiler à droite'}
            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-teal-50 dark:hover:bg-teal-950/60 text-[#0086cd] dark:text-cyan-400 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center shrink-0 shadow-2xs active:scale-90 transition-transform cursor-pointer"
          >
            <ChevronRight className="w-4 h-4 stroke-[2.5]" />
          </button>
        </div>

        {/* Clear Visual Hint for Horizontal Scroll */}
        <div className="flex items-center justify-center gap-2 text-[10px] font-bold text-slate-400 dark:text-slate-500 sm:hidden">
          <span className="h-1 w-10 rounded-full bg-gradient-to-r from-[#00b4b6] to-[#0086cd]" />
          <span>{isAr ? 'اسحب أو اضغط الأسهم لعرض جميع الأقسام' : 'Glissez ou appuyez sur ‹ › pour voir tous les onglets'}</span>
        </div>
      </div>

      {/* ════════════════ 3. TAB 1: MES RENDEZ-VOUS & SUIVI ════════════════ */}
      {activeTab === 'rdv' && (
        <div className="bg-white dark:bg-[#0c162d] p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <span>📅</span> <span>{isAr ? 'المواعيد الطبية وسجل الاستشارات' : 'Consultations & Historique'}</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {isAr ? 'إدارة المواعيد، الوصول إلى تذكرة الدور ومتابعة الحالة مباشرة في الوقت الفعلي.' : 'Gérez vos rendez-vous, accédez à votre ticket coupe-file et suivez votre statut en temps réel.'}
              </p>
            </div>

            {/* Filter pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {[
                { id: 'upcoming', label: isAr ? 'المواعيد القادمة' : 'À venir', count: activeUpcomingAppointments.length },
                ...(ENABLE_TELECONSULTATION ? [{ id: 'teleconsult', label: isAr ? 'استشارات عن بعد' : 'Téléconsultations' }] : []),
                { id: 'past', label: isAr ? 'السجل والمواعيد السابقة' : 'Historique' }
              ].map(f => (
                <button
                  key={f.id}
                  onClick={() => setAptFilter(f.id)}
                  className={`px-3 py-1 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-1.5 ${aptFilter === f.id
                      ? 'bg-[#00A896] text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                    }`}
                >
                  <span>{f.label}</span>
                  {f.count !== undefined && (
                    <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${aptFilter === f.id ? 'bg-white/25 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'}`}>
                      {f.count}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Appointments List */}
          <div className="space-y-3">
            {filteredAppointments.length === 0 ? (
              <div className="text-center py-12 space-y-3">
                <span className="text-4xl">🗓️</span>
                <h4 className="font-black text-sm text-slate-800 dark:text-slate-200">{isAr ? 'لم يتم العثور على أي موعد' : 'Aucun rendez-vous trouvé'}</h4>
                <p className="text-xs text-slate-400 max-w-sm mx-auto">
                  {isAr ? 'لا توجد مواعيد في هذا التصنيف. ابحث عن طبيب لحجز موعد جديد.' : 'Vous n\'avez aucun rendez-vous dans cette catégorie. Recherchez un praticien pour réserver votre créneau.'}
                </p>
                <Link
                  to="/search"
                  className="inline-flex items-center gap-1.5 bg-[#00A896] text-white text-xs font-black px-4 py-2 rounded-xl shadow-xs"
                >
                  <Plus className="w-4 h-4" />
                  <span>{isAr ? 'حجز موعد طبي +' : 'Prendre un Rendez-vous'}</span>
                </Link>
              </div>
            ) : (
              filteredAppointments.map((apt, idx) => {
                const isExpired = isAppointmentExpired(apt);
                const isCancelled = isCancelledStatus(apt.status);
                const isConfirmed = (apt.status === 'NOT_ON_CABINET' || apt.status === 'EN_ATTENTE' || apt.status === 'EN_BUREAU' || apt.status === 'CONFIRMED' || apt.status === 'APPROVED') && !isExpired;
                const isTeleconsult = apt.type === 'TELECONSULT';

                return (
                  <div
                    key={apt.id || idx}
                    className={`p-4 sm:p-5 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${isCancelled
                        ? 'bg-rose-50/40 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900 opacity-75'
                        : isExpired
                        ? 'bg-slate-50/70 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 opacity-80'
                        : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 hover:border-teal-400'
                      }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-black text-sm sm:text-base text-slate-900 dark:text-white">
                          {apt.doctorName || 'Dr. Selim Ben Ali'}
                        </h4>
                        <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${isCancelled
                            ? 'bg-rose-100 text-rose-700 border-rose-300 dark:bg-rose-950/70 dark:text-rose-400'
                            : isExpired
                            ? 'bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-400'
                            : 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/70 dark:text-teal-300'
                          }`}>
                          {isCancelled
                            ? (isAr ? 'ملغى' : 'ANNULÉ')
                            : isExpired
                            ? (isAr ? 'منتهي' : 'EXPIRÉ')
                            : (isAr ? 'مؤكد' : 'CONFIRMÉ')}
                        </span>
                        {isTeleconsult && (
                          <span className="bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                            <Video className="w-3 h-3 text-sky-600" />
                            <span>{isAr ? 'استشارة فيديو عن بعد' : 'Téléconsultation Vidéo'}</span>
                          </span>
                        )}
                        {(() => {
                          const rep = !isCancelled && !isExpired ? getAppointmentReplacement(apt) : null;
                          if (!rep) return null;
                          return (
                            <span className="bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[10px] font-black px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                              <span>🩺 {isAr ? `يؤمنه المعوّض: ${rep.replacementName}` : `Assuré par ${rep.replacementName}`}</span>
                            </span>
                          );
                        })()}
                      </div>

                      <p className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2 flex-wrap">
                        <span>📅 <strong>{apt.date} à {apt.time}</strong></span>
                        <span>•</span>
                        <span>{apt.specialty || 'Cardiologie'}</span>
                        <span>•</span>
                        <span className="flex items-center gap-1 text-slate-500">
                          <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                          <span>{apt.address || 'Cabinet Médical, Tunis'}</span>
                        </span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2 sm:gap-3 flex-wrap self-end sm:self-center">
                      {/* Ticket Badge */}
                      <span className="font-mono text-xs font-black text-[#0086cd] bg-sky-50 dark:bg-sky-950/60 px-2.5 py-1 rounded-xl border border-sky-200 dark:border-sky-800">
                        {isAr ? 'تذكرة رقم ' : 'Ticket N° '}{apt.ticketNumber ? String(apt.ticketNumber).padStart(2, '0') : String(idx + 4).padStart(2, '0')}
                      </span>

                      {/* Ticket Modal Trigger */}
                      <button
                        type="button"
                        id={'ticket-btn-' + (apt.id || idx)}
                        onClick={() => setSelectedTicketApt(apt)}
                        className="px-3 py-1.5 rounded-xl bg-[#0086cd] hover:bg-[#0070ab] text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer shadow-xs active:scale-95"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>{isAr ? 'التذكرة ورمز QR' : 'Billet & QR'}</span>
                      </button>

                      {/* Teleconsult action - only for active upcoming non-expired appointments */}
                      {isTeleconsult && isConfirmed && !isExpired && (
                        <Link
                          to="/teleconsultation"
                          className="px-3 py-1.5 rounded-xl bg-purple-600 hover:purple-700 text-white text-xs font-extrabold flex items-center gap-1 shadow-xs"
                        >
                          <Video className="w-3.5 h-3.5" />
                          <span>{isAr ? 'انضمام' : 'Rejoindre'}</span>
                        </Link>
                      )}

                      {/* Cancel Action - disabled within 4 hours of the appointment */}
                      {isConfirmed && !isExpired && (() => {
                        const cancelEligibility = getCancellationEligibility(apt);
                        return cancelEligibility.allowed ? (
                          <button
                            type="button"
                            id={"cancel-btn-" + (apt.id || idx)}
                            onClick={() => {
                              setCancelError('');
                              setCancelModalApt(apt);
                            }}
                            className="px-2.5 py-1.5 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold border border-rose-200 dark:border-rose-900 cursor-pointer transition-colors"
                            title={isAr ? 'إلغاء هذا الموعد' : 'Annuler ce rendez-vous'}
                          >
                            {isAr ? 'إلغاء' : 'Annuler'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            id={"cancel-btn-" + (apt.id || idx)}
                            disabled
                            className="px-2.5 py-1.5 rounded-xl text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800/60 text-xs font-bold border border-slate-200 dark:border-slate-700 cursor-not-allowed inline-flex items-center gap-1"
                            title={
                              isAr
                                ? `لا يمكن الإلغاء قبل أقل من ${CANCELLATION_MIN_HOURS} ساعات من الموعد`
                                : `Annulation impossible à moins de ${CANCELLATION_MIN_HOURS}h du rendez-vous`
                            }
                          >
                            <Lock className="w-3 h-3" />
                            <span>{isAr ? `إلغاء (< ${CANCELLATION_MIN_HOURS} س)` : `Annuler (< ${CANCELLATION_MIN_HOURS}h)`}</span>
                          </button>
                        );
                      })()}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ════════════════ 3b. TAB: RENDEZ-VOUS PASSÉS (HISTORIQUE) ════════════════ */}
      {activeTab === 'historique' && (
        <div className="bg-white dark:bg-[#0c162d] p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-5 animate-in fade-in duration-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <span>⌛</span> <span>{isAr ? 'سجل المواعيد والاستشارات السابقة' : 'Historique des Rendez-vous Passés'}</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {isAr ? 'سجل كامل لاستشاراتك الطبية السابقة، المكتملة أو الملغاة، مع إمكانية تجديد الموعد بضغطة زر.' : 'Consultez l\'historique de vos consultations passées, terminées ou annulées, et reprenez rendez-vous facilement.'}
              </p>
            </div>

            {/* Filter pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {[
                { id: 'all', label: isAr ? 'الكل' : 'Tous', count: pastAppointments.length },
                { id: 'completed', label: isAr ? 'مكتملة' : 'Terminés', count: pastAppointments.filter(a => isCompletedStatus(a.status) || (!a.status && isAppointmentExpired(a))).length },
                { id: 'cancelled', label: isAr ? 'ملغاة' : 'Annulés', count: pastAppointments.filter(a => isCancelledStatus(a.status)).length },
                ...(ENABLE_TELECONSULTATION ? [{ id: 'teleconsult', label: isAr ? 'عن بعد' : 'Téléconsultations', count: pastAppointments.filter(a => a.type === 'TELECONSULT').length }] : [])
              ].map(f => (
                <button
                  key={f.id}
                  onClick={() => setPastAptFilter(f.id)}
                  className={`px-3 py-1 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-1.5 ${pastAptFilter === f.id
                      ? 'bg-[#00A896] text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                    }`}
                >
                  <span>{f.label}</span>
                  {f.count !== undefined && (
                    <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${pastAptFilter === f.id ? 'bg-white/25 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'}`}>
                      {f.count}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Past Appointments List */}
          <div className="space-y-3">
            {filteredPastAppointments.length === 0 ? (
              <div className="text-center py-12 space-y-3">
                <span className="text-4xl">⌛</span>
                <h4 className="font-black text-sm text-slate-800 dark:text-slate-200">
                  {isAr ? 'لا توجد مواعيد سابقة في هذا التصنيف' : 'Aucun rendez-vous passé dans cette catégorie'}
                </h4>
                <p className="text-xs text-slate-400 max-w-sm mx-auto">
                  {isAr ? 'لم يتم العثور على استشارات سابقة مطابقة. يمكنك حجز موعد جديد مع أحد أطبائنا.' : 'Votre historique est vide pour ce filtre. Consultez nos praticiens pour planifier un rendez-vous.'}
                </p>
                <Link
                  to="/search"
                  className="inline-flex items-center gap-1.5 bg-[#00A896] text-white text-xs font-black px-4 py-2 rounded-xl shadow-xs"
                >
                  <Plus className="w-4 h-4" />
                  <span>{isAr ? 'حجز موعد طبي +' : 'Prendre un Rendez-vous'}</span>
                </Link>
              </div>
            ) : (
              filteredPastAppointments.map((apt, idx) => {
                const isCancelled = isCancelledStatus(apt.status);
                const isCompleted = isCompletedStatus(apt.status);
                const isExpired = !isCancelled && !isCompleted && isAppointmentExpired(apt);
                const isTeleconsult = apt.type === 'TELECONSULT';

                return (
                  <div
                    key={apt.id || idx}
                    className="p-4 sm:p-5 rounded-2xl border bg-slate-50/70 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-black text-sm sm:text-base text-slate-900 dark:text-white">
                          {apt.doctorName || 'Dr. Selim Ben Ali'}
                        </h4>
                        <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${isCancelled
                            ? 'bg-rose-100 text-rose-700 border-rose-300 dark:bg-rose-950/70 dark:text-rose-400'
                            : isCompleted
                            ? 'bg-emerald-100 text-emerald-700 border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-300'
                            : 'bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-400'
                          }`}>
                          {isCancelled
                            ? (isAr ? 'ملغى' : 'ANNULÉ')
                            : isCompleted
                            ? (isAr ? 'مكتمل' : 'TERMINÉ')
                            : (isAr ? 'منتهي' : 'EXPIRÉ')}
                        </span>
                        {isTeleconsult && (
                          <span className="bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                            <Video className="w-3 h-3 text-sky-600" />
                            <span>{isAr ? 'استشارة فيديو' : 'Téléconsultation'}</span>
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2 flex-wrap">
                        <span>📅 <strong>{apt.date} à {apt.time}</strong></span>
                        <span>•</span>
                        <span>{apt.specialty || 'Consultation'}</span>
                        <span>•</span>
                        <span className="flex items-center gap-1 text-slate-500">
                          <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                          <span>{apt.address || 'Cabinet Médical, Tunis'}</span>
                        </span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2 sm:gap-3 flex-wrap self-end sm:self-center">
                      {/* Ticket Badge */}
                      {apt.ticketNumber && (
                        <span className="font-mono text-xs font-black text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700">
                          {isAr ? 'تذكرة رقم ' : 'Ticket N° '}{String(apt.ticketNumber).padStart(2, '0')}
                        </span>
                      )}

                      {/* Ticket Modal Trigger if ticket exists */}
                      <button
                        type="button"
                        onClick={() => setSelectedTicketApt(apt)}
                        className="px-3 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>{isAr ? 'عرض التذكرة' : 'Voir Billet'}</span>
                      </button>

                      {/* Reprendre RDV CTA */}
                      <Link
                        to="/search"
                        className="px-3.5 py-1.5 rounded-xl bg-[#00A896] hover:bg-[#008F80] text-white text-xs font-extrabold flex items-center gap-1 shadow-xs active:scale-95"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{isAr ? 'حجز جديد' : 'Reprendre RDV'}</span>
                      </Link>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ════════════════ 3c. TAB: CENTRE DE NOTIFICATIONS ════════════════ */}
      {activeTab === 'notifications' && (
        <div className="bg-white dark:bg-[#0c162d] p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-5 animate-in fade-in duration-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <span>🔔</span> <span>{isAr ? 'مركز الإشعارات والتنبيهات' : 'Centre de Notifications & Alertes'}</span>
                </h3>
                {effectiveUnreadCount > 0 && (
                  <span className="bg-rose-500 text-white text-[10px] font-black px-2 py-0.5 rounded-full">
                    {effectiveUnreadCount} {isAr ? 'جديد' : 'non lue(s)'}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {isAr ? 'متابعة مباشرة لتأكيدات المواعيد، تنبيهات التأخير في العيادة والرسائل الطبية.' : 'Suivez en direct vos confirmations de rendez-vous, alertes de retard, ordonnances et messages de praticiens.'}
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap self-start sm:self-center">
              {effectiveUnreadCount > 0 && markAllAsRead && (
                <button
                  type="button"
                  onClick={markAllAsRead}
                  className="px-3 py-1.5 text-xs font-extrabold rounded-xl bg-teal-50 dark:bg-teal-950/60 text-[#00A896] hover:bg-teal-100 border border-teal-200 dark:border-teal-800 transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>{isAr ? 'تحديد الكل كمقروء' : 'Tout marquer comme lu'}</span>
                </button>
              )}

              {patientNotifications.length > 0 && clearNotifications && (
                <button
                  type="button"
                  onClick={clearNotifications}
                  className="px-3 py-1.5 text-xs font-bold rounded-xl text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{isAr ? 'مسح الكل' : 'Effacer tout'}</span>
                </button>
              )}

              {refreshNotifications && (
                <button
                  type="button"
                  onClick={() => refreshNotifications()}
                  className="p-1.5 text-slate-400 hover:text-teal-600 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors cursor-pointer"
                  title={isAr ? 'تحديث الإشعارات' : 'Rafraîchir les notifications'}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Filter Pills — Organized Uniform 3-Column Segmented Bar */}
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-slate-100/90 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80">
            {[
              { id: 'all', label: isAr ? 'الكل' : 'Toutes', count: patientNotifications.length },
              { id: 'unread', label: isAr ? 'غير مقروءة' : 'Non lues', count: effectiveUnreadCount },
              { id: 'rdv', label: isAr ? 'المواعيد' : 'RDV' }
            ].map(f => (
              <button
                key={f.id}
                type="button"
                onClick={() => setNotifFilter(f.id)}
                className={`py-2 px-2 text-[11px] sm:text-xs font-extrabold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${notifFilter === f.id
                    ? 'bg-gradient-to-r from-[#0086cd] to-[#00a896] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-700/50'
                  }`}
              >
                <span>{f.label}</span>
                {f.count !== undefined && (
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-black leading-none ${notifFilter === f.id ? 'bg-white/25 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'}`}>
                    {f.count}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Notifications List */}
          <div className="space-y-2.5">
            {filteredNotifications.length === 0 ? (
              <div className="text-center py-12 space-y-3">
                <span className="text-4xl">🔔</span>
                <h4 className="font-black text-sm text-slate-800 dark:text-slate-200">
                  {isAr ? 'لا توجد إشعارات حالياً' : 'Aucune notification pour le moment'}
                </h4>
                <p className="text-xs text-slate-400 max-w-sm mx-auto">
                  {isAr ? 'ستصلك هنا كافة التنبيهات المباشرة فور تأكيد مواعيدك، صدور وصفاتك أو تحديث دورك في العيادة.' : 'Toutes les alertes en direct concernant vos rendez-vous, prescriptions et passages en cabinet apparaîtront ici.'}
                </p>
              </div>
            ) : (
              filteredNotifications.map((n, i) => {
                const isUnread = !n.read;
                const title = getNotificationTitle(n, lang);
                const message = getNotificationMessage(n, lang);
                const timeStr = formatExactNotificationTime(n, lang);
                const fullTime = getExactNotificationFull(n);

                return (
                  <div
                    key={n.id || i}
                    onClick={() => {
                      if (isUnread && markAsRead) markAsRead(n.id);
                    }}
                    className={`p-4 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-start justify-between gap-3 cursor-pointer ${isUnread
                        ? 'bg-teal-50/40 dark:bg-teal-950/20 border-teal-200 dark:border-teal-800 shadow-xs'
                        : 'bg-slate-50/70 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                      }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-base ${
                        isUnread ? 'bg-teal-100 dark:bg-teal-900/60 text-teal-700' : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}>
                        {n.icon || (n.category === 'rdv' ? '📅' : n.category === 'ordonnance' ? '💊' : '🔔')}
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className={`text-xs sm:text-sm ${isUnread ? 'font-black text-slate-900 dark:text-white' : 'font-bold text-slate-700 dark:text-slate-300'}`}>
                            {title}
                          </h4>
                          {isUnread && (
                            <span className="w-2 h-2 rounded-full bg-teal-500 shrink-0"></span>
                          )}
                        </div>

                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed whitespace-pre-line">
                          {message}
                        </p>

                        <span
                          className="text-[10px] text-slate-400 font-bold block pt-1"
                          title={fullTime}
                        >
                          ⏱️ {timeStr}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-start shrink-0">
                      {isUnread && markAsRead && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            markAsRead(n.id);
                          }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-teal-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          title={isAr ? 'تحديد كمقروء' : 'Marquer comme lu'}
                        >
                          <Check className="w-4 h-4" />
                        </button>
                      )}
                      {deleteNotification && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteNotification(n.id);
                          }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          title={isAr ? 'حذف' : 'Supprimer'}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ════════════════ 4. TAB 2: CARNET DE SANTÉ (EHR) ════════════════ */}
      {activeTab === 'carnet' && (
        <div className="bg-white dark:bg-[#0c162d] p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <span>🩸</span> <span>{isAr ? 'الملف الطبي الشخصي والدفتر الصحي الرقمي (EHR)' : 'Dossier Médical Personnel & Carnet Numérique (EHR)'}</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {isAr ? 'بياناتك الصحية محفوظة بسرية تامة ومطابقة لمعايير حماية المعطيات الشخصية والصحية بتونس (INPDP).' : 'Vos données de santé sont protégées de manière confidentielle, conformément aux normes INPDP Santé Tunisie.'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setEditCarnetOpen(true)}
              className="bg-[#00A896] hover:bg-[#008F80] text-white font-extrabold text-xs px-4 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer shadow-xs self-start sm:self-center active:scale-95"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{isAr ? 'تعديل دفتري الصحي' : 'Modifier mon Carnet'}</span>
            </button>
          </div>

          {/* Health Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            {/* Blood Type */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-2">
              <span className="font-extrabold text-slate-400 uppercase tracking-wider text-[10px]">{isAr ? 'فصيلة الدم' : 'Groupe Sanguin'}</span>
              {healthRecord.bloodType ? (
                <>
                  <div className="text-2xl font-black text-rose-600 dark:text-rose-400" dir="ltr">{healthRecord.bloodType}</div>
                  <p className="text-[11px] text-slate-400">{isAr ? 'بطاقة متبرع معتمدة ومسجلة' : 'Carte de donneur validée'}</p>
                </>
              ) : (
                <>
                  <div className="text-base font-black text-slate-400 dark:text-slate-500">{isAr ? 'غير محدد' : 'Non renseigné'}</div>
                  <p className="text-[11px] text-slate-400">{isAr ? 'أضف فصيلة دمك من تعديل الدفتر' : 'Ajoutez votre groupe sanguin'}</p>
                </>
              )}
            </div>

            {/* BMI & Height/Weight */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-2">
              <span className="font-extrabold text-slate-400 uppercase tracking-wider text-[10px]">{isAr ? 'القياسات البدنية ومؤشر كتلة الجسم (IMC)' : 'Morphologie & IMC'}</span>
              {bmi ? (
                <>
                  <div className="text-xl font-black text-teal-600 dark:text-teal-400" dir="ltr">{bmi} <span className="text-xs font-normal">kg/m²</span></div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isAr
                      ? <>القامة : <strong>{healthRecord.height || carnetForm.height} سم</strong> &bull; الوزن : <strong>{healthRecord.weight || carnetForm.weight} كغ</strong></>
                      : <>Taille : <strong>{healthRecord.height || carnetForm.height} cm</strong> &bull; Poids : <strong>{healthRecord.weight || carnetForm.weight} kg</strong></>}
                  </p>
                </>
              ) : (
                <>
                  <div className="text-base font-black text-slate-400 dark:text-slate-500">{isAr ? 'غير محدد' : 'Non renseigné'}</div>
                  <p className="text-[11px] text-slate-400">
                    {isAr ? 'أضف القامة والوزن لحساب مؤشر كتلة الجسم' : 'Ajoutez votre taille et poids'}
                  </p>
                </>
              )}
            </div>

            {/* Allergies */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-2">
              <span className="font-extrabold text-slate-400 uppercase tracking-wider text-[10px]">{isAr ? 'الحساسية المسجلة والمعروفة' : 'Allergies Connues'}</span>
              {(() => {
                const alg = Array.isArray(healthRecord.allergies) ? healthRecord.allergies.filter(Boolean).join(', ') : String(healthRecord.allergies || '').trim();
                return alg ? (
                  <>
                    <div className="font-extrabold text-slate-900 dark:text-white">{alg}</div>
                    <p className="text-[11px] text-amber-600 font-bold">{isAr ? '⚠️ يتم تنبيه الأطباء تلقائياً عند حجز المواعيد' : '⚠️ Signalé aux praticiens lors des RDV'}</p>
                  </>
                ) : (
                  <p className="text-xs font-semibold text-slate-400">{isAr ? 'لا توجد حساسية مسجلة حالياً' : 'Aucune allergie renseignée'}</p>
                );
              })()}
            </div>

            {/* Chronic Diseases */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-2">
              <span className="font-extrabold text-slate-400 uppercase tracking-wider text-[10px]">{isAr ? 'الأمراض المزمنة (ALD)' : 'Affections Longue Durée (ALD)'}</span>
              {(() => {
                const ald = Array.isArray(healthRecord.chronicDiseases) ? healthRecord.chronicDiseases.filter(Boolean).join(', ') : String(healthRecord.chronicDiseases || '').trim();
                return ald ? (
                  <>
                    <div className="font-extrabold text-slate-900 dark:text-white">{ald}</div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{isAr ? 'التكفل بالكنام نشط وساري المفعول (CNAM)' : 'Prise en charge CNAM active'}</p>
                  </>
                ) : (
                  <p className="text-xs font-semibold text-slate-400">{isAr ? 'لا توجد أمراض مزمنة مسجلة حالياً' : 'Aucune maladie chronique renseignée'}</p>
                );
              })()}
            </div>
          </div>

          {/* Emergency Contact & Vaccines Rows */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
            {/* Emergency Contact Card */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-2">
              <span className="font-extrabold text-slate-400 uppercase tracking-wider text-[10px]">{isAr ? 'الشخص المعين للاتصال في حالات الطوارئ' : "Contact d'Urgence Désigné"}</span>
              {healthRecord.emergencyContact?.name || healthRecord.emergencyContact?.phone ? (
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="font-black text-sm text-slate-900 dark:text-white">
                      {healthRecord.emergencyContact?.name || (isAr ? 'جهة اتصال الطوارئ' : "Contact d'urgence")}
                    </h4>
                    <p className="text-slate-500 font-bold">
                      {healthRecord.emergencyContact?.relation ? `${healthRecord.emergencyContact.relation} • ` : ''}
                      <bdi dir="ltr">{healthRecord.emergencyContact?.phone || ''}</bdi>
                    </p>
                  </div>
                  {healthRecord.emergencyContact?.phone && (
                    <a
                      href={`tel:${String(healthRecord.emergencyContact.phone).replace(/\s+/g, '')}`}
                      className="p-2 bg-emerald-100 text-emerald-800 rounded-xl font-bold flex items-center gap-1 shrink-0"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>{isAr ? 'اتصال' : 'Appeler'}</span>
                    </a>
                  )}
                </div>
              ) : (
                <p className="text-xs font-semibold text-slate-400">
                  {isAr ? 'لم يتم تعيين جهة اتصال للطوارئ بعد' : "Aucun contact d'urgence renseigné"}
                </p>
              )}
            </div>

            {/* Vaccines Summary */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-2">
              <span className="font-extrabold text-slate-400 uppercase tracking-wider text-[10px]">{isAr ? 'دفتر التلاقيح والتحصين' : 'Carnet de Vaccination'}</span>
              {Array.isArray(healthRecord.vaccines) && healthRecord.vaccines.length > 0 ? (
                <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                  {healthRecord.vaccines.map((v, i) => (
                    <li key={i} className="flex items-center justify-between">
                      <span>💉 {v.name}</span>
                      <span className="text-[11px] text-slate-400 font-mono">{v.date} ({v.validUntil ? `Valide jusqu'en ${v.validUntil}` : v.dose})</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs font-semibold text-slate-400">
                  {isAr ? 'لا توجد تلاقيح مسجلة حالياً' : 'Aucun vaccin enregistré pour le moment'}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ════════════════ 5. TAB 3: PORTEFEUILLE D'ORDONNANCES ════════════════ */}
      {activeTab === 'ordonnances' && (
        <div className="bg-white dark:bg-[#0c162d] p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <span>📝</span> <span>{isAr ? 'الوصفات الطبية الإلكترونية المؤمنة (PCT والصيدلية المركزية)' : 'Ordonnances Électroniques Sécurisées (PCT & Pharmacie)'}</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {isAr ? 'وثائق طبية موقعة رقمياً وقابلة للتحقق الفوري برمز QR في جميع صيدليات الجمهورية التونسية.' : 'Documents médicaux signés numériquement et vérifiables par QR code dans toutes les officines de Tunisie.'}
              </p>
            </div>

            <span className="bg-teal-50 dark:bg-teal-950/60 text-[#00A896] text-xs font-black px-3 py-1 rounded-full border border-teal-200 dark:border-teal-800 self-start sm:self-center">
              {isAr ? '✓ اعتماد الصيدلية المركزية التونسية PCT' : '✓ Agrément Pharmacie Centrale PCT'}
            </span>
          </div>

          {prescriptions.length === 0 ? (
            <div className="text-center py-12 space-y-3">
              <span className="text-4xl">📝</span>
              <h4 className="font-black text-sm text-slate-800 dark:text-slate-200">{isAr ? 'لا توجد وصفات طبية نشطة' : 'Aucune ordonnance active'}</h4>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                {isAr ? 'ستظهر هنا وصفاتك الطبية المعتمدة من الصيدلية المركزية والموقعة إلكترونياً إثر كل فحص طبي.' : 'Vos ordonnances médicales certifiées PCT et signées numériquement avec QR code apparaîtront ici suite à vos consultations.'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {prescriptions.map((p, idx) => (
                <div
                  key={p.id || idx}
                  className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h4 className="font-black text-base text-slate-900 dark:text-white">
                        {p.doctorName || 'Dr. Selim Ben Ali'}
                      </h4>
                      <span className="text-[10px] font-black bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 px-2 py-0.5 rounded-full">
                        {isAr ? '✓ وصفة صالحة وسارية المفعول' : '✓ ORDONNANCE VALIDE'}
                      </span>
                      <span className="text-xs text-slate-400">{isAr ? 'التاريخ : ' : 'Date : '}{p.date || '18/10/2026'}</span>
                    </div>

                    {/* Medications preview list */}
                    <div className="space-y-1.5 pt-1">
                      <span className="text-[11px] font-black uppercase text-teal-700 dark:text-teal-400 tracking-wider">
                        {isAr ? 'الأدوية الموصوفة (' : 'Médicaments prescrits ('}{p.drugs?.length || 2}{isAr ? ') :' : ') :'}
                      </span>
                      <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                        {(p.drugs || [
                          { name: 'Doliprane 1000mg', posology: '1 comprimé toutes les 8h si douleur', duration: '5 jours' },
                          { name: 'Inexium 40mg', posology: '1 gélule le matin à jeun', duration: '14 jours' }
                        ]).map((drug, dIdx) => (
                          <li key={dIdx} className="flex items-center gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-teal-500"></span>
                            <strong>{drug.name}</strong>
                            <span className="text-slate-400">&bull;</span>
                            <span className="text-slate-600 dark:text-slate-400">{drug.posology} ({drug.duration})</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
                    <a
                      href={`/verify/prescription/${p.qrHash || p.id || 'demo'}`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-4 py-2.5 bg-[#00A896] hover:bg-[#008F80] text-white font-extrabold text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
                    >
                      <QrCode className="w-4 h-4" />
                      <span>Vérifier Authenticité</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="px-3 py-2.5 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 text-slate-700 dark:text-slate-200 text-xs font-bold rounded-xl flex items-center gap-1 cursor-pointer transition-colors"
                      title="Imprimer cette ordonnance"
                    >
                      <Printer className="w-4 h-4" />
                      <span>Imprimer</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ════════════════ 6. TAB 4: MES PROCHES (FAMILLE) ════════════════ */}
      {activeTab === 'proches' && (
        <div className="bg-white dark:bg-[#0c162d] p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <span>👨‍👩‍👧‍👦</span> <span>{isAr ? 'أفراد العائلة والأشخاص تحت الكفالة' : 'Membres de la Famille & Personnes à Charge'}</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {isAr ? 'احجز المواعيد بنقرة واحدة لأطفالك أو والديك من خلال حسابك الموحد.' : 'Prenez rendez-vous en 1 clic pour vos enfants ou parents à charge depuis votre compte unique.'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setAddDependentOpen(true)}
              className="bg-[#00A896] hover:bg-[#008F80] text-white font-black text-xs px-4 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer shadow-xs self-start sm:self-center active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span>{isAr ? '+ إضافة فرد من العائلة' : '+ Ajouter un Proche'}</span>
            </button>
          </div>

          {dependents.length === 0 ? (
            <div className="text-center py-12 space-y-3">
              <span className="text-4xl">👨‍👩‍👧‍👦</span>
              <h4 className="font-black text-sm text-slate-800 dark:text-slate-200">{isAr ? 'لا يوجد أي قريب مسجل حالياً' : 'Aucun proche enregistré'}</h4>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                {isAr ? 'اربط أفراد عائلتك (الأطفال، الوالدين) لإدارة مواعيدهم وملفاتهم الصحية من حسابك الموحد.' : 'Rattachez vos proches (enfants, parents) pour gérer leurs rendez-vous et carnets de santé depuis votre compte unique.'}
              </p>
              <button
                type="button"
                onClick={() => setAddDependentOpen(true)}
                className="inline-flex items-center gap-1.5 bg-[#00A896] hover:bg-[#008F80] text-white font-black text-xs px-4 py-2 rounded-xl shadow-xs cursor-pointer active:scale-95"
              >
                <Plus className="w-4 h-4" />
                <span>{isAr ? ' إضافة فرد من العائلة' : ' Ajouter un Proche'}</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {dependents.map((dep, idx) => (
                <div
                  key={dep.id || idx}
                  className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-xs flex flex-col justify-between space-y-3 hover:border-teal-400 transition-colors"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-black uppercase text-teal-700 dark:text-teal-400 bg-teal-50 dark:bg-teal-950 px-2 py-0.5 rounded-full border border-teal-200 dark:border-teal-800">
                        {dep.relation === 'ENFANT' ? (isAr ? 'ابن / طفل' : 'ENFANT') : dep.relation === 'CONJOINT' ? (isAr ? 'الزوج / الزوجة' : 'CONJOINT') : dep.relation === 'PARENT' ? (isAr ? 'الوالد / الوالدة' : 'PARENT') : (isAr ? 'قريب' : 'AUTRE')}
                      </span>
                      <span className="font-bold text-rose-600 bg-rose-50 dark:bg-rose-950/60 px-1.5 py-0.5 rounded-full text-[10px]">
                        {dep.bloodType || 'O+'}
                      </span>
                    </div>
                    <h4 className="font-black text-base text-slate-900 dark:text-white pt-1">{dep.name}</h4>
                    <p className="text-slate-500 dark:text-slate-400 font-bold">
                      {isAr ? <>تاريخ الولادة : {dep.birthDate || '14/09/2018'} &bull; الجنس : {dep.gender === 'F' ? 'أنثى' : dep.gender === 'M' ? 'ذكر' : 'غير محدد'}</> : <>Né(e) le {dep.birthDate || '14/09/2018'} &bull; Sexe : {dep.gender === 'F' ? 'Féminin' : dep.gender === 'M' ? 'Masculin' : 'Non spécifié'}</>}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <Link
                      to="/search"
                      className="text-xs font-black text-[#00A896] hover:underline"
                    >
                      + Prendre RDV ›
                    </Link>
                    <span className="text-[10px] text-slate-400">Dossier rattaché</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ════════════════ 7. MODAL: DIGITAL TICKET & QR CODE ════════════════ */}
      {selectedTicketApt && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in zoom-in-95 duration-150">
          <div className="bg-white dark:bg-[#0c162d] rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <span>🎫</span> <span>Billet de Passage & Ticket Coupe-File</span>
              </h3>
              <button id="close-ticket-modal-btn" onClick={() => setSelectedTicketApt(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">✕</button>
            </div>

            {/* Boarding Pass Design */}
            <div className="bg-gradient-to-b from-teal-50 to-sky-50 dark:from-teal-950/40 dark:to-sky-950/30 p-5 rounded-2xl border-2 border-dashed border-teal-300 dark:border-teal-700 text-center space-y-3">
              <span className="text-[10px] font-black uppercase text-teal-800 dark:text-teal-300 tracking-wider block">
                Maw3idi &bull; Billet Officiel de Consultation
              </span>
              <div className="text-3xl font-black text-[#0086cd]">
                TICKET #{selectedTicketApt.ticketNumber ? String(selectedTicketApt.ticketNumber).padStart(2, '0') : '04'}
              </div>
              <div>
                <h4 className="font-black text-base text-slate-900 dark:text-white">{selectedTicketApt.doctorName || 'Dr. Selim Ben Ali'}</h4>
                <p className="text-xs text-slate-600 dark:text-slate-400 font-bold">{selectedTicketApt.specialty || 'Cardiologie'}</p>
                <p className="text-xs font-mono text-slate-500 mt-1">
                  📅 {selectedTicketApt.date} à {selectedTicketApt.time}
                </p>
              </div>

              {/* QR Code graphic mockup */}
              <div className="py-2 flex flex-col items-center justify-center">
                <div className="w-28 h-28 bg-white dark:bg-slate-900 p-1.5 rounded-xl shadow-xs border border-slate-200 dark:border-slate-700 flex items-center justify-center">
                  {ticketQrDataUrl ? (
                    <img src={ticketQrDataUrl} alt="QR Code Billet Consultation" className="w-full h-full object-contain" />
                  ) : (
                    <QrCode className="w-20 h-20 text-slate-900 dark:text-white animate-pulse" />
                  )}
                </div>
                <span className="text-[10px] font-mono text-slate-400 mt-1">Scanner à la borne du cabinet</span>
              </div>

              <div className="text-[11px] text-slate-600 dark:text-slate-400 border-t border-teal-200 dark:border-teal-800 pt-2">
                📍 {selectedTicketApt.address || '15 Avenue Habib Bourguiba, Tunis'}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Imprimer
              </button>
              <button
                type="button"
                onClick={() => setSelectedTicketApt(null)}
                className="px-5 py-2 rounded-xl text-xs font-black bg-[#00A896] text-white cursor-pointer active:scale-95"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ════════════════ 8. MODAL: ANNULER RENDEZ-VOUS ════════════════ */}
      {cancelModalApt && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in zoom-in-95 duration-150">
          <div className="bg-white dark:bg-[#0c162d] rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-100 dark:border-slate-800 space-y-4">
            <div className="text-center space-y-2">
              <span className="text-3xl">⚠️</span>
              <h3 className="text-base font-black text-rose-600">{isAr ? 'إلغاء هذا الموعد الطبي ؟' : 'Annuler ce Rendez-vous ?'}</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {isAr ? <>هل أنت متأكد من رغبتك في إلغاء موعدك مع <strong>{cancelModalApt.doctorName}</strong> بتاريخ {cancelModalApt.date} الساعة {cancelModalApt.time} ؟</> : <>Êtes-vous sûr de vouloir annuler votre consultation avec <strong>{cancelModalApt.doctorName}</strong> le {cancelModalApt.date} à {cancelModalApt.time} ?</>}
              </p>
              <p className="text-[11px] text-slate-400">
                {isAr
                  ? 'سيتم إشعار الطبيب تلقائياً عبر البريد الإلكتروني وإتاحة هذا التوقيت فوراً لمريض آخر.'
                  : 'Le médecin sera automatiquement notifié par email et le créneau sera immédiatement libéré.'}
              </p>
            </div>

            {cancelError && (
              <div className="p-3 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 rounded-xl text-xs font-semibold text-center">
                {cancelError}
              </div>
            )}

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                disabled={cancelling}
                onClick={() => {
                  setCancelError('');
                  setCancelModalApt(null);
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                {isAr ? 'الاحتفاظ بالموعد' : 'Conserver mon RDV'}
              </button>
              <button
                type="button"
                disabled={cancelling}
                onClick={handleConfirmCancel}
                className="px-5 py-2 rounded-xl text-xs font-black bg-rose-600 hover:bg-rose-700 text-white shadow-xs cursor-pointer active:scale-95 disabled:opacity-50"
              >
                {cancelling ? (isAr ? 'جارٍ الإلغاء...' : 'Annulation...') : (isAr ? 'تأكيد الإلغاء' : 'Confirmer l\'annulation')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ════════════════ 9. MODAL: MODIFIER CARNET DE SANTÉ ════════════════ */}
      {editCarnetOpen && (
        <div className="fixed inset-0 bg-slate-950/60 flex items-end sm:items-center justify-center p-0 sm:p-4 z-[9990] animate-fadeIn">
          <div className="gpu-sheet bg-white dark:bg-[#0c1a2e] rounded-t-3xl sm:rounded-3xl max-w-lg w-full max-h-[88dvh] overflow-y-auto p-5 pb-7 sm:p-6 shadow-2xl border-t sm:border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <span>🩸</span> <span>{isAr ? 'تحديث الدفتر الصحي الرقمي' : 'Mettre à jour mon Carnet de Santé'}</span>
              </h3>
              <button
                id="close-edit-carnet-btn"
                type="button"
                onClick={() => setEditCarnetOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCarnet} className="space-y-3.5 text-xs font-bold">
              {/* Blood Type Maw3idi 4x2 Pill Grid */}
              <div>
                <label className="block text-slate-700 dark:text-slate-300 mb-1.5">{isAr ? 'فصيلة الدم :' : 'Groupe Sanguin :'}</label>
                <div className="grid grid-cols-4 gap-1.5">
                  {BLOOD_TYPES.map((bt) => {
                    const active = carnetForm.bloodType === bt;
                    return (
                      <button
                        key={bt}
                        type="button"
                        onClick={() => setCarnetForm({ ...carnetForm, bloodType: bt })}
                        className={`py-2 rounded-xl text-xs font-black transition-all cursor-pointer border ${
                          active
                            ? 'bg-gradient-to-r from-[#0086cd] to-[#00a896] text-white border-transparent shadow-xs'
                            : 'bg-slate-50 dark:bg-[#071322] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-teal-400'
                        }`}
                      >
                        <span dir="ltr">{bt}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 mb-1">{isAr ? 'القامة (سم) والوزن (كغ) :' : 'Taille (cm) & Poids (kg) :'}</label>
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="number"
                    value={carnetForm.height}
                    onChange={(e) => setCarnetForm({ ...carnetForm, height: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-[#071322] border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2.5 outline-none focus:border-[#00A896]"
                    placeholder={isAr ? 'القامة (168)' : 'Taille (168)'}
                  />
                  <input
                    type="number"
                    value={carnetForm.weight}
                    onChange={(e) => setCarnetForm({ ...carnetForm, weight: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-[#071322] border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2.5 outline-none focus:border-[#00A896]"
                    placeholder={isAr ? 'الوزن (64)' : 'Poids (64)'}
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 mb-1">
                  {isAr ? 'الحساسية الدوائية أو الغذائية :' : 'Allergies Médicamenteuses / Alimentaires :'}
                </label>
                <input
                  type="text"
                  value={carnetForm.allergies}
                  onChange={(e) => setCarnetForm({ ...carnetForm, allergies: e.target.value })}
                  placeholder={isAr ? 'مثال: البنسلين، الفول السوداني...' : 'Ex: Pénicilline, Arachides, Iode'}
                  className="w-full bg-slate-50 dark:bg-[#071322] border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2.5 outline-none focus:border-[#00A896]"
                />
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 mb-1">{isAr ? 'الأمراض المزمنة (ALD) :' : 'Affections Longue Durée (ALD) / Maladies Chroniques :'}</label>
                <input
                  type="text"
                  value={carnetForm.chronicDiseases}
                  onChange={(e) => setCarnetForm({ ...carnetForm, chronicDiseases: e.target.value })}
                  placeholder={isAr ? 'مثال: ضغط الدم، السكري، الربو...' : 'Ex: HTA, Diabète Type 2, Asthme'}
                  className="w-full bg-slate-50 dark:bg-[#071322] border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2.5 outline-none focus:border-[#00A896]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 mb-1">{isAr ? 'اسم الشخص للطوارئ :' : "Contact d'Urgence (Nom) :"}</label>
                  <input
                    type="text"
                    value={carnetForm.emergencyName}
                    onChange={(e) => setCarnetForm({ ...carnetForm, emergencyName: e.target.value })}
                    placeholder={isAr ? 'الاسم الكامل' : 'Nom complet'}
                    className="w-full bg-slate-50 dark:bg-[#071322] border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2.5 outline-none focus:border-[#00A896]"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 mb-1">{isAr ? 'هاتف الطوارئ :' : "Téléphone d'Urgence :"}</label>
                  <TunisianPhoneInput
                    value={carnetForm.emergencyPhone}
                    onChange={(e) => setCarnetForm({ ...carnetForm, emergencyPhone: e.target.value })}
                    placeholder="+216 98 000 000"
                    className="w-full bg-slate-50 dark:bg-[#071322] border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2.5 outline-none focus:border-[#00A896]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditCarnetOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 cursor-pointer"
                >
                  {isAr ? 'إلغاء' : 'Annuler'}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl text-xs font-black bg-gradient-to-r from-[#0086cd] to-[#00a896] text-white shadow-sm cursor-pointer active:scale-95"
                >
                  {isAr ? 'حفظ وتشفير البيانات' : 'Enregistrer & Chiffrer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ════════════════ 10. MODAL: AJOUTER UN PROCHE ════════════════ */}
      {addDependentOpen && (
        <div className="fixed inset-0 bg-slate-950/60 flex items-end sm:items-center justify-center p-0 sm:p-4 z-[9990] animate-fadeIn">
          <div className="gpu-sheet bg-white dark:bg-[#0c1a2e] rounded-t-3xl sm:rounded-3xl max-w-md w-full max-h-[88dvh] overflow-y-auto p-5 pb-7 sm:p-6 shadow-2xl border-t sm:border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <span>👨‍👩‍👧‍👦</span> <span>{isAr ? 'إضافة فرد من العائلة' : 'Ajouter un Membre de la Famille'}</span>
              </h3>
              <button
                id="close-add-proche-btn"
                type="button"
                onClick={() => setAddDependentOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveDependent} className="space-y-3.5 text-xs font-bold">
              <div>
                <label className="block text-slate-700 dark:text-slate-300 mb-1">{isAr ? 'الاسم واللقب :' : 'Nom et Prénom du Proche :'}</label>
                <input
                  type="text"
                  required
                  value={dependentForm.name}
                  onChange={(e) => setDependentForm({ ...dependentForm, name: e.target.value })}
                  placeholder={isAr ? 'مثال: آدم بن عبد الله' : 'Ex: Adam Ben Abdallah'}
                  className="w-full bg-slate-50 dark:bg-[#071322] border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2.5 outline-none focus:border-[#00A896]"
                />
              </div>

              {/* Relation Maw3idi 2x2 Pill Grid */}
              <div>
                <label className="block text-slate-700 dark:text-slate-300 mb-1.5">{isAr ? 'صلة القرابة :' : 'Lien de Parenté :'}</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { value: 'ENFANT', label: isAr ? 'ابن / ابنة' : 'Enfant' },
                    { value: 'CONJOINT', label: isAr ? 'الزوج / الزوجة' : 'Conjoint(e)' },
                    { value: 'PARENT', label: isAr ? 'الوالد / الوالدة' : 'Parent' },
                    { value: 'AUTRE', label: isAr ? 'شخص آخر' : 'Autre proche' }
                  ].map((opt) => {
                    const active = dependentForm.relation === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setDependentForm({ ...dependentForm, relation: opt.value })}
                        className={`py-2 px-2.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer border flex items-center justify-center gap-1.5 ${
                          active
                            ? 'bg-gradient-to-r from-[#0086cd] to-[#00a896] text-white border-transparent shadow-xs'
                            : 'bg-slate-50 dark:bg-[#071322] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-teal-400'
                        }`}
                      >
                        {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Blood Type Maw3idi 4x2 Pill Grid */}
              <div>
                <label className="block text-slate-700 dark:text-slate-300 mb-1.5">{isAr ? 'فصيلة الدم :' : 'Groupe Sanguin :'}</label>
                <div className="grid grid-cols-4 gap-1.5">
                  {BLOOD_TYPES.map((bt) => {
                    const active = dependentForm.bloodType === bt;
                    return (
                      <button
                        key={bt}
                        type="button"
                        onClick={() => setDependentForm({ ...dependentForm, bloodType: bt })}
                        className={`py-2 rounded-xl text-xs font-black transition-all cursor-pointer border ${
                          active
                            ? 'bg-gradient-to-r from-[#0086cd] to-[#00a896] text-white border-transparent shadow-xs'
                            : 'bg-slate-50 dark:bg-[#071322] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-teal-400'
                        }`}
                      >
                        <span dir="ltr">{bt}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Birth Date Modern Maw3idi Picker Button */}
              <div>
                <label className="block text-slate-700 dark:text-slate-300 mb-1.5">{isAr ? 'تاريخ الولادة :' : 'Date de Naissance :'}</label>
                <button
                  type="button"
                  onClick={openDepDatePicker}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#071322] hover:border-teal-400 text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[#0086cd] dark:text-cyan-400" />
                    <span className={dependentForm.birthDate ? '' : 'text-slate-400 font-medium'}>
                      {formattedDepBirthDate}
                    </span>
                  </span>
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                </button>
              </div>

              {/* Gender Maw3idi Segmented Pill Selector */}
              <div>
                <label className="block text-slate-700 dark:text-slate-300 mb-1.5">{isAr ? 'الجنس :' : 'Sexe :'}</label>
                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-slate-100/90 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80">
                  {[
                    { value: '', label: isAr ? 'غير محدد' : 'Non spécifié' },
                    { value: 'M', label: isAr ? 'ذكر' : 'Homme' },
                    { value: 'F', label: isAr ? 'أنثى' : 'Femme' }
                  ].map((opt) => {
                    const active = (dependentForm.gender || '') === opt.value;
                    return (
                      <button
                        key={opt.value || 'none'}
                        type="button"
                        onClick={() => setDependentForm({ ...dependentForm, gender: opt.value })}
                        className={`py-2 px-1.5 rounded-xl text-[11px] font-extrabold transition-all cursor-pointer flex items-center justify-center gap-1 whitespace-nowrap ${
                          active
                            ? 'bg-gradient-to-r from-[#0086cd] to-[#00a896] text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {active && <Check className="w-3 h-3 shrink-0" />}
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setAddDependentOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 cursor-pointer"
                >
                  {isAr ? 'إلغاء' : 'Annuler'}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl text-xs font-black bg-gradient-to-r from-[#0086cd] to-[#00a896] text-white shadow-sm cursor-pointer active:scale-95"
                >
                  {isAr ? 'حفظ فرد العائلة' : 'Enregistrer le Proche'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODERN MAW3IDI DEPENDENT BIRTH DATE BOTTOM-SHEET PICKER */}
      {depDateSheetOpen && typeof document !== 'undefined' && createPortal(
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          onClick={() => setDepDateSheetOpen(false)}
          className="fixed inset-0 z-[10050] bg-slate-950/60 flex items-end sm:items-center justify-center animate-fadeIn p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="gpu-sheet bg-white dark:bg-[#0c1a2e] rounded-t-3xl sm:rounded-3xl w-full max-w-md flex flex-col overflow-hidden border-t sm:border border-slate-200 dark:border-slate-800 shadow-2xl"
          >
            <div className="bg-gradient-to-r from-[#0086cd] to-[#00a896] px-4 pt-3 pb-4 text-white space-y-2">
              <div className="flex justify-center sm:hidden">
                <span className="w-10 h-1 rounded-full bg-white/35" />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-bold text-cyan-100 uppercase tracking-wider">
                    {isAr ? 'تاريخ الولادة' : 'Date de Naissance'}
                  </p>
                  <h3 className="text-lg font-black tracking-tight mt-0.5">
                    {String(Math.min(depDraftDay, depDaysInMonth)).padStart(2, '0')}{' '}
                    {(isAr ? DEP_MONTHS_AR : DEP_MONTHS_FR)[depDraftMonth - 1]} {depDraftYear}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setDepDateSheetOpen(false)}
                  className="w-8 h-8 rounded-full bg-white/20 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 p-4">
              <div className="flex flex-col">
                <span className="text-[10.5px] font-extrabold text-slate-400 text-center uppercase mb-1.5">
                  {isAr ? 'اليوم' : 'Jour'}
                </span>
                <div className="h-44 overflow-y-auto no-scrollbar rounded-2xl bg-slate-50 dark:bg-[#071322] border border-slate-200/80 dark:border-slate-800 p-1 space-y-1">
                  {depDaysList.map((d) => {
                    const active = Math.min(depDraftDay, depDaysInMonth) === d;
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDepDraftDay(d)}
                        className={`w-full py-2 rounded-xl text-xs font-extrabold cursor-pointer ${
                          active
                            ? 'bg-gradient-to-r from-[#0086cd] to-[#00a896] text-white shadow-xs'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {String(d).padStart(2, '0')}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col">
                <span className="text-[10.5px] font-extrabold text-slate-400 text-center uppercase mb-1.5">
                  {isAr ? 'الشهر' : 'Mois'}
                </span>
                <div className="h-44 overflow-y-auto no-scrollbar rounded-2xl bg-slate-50 dark:bg-[#071322] border border-slate-200/80 dark:border-slate-800 p-1 space-y-1">
                  {(isAr ? DEP_MONTHS_AR : DEP_MONTHS_FR).map((mName, idx) => {
                    const mVal = idx + 1;
                    const active = depDraftMonth === mVal;
                    return (
                      <button
                        key={mVal}
                        type="button"
                        onClick={() => setDepDraftMonth(mVal)}
                        className={`w-full py-2 px-1 rounded-xl text-xs font-extrabold cursor-pointer truncate ${
                          active
                            ? 'bg-gradient-to-r from-[#0086cd] to-[#00a896] text-white shadow-xs'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {mName}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col">
                <span className="text-[10.5px] font-extrabold text-slate-400 text-center uppercase mb-1.5">
                  {isAr ? 'السنة' : 'Année'}
                </span>
                <div className="h-44 overflow-y-auto no-scrollbar rounded-2xl bg-slate-50 dark:bg-[#071322] border border-slate-200/80 dark:border-slate-800 p-1 space-y-1">
                  {depYearsList.map((y) => {
                    const active = depDraftYear === y;
                    return (
                      <button
                        key={y}
                        type="button"
                        onClick={() => setDepDraftYear(y)}
                        className={`w-full py-2 rounded-xl text-xs font-extrabold cursor-pointer ${
                          active
                            ? 'bg-gradient-to-r from-[#0086cd] to-[#00a896] text-white shadow-xs'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {y}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="px-4 pb-6 pt-2 flex items-center gap-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setDependentForm((prev) => ({ ...prev, birthDate: '' }));
                  setDepDateSheetOpen(false);
                }}
                className="px-3.5 py-2.5 rounded-xl text-xs font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 cursor-pointer"
              >
                {isAr ? 'مسح' : 'Effacer'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const safeDay = Math.min(depDraftDay, depDaysInMonth);
                  const iso = `${depDraftYear}-${String(depDraftMonth).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
                  setDependentForm((prev) => ({ ...prev, birthDate: iso }));
                  setDepDateSheetOpen(false);
                }}
                className="flex-1 py-2.5 px-4 rounded-xl text-xs font-black text-white bg-gradient-to-r from-[#0086cd] to-[#00a896] shadow-md cursor-pointer"
              >
                {isAr ? 'تأكيد التاريخ' : 'Confirmer la date'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

    </div>
  );
}
