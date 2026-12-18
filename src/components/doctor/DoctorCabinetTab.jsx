import React, { useState, useEffect, useMemo } from 'react';
import { Check } from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { validateWeeklySchedule } from '../../utils/scheduleValidation';
import ToastNotification from '../common/ToastNotification';
import {
  CabinetProfileSection,
  CabinetSaveButton,
  CabinetScheduleSection,
  CabinetLeavesSection,
  CabinetBlockedSlotsSection,
  CabinetSecretarySection,
  CabinetReplacementSection
} from './cabinet';

export default function DoctorCabinetTab({
  doctorId = 'doc-1',
  doctorName = 'Dr. Selim Ben Ali',
  doctorSpecialty = '',
  doctorProfile = null
}) {
  const { user } = useAuth();
  const { lang } = useLanguage();
  const isAr = lang === 'ar';
  const isSecretary = ['SECRETAIRE', 'SECRETARY'].includes(String(user?.role || '').toUpperCase());

  const isDemo = (!doctorId || doctorId === 'doc-1') && (!doctorName || doctorName.toLowerCase().includes('selim'));

  // ════════ ÉTATS PROFIL PRATICIEN & CABINET (Capture 1) ════════
  const [docName, setDocName] = useState(doctorName || (isDemo ? 'Dr. Selim Ben Ali' : ''));
  const [docSpec, setDocSpec] = useState(doctorSpecialty || doctorProfile?.specialty || doctorProfile?.specialtyFr || (isDemo ? 'Cardiologie & Maladies Vasculaires' : ''));
  const [docPhone, setDocPhone] = useState(doctorProfile?.phone || (isDemo ? '+216 71 830 900' : ''));
  const [docAddress, setDocAddress] = useState(doctorProfile?.address || (isDemo ? 'Avenue Hédi Nouira, Résidence Les Palmiers, Bloc B, Ennasr 2, 2037 Tunis' : ''));
  const [docOrder, setDocOrder] = useState(doctorProfile?.orderNumber || doctorProfile?.ordreId || (isDemo ? 'N° 14092' : ''));
  const [docCnam, setDocCnam] = useState(doctorProfile?.cnamCode || (isDemo ? 'CNAM-CD-40912' : ''));

  useEffect(() => {
    if (doctorName && !isDemo) setDocName(doctorName);
    if (doctorSpecialty && !isDemo) setDocSpec(doctorSpecialty);
    if (doctorProfile) {
      if (doctorProfile.name) setDocName(doctorProfile.name);
      if (doctorProfile.specialty || doctorProfile.specialtyFr) setDocSpec(doctorProfile.specialty || doctorProfile.specialtyFr);
      if (doctorProfile.phone) setDocPhone(doctorProfile.phone);
      if (doctorProfile.address) setDocAddress(doctorProfile.address);
      if (doctorProfile.orderNumber || doctorProfile.ordreId) setDocOrder(doctorProfile.orderNumber || doctorProfile.ordreId);
      if (doctorProfile.cnamCode) setDocCnam(doctorProfile.cnamCode);
    }
  }, [doctorName, doctorSpecialty, doctorProfile, isDemo]);

  useEffect(() => {
    let isMounted = true;
    async function fetchDocProfile() {
      if (!doctorId || doctorId === 'doc-1') return;
      try {
        const res = await api.getDoctorById(doctorId).catch(() => null);
        if (isMounted && res?.data) {
          const d = res.data;
          if (d.name) setDocName(d.name);
          if (d.specialtyFr || d.specialty) setDocSpec(d.specialtyFr || d.specialty);
          if (d.phone) setDocPhone(d.phone);
          if (d.address) setDocAddress(d.address);
          if (d.ordreId || d.ordre) setDocOrder(d.ordreId || d.ordre);
          if (d.cnamCode) setDocCnam(d.cnamCode);
        }
      } catch (err) {}
    }
    fetchDocProfile();
    return () => { isMounted = false; };
  }, [doctorId]);

  // Date du jour (format YYYY-MM-DD)
  const todayStr = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, []);

  // ════════ ÉTATS CONGÉS EXCEPTIONNELS (Captures 2 & 3) ════════
  const [congeStart, setCongeStart] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [congeEnd, setCongeEnd] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 5);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [congeReason, setCongeReason] = useState('Congés annuels');
  const [leaves, setLeaves] = useState([]);
  const [congeSuccess, setCongeSuccess] = useState(false);
  const [congeError, setCongeError] = useState('');

  // Gestion des dates de début et de fin de congé
  const handleCongeStartChange = (newStart) => {
    setCongeError('');
    setCongeStart(newStart);
    if (newStart && congeEnd && newStart > congeEnd) {
      setCongeEnd(newStart);
    }
  };

  const handleCongeEndChange = (newEnd) => {
    setCongeError('');
    if (congeStart && newEnd && newEnd < congeStart) {
      setCongeError(
        isAr
          ? 'تاريخ نهاية العطلة لا يمكن أن يكون سابقاً لتاريخ البداية.'
          : 'La date de fin ne peut pas être antérieure à la date de début.'
      );
      return;
    }
    setCongeEnd(newEnd);
  };

  // ════════ ÉTATS CRÉNEAUX BLOQUÉS ════════
  const [lockDate, setLockDate] = useState('12/10/2026');
  const [lockTime, setLockTime] = useState('09:00');
  const [lockReason, setLockReason] = useState('Indisponibilité exceptionnelle');
  const [blockedSlots, setBlockedSlots] = useState([]);
  const [replacementsCount, setReplacementsCount] = useState(0);

  // Toast / Statut de sauvegarde
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [scheduleError, setScheduleError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // ════════ ÉTATS DE NAVIGATION DES PARTIES DE MON CABINET ════════
  const [activeCabinetSection, setActiveCabinetSection] = useState(() => {
    try {
      const saved = localStorage.getItem('sahatn_doctor_cabinet_section');
      if (saved && saved !== 'all') {
        if (saved === 'secretary' && ['SECRETAIRE', 'SECRETARY'].includes(String(user?.role || '').toUpperCase())) {
          return 'profile';
        }
        return saved;
      }
      return 'profile';
    } catch (e) {
      return 'profile';
    }
  });

  const handleSelectSection = (sec) => {
    setActiveCabinetSection(sec);
    try {
      localStorage.setItem('sahatn_doctor_cabinet_section', sec);
    } catch (e) {}
  };

  // ════════ ÉTATS GRILLE DE LA SEMAINE (7 JOURS) ════════
  const [days, setDays] = useState([
    {
      key: 'lundi',
      label: 'Lundi',
      isWork: false,
      matinStart: '08:30',
      matinEnd: '13:00',
      pauseStart: '13:00',
      pauseEnd: '14:00',
      apremStart: '14:00',
      apremEnd: '18:30',
      sansRdv: false
    },
    {
      key: 'mardi',
      label: 'Mardi',
      isWork: false,
      matinStart: '08:30',
      matinEnd: '13:00',
      pauseStart: '13:00',
      pauseEnd: '14:00',
      apremStart: '14:00',
      apremEnd: '18:30',
      sansRdv: false
    },
    {
      key: 'mercredi',
      label: 'Mercredi',
      isWork: true,
      matinStart: '08:30',
      matinEnd: '13:00',
      pauseStart: '13:00',
      pauseEnd: '14:00',
      apremStart: '14:00',
      apremEnd: '18:30',
      sansRdv: true
    },
    {
      key: 'jeudi',
      label: 'Jeudi',
      isWork: true,
      matinStart: '08:30',
      matinEnd: '13:00',
      pauseStart: '13:00',
      pauseEnd: '14:00',
      apremStart: '14:00',
      apremEnd: '18:30',
      sansRdv: true
    },
    {
      key: 'vendredi',
      label: 'Vendredi',
      isWork: true,
      matinStart: '08:30',
      matinEnd: '13:00',
      pauseStart: '13:00',
      pauseEnd: '14:00',
      apremStart: '14:00',
      apremEnd: '18:30',
      sansRdv: true
    },
    {
      key: 'samedi',
      label: 'Samedi',
      isWork: true,
      matinStart: '08:30',
      matinEnd: '13:30',
      pauseStart: 'Sans coupure',
      pauseEnd: '',
      apremStart: 'Après-midi fermé',
      apremEnd: '',
      sansRdv: false
    },
    {
      key: 'dimanche',
      label: 'Dimanche',
      isWork: false,
      matinStart: '09:00',
      matinEnd: '13:00',
      pauseStart: '--',
      pauseEnd: '',
      apremStart: '--',
      apremEnd: '',
      sansRdv: false
    }
  ]);

  const toggleDay = (key) => {
    setDays((prev) =>
      prev.map((d) => (d.key === key ? { ...d, isWork: !d.isWork } : d))
    );
  };

  const toggleSansRdv = (key) => {
    setDays((prev) =>
      prev.map((d) => (d.key === key ? { ...d, sansRdv: !d.sansRdv } : d))
    );
  };

  const updateDayTime = (key, field, value) => {
    setDays((prev) =>
      prev.map((d) => (d.key === key ? { ...d, [field]: value } : d))
    );
  };

  // Préréglages d'horaires
  const applyPreset = (preset) => {
    if (preset === 'standard') {
      setDays((prev) =>
        prev.map((d) => ({
          ...d,
          isWork: ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi'].includes(d.key),
          matinStart: '08:30',
          matinEnd: '13:00',
          pauseStart: '13:00',
          pauseEnd: '14:00',
          apremStart: '14:00',
          apremEnd: '18:30'
        }))
      );
    } else if (preset === 'continue') {
      setDays((prev) =>
        prev.map((d) => ({
          ...d,
          isWork: ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi'].includes(d.key),
          matinStart: '08:00',
          matinEnd: '14:30',
          pauseStart: 'Sans coupure',
          pauseEnd: '',
          apremStart: 'Après-midi fermé',
          apremEnd: ''
        }))
      );
    } else if (preset === 'weekend') {
      setDays((prev) =>
        prev.map((d) =>
          ['samedi', 'dimanche'].includes(d.key) ? { ...d, isWork: false } : d
        )
      );
    }
  };

  // Chargement initial des données cabinet & créneaux bloqués
  useEffect(() => {
    let isMounted = true;
    async function fetchCabinetData() {
      try {
        const [schedRes, blockedRes] = await Promise.all([
          api.getDoctorSchedule(doctorId).catch(() => null),
          api.getBlockedSlots(doctorId).catch(() => null)
        ]);

        if (isMounted && schedRes?.schedule) {
          const sched = schedRes.schedule;
          if (sched.days) {
            setDays((prevDays) =>
              prevDays.map((d) => {
                const bd = sched.days[d.key];
                if (!bd) return d;
                return {
                  ...d,
                  isWork: bd.isOpen !== undefined ? bd.isOpen : d.isWork,
                  matinStart: bd.matinStart || d.matinStart,
                  matinEnd: bd.matinEnd || d.matinEnd,
                  pauseStart: bd.pauseStart !== undefined ? bd.pauseStart : d.pauseStart,
                  pauseEnd: bd.pauseEnd !== undefined ? bd.pauseEnd : d.pauseEnd,
                  apremStart: bd.apremStart !== undefined ? bd.apremStart : d.apremStart,
                  apremEnd: bd.apremEnd !== undefined ? bd.apremEnd : d.apremEnd,
                  sansRdv: bd.walkin !== undefined ? bd.walkin : d.sansRdv
                };
              })
            );
          }
          let existingLeaves = [];
          if (Array.isArray(sched.leaves) && sched.leaves.length > 0) {
            existingLeaves = sched.leaves;
          } else if (sched.leave?.start && sched.leave?.end) {
            existingLeaves = [
              {
                id: 'leave-default',
                start: sched.leave.start,
                end: sched.leave.end,
                reason: sched.leave.reason || 'Congé exceptionnel'
              }
            ];
          }
          setLeaves(existingLeaves);
          if (sched.leave?.start) setCongeStart(sched.leave.start);
          if (sched.leave?.end) setCongeEnd(sched.leave.end);
          if (sched.leave?.reason) setCongeReason(sched.leave.reason);
        }

        if (isMounted && blockedRes?.data && Array.isArray(blockedRes.data)) {
          setBlockedSlots(
            blockedRes.data.map((b) => ({
              id: b.id,
              date: b.date || b.dateIso,
              time: b.time,
              reason: b.patientName || b.reason || 'Indisponible'
            }))
          );
        }
      } catch (err) {
        console.warn('Doctor cabinet data notice:', err);
      }
    }
    fetchCabinetData();
    return () => {
      isMounted = false;
    };
  }, [doctorId]);

  // Ajout d'un congé exceptionnel
  const handleAddLeave = async () => {
    setCongeError('');
    if (!congeStart) {
      setCongeError(
        isAr ? 'يرجى تحديد تاريخ بداية العطلة.' : 'Veuillez sélectionner la date de début du congé.'
      );
      return;
    }
    if (!congeEnd) {
      setCongeError(
        isAr ? 'يرجى تحديد تاريخ نهاية العطلة.' : 'Veuillez sélectionner la date de fin du congé.'
      );
      return;
    }
    if (congeStart < todayStr) {
      setCongeError(
        isAr
          ? 'لا يمكن تسجيل عطلة في تاريخ سابق لليوم.'
          : 'La date de début ne peut pas être dans le passé.'
      );
      return;
    }
    if (congeStart > congeEnd) {
      setCongeError(
        isAr
          ? 'تاريخ بداية العطلة لا يمكن أن يتجاوز تاريخ النهاية.'
          : 'La date de début ne peut pas être postérieure à la date de fin.'
      );
      return;
    }

    const newLeave = {
      id: `leave-${Date.now()}`,
      start: congeStart,
      end: congeEnd,
      reason: congeReason || (isAr ? 'عطلة استثنائية' : 'Congé exceptionnel')
    };
    const updatedLeaves = [newLeave, ...leaves.filter((l) => !(l.start === congeStart && l.end === congeEnd))];
    setLeaves(updatedLeaves);
    setCongeSuccess(true);
    setTimeout(() => setCongeSuccess(false), 4000);

    try {
      const scheduleDays = {};
      days.forEach((d) => {
        scheduleDays[d.key] = {
          isOpen: d.isWork,
          matinStart: d.matinStart,
          matinEnd: d.matinEnd,
          pauseStart: d.pauseStart === '--' || d.pauseStart === 'Sans coupure' ? '' : d.pauseStart,
          pauseEnd: d.pauseEnd || '',
          apremStart: d.apremStart === '--' || d.apremStart === 'Après-midi fermé' ? '' : d.apremStart,
          apremEnd: d.apremEnd || '',
          walkin: d.sansRdv
        };
      });

      await api.saveDoctorSchedule(doctorId, {
        days: scheduleDays,
        leave: newLeave,
        leaves: updatedLeaves
      });
    } catch (err) {
      console.warn('Save leave notice:', err);
    }
  };

  // Suppression d'un congé exceptionnel
  const handleRemoveLeave = async (leaveId) => {
    const updatedLeaves = leaves.filter((l) => l.id !== leaveId);
    setLeaves(updatedLeaves);
    const activePrimary = updatedLeaves[0] || { start: '', end: '', reason: '' };
    try {
      const scheduleDays = {};
      days.forEach((d) => {
        scheduleDays[d.key] = {
          isOpen: d.isWork,
          matinStart: d.matinStart,
          matinEnd: d.matinEnd,
          pauseStart: d.pauseStart === '--' || d.pauseStart === 'Sans coupure' ? '' : d.pauseStart,
          pauseEnd: d.pauseEnd || '',
          apremStart: d.apremStart === '--' || d.apremStart === 'Après-midi fermé' ? '' : d.apremStart,
          apremEnd: d.apremEnd || '',
          walkin: d.sansRdv
        };
      });

      await api.saveDoctorSchedule(doctorId, {
        days: scheduleDays,
        leave: activePrimary,
        leaves: updatedLeaves
      });
    } catch (err) {
      console.warn('Remove leave notice:', err);
    }
  };

  // Verrouillage de créneau spécifique
  const handleAddBlockSlot = async () => {
    if (!lockTime) return;
    try {
      const res = await api.blockSlot({
        doctorId,
        doctorName: docName || doctorName,
        date: lockDate,
        time: lockTime,
        reason: lockReason || 'Indisponibilité exceptionnelle'
      });
      const newSlot = {
        id: res?.data?.id || `block-${Date.now()}`,
        date: lockDate,
        time: lockTime,
        reason: lockReason || 'Indisponibilité exceptionnelle'
      };
      setBlockedSlots((prev) => [newSlot, ...prev.filter((s) => !(s.date === lockDate && s.time === lockTime))]);
    } catch (err) {
      console.warn('Block slot local fallback:', err);
      const newSlot = {
        id: `block-${Date.now()}`,
        date: lockDate,
        time: lockTime,
        reason: lockReason || 'Indisponibilité exceptionnelle'
      };
      setBlockedSlots((prev) => [newSlot, ...prev]);
    }
  };

  // Déblocage de créneau
  const handleRemoveBlockSlot = async (id) => {
    const target = blockedSlots.find((s) => s.id === id);
    setBlockedSlots((prev) => prev.filter((s) => s.id !== id));
    try {
      await api.unblockSlot(id, {
        doctorId,
        date: target?.date,
        time: target?.time
      });
    } catch (err) {
      console.warn('Remove block slot notice:', err);
    }
  };

  // ════════ ENREGISTREMENT GLOBAL DU CABINET & HORAIRES ════════
  const handleSave = async () => {
    const check = validateWeeklySchedule(days, isAr);
    if (!check.valid) {
      setScheduleError(
        check.firstError ||
          (isAr ? 'يرجى تصحيح أوقات العمل المحددة بالأحمر.' : 'Veuillez corriger les plages horaires signalées en rouge.')
      );
      window.scrollTo?.({ top: 0, behavior: 'smooth' });
      return;
    }
    setScheduleError('');

    setIsSaving(true);
    try {
      const scheduleDays = {};
      days.forEach((d) => {
        scheduleDays[d.key] = {
          isOpen: d.isWork,
          matinStart: d.matinStart,
          matinEnd: d.matinEnd,
          pauseStart: d.pauseStart === '--' || d.pauseStart === 'Sans coupure' ? '' : d.pauseStart,
          pauseEnd: d.pauseEnd || '',
          apremStart: d.apremStart === '--' || d.apremStart === 'Après-midi fermé' ? '' : d.apremStart,
          apremEnd: d.apremEnd || '',
          walkin: d.sansRdv
        };
      });

      await api.saveDoctorSchedule(doctorId, {
        days: scheduleDays,
        leave: {
          start: congeStart,
          end: congeEnd,
          reason: congeReason
        },
        leaves:
          leaves.length > 0
            ? leaves
            : congeStart && congeEnd
            ? [
                {
                  id: 'leave-default',
                  start: congeStart,
                  end: congeEnd,
                  reason: congeReason
                }
              ]
            : []
      });

      // Synchroniser les informations du praticien et la spécialité
      try {
        if (api.updateDoctor) {
          await api.updateDoctor(doctorId, {
            name: docName,
            specialty: docSpec,
            specialty_fr: docSpec,
            phone: docPhone,
            address: docAddress,
            orderNumber: docOrder,
            cnamNumber: docCnam
          });
        }
      } catch (errProfile) {
        console.warn('Doctor cabinet info sync notice:', errProfile);
      }

      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 4000);
    } catch (err) {
      console.error('Error saving doctor schedule:', err);
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200 pb-16">
      {/* Unified Top-Fixed Floating Toast Notifications */}
      {scheduleError && (
        <ToastNotification
          type="error"
          title={isAr ? 'أوقات العمل غير صالحة' : 'Horaires de travail invalides'}
          message={scheduleError}
          duration={5500}
          onClose={() => setScheduleError('')}
        />
      )}

      {savedSuccess && (
        <ToastNotification
          type="success"
          title={isAr ? 'تم حفظ إعدادات العيادة' : 'Cabinet & Horaires Enregistrés'}
          message={
            isAr
              ? 'تم حفظ إعدادات العيادة وجدول أوقات العمل بنجاح على موعيدي!'
              : 'Configuration du cabinet et grille des horaires enregistrées avec succès sur Maw3idi !'
          }
          duration={4500}
          onClose={() => setSavedSuccess(false)}
        />
      )}

      {congeSuccess && (
        <ToastNotification
          type="success"
          title={isAr ? 'تم تحديث الإجازة' : 'Congé Enregistré'}
          message={congeSuccess}
          duration={4000}
          onClose={() => setCongeSuccess('')}
        />
      )}

      {congeError && (
        <ToastNotification
          type="error"
          title={isAr ? 'تنبيه الإجازة' : 'Erreur Congé'}
          message={congeError}
          duration={4500}
          onClose={() => setCongeError('')}
        />
      )}

      {/* ════════════════════════════════════════════════════════════════
          BARRE DE NAVIGATION DES SECTIONS DE MON CABINET
          ════════════════════════════════════════════════════════════════ */}
      <div className="bg-white dark:bg-[#0c162d] p-4 sm:p-5 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 flex items-center justify-center text-teal-600 dark:text-teal-400 font-black text-base shrink-0">
              🏢
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                <span>{isAr ? 'أقسام وإعدادات العيادة' : 'Navigation & Sections du Cabinet'}</span>
                <span className="text-[10px] px-2.5 py-0.5 rounded-full font-black bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
                  {isSecretary ? '5' : '6'} {isAr ? 'أقسام' : 'sections'}
                </span>
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {isAr
                  ? 'انقر على أي قسم للانتقال إليه مباشرة والتحكم في إعداداته.'
                  : 'Sélectionnez une section pour y accéder directement et gérer votre cabinet.'}
              </p>
            </div>
          </div>
        </div>

        {/* Grille équilibrée (2×3 pour le médecin, 5 colonnes pour la secrétaire) */}
        <div className={`grid grid-cols-1 sm:grid-cols-2 ${isSecretary ? 'lg:grid-cols-5' : 'lg:grid-cols-3'} gap-2.5 sm:gap-3 pt-3 border-t border-slate-100 dark:border-slate-800/80`}>
          {/* 1. Profil & Informations */}
          <button
            type="button"
            onClick={() => handleSelectSection('profile')}
            className={`group p-3.5 rounded-2xl border text-start transition-all cursor-pointer flex items-center gap-3 active:scale-[0.99] ${
              activeCabinetSection === 'profile'
                ? 'bg-teal-50/90 dark:bg-teal-950/50 border-teal-500 text-teal-950 dark:text-teal-100 shadow-sm ring-2 ring-teal-400/20'
                : 'bg-slate-50/70 dark:bg-slate-900/60 border-slate-200/80 dark:border-slate-800 hover:bg-white dark:hover:bg-slate-900 hover:border-teal-300 dark:hover:border-teal-700 text-slate-700 dark:text-slate-200'
            }`}
          >
            <div className="w-10 h-10 rounded-xl bg-teal-100/80 dark:bg-teal-900/60 flex items-center justify-center text-lg shrink-0">
              📋
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs sm:text-[13px] font-black truncate">{isAr ? 'معلومات الطبيب والعيادة' : 'Informations Praticien'}</p>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-100/80 dark:bg-teal-900/60 text-teal-700 dark:text-teal-300 shrink-0">
                  {isAr ? 'الملف' : 'Profil'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate mt-0.5">{isAr ? 'الاسم، الهاتف، العنوان، الكنام' : 'Nom, Spécialité, Contact, Ordre'}</p>
            </div>
          </button>

          {/* 2. Horaires de Travail */}
          <button
            type="button"
            onClick={() => handleSelectSection('schedule')}
            className={`group p-3.5 rounded-2xl border text-start transition-all cursor-pointer flex items-center gap-3 active:scale-[0.99] ${
              activeCabinetSection === 'schedule'
                ? 'bg-sky-50/90 dark:bg-sky-950/50 border-sky-500 text-sky-950 dark:text-sky-100 shadow-sm ring-2 ring-sky-400/20'
                : 'bg-slate-50/70 dark:bg-slate-900/60 border-slate-200/80 dark:border-slate-800 hover:bg-white dark:hover:bg-slate-900 hover:border-sky-300 dark:hover:border-sky-700 text-slate-700 dark:text-slate-200'
            }`}
          >
            <div className="w-10 h-10 rounded-xl bg-sky-100/80 dark:bg-sky-900/60 flex items-center justify-center text-lg shrink-0">
              ⏱️
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs sm:text-[13px] font-black truncate">{isAr ? 'أوقات العمل الأسبوعية' : 'Horaires & Grille Semaine'}</p>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-100/80 dark:bg-sky-900/60 text-sky-700 dark:text-sky-300 shrink-0">
                  {isAr ? '7 أيام' : '7 jours'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate mt-0.5">{isAr ? 'فترات الصباح، الراحة والمساء' : 'Plages matin, pause, après-midi'}</p>
            </div>
          </button>

          {/* 3. Secrétariat du Cabinet (Médecin uniquement) */}
          {!isSecretary && (
            <button
              type="button"
              onClick={() => handleSelectSection('secretary')}
              className={`group p-3.5 rounded-2xl border text-start transition-all cursor-pointer flex items-center gap-3 active:scale-[0.99] ${
                activeCabinetSection === 'secretary'
                  ? 'bg-violet-50/90 dark:bg-violet-950/50 border-violet-500 text-violet-950 dark:text-violet-100 shadow-sm ring-2 ring-violet-400/20'
                  : 'bg-slate-50/70 dark:bg-slate-900/60 border-slate-200/80 dark:border-slate-800 hover:bg-white dark:hover:bg-slate-900 hover:border-violet-300 dark:hover:border-violet-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-violet-100/80 dark:bg-violet-900/60 flex items-center justify-center text-lg shrink-0">
                👩‍💼
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs sm:text-[13px] font-black truncate">{isAr ? 'حساب السكرتيرة' : 'Secrétariat'}</p>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-violet-100/80 dark:bg-violet-900/60 text-violet-700 dark:text-violet-300 shrink-0">
                    {isAr ? 'الفريق' : 'Équipe'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate mt-0.5">{isAr ? 'إنشاء حساب وصلاحيات' : 'Comptes & permissions'}</p>
              </div>
            </button>
          )}

          {/* 4. Période de Congés */}
          <button
            type="button"
            onClick={() => handleSelectSection('leaves')}
            className={`group p-3.5 rounded-2xl border text-start transition-all cursor-pointer flex items-center gap-3 active:scale-[0.99] ${
              activeCabinetSection === 'leaves'
                ? 'bg-amber-50/90 dark:bg-amber-950/50 border-amber-500 text-amber-950 dark:text-amber-100 shadow-sm ring-2 ring-amber-400/20'
                : 'bg-slate-50/70 dark:bg-slate-900/60 border-slate-200/80 dark:border-slate-800 hover:bg-white dark:hover:bg-slate-900 hover:border-amber-300 dark:hover:border-amber-700 text-slate-700 dark:text-slate-200'
            }`}
          >
            <div className="w-10 h-10 rounded-xl bg-amber-100/80 dark:bg-amber-900/60 flex items-center justify-center text-lg shrink-0">
              🏖️
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs sm:text-[13px] font-black truncate">{isAr ? 'العطل والإغلاق' : 'Périodes de Congés'}</p>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100/80 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 shrink-0">
                  {leaves.length > 0 ? `${leaves.length} ${isAr ? 'عطل' : 'congé(s)'}` : (isAr ? 'مفتوح' : 'Aucun')}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate mt-0.5">{isAr ? 'قفل الحجز خلال فترات الراحة' : 'Fermetures et repos exceptionnels'}</p>
            </div>
          </button>

          {/* 5. Médecin Remplaçant */}
          <button
            type="button"
            onClick={() => handleSelectSection('replacement')}
            className={`group p-3.5 rounded-2xl border text-start transition-all cursor-pointer flex items-center gap-3 active:scale-[0.99] ${
              activeCabinetSection === 'replacement'
                ? 'bg-indigo-50/90 dark:bg-indigo-950/50 border-indigo-500 text-indigo-950 dark:text-indigo-100 shadow-sm ring-2 ring-indigo-400/20'
                : 'bg-slate-50/70 dark:bg-slate-900/60 border-slate-200/80 dark:border-slate-800 hover:bg-white dark:hover:bg-slate-900 hover:border-indigo-300 dark:hover:border-indigo-700 text-slate-700 dark:text-slate-200'
            }`}
          >
            <div className="w-10 h-10 rounded-xl bg-indigo-100/80 dark:bg-indigo-900/60 flex items-center justify-center text-lg shrink-0">
              🩺
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs sm:text-[13px] font-black truncate">{isAr ? 'الطبيب المعوّض' : 'Médecin Remplaçant'}</p>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100/80 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 shrink-0">
                  {replacementsCount > 0 ? `${replacementsCount} ${isAr ? 'نشط' : 'actif(s)'}` : (isAr ? 'تعويض' : 'Aucun')}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate mt-0.5">{isAr ? 'تعيين معوّض وإعلام المرضى' : 'Désigner un confrère & notifier'}</p>
            </div>
          </button>

          {/* 6. Blocage de Créneaux */}
          <button
            type="button"
            onClick={() => handleSelectSection('blocked')}
            className={`group p-3.5 rounded-2xl border text-start transition-all cursor-pointer flex items-center gap-3 active:scale-[0.99] ${
              activeCabinetSection === 'blocked'
                ? 'bg-rose-50/90 dark:bg-rose-950/50 border-rose-500 text-rose-950 dark:text-rose-100 shadow-sm ring-2 ring-rose-400/20'
                : 'bg-slate-50/70 dark:bg-slate-900/60 border-slate-200/80 dark:border-slate-800 hover:bg-white dark:hover:bg-slate-900 hover:border-rose-300 dark:hover:border-rose-700 text-slate-700 dark:text-slate-200'
            }`}
          >
            <div className="w-10 h-10 rounded-xl bg-rose-100/80 dark:bg-rose-900/60 flex items-center justify-center text-lg shrink-0">
              🔒
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs sm:text-[13px] font-black truncate">{isAr ? 'حظر فترات زمنية' : 'Blocage de Créneaux'}</p>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100/80 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300 shrink-0">
                  {blockedSlots.length > 0 ? `${blockedSlots.length} ${isAr ? 'محظور' : 'bloqué(s)'}` : (isAr ? '0 محظور' : 'Aucun')}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate mt-0.5">{isAr ? 'إخفاء ساعات معينة من الحجز' : 'Heure et date spécifiques verrouillées'}</p>
            </div>
          </button>
        </div>
      </div>

      {/* ════════ SECTION 1: PROFIL & CONFIGURATION DU CABINET (Capture 1) ════════ */}
      {(activeCabinetSection === 'all' || activeCabinetSection === 'profile') && (
        <div data-tour="cabinet-profile" className="animate-in fade-in duration-200">
          <CabinetProfileSection
            docName={docName}
            setDocName={setDocName}
            docSpec={docSpec}
            setDocSpec={setDocSpec}
            docPhone={docPhone}
            setDocPhone={setDocPhone}
            docAddress={docAddress}
            setDocAddress={setDocAddress}
            docOrder={docOrder}
            setDocOrder={setDocOrder}
            docCnam={docCnam}
            setDocCnam={setDocCnam}
          />
        </div>
      )}

      {/* ════════ SECTION 2: CALENDRIER VISUEL DE LA SEMAINE (Capture 2) ════════ */}
      {(activeCabinetSection === 'all' || activeCabinetSection === 'schedule') && (
        <div data-tour="cabinet-schedule" className="animate-in fade-in duration-200">
          <CabinetScheduleSection
            days={days}
            onToggleDay={toggleDay}
            onToggleSansRdv={toggleSansRdv}
            onUpdateTime={updateDayTime}
            onApplyPreset={applyPreset}
          />
        </div>
      )}

      {/* ════════ SECTION 3: PÉRIODE DE CONGÉS OU FERMETURE EXCEPTIONNELLE (Captures 2 & 3) ════════ */}
      {(activeCabinetSection === 'all' || activeCabinetSection === 'leaves') && (
        <div data-tour="cabinet-leaves" className="animate-in fade-in duration-200">
          <CabinetLeavesSection
            leaves={leaves}
            congeStart={congeStart}
            congeEnd={congeEnd}
            congeReason={congeReason}
            congeError={congeError}
            congeSuccess={congeSuccess}
            todayStr={todayStr}
            onStartChange={handleCongeStartChange}
            onEndChange={handleCongeEndChange}
            onReasonChange={(val) => {
              setCongeError('');
              setCongeReason(val);
            }}
            onAddLeave={handleAddLeave}
            onRemoveLeave={handleRemoveLeave}
          />
        </div>
      )}

      {/* ════════ SECTION 4: VERROUILLER UN CRÉNEAU HORAIRE SPÉCIFIQUE (Capture 4) ════════ */}
      {(activeCabinetSection === 'all' || activeCabinetSection === 'blocked') && (
        <div className="animate-in fade-in duration-200">
          <CabinetBlockedSlotsSection
            blockedSlots={blockedSlots}
            lockDate={lockDate}
            setLockDate={setLockDate}
            lockTime={lockTime}
            setLockTime={setLockTime}
            lockReason={lockReason}
            setLockReason={setLockReason}
            onAddBlockSlot={handleAddBlockSlot}
            onRemoveBlockSlot={handleRemoveBlockSlot}
          />
        </div>
      )}

      {/* ════════ SECTION 4B: MÉDECIN REMPLAÇANT AU CABINET ════════ */}
      {(activeCabinetSection === 'all' || activeCabinetSection === 'replacement') && (
        <div className="animate-in fade-in duration-200">
          <CabinetReplacementSection
            doctorId={doctorId}
            doctorName={docName || doctorName}
            doctorSpecialty={docSpec || doctorSpecialty}
            onReplacementsChange={(list) => setReplacementsCount(Array.isArray(list) ? list.length : 0)}
          />
        </div>
      )}

      {/* ════════ SECTION 5: GESTION DU SECRÉTARIAT (Médecin uniquement) ════════ */}
      {!isSecretary && activeCabinetSection === 'secretary' && (
        <div className="animate-in fade-in duration-200">
          <CabinetSecretarySection doctorId={doctorId} />
        </div>
      )}

      {/* ════════ BARRE FIXE D'ENREGISTREMENT FLOTTANTE ANCRÉE AU-DESSUS DU MENU MOBILE ════════ */}
      {activeCabinetSection !== 'secretary' && activeCabinetSection !== 'replacement' && (
      <div className="sticky bottom-20 sm:bottom-3 z-40 w-full pt-2 pb-20 sm:pb-0">
        <div className="bg-[#0B1E33]/95 dark:bg-[#07131e]/95 backdrop-blur-md p-3.5 sm:p-4 rounded-2xl sm:rounded-3xl border border-slate-700/80 shadow-2xl shadow-slate-950/40 flex flex-col sm:flex-row items-center justify-between gap-3 text-white animate-in slide-in-from-bottom-2 duration-300">
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-teal-500/20 border border-teal-400/30 flex items-center justify-center text-teal-300 font-black text-base sm:text-lg shrink-0">
              💾
            </div>
            <div className="min-w-0 text-start">
              <p className="text-xs sm:text-sm font-black text-white leading-snug">
                {isAr ? 'حفظ إعدادات وتعديلات العيادة' : 'Enregistrement des Modifications du Cabinet & Horaires'}
              </p>
              <p className="text-[10.5px] sm:text-[11px] text-slate-300 leading-snug mt-0.5">
                {isAr 
                  ? 'يتم تطبيق ومزامنة أي تعديل مباشرة على موعدي' 
                  : 'Modifications synchronisées en direct sur Maw3idi.'}
              </p>
            </div>
          </div>

          <CabinetSaveButton
            onSave={handleSave}
            isSaving={isSaving}
            className="w-full sm:w-auto px-6 sm:px-8 py-3 sm:py-3.5 shadow-xl hover:shadow-teal-500/20 text-xs sm:text-sm font-black bg-[#00A896] hover:bg-[#008F80] text-white"
          />
        </div>
      </div>
      )}
    </div>
  );
}
