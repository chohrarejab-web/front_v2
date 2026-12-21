import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import AutoScrollPillRow from '../common/AutoScrollPillRow';
import {
  Search,
  CalendarCheck,
  MapPin,
  Stethoscope,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  HeartPulse,
  Baby,
  Smile,
  Sparkles,
  Eye,
  Bone,
  LayoutGrid,
  Clock,
  ShieldAlert,
  ShieldCheck,
  Map,
  QrCode,
  BellRing,
  Lock,
  Star,
  X,
  Check
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import { INITIAL_DOCTORS, LOCATIONS, GOVERNORATES_AR, SPECIALTIES } from '../../data/tunisiaData';
import { resolveDoctorName, resolveDoctorSpecialty, resolveDoctorCity } from '../../utils/i18nHelper';
import { triggerHaptic } from '../../utils/mobilePlatform';

const QUICK_SPECIALTIES = [
  { id: 'cardiology', Icon: HeartPulse, fr: 'Cardiologie', ar: 'القلب', badge: 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400' },
  { id: 'pediatrics', Icon: Baby, fr: 'Pédiatrie', ar: 'طب الأطفال', badge: 'bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400' },
  { id: 'dentistry', Icon: Smile, fr: 'Dentiste', ar: 'طب الأسنان', badge: 'bg-teal-50 text-teal-600 dark:bg-teal-950/60 dark:text-teal-400' },
  { id: 'dermatology', Icon: Sparkles, fr: 'Dermato', ar: 'الجلدية', badge: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400' },
  { id: 'ophthalmology', Icon: Eye, fr: 'Ophtalmo', ar: 'طب العيون', badge: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400' },
  { id: 'general', Icon: Stethoscope, fr: 'Généraliste', ar: 'طب عام', badge: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400' },
  { id: 'orthopedics', Icon: Bone, fr: 'Orthopédie', ar: 'العظام', badge: 'bg-cyan-50 text-cyan-600 dark:bg-cyan-950/60 dark:text-cyan-400' }
];

function resolveAvatar(avatar) {
  if (!avatar || typeof avatar !== 'string') return '/images/default-doctor-avatar.svg';
  if (avatar.startsWith('http://') || avatar.startsWith('https://') || avatar.startsWith('data:')) return avatar;
  const cleaned = avatar.replace(/^(\.\.\/)+/, '').replace(/^\/?images\//, '');
  return `/images/${cleaned}`;
}

export default function MobileAppHome({ onOpenLogin }) {
  const navigate = useNavigate();
  const { lang } = useLanguage();
  const { user, isAuthenticated } = useAuth();
  const isAr = lang === 'ar';

  const [quickQuery, setQuickQuery] = useState('');
  const [selectedCity, setSelectedCity] = useState(''); // '' = All Tunisia
  const [citySheetOpen, setCitySheetOpen] = useState(false);
  const [specialtySheetOpen, setSpecialtySheetOpen] = useState(false);
  const [specialtySearch, setSpecialtySearch] = useState('');
  const [doctorFilter, setDoctorFilter] = useState('all'); // 'all' | 'cnam' | 'today'
  const [liveDoctors, setLiveDoctors] = useState(INITIAL_DOCTORS || []);
  const [nextAppointment, setNextAppointment] = useState(null);

  const firstName = useMemo(() => {
    const raw = (user?.name || user?.fullName || '').trim();
    if (!raw) return '';
    const parts = raw.split(/\s+/);
    if (/^(dr\.?|د\.?)$/i.test(parts[0]) && parts[1]) {
      return `${isAr ? 'د.' : 'Dr.'} ${parts[1]}`;
    }
    return parts[0] || '';
  }, [user, isAr]);

  const isDoctor = Boolean(
    user && (user.role === 'DOCTOR' || user.role === 'PRATICIEN' || user.doctorId)
  );

  // 1. Fetch live doctors from API (falls back smoothly to INITIAL_DOCTORS)
  useEffect(() => {
    let cancelled = false;
    api.getDoctors()
      .then((res) => {
        if (cancelled) return;
        if (res?.success && Array.isArray(res.data) && res.data.length > 0) {
          const activeDocs = res.data.filter((d) => d.accountFinalized !== false && d.active !== false);
          if (activeDocs.length > 0) {
            const merged = activeDocs.map((d) => {
              const init = (INITIAL_DOCTORS || []).find((x) => x.id === d.id || x.name === d.name);
              return { ...(init || {}), ...d };
            });
            setLiveDoctors(merged);
          }
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // 2. Fetch patient's upcoming appointment (when logged in as patient)
  useEffect(() => {
    if (!isAuthenticated || isDoctor) {
      setNextAppointment(null);
      return;
    }
    let cancelled = false;
    api.getAppointments()
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res?.data) ? res.data : [];
        const todayIso = new Date().toISOString().slice(0, 10);
        const upcoming = list
          .filter((a) => {
            const st = String(a.status || '').toUpperCase();
            if (st === 'CANCELLED' || st === 'COMPLETED' || st === 'BLOCKED') return false;
            const iso = a.dateIso || '';
            return !iso || iso >= todayIso;
          })
          .sort((a, b) => String(a.dateIso || '').localeCompare(String(b.dateIso || '')));
        setNextAppointment(upcoming[0] || null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, isDoctor]);

  // 3. Filter doctors by selected city + quick filter tab
  const filteredDoctors = useMemo(() => {
    return liveDoctors
      .filter((doc) => {
        if (selectedCity) {
          const docCity = String(doc.city || '').toLowerCase();
          if (docCity !== selectedCity.toLowerCase()) return false;
        }
        if (doctorFilter === 'cnam' && !doc.cnam) return false;
        if (doctorFilter === 'today') {
          const hasSlots = Array.isArray(doc.slots) ? doc.slots.length > 0 : true;
          if (!hasSlots) return false;
        }
        return true;
      })
      .slice(0, 10);
  }, [liveDoctors, selectedCity, doctorFilter]);

  const filteredAllSpecialties = useMemo(() => {
    const q = specialtySearch.trim().toLowerCase();
    if (!q) return SPECIALTIES || [];
    return (SPECIALTIES || []).filter(
      (s) =>
        String(s.fr || '').toLowerCase().includes(q) ||
        String(s.ar || '').toLowerCase().includes(q)
    );
  }, [specialtySearch]);

  const handleQuickSearch = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    triggerHaptic('light');
    const params = new URLSearchParams();
    if (quickQuery.trim()) params.set('q', quickQuery.trim());
    if (selectedCity) params.set('city', selectedCity);
    const qs = params.toString();
    navigate(qs ? `/search?${qs}` : '/search');
  };

  const handleSpecialtyTap = (specId) => {
    triggerHaptic('light');
    const params = new URLSearchParams({ specialty: specId });
    if (selectedCity) params.set('city', selectedCity);
    navigate(`/search?${params.toString()}`);
  };

  const cityDisplayLabel = selectedCity
    ? (isAr && GOVERNORATES_AR[selectedCity] ? GOVERNORATES_AR[selectedCity] : selectedCity)
    : (isAr ? 'كل تونس' : 'Toute la Tunisie');

  const ArrowIcon = isAr ? ChevronLeft : ChevronRight;

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="pb-24 bg-[#edf7f9] dark:bg-[#071120] min-h-screen">
      {/* 1. COMPACT TEAL APP HEADER: CITY PILL + SOS PILL + GREETING + SEARCH */}
      <div className="bg-gradient-to-br from-[#00b4b6] via-[#0099b8] to-[#0086cd] px-4 pt-4 pb-6 rounded-b-[28px] shadow-md text-white space-y-3.5">
        {/* Top utility row: City selector + SOS pill */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              setCitySheetOpen(true);
            }}
            className="inline-flex items-center gap-1.5 bg-white/18 hover:bg-white/25 border border-white/25 text-white text-xs font-extrabold px-3 py-1.5 rounded-full active:scale-95 transition-transform cursor-pointer max-w-[62%]"
          >
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{cityDisplayLabel}</span>
            <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-80" />
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                navigate('/search?sos=1');
              }}
              className="inline-flex items-center gap-1 bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-black px-2.5 py-1.5 rounded-full shadow-xs border border-rose-400/50 active:scale-95 transition-transform cursor-pointer"
            >
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              <span>SOS</span>
            </button>
            {!isAuthenticated && onOpenLogin && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  onOpenLogin();
                }}
                className="bg-white/20 text-white border border-white/30 text-[11px] font-extrabold px-3 py-1.5 rounded-full active:scale-95 transition-transform cursor-pointer"
              >
                {isAr ? 'دخول' : 'Connexion'}
              </button>
            )}
          </div>
        </div>

        {/* Personalized Greeting */}
        <div className="text-start">
          <h1 className="text-xl font-black tracking-tight leading-snug truncate">
            {firstName
              ? (isAr ? `مرحباً، ${firstName}` : `Bonjour, ${firstName}`)
              : (isAr ? 'احجز موعدك الطبي بسهولة' : 'Prenez soin de votre santé')}
          </h1>
          <p className="text-[11.5px] font-semibold text-cyan-50/90 mt-0.5">
            {isAr ? 'أكثر من 1400 طبيب وأخصائي في تونس' : 'Trouvez un praticien et réservez en ligne'}
          </p>
        </div>

        {/* Prominent 1-Tap Search Pill */}
        <form onSubmit={handleQuickSearch} className="relative">
          <input
            type="search"
            value={quickQuery}
            onChange={(e) => setQuickQuery(e.target.value)}
            placeholder={isAr ? 'ابحث عن طبيب أو اختصاص...' : 'Médecin, spécialité...'}
            className="w-full h-12 rounded-2xl bg-white dark:bg-[#0c1a2e] text-slate-900 dark:text-white placeholder-slate-400 text-sm font-semibold ps-11 pe-14 shadow-lg outline-none focus:ring-2 focus:ring-white/70"
          />
          <Search className="w-5 h-5 text-[#0086cd] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
          <button
            type="submit"
            aria-label={isAr ? 'بحث' : 'Rechercher'}
            className="absolute top-1/2 -translate-y-1/2 end-1.5 h-9 px-3.5 rounded-xl bg-[#0086cd] text-white text-xs font-extrabold active:scale-95 transition-transform cursor-pointer"
          >
            {isAr ? 'بحث' : 'Go'}
          </button>
        </form>
      </div>

      {/* MAIN CONTENT — CLEAN, AIRY NATIVE MOBILE LAYOUT */}
      <div className="px-4 pt-4 space-y-5 pb-4">
        {/* 2. SMART CONTEXTUAL CARD (Only shown when actionable: Doctor Hub or Next Appointment) */}
        {isDoctor ? (
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              navigate('/doctor/dashboard');
            }}
            className="w-full bg-white dark:bg-[#0c1a2e] border border-teal-200/80 dark:border-teal-800/60 rounded-2xl p-3.5 shadow-xs flex items-center justify-between gap-3 active:scale-[0.99] transition-transform text-start cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-[#00A896] flex items-center justify-center shrink-0">
                <Stethoscope className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <div className="text-xs font-black text-slate-900 dark:text-white truncate">
                  {isAr ? 'الدخول إلى فضاء عيادتي' : 'Accéder à mon espace cabinet'}
                </div>
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                  {isAr ? 'الجدول، قائمة الانتظار والصندوق' : 'Agenda, file d’attente et caisse'}
                </div>
              </div>
            </div>
            <ArrowIcon className="w-4 h-4 text-[#00A896] shrink-0" />
          </button>
        ) : nextAppointment ? (
          <div
            onClick={() => {
              triggerHaptic('light');
              navigate('/patient/dashboard');
            }}
            className="bg-white dark:bg-[#0c1a2e] border border-cyan-200/90 dark:border-cyan-800/60 rounded-2xl p-3.5 shadow-sm space-y-2.5 active:scale-[0.99] transition-transform cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[10.5px] font-black uppercase tracking-wider text-[#0086cd] dark:text-cyan-400">
                <CalendarCheck className="w-3.5 h-3.5" />
                <span>{isAr ? 'موعدك القادم' : 'Votre prochain rendez-vous'}</span>
              </span>
              {nextAppointment.ticketNumber && (
                <span className="text-[10.5px] font-black bg-teal-50 dark:bg-teal-950/60 text-[#00A896] dark:text-teal-300 border border-teal-200/70 dark:border-teal-800 px-2 py-0.5 rounded-full">
                  {nextAppointment.ticketNumber}
                </span>
              )}
            </div>
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 text-start">
                <div className="text-sm font-black text-slate-900 dark:text-white truncate">
                  {nextAppointment.doctorName || (isAr ? 'طبيب موعدي' : 'Médecin Maw3idi')}
                </div>
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                  <Clock className="w-3.5 h-3.5 text-[#00A896] shrink-0" />
                  <span className="truncate">
                    {nextAppointment.date} • {nextAppointment.time}
                  </span>
                </div>
              </div>
              <span className="shrink-0 bg-cyan-50 dark:bg-cyan-950/60 text-[#0086cd] dark:text-cyan-300 text-xs font-extrabold px-3 py-1.5 rounded-xl">
                {isAr ? 'متابعة' : 'Suivi'}
              </span>
            </div>
          </div>
        ) : null}

        {/* 3. SINGLE-ROW HORIZONTAL SPECIALTY STRIP */}
        <section className="space-y-2.5 -mx-4">
          <div className="px-4 flex items-center justify-between">
            <h2 className="text-sm font-black text-slate-900 dark:text-white">
              {isAr ? 'الاختصاصات' : 'Spécialités'}
            </h2>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setSpecialtySearch('');
                setSpecialtySheetOpen(true);
              }}
              className="text-xs font-extrabold text-[#0086cd] dark:text-cyan-400 inline-flex items-center gap-0.5 cursor-pointer"
            >
              <span>{isAr ? 'الكل' : 'Toutes'}</span>
              <ArrowIcon className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar px-4 pb-1">
            {QUICK_SPECIALTIES.map(({ id, Icon, fr, ar, badge }) => (
              <button
                key={id}
                type="button"
                onClick={() => handleSpecialtyTap(id)}
                className="shrink-0 bg-white dark:bg-[#0c1a2e] border border-slate-200/80 dark:border-slate-800 rounded-2xl px-3 py-2 flex items-center gap-2 shadow-2xs active:scale-95 transition-transform cursor-pointer"
              >
                <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${badge}`}>
                  <Icon className="w-3.5 h-3.5 stroke-[2.2]" />
                </span>
                <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                  {isAr ? ar : fr}
                </span>
              </button>
            ))}

            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setSpecialtySearch('');
                setSpecialtySheetOpen(true);
              }}
              className="shrink-0 bg-cyan-50/70 dark:bg-cyan-950/40 border border-dashed border-cyan-300 dark:border-cyan-800 rounded-2xl px-3 py-2 flex items-center gap-1.5 active:scale-95 transition-transform cursor-pointer"
            >
              <LayoutGrid className="w-4 h-4 text-[#0086cd] dark:text-cyan-400" />
              <span className="text-xs font-extrabold text-[#0086cd] dark:text-cyan-400 whitespace-nowrap">
                {isAr ? 'المزيد +' : 'Plus +'}
              </span>
            </button>
          </div>
        </section>

        {/* 4. DOCTORS CAROUSEL WITH QUICK FILTER TABS */}
        <section className="space-y-3 -mx-4">
          <div className="px-4 flex items-center justify-between">
            <h2 className="text-sm font-black text-slate-900 dark:text-white">
              {isAr ? 'أطباء متاحون للحجز' : 'Praticiens disponibles'}
            </h2>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                navigate(selectedCity ? `/search?city=${encodeURIComponent(selectedCity)}` : '/search');
              }}
              className="text-xs font-extrabold text-[#0086cd] dark:text-cyan-400 inline-flex items-center gap-0.5 cursor-pointer"
            >
              <span>{isAr ? 'عرض الكل' : 'Voir tout'}</span>
              <ArrowIcon className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Filter Pills: Tous | CNAM | Aujourd'hui */}
          <div className="px-3">
            <AutoScrollPillRow variant="light" autoScrollSpeed={0.36} ariaLabel={isAr ? 'فلاتر الأطباء' : 'Filtres rapides'}>
              {[
                { id: 'all', fr: 'Tous', ar: 'الكل' },
                { id: 'cnam', fr: 'Conventionné CNAM', ar: 'متعاقد مع الكنام' },
                { id: 'today', fr: 'Disponible aujourd’hui', ar: 'متاح اليوم' }
              ].map((tab) => {
                const active = doctorFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      setDoctorFilter(tab.id);
                    }}
                    className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-extrabold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#0086cd] text-white border-[#0086cd] shadow-xs'
                        : 'bg-white dark:bg-[#0c1a2e] text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-800'
                    }`}
                  >
                    {isAr ? tab.ar : tab.fr}
                  </button>
                );
              })}
            </AutoScrollPillRow>
          </div>

          {filteredDoctors.length === 0 ? (
            <div className="mx-4 bg-white dark:bg-[#0c1a2e] border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 text-center space-y-2">
              <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                {isAr
                  ? 'لا يوجد أطباء مطابقون لهذا الفلتر في هذه الولاية.'
                  : 'Aucun praticien trouvé pour ce filtre dans cette ville.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCity('');
                  setDoctorFilter('all');
                }}
                className="text-xs font-extrabold text-[#0086cd] dark:text-cyan-400 underline cursor-pointer"
              >
                {isAr ? 'إعادة ضبط الفلاتر' : 'Réinitialiser les filtres'}
              </button>
            </div>
          ) : (
            <div className="flex gap-3 overflow-x-auto no-scrollbar snap-x snap-mandatory px-4 pb-1">
              {filteredDoctors.map((doc) => {
                const name = resolveDoctorName(doc, isAr ? 'ar' : 'fr');
                const spec = resolveDoctorSpecialty(doc, isAr ? 'ar' : 'fr');
                const city = resolveDoctorCity(doc.city, isAr ? 'ar' : 'fr');
                const feeNum = String(doc.fee || 70).replace(/\s*TND/gi, '').trim();
                return (
                  <div
                    key={doc.id}
                    onClick={() => {
                      triggerHaptic('light');
                      navigate(`/soignant/${doc.id}`, { state: { doctor: doc } });
                    }}
                    className="snap-start shrink-0 w-[240px] bg-white dark:bg-[#0c1a2e] rounded-2xl border border-slate-200/80 dark:border-slate-800 p-3 shadow-xs active:scale-[0.98] transition-transform cursor-pointer space-y-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <img
                        src={resolveAvatar(doc.avatar)}
                        onError={(e) => { e.currentTarget.src = '/images/default-doctor-avatar.svg'; }}
                        alt={name}
                        loading="lazy"
                        decoding="async"
                        className="w-12 h-12 rounded-xl object-cover shrink-0 border border-slate-100 dark:border-slate-700"
                      />
                      <div className="min-w-0 flex-1 text-start">
                        <div className="text-xs font-black text-slate-900 dark:text-white truncate">{name}</div>
                        <div className="text-[11px] font-bold text-[#0086cd] dark:text-cyan-400 truncate">{spec}</div>
                        <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate mt-0.5">
                          <MapPin className="w-3 h-3 text-rose-500 shrink-0" />
                          <span className="truncate">{city}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-black text-slate-900 dark:text-white">
                          {feeNum} {isAr ? 'د.ت' : 'TND'}
                        </span>
                        {doc.cnam && (
                          <span className="text-[9.5px] font-black text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-1.5 py-0.5 rounded-md">
                            CNAM
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] font-extrabold text-white bg-[#0086cd] px-2.5 py-1 rounded-xl">
                        {isAr ? 'احجز الآن' : 'Réserver'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 5. SLIM 1-ROW QUICK SHORTCUTS (Map + QR Prescription) */}
        <section className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              const params = new URLSearchParams({ map: '1' });
              if (selectedCity) params.set('city', selectedCity);
              navigate(`/search?${params.toString()}`);
            }}
            className="bg-white dark:bg-[#0c1a2e] border border-slate-200/80 dark:border-slate-800 rounded-2xl px-3.5 py-3 flex items-center gap-2.5 shadow-2xs active:scale-[0.98] transition-transform cursor-pointer"
          >
            <span className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-[#00A896] flex items-center justify-center shrink-0">
              <Map className="w-4 h-4" />
            </span>
            <span className="text-xs font-black text-slate-800 dark:text-white truncate">
              {isAr ? 'الخريطة' : 'Carte'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              navigate('/verify/prescription');
            }}
            className="bg-white dark:bg-[#0c1a2e] border border-slate-200/80 dark:border-slate-800 rounded-2xl px-3.5 py-3 flex items-center gap-2.5 shadow-2xs active:scale-[0.98] transition-transform cursor-pointer"
          >
            <span className="w-8 h-8 rounded-xl bg-violet-50 dark:bg-violet-950/60 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
              <QrCode className="w-4 h-4" />
            </span>
            <span className="text-xs font-black text-slate-800 dark:text-white truncate">
              {isAr ? 'تحقق من وصفة' : 'Vérifier QR'}
            </span>
          </button>
        </section>

        {/* 6. SUBTLE 1-LINE DOCTOR PORTAL LINK (Guests only) */}
        {!isDoctor && !isAuthenticated && (
          <div className="pt-1 text-center">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                navigate('/doctor/auth');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-[#0086cd] dark:hover:text-cyan-400 transition-colors cursor-pointer"
            >
              <Stethoscope className="w-3.5 h-3.5 text-[#00A896]" />
              <span>{isAr ? 'هل أنت طبيب؟ الدخول إلى فضاء المهنيين' : 'Vous êtes médecin ? Accéder à l’espace Pro'}</span>
              <ArrowIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* SLIDE-UP CITY PICKER BOTTOM SHEET */}
      {citySheetOpen && typeof document !== 'undefined' && createPortal(
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          onClick={() => setCitySheetOpen(false)}
          className="fixed inset-0 z-[9990] bg-slate-950/60 flex items-end justify-center animate-fadeIn"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="gpu-sheet bg-white dark:bg-[#0c1a2e] rounded-t-3xl w-full max-w-lg max-h-[75dvh] flex flex-col overflow-hidden border-t border-slate-200 dark:border-slate-800 shadow-2xl"
          >
            <div className="pt-2.5 pb-3 px-4 border-b border-slate-100 dark:border-slate-800 space-y-2">
              <div className="flex justify-center">
                <span className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
              </div>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  {isAr ? 'اختر الولاية' : 'Choisir un gouvernorat'}
                </h3>
                <button
                  type="button"
                  onClick={() => setCitySheetOpen(false)}
                  className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="overflow-y-auto p-3 pb-8 space-y-1">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  setSelectedCity('');
                  setCitySheetOpen(false);
                }}
                className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-between cursor-pointer ${
                  selectedCity === ''
                    ? 'bg-cyan-50 dark:bg-cyan-950/60 text-[#0086cd] dark:text-cyan-300'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <span>{isAr ? '🇹🇳 كل الولايات (تونس)' : '🇹🇳 Toute la Tunisie'}</span>
                {selectedCity === '' && <Check className="w-4 h-4" />}
              </button>
              {(LOCATIONS || []).map((loc) => {
                const label = isAr && GOVERNORATES_AR[loc.city] ? GOVERNORATES_AR[loc.city] : loc.city;
                const active = selectedCity.toLowerCase() === loc.city.toLowerCase();
                return (
                  <button
                    key={loc.city}
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      setSelectedCity(loc.city);
                      setCitySheetOpen(false);
                    }}
                    className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between cursor-pointer ${
                      active
                        ? 'bg-cyan-50 dark:bg-cyan-950/60 text-[#0086cd] dark:text-cyan-300 font-extrabold'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <span>{label}</span>
                    {active && <Check className="w-4 h-4" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* SLIDE-UP ALL SPECIALTIES PICKER BOTTOM SHEET */}
      {specialtySheetOpen && typeof document !== 'undefined' && createPortal(
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          onClick={() => setSpecialtySheetOpen(false)}
          className="fixed inset-0 z-[9990] bg-slate-950/60 flex items-end justify-center animate-fadeIn"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="gpu-sheet bg-white dark:bg-[#0c1a2e] rounded-t-3xl w-full max-w-lg max-h-[82dvh] flex flex-col overflow-hidden border-t border-slate-200 dark:border-slate-800 shadow-2xl"
          >
            <div className="pt-2.5 pb-3 px-4 border-b border-slate-100 dark:border-slate-800 space-y-2.5">
              <div className="flex justify-center">
                <span className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
              </div>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  {isAr ? 'جميع الاختصاصات الطبية' : 'Toutes les spécialités'}
                </h3>
                <button
                  type="button"
                  onClick={() => setSpecialtySheetOpen(false)}
                  className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="relative">
                <input
                  type="search"
                  value={specialtySearch}
                  onChange={(e) => setSpecialtySearch(e.target.value)}
                  placeholder={isAr ? 'ابحث عن اختصاص...' : 'Filtrer une spécialité...'}
                  className="w-full h-10 rounded-xl bg-slate-100 dark:bg-[#071322] text-slate-900 dark:text-white placeholder-slate-400 text-xs font-semibold ps-9 pe-3 outline-none focus:ring-2 focus:ring-[#0086cd]/30"
                />
                <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
              </div>
            </div>
            <div className="overflow-y-auto p-3 pb-8 grid grid-cols-2 gap-2">
              {filteredAllSpecialties.map((sp) => (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => {
                    setSpecialtySheetOpen(false);
                    handleSpecialtyTap(sp.id);
                  }}
                  className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#071322] border border-slate-200/80 dark:border-slate-800 text-start text-xs font-bold text-slate-800 dark:text-slate-100 active:scale-95 transition-transform cursor-pointer truncate"
                >
                  {isAr && sp.ar ? sp.ar : sp.fr}
                </button>
              ))}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
