import React, { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Stethoscope,
  UserCheck,
  Sparkles,
  Volume2,
  FileText,
  Folder,
  MessageSquare,
  CheckCircle,
  CheckCircle2,
  Clock,
  Zap,
  LayoutGrid,
  List as ListIcon,
  Plus,
  Printer,
  Mic,
  QrCode,
  Mail,
  Send,
  Lock,
  Bell,
  BellRing,
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  RotateCcw,
  Search,
  Video,
  Star,
  ShieldCheck,
  Building2,
  Check,
  Phone,
  Activity,
  X,
  Sun,
  Moon
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import DoctorBrandLogo from '../components/doctor/DoctorBrandLogo';
import DoctorTabsNav from '../components/doctor/DoctorTabsNav';
import DayNightToggle from '../components/common/DayNightToggle';

const TAB_GUIDE = {
  agenda: {
    fr: 'Agenda & File d\'Attente — Grille 5×5 temps réel, appel vocal en salle d\'attente, Pointage Comptoir, pauses et clôture des séances.',
    ar: 'الجدول وقاعة الانتظار — شبكة 5×5 مباشرة، نداء المرضى صوتياً، تسجيل الحضور، فترات الراحة وإنهاء الجلسات.'
  },
  caisse: {
    fr: 'Caisse & Recettes — Transmission Médecin → Secrétaire en direct, soins infirmiers, grands chiffres lisibles (1,25 Milles TND) et Reçu Thermique 80mm.',
    ar: 'الصندوق والمداخيل — إرسال الأتعاب للسكرتيرة مباشرة، إضافة العناية التمريضية، قراءة واضحة للمبالغ ووصل حراري 80 مم.'
  },
  whatsapp: {
    fr: 'WhatsApp & SMS — Rappels automatiques J-1 et notifications instantanées aux patients (délégable à la secrétaire).',
    ar: 'واتساب ورسائل SMS — تذكير آلي للمواعيد وإشعارات فورية للمرضى (قابل للتفويض للسكرتيرة).'
  },
  retard: {
    fr: 'Retard Cabinet — Signalez +15, +30 ou +45 min en 1 clic : tous vos patients reçoivent l’heure mise à jour en direct.',
    ar: 'تأخير العيادة — أعلن عن +15 أو +30 دقيقة بنقرة واحدة ليصل التحديث فوراً لجميع المرضى.'
  },
  ehr: {
    fr: 'Dossier Médical (EHR) — Relié automatiquement au patient par son numéro mobile (8 chiffres). Réservé exclusivement au médecin.',
    ar: 'الملف الطبي (EHR) — يفتح تلقائياً برقم هاتف المريض. محجوب كلياً عن السكرتيرة لحماية السر الطبي.'
  },
  ordonnance: {
    fr: 'Ordonnances PCT — Dictée vocale PC/Mobile, cachet & signature numériques, QR code vérifiable et envoi direct compte patient ou Email.',
    ar: 'الوصفات الطبية — إملاء صوتي، ختم وإمضاء رقمي، رمز QR قابل للتحقق وإرسال لحساب المريض أو عبر البريد.'
  },
  cnam: {
    fr: 'Bulletin CNAM C1 — Gestion conforme des filières tunisiennes, code conventionnel et calcul informatif du remboursement patient.',
    ar: 'بطاقة الكنام C1 — إدارة متوافقة مع المنظومة التونسية وحساب مبلغ الاسترجاع التقديري.'
  },
  liaison: {
    fr: 'Lettre de Liaison — Courrier médical structuré vers vos confrères spécialistes avec cachet du cabinet et export PDF.',
    ar: 'رسالة الربط — مراسلة طبية احترافية للأطباء الأخصائيين جاهزة للطباعة والختم.'
  },
  cabinet: {
    fr: 'Mon Cabinet — Horaires matin/après-midi, jours de repos, congés et gestion jusqu’à 3 comptes Secrétaire avec permissions temps réel.',
    ar: 'عيادتي — أوقات العمل وأيام الراحة والعطل، وإنشاء حتى 3 حسابات سكرتارية بصلاحيات فورية.'
  },
  abonnement: {
    fr: 'Abonnement & Paiement — Suivi de votre formule Praticien, factures et services inclus pour le cabinet.',
    ar: 'الاشتراك والدفع — متابعة باقة الطبيب والفواتير والخدمات المدمجة للعيادة.'
  },
  reputation: {
    fr: 'E-Réputation & Avis — Suivez les retours patients vérifiés et votre note globale sur Maw3idi.',
    ar: 'السمعة الرقمية — متابعة تقييمات المرضى الحقيقيين ومعدل رضا المرضى.'
  },
  teleconsult: {
    fr: 'Salon Téléconsultation — Consultations vidéo sécurisées intégrées sans installer d’application tierce.',
    ar: 'الاستشارة عن بعد — فحص فيديو آمن مدمج مباشرة داخل المنصة.'
  }
};

export default function DoctorShowcasePage() {
  const { lang, toggleLanguage } = useLanguage();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const isAr = lang === 'ar';

  const [roleView, setRoleView] = useState('doctor'); // 'doctor' | 'secretary'
  const [activeTab, setActiveTab] = useState('agenda');

  // Interactive real-like Agenda & Caisse static state
  const [agendaViewMode, setAgendaViewMode] = useState('grid');
  const [filterState, setFilterState] = useState('Tous');
  const [activeWaitingTab, setActiveWaitingTab] = useState('waiting');
  const [activePatient, setActivePatient] = useState({
    name: 'Mehdi Trabelsi',
    time: '09:00',
    phone: '+216 98 412 300',
    act: 'Consultation Cardiologie & Maladies Vasculaires',
    cnam: 'Filière Privée'
  });
  const [waitingList, setWaitingList] = useState([
    { id: 'w1', name: 'Amira Gharbi', time: '09:30', phone: '+216 55 210 980', ticket: 'T-02' },
    { id: 'w2', name: 'Youssef Ben Ali', time: '10:00', phone: '+216 22 440 112', ticket: 'T-03' }
  ]);
  const [calledBanner, setCalledBanner] = useState('');
  const [demoDelay, setDemoDelay] = useState(0);

  // Interactive Caisse / Billing simulation state
  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const [selectedDocActs, setSelectedDocActs] = useState(['ECG']);
  const [selectedSecActs, setSelectedSecActs] = useState(['Pansement (Fasma)']);
  const [secPayMode, setSecPayMode] = useState('Espèces');
  const [secPaidDone, setSecPaidDone] = useState(false);
  const [receiptModalRow, setReceiptModalRow] = useState(null);
  const [secPerms, setSecPerms] = useState({ agenda: true, caisse: true, whatsapp: true, retard: true });

  const isSecretary = roleView === 'secretary';
  const secretaryAllowedTabs = useMemo(() => {
    if (!isSecretary) return null;
    return ['agenda', 'caisse', 'whatsapp', 'retard'].filter((t) => secPerms[t]);
  }, [isSecretary, secPerms]);

  const effectiveTab = useMemo(() => {
    if (isSecretary && secretaryAllowedTabs && !secretaryAllowedTabs.includes(activeTab)) {
      return secretaryAllowedTabs[0] || 'agenda';
    }
    return activeTab;
  }, [activeTab, isSecretary, secretaryAllowedTabs]);

  const docExtraCatalog = [
    { label: 'ECG', price: 30 },
    { label: 'Écho cardiaque', price: 90 },
    { label: 'Holter ECG / MAPA', price: 120 },
    { label: 'Certificat médical', price: 20 }
  ];
  const secNursingCatalog = [
    { label: 'Pansement (Fasma)', price: 10 },
    { label: 'Injection / Seringue', price: 10 },
    { label: 'Prise de tension', price: 5 },
    { label: 'Glycémie capillaire', price: 5 }
  ];

  const docExtrasSum = selectedDocActs.reduce((s, lbl) => s + (docExtraCatalog.find((a) => a.label === lbl)?.price || 0), 0);
  const secExtrasSum = selectedSecActs.reduce((s, lbl) => s + (secNursingCatalog.find((a) => a.label === lbl)?.price || 0), 0);
  const demoDocTotal = 70 + docExtrasSum;
  const demoGrandTotal = demoDocTotal + secExtrasSum;

  const handleCallNext = () => {
    if (waitingList.length > 0) {
      const next = waitingList[0];
      setActivePatient({
        name: next.name,
        time: next.time,
        phone: next.phone,
        act: 'Consultation Cardiologie & Maladies Vasculaires',
        cnam: 'Filière Privée'
      });
      setWaitingList((prev) => prev.slice(1));
      setCalledBanner(next.name);
      setTimeout(() => setCalledBanner(''), 3000);
    } else if (activePatient) {
      setCalledBanner(activePatient.name);
      setTimeout(() => setCalledBanner(''), 3000);
    }
  };

  const demoSlots = [
    { time: '08:00', period: 'morning', status: 'COMPLETED', patient: 'Sonia Ben Ammar', phone: '+216 98 112 004', act: 'Consultation + ECG' },
    { time: '08:30', period: 'morning', status: 'COMPLETED', patient: 'Karim Mansour', phone: '+216 24 880 310', act: 'Contrôle gratuit' },
    { time: '09:00', period: 'morning', status: 'OCCUPIED', patient: 'Mehdi Trabelsi', phone: '+216 98 412 300', act: 'Cardiologie' },
    { time: '09:30', period: 'morning', status: 'OCCUPIED', patient: 'Amira Gharbi', phone: '+216 55 210 980', act: 'Consultation' },
    { time: '10:00', period: 'morning', status: 'OCCUPIED', patient: 'Youssef Ben Ali', phone: '+216 22 440 112', act: 'Écho cardiaque' },
    { time: '10:30', period: 'morning', status: 'FREE' },
    { time: '11:00', period: 'morning', status: 'FREE' },
    { time: '11:30', period: 'morning', status: 'BLOCKED', patient: 'Indisponible (Urgence)' },
    { time: '12:00', period: 'morning', status: 'FREE' },
    { time: '12:30', period: 'morning', status: 'FREE' },
    { time: '13:00', period: 'afternoon', status: 'PAUSE', patient: 'Pause Déjeuner Cabinet', act: '13:00 - 14:00' },
    { time: '14:00', period: 'afternoon', status: 'OCCUPIED', patient: 'Nour Haddad', phone: '+216 50 773 910', act: 'Consultation' },
    { time: '14:30', period: 'afternoon', status: 'FREE' },
    { time: '15:00', period: 'afternoon', status: 'FREE' },
    { time: '15:30', period: 'afternoon', status: 'FREE' }
  ];

  const filteredDemoSlots = demoSlots.filter((s) => {
    if (filterState === 'Tous') return true;
    if (filterState === 'Confirmés') return s.status === 'OCCUPIED';
    if (filterState === 'Terminés') return s.status === 'COMPLETED';
    if (filterState === 'Bloqués') return s.status === 'BLOCKED' || s.status === 'PAUSE';
    if (filterState === 'Libres') return s.status === 'FREE';
    return true;
  });

  const demoCaisseRows = [
    {
      id: 'REC-2026-041',
      collector: 'Salma Gharbi',
      date: '17/12/2026',
      heure: '08:45',
      patient: 'Sonia Ben Ammar',
      acts: ['Consultation Cardiologie', 'ECG', 'Pansement (Fasma)'],
      baseFee: 70,
      extraActs: [
        { label: 'ECG', price: 30, addedBy: 'DOCTOR' },
        { label: 'Pansement (Fasma)', price: 10, addedBy: 'SECRETARY' }
      ],
      mode: 'Espèces',
      total: 110,
      partCnam: 49,
      statut: 'Réglé'
    },
    {
      id: 'REC-2026-042',
      collector: 'Dr. Selim Ben Ali',
      date: '17/12/2026',
      heure: '09:15',
      patient: 'Karim Mansour',
      acts: ['Contrôle gratuit'],
      baseFee: 0,
      extraActs: [],
      isFreeControl: true,
      mode: 'Espèces',
      total: 0,
      partCnam: 0,
      statut: 'Réglé'
    },
    {
      id: 'REC-2026-043',
      collector: secPaidDone ? 'Salma Gharbi' : 'Dr. Selim Ben Ali',
      date: '17/12/2026',
      heure: '09:40',
      patient: 'Mehdi Trabelsi',
      acts: ['Consultation', ...selectedDocActs, ...(secPaidDone ? selectedSecActs : [])],
      baseFee: 70,
      extraActs: [
        ...selectedDocActs.map((lbl) => ({ label: lbl, price: docExtraCatalog.find((a) => a.label === lbl)?.price || 0, addedBy: 'DOCTOR' })),
        ...(secPaidDone ? selectedSecActs.map((lbl) => ({ label: lbl, price: secNursingCatalog.find((a) => a.label === lbl)?.price || 0, addedBy: 'SECRETARY' })) : [])
      ],
      mode: secPaidDone ? secPayMode : 'En attente Secrétariat',
      total: secPaidDone ? demoGrandTotal : demoDocTotal,
      partCnam: 49,
      statut: secPaidDone ? 'Réglé' : 'Impayé'
    }
  ];

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="min-h-screen w-full bg-[#edf7f9] dark:bg-[#060e1d] text-slate-800 dark:text-slate-100 flex flex-col transition-colors duration-300"
    >
      {/* ══════════════════════════════════════════════════════════════
          TOP STATIC MODE BAR (Slim Control Strip: Back + Role Toggle + Activate CTA)
         ══════════════════════════════════════════════════════════════ */}
      <div className="bg-gradient-to-r from-[#03192b] via-[#062c43] to-[#005f73] text-white border-b border-teal-500/30 px-2.5 sm:px-6 py-2">
        <div className="max-w-[1780px] mx-auto flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2">
          {/* Row 1 on mobile / Left on desktop: Back + Preview Badge + Mobile Activate CTA */}
          <div className="flex items-center justify-between sm:justify-start gap-2 min-w-0 w-full sm:w-auto">
            <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => navigate('/doctor/auth')}
                className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1 rounded-xl bg-white/12 hover:bg-white/22 text-white text-[11px] sm:text-xs font-black border border-white/20 transition-all cursor-pointer shrink-0"
              >
                {isAr ? <ArrowRight className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5" />}
                <span>{isAr ? 'رجوع' : 'Retour'}</span>
              </button>
              <span className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-full bg-amber-400/20 text-amber-200 border border-amber-300/30 text-[10px] sm:text-[11px] font-black min-w-0 truncate">
                <Sparkles className="w-3 h-3 shrink-0" />
                <span className="sm:hidden truncate">{isAr ? 'معاينة' : 'Aperçu'}</span>
                <span className="hidden sm:inline">{isAr ? 'معاينة ثابتة للوحة التحكم • بيانات تجريبية' : 'Mode Aperçu Statique • Identique au vrai Tableau de Bord (données fictives)'}</span>
              </span>
            </div>

            <Link
              to="/doctor/auth"
              className="sm:hidden inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white text-[#032b43] hover:bg-teal-50 text-[11px] font-black shadow-sm whitespace-nowrap shrink-0"
            >
              <span>{isAr ? 'تفعيل عيادتي' : 'Activer'}</span>
              {isAr ? <ArrowLeft className="w-3 h-3" /> : <ArrowRight className="w-3 h-3" />}
            </Link>
          </div>

          {/* Role Toggle (Full-width 50/50 segmented switch on mobile / Right on desktop) */}
          <div className="flex items-center justify-end gap-2 w-full sm:w-auto">
            <div className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto p-0.5 rounded-xl bg-black/30 border border-white/15">
              <button
                type="button"
                onClick={() => setRoleView('doctor')}
                className={`justify-center px-2.5 sm:px-3 py-1.5 sm:py-1 rounded-lg text-[11px] sm:text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer ${
                  roleView === 'doctor' ? 'bg-[#00A896] text-white shadow-sm' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Stethoscope className="w-3.5 h-3.5 shrink-0" />
                <span>{isAr ? 'حساب الطبيب' : 'Vue Médecin'}</span>
              </button>
              <button
                type="button"
                onClick={() => setRoleView('secretary')}
                className={`justify-center px-2.5 sm:px-3 py-1.5 sm:py-1 rounded-lg text-[11px] sm:text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer ${
                  roleView === 'secretary' ? 'bg-indigo-500 text-white shadow-sm' : 'text-slate-300 hover:text-white'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5 shrink-0" />
                <span>{isAr ? 'حساب السكرتيرة' : 'Vue Secrétaire'}</span>
              </button>
            </div>

            <Link
              to="/doctor/auth"
              className="hidden sm:inline-flex px-3.5 py-1.5 rounded-xl bg-white text-[#032b43] hover:bg-teal-50 text-xs font-black shadow-sm items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <span>{isAr ? 'تفعيل عيادتي' : 'Activer mon Cabinet'}</span>
              {isAr ? <ArrowLeft className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
            </Link>
          </div>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════
          1:1 CLONE OF REAL DOCTOR HEADER
         ══════════════════════════════════════════════════════════════ */}
      <header className="w-full max-w-full bg-[#071a2b] dark:bg-[#03111e] text-white border-b border-teal-900/40 px-2.5 sm:px-3 lg:px-4 py-2 sm:py-2.5 sticky top-0 z-50 shadow-md select-none">
        <div className="w-full max-w-[1780px] mx-auto flex flex-wrap min-[1440px]:flex-nowrap items-center justify-start gap-x-2 gap-y-2 sm:gap-2.5">

          {/* 1A. BRAND LOGO (Row 1 Left) */}
          <div className="flex items-center gap-2 shrink-0 order-1">
            <DoctorBrandLogo lang={lang} size="sm" theme="dark" showProBadge={true} />
            <div className="h-5 sm:h-6 w-px bg-slate-700/80 hidden md:block" />
          </div>

          {/* Mobile Browser Line Break between Row 1 (Logo + Utility Icons) & Row 2 (Profile + CTA) */}
          <div className="w-full border-t border-white/10 md:hidden order-3" aria-hidden="true" />

          {/* 1B. DOCTOR PROFILE (Row 2 Left on phone browser, Row 1 on md+) */}
          <div className="flex items-center min-w-0 flex-1 min-[1440px]:flex-initial order-4 md:order-2">
            <div className="flex items-center gap-2 p-1 md:-my-1 rounded-2xl min-w-0 max-w-full overflow-hidden">
              <div className="relative shrink-0">
                <img
                  src="/images/doctor_selim.avif"
                  alt="Dr. Selim Ben Ali"
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl object-cover border-2 border-teal-400/90 shadow-md"
                />
                <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-emerald-500 border-2 border-[#071a2b] rounded-full flex items-center justify-center">
                  <span className="w-1 h-1 bg-white rounded-full" />
                </span>
              </div>
              <div className="flex flex-col min-w-0 flex-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-xs sm:text-sm font-black text-white whitespace-nowrap truncate max-w-full md:max-w-[150px] 2xl:max-w-[180px]">
                    Dr. Selim Ben Ali
                  </span>
                  {isSecretary && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-indigo-500/25 border border-indigo-400/50 text-indigo-200 text-[9px] sm:text-[10px] font-black whitespace-nowrap shrink-0">
                      <span>👩‍💼</span>
                      <span>{isAr ? 'السكرتارية' : 'Secrétariat'}</span>
                    </span>
                  )}
                </div>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded-full bg-teal-950/70 border border-teal-700/60 text-teal-300 text-[9px] sm:text-[10px] font-bold max-w-full md:max-w-[180px] 2xl:max-w-[210px] w-fit">
                  <span className="w-1 h-1 rounded-full bg-teal-400 shrink-0" />
                  <span className="truncate">
                    {isSecretary
                      ? 'Salma Gharbi · Cardiologie & Maladies Vasculaires'
                      : 'Cardiologie & Maladies Vasculaires'}
                  </span>
                </span>
              </div>
            </div>
          </div>

          {/* 2. UTILITY CONTROLS: Notifs, Theme, Lang (Row 1 Right on phone/tablet, Order 4 on 1440px+) */}
          <div className="flex items-center gap-1.5 shrink-0 ms-auto min-[1440px]:ms-0 order-2 md:order-3 min-[1440px]:order-4">
            <div className="relative w-8 h-8 sm:w-auto sm:h-auto p-1.5 sm:p-2 rounded-xl bg-white/10 sm:bg-slate-800/60 border border-white/15 sm:border-transparent flex items-center justify-center text-slate-300">
              <Bell className="w-4 h-4" />
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center">2</span>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              className="sm:hidden w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center transition-all cursor-pointer active:scale-95 shrink-0"
              title={isDark ? 'Passer en Mode Jour' : 'Passer en Mode Nuit'}
              aria-label={isDark ? 'Passer en Mode Jour' : 'Passer en Mode Nuit'}
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4 text-sky-200" />}
            </button>
            <div className="hidden sm:flex items-center justify-center w-[70px] h-[30px] shrink-0">
              <div className="scale-[0.85] origin-center">
                <DayNightToggle isDark={isDark} onToggle={toggleTheme} />
              </div>
            </div>

            <button
              type="button"
              onClick={toggleLanguage}
              className="h-8 sm:h-auto px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-[11px] font-black cursor-pointer shrink-0"
            >
              {isAr ? 'FR' : 'AR'}
            </button>
          </div>

          {/* 2B. AUTH CTA (Row 2 Right on phone browser, inline Right on md+ & 1440px+) */}
          <Link
            to="/doctor/auth"
            className="bg-[#00A896] hover:bg-[#008F80] text-white font-black text-[11px] sm:text-xs px-2.5 sm:px-3 py-1.5 rounded-xl transition-all shadow-xs whitespace-nowrap shrink-0 order-5 md:order-4 min-[1440px]:order-5"
          >
            {isAr ? 'دخول / تسجيل' : 'Connexion / Inscription'}
          </Link>

          {/* 3. CENTER: LIVE CABINET STATUS BAR & CALL NEXT */}
          <div className="w-full min-[1440px]:w-auto flex items-center justify-between sm:justify-center gap-2 sm:gap-2.5 bg-[#0c2238] dark:bg-[#071727] px-2.5 sm:px-3 py-1.5 rounded-2xl border border-teal-900/50 shadow-inner order-6 min-[1440px]:order-3 min-[1440px]:mx-auto shrink-0">
            <div className="flex items-center flex-wrap gap-x-1.5 sm:gap-x-2 gap-y-0.5 text-[11px] sm:text-xs font-bold text-slate-300 min-w-0 flex-1 min-[1440px]:flex-initial">
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                <span className="sm:hidden truncate max-w-[140px]">
                  {activePatient ? `En consult. : ${activePatient.name}` : 'Salle Libre'}
                </span>
                <span className="hidden sm:inline">
                  {activePatient ? `En consultation : ${activePatient.name}` : 'Cabinet: Salle Libre'}
                </span>
              </span>
              <span className="text-slate-500">·</span>
              <span className="shrink-0">
                <span className="sm:hidden">Attente :</span>
                <span className="hidden sm:inline">En Attente :</span>{' '}
                <strong className="text-rose-400 font-mono font-black">{waitingList.length}</strong>
              </span>
              <span className="text-slate-500 hidden sm:inline">·</span>
              <button
                type="button"
                onClick={() => setActiveTab('retard')}
                className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-black cursor-pointer ${
                  demoDelay > 0
                    ? 'bg-amber-500/25 text-amber-300 border border-amber-500/50'
                    : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                }`}
              >
                {demoDelay > 0 ? `⏱️ +${demoDelay} min` : "🟢 À l'heure"}
              </button>
            </div>
            <button
              type="button"
              onClick={handleCallNext}
              className="bg-[#00A896] hover:bg-[#008F80] active:scale-95 text-white font-black text-xs px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl flex items-center gap-1 transition-all cursor-pointer shadow-sm ms-1 shrink-0 whitespace-nowrap"
            >
              <Volume2 className="w-3.5 h-3.5 shrink-0" />
              <span>📢 {isAr ? 'التالي' : 'Suivant'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* ══════════════════════════════════════════════════════════════
          MAIN FULL-WIDTH REAL DASHBOARD BODY (max-w-[1780px])
         ══════════════════════════════════════════════════════════════ */}
      <main className="flex-1 w-full max-w-[1780px] mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-5 space-y-5">

        {/* Call Alert Feedback */}
        {calledBanner && (
          <div className="bg-emerald-600 text-white px-4 py-3 rounded-2xl shadow-lg flex items-center justify-between text-xs sm:text-sm font-black animate-in slide-in-from-top-2">
            <span>📢 Appel vocal envoyé sur l’écran salle d’attente : {calledBanner}</span>
            <button type="button" onClick={() => setCalledBanner('')} className="cursor-pointer">✕</button>
          </div>
        )}

        {/* REAL HORIZONTAL TABS NAV (Exact DoctorTabsNav Component) */}
        <DoctorTabsNav
          activeTab={effectiveTab}
          onSelectTab={setActiveTab}
          allowedTabs={secretaryAllowedTabs}
        />

        {/* Slim Contextual Help Strip (Full-width, never shrinks the dashboard) */}
        <div className={`px-4 py-2.5 rounded-2xl border flex flex-wrap items-center justify-between gap-2 text-xs font-bold ${
          isSecretary
            ? 'bg-indigo-50/90 dark:bg-indigo-950/35 border-indigo-200 dark:border-indigo-800 text-indigo-900 dark:text-indigo-200'
            : 'bg-teal-50/80 dark:bg-teal-950/30 border-teal-200/80 dark:border-teal-900 text-teal-900 dark:text-teal-200'
        }`}>
          <div className="flex items-center gap-2">
            <span className="text-base">💡</span>
            <span>{isAr ? TAB_GUIDE[effectiveTab]?.ar : TAB_GUIDE[effectiveTab]?.fr}</span>
          </div>
          {isSecretary && (
            <span className="px-2.5 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 text-[10px] font-black">
              🔒 Ordonnances, Dossier Médical, Téléconsult & bouton Terminer masqués pour la Secrétaire
            </span>
          )}
        </div>

        {/* ══════════════════════════════════════════════════════════════
            TAB 1: REAL AGENDA & FILE D'ATTENTE (Exact 1:1 Layout)
           ══════════════════════════════════════════════════════════════ */}
        {effectiveTab === 'agenda' && (
          <div className="space-y-6 animate-in fade-in duration-200">
            {/* TOP 4 KPI CARDS */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
              <div className="bg-white dark:bg-[#0c162d] rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 border border-sky-100 dark:border-slate-800 shadow-xs flex flex-col justify-between">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] sm:text-[11px] font-black uppercase text-slate-400 tracking-wider">RDV DU JOUR</span>
                  <span className="bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200/80 text-[10px] font-black px-2 py-0.5 rounded-full">Planning</span>
                </div>
                <div className="my-2 text-2xl sm:text-3xl font-black text-[#0086cd]">
                  4 <span className="text-sm sm:text-lg font-bold">Confirmés</span>
                </div>
                <p className="text-[11px] text-slate-500 font-medium">6 RDV confirmés au total</p>
              </div>

              <div className="bg-white dark:bg-[#0c162d] rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 border border-amber-100 dark:border-slate-800 shadow-xs flex flex-col justify-between">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] sm:text-[11px] font-black uppercase text-slate-400 tracking-wider">SALLE D&apos;ATTENTE</span>
                  <span className="bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200/80 text-[10px] font-black px-2 py-0.5 rounded-full">File Active</span>
                </div>
                <div className="my-2 text-2xl sm:text-3xl font-black text-amber-500">
                  {waitingList.length} <span className="text-sm sm:text-lg font-bold">En Attente</span>
                </div>
                <p className="text-[11px] text-slate-500">Présents au cabinet</p>
              </div>

              <div className="bg-white dark:bg-[#0c162d] rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 border border-emerald-100 dark:border-slate-800 shadow-xs flex flex-col justify-between">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] sm:text-[11px] font-black uppercase text-slate-400 tracking-wider">CONSULTATION</span>
                  <span className="bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 text-[10px] font-black px-2 py-0.5 rounded-full">En direct</span>
                </div>
                <div className="my-2 text-base sm:text-xl font-black text-slate-900 dark:text-white truncate">
                  {activePatient ? activePatient.name : 'Aucun patient'}
                </div>
                <p className="text-[11px] text-slate-500 truncate">
                  {activePatient ? `${activePatient.act} · ${activePatient.time}` : 'Cabinet libre'}
                </p>
              </div>

              <div
                onClick={() => setActiveTab('retard')}
                className="bg-white dark:bg-[#0c162d] rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 border border-teal-100 dark:border-slate-800 shadow-xs flex flex-col justify-between cursor-pointer hover:border-teal-400 transition-colors"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] sm:text-[11px] font-black uppercase text-slate-400 tracking-wider">DÉCALAGE</span>
                  <span className="bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 text-[10px] font-black px-2 py-0.5 rounded-full">
                    {demoDelay > 0 ? `+${demoDelay} min` : "● À l'heure"}
                  </span>
                </div>
                <div className="my-2 text-2xl sm:text-3xl font-black text-[#00A896]">
                  {demoDelay} <span className="text-sm sm:text-lg font-bold">min</span>
                </div>
                <p className="text-[11px] text-slate-500">Flux synchronisé</p>
              </div>
            </div>

            {/* PROMINENT UPCOMING APPOINTMENT BANNER */}
            <div className="bg-gradient-to-r from-[#0086cd] via-[#00A896] to-[#047857] text-white p-4 sm:p-5 rounded-3xl shadow-lg border border-teal-300/40 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center text-2xl shrink-0">📅</div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-black uppercase tracking-wider bg-white/25 px-2.5 py-0.5 rounded-full">
                      Prochain rendez-vous confirmé
                    </span>
                    <span className="text-[10px] font-black bg-amber-300 text-slate-900 px-2 py-0.5 rounded-full">Ticket T-02</span>
                    <span className="text-[10px] font-extrabold bg-white/20 text-white px-2 py-0.5 rounded-full">6 RDV confirmés au total</span>
                  </div>
                  <h3 className="text-base sm:text-lg font-black mt-1 truncate">
                    Amira Gharbi — <span className="text-yellow-200">Aujourd&apos;hui</span> à <span className="underline">09:30</span>
                  </h3>
                  <p className="text-xs text-white/90 truncate">Consultation Cardiologie · +216 55 210 980</p>
                </div>
              </div>
              <a
                href="#demo-slots-board"
                className="px-4 py-2.5 rounded-2xl bg-white hover:bg-slate-100 text-slate-900 font-black text-xs shadow-md flex items-center gap-2 shrink-0"
              >
                <span>🔍 Consulter ce créneau dans l&apos;agenda ➔</span>
              </a>
            </div>

            {/* FILE D'ATTENTE ACTIVE & CABINET (5 / 7 Split matching real dashboard) */}
            <div className="bg-white dark:bg-[#0c162d] rounded-3xl p-5 sm:p-6 border border-slate-100 dark:border-slate-800 shadow-xs space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Left 5: Active Consultation */}
                <div className="lg:col-span-5 p-5 rounded-2xl bg-[#f4fafb] dark:bg-slate-900/60 border border-teal-100 dark:border-slate-800 flex flex-col justify-between space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-500">En Consultation Actuelle</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[10px] font-black">
                      ● En direct
                    </span>
                  </div>

                  <div className="p-4 rounded-2xl bg-white dark:bg-[#0c1a2e] border border-slate-200/80 dark:border-slate-700 space-y-2.5">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#00A896] to-[#0086cd] text-white font-black flex items-center justify-center shrink-0">
                        MT
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-black text-sm text-slate-900 dark:text-white truncate">{activePatient?.name}</h4>
                        <p className="text-xs text-slate-500 truncate">{activePatient?.act}</p>
                        <p className="text-[11px] font-bold text-[#00A896]">{activePatient?.phone} · Arrivé à {activePatient?.time}</p>
                      </div>
                    </div>
                  </div>

                  {/* 4 Action Buttons (Exact RBAC: Ordonnance, EHR, Terminer Séance hidden for secretary) */}
                  {(() => {
                    const showWa = !isSecretary || secPerms.whatsapp;
                    if (isSecretary && !showWa) return null;
                    return (
                      <div className={`grid ${isSecretary ? 'grid-cols-1' : 'grid-cols-2'} gap-2.5 pt-2`}>
                        {!isSecretary && (
                          <button
                            type="button"
                            onClick={() => setActiveTab('ordonnance')}
                            className="p-2.5 rounded-xl bg-[#00A896] hover:bg-[#008F80] text-white font-extrabold text-[11px] flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>Prescrire Ordonnance</span>
                          </button>
                        )}
                        {!isSecretary && (
                          <button
                            type="button"
                            onClick={() => setActiveTab('ehr')}
                            className="p-2.5 rounded-xl bg-[#0c2238] hover:bg-[#122e4c] text-white font-extrabold text-[11px] flex items-center justify-center gap-1.5 shadow-xs cursor-pointer border border-teal-900"
                          >
                            <Folder className="w-3.5 h-3.5 text-amber-400" />
                            <span>Dossier Médical</span>
                          </button>
                        )}
                        {showWa && (
                          <button
                            type="button"
                            onClick={() => setActiveTab('whatsapp')}
                            className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 font-extrabold text-[11px] flex items-center justify-center gap-1.5 shadow-xs cursor-pointer border border-slate-200 dark:border-slate-700"
                          >
                            <MessageSquare className="w-3.5 h-3.5 text-teal-600" />
                            <span>Notifier Message</span>
                          </button>
                        )}
                        {!isSecretary && (
                          <button
                            type="button"
                            onClick={() => setShowCompleteModal(true)}
                            className="p-2.5 rounded-xl font-black text-[11px] flex items-center justify-center gap-1.5 shadow-xs bg-[#059669] hover:bg-[#047857] text-white cursor-pointer"
                          >
                            <CheckCircle className="w-3.5 h-3.5" />
                            <span>Terminer Séance</span>
                          </button>
                        )}
                      </div>
                    );
                  })()}
                </div>

                {/* Right 7: Waiting List & Confirmed */}
                <div className="lg:col-span-7 p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-200/60 dark:border-slate-800 pb-2.5 flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveWaitingTab('waiting')}
                        className={`text-[11px] font-black uppercase tracking-wider px-3 py-1 rounded-xl cursor-pointer ${
                          activeWaitingTab === 'waiting' ? 'bg-[#00A896] text-white' : 'text-slate-500'
                        }`}
                      >
                        File d&apos;attente du jour ({waitingList.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveWaitingTab('all')}
                        className={`text-[11px] font-black uppercase tracking-wider px-3 py-1 rounded-xl cursor-pointer ${
                          activeWaitingTab === 'all' ? 'bg-[#0086cd] text-white' : 'text-slate-500'
                        }`}
                      >
                        Tous les RDV confirmés (4)
                      </button>
                    </div>
                    <span className="text-[10px] text-slate-400 font-medium">Ordre d&apos;arrivée</span>
                  </div>

                  <div className="space-y-2.5">
                    {waitingList.length === 0 ? (
                      <div className="py-8 text-center text-xs font-bold text-slate-400">
                        ☕ File d&apos;attente appelée — tous les patients présents ont été appelés !
                      </div>
                    ) : (
                      waitingList.map((w) => (
                        <div key={w.id} className="p-3 rounded-2xl bg-white dark:bg-[#0c1a2e] border border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="px-2.5 py-1 rounded-xl bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 font-black text-xs">{w.ticket}</span>
                            <div className="min-w-0">
                              <div className="text-xs font-black text-slate-900 dark:text-white truncate">{w.name}</div>
                              <div className="text-[11px] text-slate-500">{w.time} · {w.phone}</div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={handleCallNext}
                            className="px-3 py-1.5 rounded-xl bg-[#00A896] hover:bg-[#008F80] text-white text-xs font-black flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>Appeler</span>
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* DATE NAV BAR + POINTAGE COMPTOIR + GRILLE 5x5 */}
            <div id="demo-slots-board" className="bg-white dark:bg-[#0c162d] rounded-3xl p-5 sm:p-6 border border-slate-100 dark:border-slate-800 shadow-xs space-y-5">
              {/* Top Controls Row */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div className="flex items-center gap-2 flex-wrap">
                  <button type="button" className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center"><ChevronLeft className="w-4 h-4" /></button>
                  <span className="px-4 py-1.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-black text-xs border border-indigo-200 dark:border-indigo-800">
                    Jeu. 17 déc.
                  </span>
                  <button type="button" className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center"><ChevronRight className="w-4 h-4" /></button>
                  <span className="px-3 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-bold flex items-center gap-1.5">
                    <RotateCcw className="w-3.5 h-3.5 text-[#00A896]" />
                    Aujourd&apos;hui
                  </span>
                  <span className="text-sm sm:text-base font-black text-slate-900 dark:text-white ms-1">Jeudi 17 décembre 2026</span>
                  <span className="px-3 py-1.5 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold flex items-center gap-1.5">
                    17/12/2026 <span className="text-[#00A896]">(4 rdv)</span> <CalendarIcon className="w-3.5 h-3.5 text-slate-400" />
                  </span>
                </div>

                {/* Right Action Buttons (Exact: Pointage Comptoir, Bloquer, Grille 5x5 / Liste — no Nouveau RDV) */}
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="bg-[#00A896] text-white font-black text-xs px-4 py-2.5 rounded-2xl flex items-center gap-2 shadow-xs">
                    <span className="w-2.5 h-2.5 bg-rose-400 rounded-xs" />
                    <span>Pointage Comptoir</span>
                  </span>
                  <span className="bg-[#fef2f2] dark:bg-rose-950/40 text-[#ef4444] border border-[#fecaca] dark:border-rose-900 font-black text-xs px-4 py-2.5 rounded-2xl flex items-center gap-1.5 shadow-xs">
                    <Zap className="w-3.5 h-3.5" />
                    <span>Bloquer</span>
                  </span>
                  <div className="inline-flex items-center bg-slate-100 dark:bg-slate-900 p-1 rounded-2xl border border-slate-200/80 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setAgendaViewMode('grid')}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer ${
                        agendaViewMode === 'grid' ? 'bg-white dark:bg-slate-800 text-[#00A896] shadow-xs' : 'text-slate-400'
                      }`}
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                      <span>Grille 5×5</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAgendaViewMode('list')}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer ${
                        agendaViewMode === 'list' ? 'bg-white dark:bg-slate-800 text-[#00A896] shadow-xs' : 'text-slate-400'
                      }`}
                    >
                      <ListIcon className="w-3.5 h-3.5" />
                      <span>Liste</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Filter Pills */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    readOnly
                    placeholder="Rechercher par patient, téléphone..."
                    className="w-full pl-9 pr-3 py-2 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold outline-none"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {['Tous', 'Confirmés', 'Terminés', 'Libres', 'Bloqués'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setFilterState(st)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-black cursor-pointer transition-all ${
                        filterState === st
                          ? 'bg-[#00A896] text-white shadow-xs'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {/* REAL 5-COLUMN CALENDAR GRID (5x5) */}
              <div className={agendaViewMode === 'grid' ? 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3' : 'space-y-2.5'}>
                {filteredDemoSlots.map((slot) => {
                  const isFree = slot.status === 'FREE';
                  const isOccupied = slot.status === 'OCCUPIED';
                  const isCompleted = slot.status === 'COMPLETED';
                  const isBlocked = slot.status === 'BLOCKED' || slot.status === 'PAUSE';

                  if (agendaViewMode === 'list') {
                    return (
                      <div key={slot.time} className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <span className="px-2.5 py-1 rounded-xl bg-white dark:bg-slate-800 font-black text-xs border border-slate-200 dark:border-slate-700">{slot.time}</span>
                          <div>
                            <div className="text-xs font-black">{slot.patient || 'Créneau Libre Disponible'}</div>
                            {slot.act && <div className="text-[11px] text-slate-500">{slot.act}</div>}
                          </div>
                        </div>
                        {isOccupied && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setCalledBanner(slot.patient)}
                              className="px-3 py-1.5 rounded-xl bg-[#00A896] text-white text-xs font-black cursor-pointer"
                            >
                              Appeler
                            </button>
                            {!isSecretary && (
                              <button
                                type="button"
                                onClick={() => setShowCompleteModal(true)}
                                className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-black cursor-pointer"
                              >
                                Terminer
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  }

                  return (
                    <div
                      key={slot.time}
                      className={`rounded-2xl border border-t-4 flex flex-col justify-between min-h-[146px] overflow-hidden ${
                        isFree
                          ? 'bg-white dark:bg-slate-900/70 border-slate-200/80 dark:border-slate-800 border-t-[#00A896]'
                          : isOccupied
                          ? 'bg-gradient-to-b from-sky-50/90 to-white dark:from-sky-950/30 dark:to-slate-900 border-sky-200 dark:border-sky-800/70 border-t-[#0086CD]'
                          : isCompleted
                          ? 'bg-gradient-to-b from-emerald-50/80 to-white dark:from-emerald-950/25 dark:to-slate-900 border-emerald-200/90 dark:border-emerald-800/60 border-t-emerald-500'
                          : 'bg-rose-50/60 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/60 border-t-rose-500'
                      }`}
                    >
                      <div className="px-3 pt-2.5 pb-1 flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5">
                          <span className={`text-xs font-black px-2 py-0.5 rounded-lg font-mono ${
                            isFree ? 'bg-teal-50 text-[#00897B]' : isOccupied ? 'bg-[#0086CD] text-white' : isCompleted ? 'bg-emerald-600 text-white' : 'bg-rose-100 text-rose-700'
                          }`}>
                            {slot.time}
                          </span>
                          <span className="text-[11px]">{slot.period === 'morning' ? '☀️' : '🌤️'}</span>
                        </div>
                        <span className={`text-[9px] font-black px-2 py-0.5 rounded-full ${
                          isFree ? 'bg-teal-50 text-teal-700' : isOccupied ? 'bg-sky-100 text-[#0086CD]' : isCompleted ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                        }`}>
                          {isFree ? 'Libre' : isOccupied ? 'RDV' : isCompleted ? 'Terminé' : 'Fermé'}
                        </span>
                      </div>

                      <div className="px-3 py-1.5 flex-1 flex flex-col justify-center">
                        {isFree && (
                          <div className="text-center">
                            <p className="text-[11px] font-bold text-slate-500">Créneau Libre Disponible</p>
                            <p className="text-[10px] text-slate-400">Réserver en 1 clic</p>
                          </div>
                        )}
                        {(isOccupied || isCompleted) && (
                          <div>
                            <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">{slot.patient}</div>
                            <div className="text-[10px] font-mono text-slate-400">{slot.phone}</div>
                            <div className="text-[10px] font-bold text-sky-700 dark:text-sky-300 mt-1 truncate">{slot.act}</div>
                          </div>
                        )}
                        {isBlocked && (
                          <div className="text-center space-y-1">
                            <span className="text-base block">{slot.status === 'PAUSE' ? '☕' : '🔒'}</span>
                            <p className="text-[11px] font-extrabold text-rose-700 dark:text-rose-300">{slot.patient}</p>
                          </div>
                        )}
                      </div>

                      <div className="px-2.5 pb-2.5 pt-1">
                        {isFree && (
                          <div className="w-full py-1.5 rounded-xl text-[11px] font-black bg-teal-50 text-[#00897B] border border-teal-200/70 text-center">
                            + Réserver
                          </div>
                        )}
                        {isOccupied && (
                          <div className={`grid ${isSecretary ? 'grid-cols-1' : 'grid-cols-2'} gap-1.5`}>
                            <button
                              type="button"
                              onClick={() => setCalledBanner(slot.patient)}
                              className="py-1.5 px-2 rounded-xl text-[10px] font-black bg-[#00A896] hover:bg-[#008F80] text-white flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <Volume2 className="w-3 h-3" />
                              <span>Appeler</span>
                            </button>
                            {!isSecretary && (
                              <button
                                type="button"
                                onClick={() => setShowCompleteModal(true)}
                                className="py-1.5 px-2 rounded-xl text-[10px] font-black bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center gap-1 cursor-pointer"
                              >
                                <CheckCircle className="w-3 h-3" />
                                <span>Terminer</span>
                              </button>
                            )}
                          </div>
                        )}
                        {isCompleted && (
                          <button
                            type="button"
                            onClick={() => setActiveTab('caisse')}
                            className="w-full py-1.5 rounded-xl text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-pointer"
                          >
                            Voir en Caisse
                          </button>
                        )}
                        {isBlocked && (
                          <div className="w-full py-1.5 rounded-xl text-[10px] font-bold text-rose-600 bg-rose-50 border border-rose-200/60 text-center">
                            {slot.act || 'Créneau bloqué'}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            TAB 2: REAL CAISSE & RECETTES (Exact 3 KPIs + Table + Thermal Receipt)
           ══════════════════════════════════════════════════════════════ */}
        {effectiveTab === 'caisse' && (
          <div className="space-y-6 animate-in fade-in duration-200">
            {/* TOP 3 KPI CARDS */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-white dark:bg-[#0c162d] rounded-3xl p-6 border border-slate-100 dark:border-slate-800 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black uppercase text-slate-400 tracking-wider">RECETTES TOTALES DU JOUR</span>
                  <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-black px-2 py-0.5 rounded-full">Journée</span>
                </div>
                <div className="my-3 text-3xl sm:text-4xl font-black text-[#00A896] tabular-nums">1,25 <span className="text-xl font-extrabold">Milles</span> <span className="text-lg font-bold">TND</span></div>
                <p className="text-xs text-slate-500">12 Encaissements enregistrés aujourd&apos;hui</p>
              </div>

              <div className="bg-white dark:bg-[#0c162d] rounded-3xl p-6 border border-slate-100 dark:border-slate-800 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black uppercase text-slate-400 tracking-wider">RÈGLEMENTS DIRECTS</span>
                  <span className="bg-teal-50 text-teal-700 border border-teal-200 text-[10px] font-black px-2 py-0.5 rounded-full">Comptoir</span>
                </div>
                <div className="my-3 text-3xl sm:text-4xl font-black text-[#071a2b] dark:text-white tabular-nums">1,25 <span className="text-xl font-extrabold">Milles</span> <span className="text-lg font-bold">TND</span></div>
                <p className="text-xs text-slate-500">Encaissements perçus en caisse (100%)</p>
              </div>

              <div className="bg-white dark:bg-[#0c162d] rounded-3xl p-6 border border-slate-100 dark:border-slate-800 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black uppercase text-slate-400 tracking-wider">REMB. CNAM PATIENTS</span>
                  <span className="bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-black px-2 py-0.5 rounded-full">Info Bulletin</span>
                </div>
                <div className="my-3 text-3xl sm:text-4xl font-black text-[#00A896] tabular-nums">350 <span className="text-lg font-bold">TND</span></div>
                <p className="text-xs text-slate-500">Remboursé au patient par la CNAM</p>
              </div>
            </div>

            {/* CAISSE TABLE CARD */}
            <div className="bg-white dark:bg-[#0c162d] rounded-3xl border border-slate-100 dark:border-slate-800 shadow-xs overflow-hidden">
              <div className="p-5 sm:p-6 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">💳 Gestion de Caisse &amp; Recettes du Cabinet</h3>
                  <p className="text-xs text-slate-500">Suivi en temps réel par secrétaire, actes médicaux, soins et reçus 80mm.</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setReceiptModalRow(demoCaisseRows[0])}
                    className="px-4 py-2 rounded-2xl bg-[#00A896] text-white text-xs font-black cursor-pointer flex items-center gap-1.5"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Exemple Reçu 80mm</span>
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left rtl:text-right border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-900/70 border-b border-slate-100 dark:border-slate-800 text-[10px] font-black uppercase text-slate-400">
                      <th className="py-3 px-4">Secrétaire</th>
                      <th className="py-3 px-4">Date &amp; Heure</th>
                      <th className="py-3 px-4">Patient</th>
                      <th className="py-3 px-4">Acte Médical</th>
                      <th className="py-3 px-4">Mode</th>
                      <th className="py-3 px-4">Total</th>
                      <th className="py-3 px-4">Statut</th>
                      <th className="py-3 px-4 text-end">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
                    {demoCaisseRows.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                        <td className="py-3 px-4">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 font-bold text-[11px]">
                            👩‍💼 {row.collector}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold">{row.date}</div>
                          <div className="text-[11px] text-slate-400">{row.heure}</div>
                        </td>
                        <td className="py-3 px-4 font-black text-slate-900 dark:text-white">{row.patient}</td>
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap gap-1">
                            {row.acts.map((a, idx) => (
                              <span key={idx} className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-bold text-[11px]">
                                {a}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-bold">{row.mode}</td>
                        <td className="py-3 px-4 font-black tabular-nums">{row.total} TND</td>
                        <td className="py-3 px-4">
                          <span className={`px-2.5 py-1 rounded-full text-[11px] font-black ${
                            row.statut === 'Réglé' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                          }`}>
                            {row.statut === 'Réglé' ? '✓ Réglé' : '! Impayé'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-end">
                          <button
                            type="button"
                            onClick={() => setReceiptModalRow(row)}
                            className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-teal-50 text-slate-700 dark:text-slate-200 hover:text-[#00A896] font-black text-[11px] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Reçu</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            TAB 3: EHR (Dossier Médical)
           ══════════════════════════════════════════════════════════════ */}
        {effectiveTab === 'ehr' && (
          <div className="bg-white dark:bg-[#0c162d] rounded-3xl p-6 border border-slate-100 dark:border-slate-800 shadow-xs space-y-5 animate-in fade-in duration-200">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-3.5">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#00A896] to-[#0086cd] text-white font-black text-lg flex items-center justify-center">
                  MT
                </div>
                <div>
                  <h3 className="text-lg font-black">Mehdi Trabelsi · 42 ans</h3>
                  <div className="text-xs font-bold text-[#00A896] flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5" />
                    <span>+216 98 412 300 — Dossier ouvert automatiquement par N° mobile</span>
                  </div>
                </div>
              </div>
              <span className="px-3 py-1.5 rounded-full bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 text-xs font-black border border-rose-200 dark:border-rose-800">
                ⚠️ Allergie : Pénicilline
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                <span className="text-[10px] font-black uppercase text-slate-400">Groupe Sanguin</span>
                <div className="text-2xl font-black text-rose-600 mt-1">O+</div>
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                <span className="text-[10px] font-black uppercase text-slate-400">Tension Artérielle</span>
                <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">12/8</div>
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                <span className="text-[10px] font-black uppercase text-slate-400">N° CNAM</span>
                <div className="text-lg font-black text-[#0086cd] mt-1 font-mono">12849201</div>
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                <span className="text-[10px] font-black uppercase text-slate-400">Consultations</span>
                <div className="text-2xl font-black text-[#00A896] mt-1">4 visites</div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                <h4 className="text-xs font-black uppercase text-slate-500">Antécédents Médicaux</h4>
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">HTA modérée suivie depuis 2023. Bilan lipidique annuel normal.</p>
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                <h4 className="text-xs font-black uppercase text-slate-500">Dernière Note Clinique</h4>
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Auscultation cardiaque régulière, ECG sinusal. Renouvellement traitement 3 mois.</p>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            TAB 4: ORDONNANCES PCT
           ══════════════════════════════════════════════════════════════ */}
        {effectiveTab === 'ordonnance' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 animate-in fade-in duration-200">
            <div className="lg:col-span-7 bg-white dark:bg-[#0c162d] rounded-3xl p-6 border border-slate-100 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                <h3 className="text-base font-black">💊 Rédaction d&apos;Ordonnance</h3>
                <span className="px-3 py-1.5 rounded-xl bg-teal-50 dark:bg-teal-950 text-[#00A896] text-xs font-black flex items-center gap-1.5">
                  <Mic className="w-3.5 h-3.5 animate-pulse" />
                  <span>Dictée Vocale Active (FR / AR)</span>
                </span>
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-3 text-sm">
                <div className="font-black">Patient : Mehdi Trabelsi · Date : 17/12/2026</div>
                <div className="p-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-2">
                  <p>1. <strong>Kardegic 75 mg</strong> — 1 sachet par jour après déjeuner (3 mois)</p>
                  <p>2. <strong>Atorvastatine 20 mg</strong> — 1 comprimé le soir (3 mois)</p>
                  <p>3. <strong>Contrôle ECG + Bilan lipidique</strong> dans 90 jours</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <span className="px-4 py-2 rounded-xl bg-[#00A896] text-white text-xs font-black flex items-center gap-1.5">
                  <Send className="w-3.5 h-3.5" />
                  <span>Envoyer au Patient (Compte / Email)</span>
                </span>
                <span className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-black flex items-center gap-1.5">
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimer A5 / A4</span>
                </span>
              </div>
            </div>

            <div className="lg:col-span-5 bg-white dark:bg-[#0c162d] rounded-3xl p-6 border border-slate-100 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase text-slate-400">Aperçu Officiel &amp; Cachet</span>
                <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-black flex items-center gap-1">
                  <QrCode className="w-3 h-3" /> QR Vérifié
                </span>
              </div>
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 text-slate-900 space-y-4">
                <div className="flex justify-between items-start border-b border-slate-300 pb-3">
                  <div>
                    <div className="font-black text-sm">Dr. Selim Ben Ali</div>
                    <div className="text-[11px] text-slate-500">Cardiologie &amp; Maladies Vasculaires · Tunis</div>
                  </div>
                  <div className="w-12 h-12 rounded-xl bg-slate-900 text-white flex items-center justify-center"><QrCode className="w-7 h-7" /></div>
                </div>
                <div className="text-xs space-y-1.5 min-h-[120px]">
                  <p className="font-bold">Patient : Mehdi Trabelsi</p>
                  <p>• Kardegic 75 mg — 1 sachet/j</p>
                  <p>• Atorvastatine 20 mg — 1 cp/soir</p>
                </div>
                <div className="flex justify-end pt-3 border-t border-dashed border-slate-300">
                  <div className="px-4 py-2 rounded-xl border-2 border-indigo-600/50 text-indigo-800 font-black text-[10px] text-center rotate-[-2deg]">
                    CABINET DR. SELIM BEN ALI<br />Cachet &amp; Signature Électronique ✓
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            TAB 5: MON CABINET & SECRÉTAIRE
           ══════════════════════════════════════════════════════════════ */}
        {effectiveTab === 'cabinet' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 animate-in fade-in duration-200">
            <div className="bg-white dark:bg-[#0c162d] rounded-3xl p-6 border border-slate-100 dark:border-slate-800 shadow-xs space-y-4">
              <h3 className="text-base font-black">🏢 Horaires &amp; Jours d&apos;Ouverture</h3>
              <div className="space-y-2 text-xs">
                {[
                  { day: 'Lundi – Vendredi', hours: '08:30–13:00 · ☕ Pause 13:00–14:00 · 14:00–18:30', open: true },
                  { day: 'Samedi', hours: '08:30–13:30 (Sans coupure · Après-midi fermé)', open: true },
                  { day: 'Dimanche', hours: 'Repos Hebdomadaire (Fermé)', open: false }
                ].map((d) => (
                  <div key={d.day} className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                    <span className="font-black">{d.day}</span>
                    <span className={`font-bold ${d.open ? 'text-[#00A896]' : 'text-rose-500'}`}>{d.hours}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white dark:bg-[#0c162d] rounded-3xl p-6 border border-slate-100 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-black">👩‍💼 Comptes Secrétariat (Permissions Temps Réel)</h3>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-black">Sync instantanée</span>
              </div>
              <p className="text-xs text-slate-500">Testez les permissions de la secrétaire (met aussi à jour les onglets visibles si vous passez en Vue Secrétaire) :</p>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { key: 'agenda', label: '📅 Agenda & Appeler' },
                  { key: 'caisse', label: '💳 Caisse & Encaissement' },
                  { key: 'whatsapp', label: '💬 WhatsApp & SMS' },
                  { key: 'retard', label: '⏱️ Retard Cabinet' }
                ].map((p) => {
                  const checked = secPerms[p.key];
                  return (
                    <button
                      key={p.key}
                      type="button"
                      onClick={() => setSecPerms((prev) => ({ ...prev, [p.key]: !prev[p.key] }))}
                      className={`p-3 rounded-2xl border text-xs font-black flex items-center justify-between cursor-pointer transition-all ${
                        checked
                          ? 'bg-teal-50 dark:bg-teal-950/50 border-[#00A896] text-[#00897B] dark:text-teal-300'
                          : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-400'
                      }`}
                    >
                      <span>{p.label}</span>
                      <Check className={`w-4 h-4 ${checked ? 'opacity-100' : 'opacity-20'}`} />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            OTHER TABS (WhatsApp, Retard, CNAM, Liaison, Abonnement, Réputation, Téléconsult)
           ══════════════════════════════════════════════════════════════ */}
        {['whatsapp', 'retard', 'cnam', 'liaison', 'abonnement', 'reputation', 'teleconsult'].includes(effectiveTab) && (
          <div className="bg-white dark:bg-[#0c162d] rounded-3xl p-6 border border-slate-100 dark:border-slate-800 shadow-xs space-y-4 animate-in fade-in duration-200">
            {effectiveTab === 'retard' && (
              <>
                <h3 className="text-base font-black">⏱️ Gestion du Retard &amp; Flux Salle d&apos;Attente</h3>
                <div className="flex flex-wrap gap-2">
                  {[0, 15, 30, 45].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setDemoDelay(m)}
                      className={`px-4 py-2 rounded-2xl text-xs font-black border cursor-pointer ${
                        demoDelay === m ? 'bg-amber-500 text-white border-amber-500' : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {m === 0 ? "🟢 À l'heure (0 min)" : `⏱️ +${m} minutes`}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-slate-500">Le changement ci-dessus met immédiatement à jour la pastille dans le header en haut !</p>
              </>
            )}
            {effectiveTab === 'whatsapp' && (
              <div className="space-y-3">
                <h3 className="text-base font-black">💬 Rappels Automatisés WhatsApp &amp; SMS</h3>
                <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs space-y-1.5">
                  <div className="font-black text-emerald-800 dark:text-emerald-300">Modèle envoyé automatiquement :</div>
                  <p>« Bonjour Mehdi Trabelsi, votre RDV avec Dr. Selim Ben Ali est confirmé aujourd&apos;hui à 09:00. {demoDelay > 0 ? `Décalage estimé : +${demoDelay} min.` : 'Le cabinet fonctionne à l’heure.'} »</p>
                </div>
              </div>
            )}
            {effectiveTab === 'cnam' && (
              <div className="space-y-3">
                <h3 className="text-base font-black">🏛️ Bulletin de Soins CNAM C1</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <span className="text-slate-400 font-bold block">Code Conventionnel</span>
                    <span className="text-sm font-black font-mono">TN-CNAM-40218</span>
                  </div>
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <span className="text-slate-400 font-bold block">Filière Patient</span>
                    <span className="text-sm font-black">Filière Privée / Médecin de Famille</span>
                  </div>
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <span className="text-slate-400 font-bold block">Encaissement Cabinet</span>
                    <span className="text-sm font-black text-[#00A896]">100% Payé au cabinet (Remb. CNAM info)</span>
                  </div>
                </div>
              </div>
            )}
            {effectiveTab === 'liaison' && (
              <div className="space-y-3">
                <h3 className="text-base font-black">📨 Lettre de Liaison Confraternelle</h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">Rédigez en quelques secondes une lettre d’orientation vers un confrère avec synthèse clinique, ECG joint et cachet numérique du cabinet.</p>
              </div>
            )}
            {effectiveTab === 'abonnement' && (
              <div className="space-y-3">
                <h3 className="text-base font-black">🏦 Abonnement Praticien Maw3idi</h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">Agenda 24/7, Caisse, Secrétariat multi-comptes, EHR, Ordonnances QR et support technique 7j/7 inclus.</p>
              </div>
            )}
            {effectiveTab === 'reputation' && (
              <div className="space-y-3">
                <h3 className="text-base font-black flex items-center gap-2"><Star className="w-5 h-5 text-amber-400 fill-amber-400" /> E-Réputation &amp; Avis Vérifiés</h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">Note moyenne cabinet : <strong>4.9 / 5</strong> — Seuls les patients ayant honoré leur consultation peuvent déposer un avis.</p>
              </div>
            )}
            {effectiveTab === 'teleconsult' && (
              <div className="space-y-3">
                <h3 className="text-base font-black flex items-center gap-2"><Video className="w-5 h-5 text-[#00A896]" /> Salon Téléconsultation Sécurisé</h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">Démarrez une consultation vidéo HD directement depuis votre navigateur avec partage d’ordonnance et d’honoraires en fin de séance.</p>
              </div>
            )}
          </div>
        )}
      </main>

      {/* ══════════════════════════════════════════════════════════════
          FLOATING CHECKOUT BANNER WHEN IN SECRETARY VIEW (Matches Real Dashboard!)
         ══════════════════════════════════════════════════════════════ */}
      {isSecretary && !secPaidDone && (
        <div className="fixed bottom-4 right-4 z-[90] w-[calc(100vw-2rem)] sm:w-[400px] rounded-[26px] overflow-hidden bg-white/95 dark:bg-[#081326]/95 backdrop-blur-2xl border border-teal-300/60 dark:border-slate-700 shadow-2xl">
          <div className="h-1.5 bg-gradient-to-r from-[#00A896] via-[#0086cd] to-indigo-500" />
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#00A896] to-indigo-600 text-white flex items-center justify-center">
                  <BellRing className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-black">À Encaisser au Comptoir</div>
                  <div className="text-[10px] text-slate-500">Mehdi Trabelsi · Reçu du médecin</div>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-black">En direct</span>
            </div>

            <div className="px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-slate-900 via-[#032b43] to-[#004e64] text-white flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase text-teal-200">Montant à régler</span>
              <span className="text-base font-black tabular-nums">{demoGrandTotal} TND</span>
            </div>

            {/* Optional Secretary Nursing Acts */}
            <div className="space-y-1">
              <div className="text-[10px] font-black uppercase text-slate-400">+ Soins Secrétariat optionnels :</div>
              <div className="grid grid-cols-2 gap-1.5">
                {secNursingCatalog.map((act) => {
                  const picked = selectedSecActs.includes(act.label);
                  return (
                    <button
                      key={act.label}
                      type="button"
                      onClick={() => setSelectedSecActs((prev) => prev.includes(act.label) ? prev.filter((x) => x !== act.label) : [...prev, act.label])}
                      className={`px-2 py-1.5 rounded-xl text-[10px] font-extrabold border flex items-center justify-between cursor-pointer ${
                        picked ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <span className="truncate">{picked ? '✓ ' : '+ '}{act.label}</span>
                      <span>{act.price} TND</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1">
              {['Espèces', 'Carte', 'Chèque', 'Impayé'].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setSecPayMode(m)}
                  className={`py-1.5 rounded-xl text-[10px] font-black border cursor-pointer ${
                    secPayMode === m ? 'bg-[#00A896] text-white border-[#00A896]' : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => { setSecPaidDone(true); setActiveTab('caisse'); }}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-[#00A896] text-white text-xs font-black cursor-pointer flex items-center justify-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Confirmer · {demoGrandTotal} TND</span>
            </button>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════
          DEMO COMPLETE SESSION MODAL (Doctor Terminer Séance)
         ══════════════════════════════════════════════════════════════ */}
      {showCompleteModal && (
        <div
          className="fixed inset-0 z-[9999] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(e) => { if (e.target === e.currentTarget) setShowCompleteModal(false); }}
        >
          <div className="w-full max-w-3xl rounded-3xl bg-white dark:bg-[#0B172A] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 bg-gradient-to-r from-[#005f73] to-[#00A896] text-white flex items-center justify-between">
              <div className="font-black text-base">Clôture &amp; Honoraires de la Séance — {activePatient?.name}</div>
              <button type="button" onClick={() => setShowCompleteModal(false)} className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-6 grid grid-cols-1 md:grid-cols-12 gap-5">
              <div className="md:col-span-7 space-y-4">
                <div>
                  <div className="text-[11px] font-black uppercase text-slate-400 mb-1.5">1. Consultation de base</div>
                  <div className="px-4 py-3 rounded-2xl border-2 border-[#00A896] font-black text-xl flex justify-between">
                    <span>70</span>
                    <span className="text-sm text-slate-400">TND</span>
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-black uppercase text-slate-400 mb-1.5">2. Actes Complémentaires</div>
                  <div className="grid grid-cols-2 gap-2">
                    {docExtraCatalog.map((act) => {
                      const picked = selectedDocActs.includes(act.label);
                      return (
                        <button
                          key={act.label}
                          type="button"
                          onClick={() => setSelectedDocActs((prev) => prev.includes(act.label) ? prev.filter((x) => x !== act.label) : [...prev, act.label])}
                          className={`px-3 py-2.5 rounded-2xl border text-xs font-extrabold flex justify-between cursor-pointer ${
                            picked ? 'bg-[#00A896] text-white border-[#00A896]' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <span>{picked ? '✓ ' : '+ '}{act.label}</span>
                          <span>{act.price} TND</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="md:col-span-5 flex flex-col justify-between gap-3 bg-slate-50 dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
                <div className="space-y-2 text-xs">
                  <div className="font-black uppercase text-slate-400">Récapitulatif</div>
                  <div className="flex justify-between font-bold"><span>Consultation</span><span>70 TND</span></div>
                  {selectedDocActs.map((lbl) => (
                    <div key={lbl} className="flex justify-between font-bold text-[#00A896]">
                      <span>+ {lbl}</span>
                      <span>{docExtraCatalog.find((a) => a.label === lbl)?.price || 0} TND</span>
                    </div>
                  ))}
                </div>
                <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex justify-between items-baseline font-black">
                    <span className="text-xs text-slate-400">TOTAL</span>
                    <span className="text-2xl">{demoDocTotal} TND</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setShowCompleteModal(false); setSecPaidDone(false); setRoleView('secretary'); setActiveTab('caisse'); }}
                    className="w-full py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black cursor-pointer"
                  >
                    Envoyer à la Secrétaire ({demoDocTotal} TND) ➔
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════
          DEMO 80MM THERMAL RECEIPT MODAL
         ══════════════════════════════════════════════════════════════ */}
      {receiptModalRow && (
        <div
          className="fixed inset-0 z-[9999] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(e) => { if (e.target === e.currentTarget) setReceiptModalRow(null); }}
        >
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 text-slate-900 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <span className="text-sm font-black uppercase text-slate-500">Reçu Thermique 80mm</span>
              <button type="button" onClick={() => setReceiptModalRow(null)} className="w-8 h-8 rounded-xl bg-slate-100 flex items-center justify-center cursor-pointer font-bold">✕</button>
            </div>
            <div className="p-5 bg-slate-50 border-2 border-dashed border-slate-300 rounded-2xl font-mono text-xs sm:text-sm space-y-2.5">
              <div className="text-center border-b border-dashed border-slate-300 pb-2">
                <h4 className="font-black text-base uppercase">CABINET DR. SELIM BEN ALI</h4>
                <p className="text-xs text-slate-500">Note d&apos;Honoraires &amp; Reçu Caisse</p>
              </div>
              <div className="flex justify-between text-xs">
                <span>N° {receiptModalRow.id}</span>
                <span className="font-bold">{receiptModalRow.date} · {receiptModalRow.heure}</span>
              </div>
              <div><strong>Patient :</strong> {receiptModalRow.patient}</div>
              <div className="border-t border-dashed border-slate-300 pt-2 space-y-1">
                <div className="flex justify-between"><span>{receiptModalRow.isFreeControl ? 'Contrôle gratuit' : 'Consultation de base'}</span><span className="font-bold">{receiptModalRow.baseFee} TND</span></div>
                {receiptModalRow.extraActs.filter((a) => a.addedBy !== 'SECRETARY').map((a, i) => (
                  <div key={i} className="flex justify-between"><span>+ {a.label}</span><span className="font-bold">{a.price} TND</span></div>
                ))}
                {receiptModalRow.extraActs.some((a) => a.addedBy === 'SECRETARY') && (
                  <div className="pt-1 border-t border-dotted border-slate-300">
                    <div className="text-[10px] font-black text-teal-700">SOINS / ACTES SECRÉTARIAT</div>
                    {receiptModalRow.extraActs.filter((a) => a.addedBy === 'SECRETARY').map((a, i) => (
                      <div key={i} className="flex justify-between text-teal-900"><span>+ {a.label}</span><span className="font-bold">{a.price} TND</span></div>
                    ))}
                  </div>
                )}
              </div>
              <div className="border-t-2 border-b-2 border-dashed border-[#00A896]/50 py-2 flex justify-between font-black text-base text-[#00A896]">
                <span>ENCAISSÉ COMPTOIR :</span>
                <span>{receiptModalRow.total} TND</span>
              </div>
              <div className="text-center text-xs text-slate-500">
                Encaissé par : <strong className="text-slate-700">{receiptModalRow.collector}</strong>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
