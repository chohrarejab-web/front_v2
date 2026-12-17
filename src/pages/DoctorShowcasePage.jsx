import React, { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Stethoscope,
  UserCheck,
  Sparkles,
  Calendar,
  CreditCard,
  Folder,
  FileText,
  Building2,
  MessageSquare,
  Clock,
  ShieldCheck,
  Volume2,
  CheckCircle2,
  Mic,
  QrCode,
  Mail,
  Lock,
  Printer,
  Send,
  BellRing,
  Sparkles as SparklesIcon,
  Phone,
  EyeOff,
  Check,
  Plus,
  Coffee,
  Activity
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import DoctorBrandLogo from '../components/doctor/DoctorBrandLogo';
import DayNightToggle from '../components/common/DayNightToggle';

const TAB_CONFIG = [
  {
    id: 'agenda',
    roles: ['doctor', 'secretary'],
    icon: '📅',
    labelFr: 'Agenda & File d\'Attente',
    labelAr: 'الجدول وقاعة الانتظار',
    titleFr: 'Agenda 5×5 & File d\'attente en direct',
    titleAr: 'جدول المواعيد 5×5 وقاعة الانتظار المباشرة',
    summaryFr: 'Organisez la journée par créneaux, appelez les patients en salle d\'attente en 1 clic et gérez automatiquement pauses déjeuner et jours de repos.',
    summaryAr: 'نظّم يومك حسب المواعيد، ونادِ على المرضى بنقرة واحدة مع ضبط تلقائي لفترات الراحة والعطل.',
    pointsFr: [
      'Grille 5×5 claire (Libre, Confirmé, Pause Déjeuner ☕, Repos en rouge)',
      'Médecin : clôturer la séance avec saisie des honoraires & actes',
      'Secrétaire : uniquement « Appeler » & Pointage Comptoir (sans clôturer l\'acte médical)'
    ],
    pointsAr: [
      'شبكة واضحة (متاح، مؤكد، استراحة غداء ☕، يوم راحة بالأحمر)',
      'الطبيب: إنهاء الجلسة وتحديد الأتعاب والفحوصات التكميلية',
      'السكرتيرة: زر النداء وتسجيل الحضور فقط دون المساس بالعمل الطبي'
    ]
  },
  {
    id: 'caisse',
    roles: ['doctor', 'secretary'],
    icon: '💳',
    labelFr: 'Caisse & Recettes',
    labelAr: 'الصندوق والمداخيل',
    titleFr: 'Transmission Médecin → Secrétaire & Reçu 80mm',
    titleAr: 'الربط المباشر بين الطبيب والسكرتيرة ووصل 80 مم',
    summaryFr: 'Le médecin fixe ses honoraires et envoie en direct à la secrétaire. En Tunisie, le patient règle 100% au cabinet et la secrétaire peut ajouter ses soins (Fasma, Injection) avant d\'imprimer le reçu détaillé.',
    summaryAr: 'يحدد الطبيب الأتعاب ويرسلها مباشرة إلى السكرتيرة. يدفع المريض 100% بالعيادة ويمكن للسكرتيرة إضافة العناية التمريضية وطباعة الوصل المفصّل.',
    pointsFr: [
      'Alerte temps réel « À Encaisser au Comptoir » + ajout de soins infirmiers',
      'Grands chiffres lisibles (ex: 1,25 Milles TND) & suivi par secrétaire',
      'Reçu thermique 80mm détaillé (Consultation + Actes Médecin + Soins Secrétariat)'
    ],
    pointsAr: [
      'تنبيه فوري بالاستخلاص وإمكانية إضافة خدمات السكرتيرة (تضميد، حقنة...)',
      'قراءة سهلة للأرقام الكبيرة ومتابعة حسب السكرتيرة',
      'وصل حراري 80 مم مفصّل بالاستشارة والإجراءات الطبية والتمريضية'
    ]
  },
  {
    id: 'ehr',
    roles: ['doctor'],
    icon: '📁',
    labelFr: 'Dossier Médical (EHR)',
    labelAr: 'الملف الطبي (EHR)',
    titleFr: 'Dossier Patient relié par N° Mobile',
    titleAr: 'ملف المريض مرتبط برقم الهاتف الجوال',
    summaryFr: 'Cliquez sur « Dossier Médical » pendant une consultation : Maw3idi retrouve automatiquement le patient par son numéro de téléphone (ou prépare un nouveau dossier pré-rempli).',
    summaryAr: 'عند النقر على «الملف الطبي» أثناء الاستشارة، يتعرف النظام تلقائياً على المريض عبر رقم هاتفه أو يفتح ملفاً جديداً ببياناته الجاهزة.',
    pointsFr: [
      'Identification fiable par numéro mobile tunisien (8 chiffres)',
      'Antécédents, allergies, groupe sanguin, constantes et historique des visites',
      'Strictement réservé au médecin (masqué automatiquement pour la secrétaire)'
    ],
    pointsAr: [
      'تعرف دقيق عبر رقم الهاتف التونسي (8 أرقام)',
      'السوابق المرضية، الحساسية، فصيلة الدم وسجل الزيارات',
      'حكر على الطبيب فقط (محجوب كلياً عن حساب السكرتيرة)'
    ]
  },
  {
    id: 'ordonnance',
    roles: ['doctor'],
    icon: '💊',
    labelFr: 'Ordonnances PCT',
    labelAr: 'الوصفات الطبية',
    titleFr: 'Ordonnance avec Dictée Vocale, Cachet & Envoi Patient',
    titleAr: 'وصفة طبية بالإملاء الصوتي، الختم، والرمز السريع QR',
    summaryFr: 'Rédigez au clavier ou à la voix (style Google/WhatsApp), appliquez cachet + signature, puis envoyez directement sur le compte Maw3idi du patient ou par Email.',
    summaryAr: 'حرّر الوصفة بالكتابة أو بالإملاء الصوتي، أضف الختم والإمضاء، ثم أرسلها مباشرة إلى حساب المريض أو عبر البريد الإلكتروني.',
    pointsFr: [
      'Dictée vocale intégrée pour PC & mobile + éditeur médical riche',
      'QR Code d\'authenticité vérifiable par les pharmacies (PCT)',
      'Envoi 1-clic vers le compte patient ou par Email si non inscrit'
    ],
    pointsAr: [
      'إملاء صوتي مدمج للحاسوب والهاتف مع محرر طبي متكامل',
      'رمز QR للتحقق من مصداقية الوصفة بالصيدليات',
      'إرسال فوري لحساب المريض أو عبر البريد الإلكتروني'
    ]
  },
  {
    id: 'cabinet',
    roles: ['doctor'],
    icon: '🏢',
    labelFr: 'Mon Cabinet & Secrétaire',
    labelAr: 'عيادتي والسكرتارية',
    titleFr: 'Horaires intelligents & Comptes Secrétariat dédiés',
    titleAr: 'أوقات العمل وحسابات السكرتارية المستقلة',
    summaryFr: 'Définissez vos créneaux matin/après-midi, jours de repos, congés exceptionnels et créez jusqu\'à 3 comptes secrétariat avec permissions modifiables en direct.',
    summaryAr: 'اضبط أوقات الصباح والمساء وأيام الراحة والعطل، وأنشئ حتى 3 حسابات سكرتارية بصلاحيات قابلة للتعديل الفوري.',
    pointsFr: [
      'Validation horaire stricte (pas de RDV sur jour de repos ni date passée)',
      'Jusqu\'à 3 comptes secrétaires indépendants reliés au cabinet',
      'Synchronisation instantanée sans recharger la page dès qu\'une permission change'
    ],
    pointsAr: [
      'منع الحجز في أيام الراحة والتواريخ السابقة تلقائياً',
      'حتى 3 حسابات سكرتارية مستقلة ومرتبطة بالعيادة',
      'تحديث لحظي لصلاحيات السكرتيرة دون إعادة تحميل الصفحة'
    ]
  },
  {
    id: 'whatsapp',
    roles: ['doctor', 'secretary'],
    icon: '💬',
    labelFr: 'WhatsApp & Retard',
    labelAr: 'واتساب والتأخير',
    titleFr: 'Rappels WhatsApp/SMS & Annonce de Retard en direct',
    titleAr: 'تذكير واتساب وإشعار التأخير المباشر',
    summaryFr: 'Réduisez les absences grâce aux rappels automatiques et prévenez tous les patients suivants d\'un retard (+15/+30 min) en un clic.',
    summaryAr: 'قلّل من الغيابات بالتذكير الآلي وأعلم المرضى بأي تأخير (+15/+30 دقيقة) بنقرة واحدة.',
    pointsFr: [
      'Modèles prêts pour confirmation, rappel J-1 et suivi post-consultation',
      'Diffusion d\'un retard cabinet visible côté patient en temps réel',
      'Délégable à la secrétaire selon les permissions accordées'
    ],
    pointsAr: [
      'نماذج جاهزة للتأكيد والتذكير والمتابعة',
      'إشعار التأخير يظهر للمريض مباشرة في الوقت الحقيقي',
      'قابل للتفويض للسكرتيرة حسب الصلاحيات الممنوحة'
    ]
  },
  {
    id: 'cnam',
    roles: ['doctor'],
    icon: '🏛️',
    labelFr: 'CNAM C1 & Liaison',
    labelAr: 'الكنام ورسالة الربط',
    titleFr: 'Bulletin CNAM C1, Lettre de Liaison & Téléconsultation',
    titleAr: 'بطاقة الكنام C1، رسالة الربط والاستشارة عن بعد',
    summaryFr: 'Générez des bulletins de soins conformes (médecin de famille / remboursement), des lettres de liaison confraternelles et réalisez vos téléconsultations.',
    summaryAr: 'أنشئ بطاقات العلاج للكنام ورسائل التوجيه للأطباء الأخصائيين مع فضاء متكامل للاستشارة عن بعد.',
    pointsFr: [
      'Code conventionnel CNAM + calcul informatif du remboursement patient',
      'Lettre de liaison vers confrères avec synthèse clinique et cachet',
      'Salon vidéo intégré pour le suivi à distance'
    ],
    pointsAr: [
      'الرمز التعاقدي للكنام وحساب مبلغ الاسترجاع التقديري للمريض',
      'رسالة توجيه مهنية للأخصائيين مع الختم الطبي',
      'قاعة فيديو مدمجة للاستشارات عن بعد'
    ]
  }
];

export default function DoctorShowcasePage() {
  const { lang, toggleLanguage } = useLanguage();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const isAr = lang === 'ar';

  const [roleView, setRoleView] = useState('doctor'); // 'doctor' | 'secretary'
  const [activeTab, setActiveTab] = useState('agenda');

  // Interactive static sandbox states (zero API calls)
  const [demoSlotGridMode, setDemoSlotGridMode] = useState(true);
  const [demoCalledName, setDemoCalledName] = useState(null);
  const [demoConsultActs, setDemoConsultActs] = useState(['ECG']);
  const [demoSecActs, setDemoSecActs] = useState(['Pansement (Fasma)']);
  const [demoPayMode, setDemoPayMode] = useState('Espèces');
  const [demoCollected, setDemoCollected] = useState(false);
  const [demoReceiptOpen, setDemoReceiptOpen] = useState(false);
  const [demoSecPerms, setDemoSecPerms] = useState({
    agenda: true,
    caisse: true,
    whatsapp: true,
    retard: true
  });
  const [demoDelayMins, setDemoDelayMins] = useState(15);

  const visibleTabs = useMemo(() => {
    return TAB_CONFIG.filter((t) => t.roles.includes(roleView));
  }, [roleView]);

  const effectiveTab = useMemo(() => {
    if (visibleTabs.some((t) => t.id === activeTab)) return activeTab;
    return visibleTabs[0]?.id || 'agenda';
  }, [visibleTabs, activeTab]);

  const currentTabInfo = useMemo(() => {
    return TAB_CONFIG.find((t) => t.id === effectiveTab) || TAB_CONFIG[0];
  }, [effectiveTab]);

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

  const demoDocTotal = 70 + demoConsultActs.reduce((sum, lbl) => {
    const found = docExtraCatalog.find((a) => a.label === lbl);
    return sum + (found ? found.price : 0);
  }, 0);

  const demoSecTotal = demoSecActs.reduce((sum, lbl) => {
    const found = secNursingCatalog.find((a) => a.label === lbl);
    return sum + (found ? found.price : 0);
  }, 0);

  const demoGrandTotal = demoDocTotal + demoSecTotal;

  const toggleDocAct = (label) => {
    setDemoConsultActs((prev) =>
      prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label]
    );
  };

  const toggleSecAct = (label) => {
    setDemoSecActs((prev) =>
      prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label]
    );
    setDemoCollected(false);
  };

  const handleRoleSwitch = (nextRole) => {
    setRoleView(nextRole);
    if (nextRole === 'secretary' && !['agenda', 'caisse', 'whatsapp'].includes(effectiveTab)) {
      setActiveTab('agenda');
    }
  };

  const demoSlots = [
    { time: '08:30', status: 'COMPLETED', patient: 'Sonia Ben Ammar', act: 'Consultation' },
    { time: '09:00', status: 'OCCUPIED', patient: 'Mehdi Trabelsi', act: 'Cardiologie + ECG' },
    { time: '09:30', status: 'FREE', patient: null, act: null },
    { time: '13:00', status: 'PAUSE', patient: isAr ? 'استراحة الغداء' : 'Pause Déjeuner Cabinet', act: '13:00 - 14:00' },
    { time: '14:00', status: 'REST', patient: isAr ? 'يوم راحة' : 'Repos Hebdomadaire', act: isAr ? 'مغلق' : 'Fermé' }
  ];

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="min-h-screen flex flex-col bg-[#edf7f9] dark:bg-[#060f1e] text-slate-800 dark:text-slate-100 transition-colors"
    >
      {/* ══════════════════════════════════════════════════════════════
          TOP STICKY HEADER WITH BACK + ROLE TOGGLE + CTA
         ══════════════════════════════════════════════════════════════ */}
      <header className="sticky top-0 z-50 bg-[#071a2b]/95 dark:bg-[#03111e]/95 backdrop-blur-xl text-white border-b border-teal-900/50 shadow-lg">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          {/* Left: Back + Logo + Static Badge */}
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => navigate('/doctor/auth')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-extrabold border border-white/15 transition-all cursor-pointer shrink-0"
            >
              {isAr ? <ArrowRight className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5" />}
              <span>{isAr ? 'رجوع' : 'Retour'}</span>
            </button>
            <div className="hidden sm:block">
              <DoctorBrandLogo lang={lang} size="md" theme="dark" showProBadge={true} />
            </div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-400/15 text-amber-300 border border-amber-400/30 text-[10px] sm:text-[11px] font-black">
              <Sparkles className="w-3 h-3 shrink-0" />
              <span>{isAr ? 'معاينة ثابتة • بيانات تجريبية' : 'Aperçu Statique • Données fictives'}</span>
            </span>
          </div>

          {/* Center: Role Toggle (Médecin vs Secrétaire) */}
          <div className="order-3 lg:order-2 w-full lg:w-auto flex justify-center">
            <div className="inline-flex p-1 rounded-2xl bg-[#0b253d] border border-white/15 shadow-inner">
              <button
                type="button"
                onClick={() => handleRoleSwitch('doctor')}
                className={`px-3.5 sm:px-4 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer ${
                  roleView === 'doctor'
                    ? 'bg-[#00A896] text-white shadow-sm'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Stethoscope className="w-3.5 h-3.5" />
                <span>{isAr ? 'حساب الطبيب' : 'Vue Médecin'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleRoleSwitch('secretary')}
                className={`px-3.5 sm:px-4 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer ${
                  roleView === 'secretary'
                    ? 'bg-indigo-500 text-white shadow-sm'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>{isAr ? 'حساب السكرتيرة' : 'Vue Secrétaire'}</span>
              </button>
            </div>
          </div>

          {/* Right: Lang + Theme + CTA */}
          <div className="order-2 lg:order-3 flex items-center gap-2 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleLanguage}
              className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] font-black border border-white/15 cursor-pointer"
            >
              {isAr ? 'FR' : 'AR'}
            </button>
            <div className="hidden sm:block">
              <DayNightToggle isDark={isDark} onToggle={toggleTheme} />
            </div>
            <Link
              to="/doctor/auth"
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#00A896] to-[#0086cd] hover:brightness-110 text-white text-xs font-black shadow-md flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>{isAr ? 'انضم أو سجّل الدخول' : 'Activer mon Cabinet'}</span>
              {isAr ? <ArrowLeft className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
            </Link>
          </div>
        </div>
      </header>

      {/* ══════════════════════════════════════════════════════════════
          MAIN BODY: INTERACTIVE STATIC DASHBOARD CLONE
         ══════════════════════════════════════════════════════════════ */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-6 py-5 sm:py-7 space-y-5">

        {/* Intro Role Context Strip */}
        <div className={`rounded-2xl p-4 sm:p-5 border flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors ${
          roleView === 'secretary'
            ? 'bg-indigo-50/90 dark:bg-indigo-950/35 border-indigo-200 dark:border-indigo-800/70'
            : 'bg-white dark:bg-[#0c162d] border-teal-200/80 dark:border-slate-800'
        } shadow-xs`}>
          <div className="flex items-start gap-3">
            <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 text-white shadow-sm ${
              roleView === 'secretary'
                ? 'bg-gradient-to-br from-indigo-500 to-cyan-600'
                : 'bg-gradient-to-br from-[#00A896] to-[#0086cd]'
            }`}>
              {roleView === 'secretary' ? <UserCheck className="w-5 h-5" /> : <Stethoscope className="w-5 h-5" />}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                  {roleView === 'secretary'
                    ? (isAr ? 'محاكاة فضاء السكرتيرة — صلاحيات محددة وسرّية طبية' : 'Simulation Espace Secrétaire — Permissions dédiées & Secret médical')
                    : (isAr ? 'محاكاة لوحة تحكم الطبيب — جميع أدوات العيادة' : 'Simulation Tableau de Bord Médecin — Tous les outils de votre cabinet')}
                </h1>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                  roleView === 'secretary'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                }`}>
                  {roleView === 'secretary'
                    ? (isAr ? 'بدون ولوج للملف الطبي' : 'Secret médical protégé')
                    : (isAr ? 'صلاحيات كاملة للطبيب' : 'Accès Praticien complet')}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">
                {roleView === 'secretary'
                  ? (isAr
                    ? 'شاهد ما تراه السكرتيرة فعلياً: جدول المواعيد، زر النداء، الاستخلاص المباشر، وإضافة العناية التمريضية — مع حجب الوصفات والملف الطبي.'
                    : 'Visualisez exactement ce que voit votre secrétaire : Agenda (Appeler uniquement), alertes d’encaissement en direct et Caisse — sans jamais accéder aux dossiers médicaux ni ordonnances.')
                  : (isAr
                    ? 'تصفح كل تبويب أسفله لاكتشاف كيف يدير الطبيب عيادته من الحجز إلى الوصفة والكنام والاستخلاص مع السكرتيرة.'
                    : 'Cliquez sur chaque onglet ci-dessous pour découvrir concrètement comment Maw3idi orchestre votre cabinet de l\'accueil à l\'encaissement.')}
              </p>
            </div>
          </div>

          {roleView === 'secretary' && (
            <div className="flex flex-wrap gap-1.5 shrink-0">
              {[
                isAr ? 'الوصفات محجوبة' : 'Ordonnances masquées',
                isAr ? 'الملف الطبي محجوب' : 'EHR masqué',
                isAr ? 'زر إنهاء الجلسة محجوب' : 'Bouton Terminer masqué'
              ].map((badge) => (
                <span
                  key={badge}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/90 dark:bg-slate-900 text-[11px] font-extrabold text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/60"
                >
                  <EyeOff className="w-3 h-3" />
                  <span>{badge}</span>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Simulated Browser / Dashboard Window */}
        <div className="rounded-[28px] overflow-hidden border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#091426] shadow-2xl">
          {/* Mock DoctorHeader inside Dashboard Frame */}
          <div className="bg-[#071a2b] text-white px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 border-b border-teal-900/40">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#00A896] to-cyan-500 flex items-center justify-center font-black text-sm shadow-sm shrink-0">
                {roleView === 'secretary' ? 'SG' : 'AT'}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-black text-sm truncate">
                    {roleView === 'secretary' ? 'Salma Gharbi' : 'Dr. Amine Trabelsi'}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                    roleView === 'secretary'
                      ? 'bg-indigo-500/25 text-indigo-200 border border-indigo-400/40'
                      : 'bg-teal-500/20 text-teal-200 border border-teal-400/30'
                  }`}>
                    {roleView === 'secretary'
                      ? (isAr ? 'سكرتيرة طبية • عيادة د. أمين' : 'Secrétaire • Cabinet Dr. Amine')
                      : (isAr ? 'طب القلب والشرايين • تونس' : 'Cardiologie • Tunis')}
                  </span>
                </div>
                <p className="text-[11px] text-teal-200/80 truncate">
                  {demoCalledName
                    ? (isAr ? `النداء الجاري: ${demoCalledName}` : `Appel en cours : ${demoCalledName}`)
                    : (isAr ? 'قاعة الانتظار: 2 مرضى في الانتظار' : 'Salle d’attente : 2 patients en attente')}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDemoCalledName('Mehdi Trabelsi')}
                className="px-3.5 py-2 rounded-xl bg-[#00A896] hover:bg-[#008F80] text-white text-xs font-black flex items-center gap-1.5 shadow-sm cursor-pointer active:scale-95 transition-all"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>{isAr ? 'مناداة المريض التالي' : 'Appeler Patient Suivant'}</span>
              </button>
            </div>
          </div>

          {/* Interactive Tab Pills (Exact DoctorTabsNav style) */}
          <div className="p-3 sm:p-4 bg-[#f4fafb] dark:bg-[#0b182e] border-b border-slate-200/80 dark:border-slate-800">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {visibleTabs.map((tab) => {
                const active = effectiveTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-3.5 py-2 rounded-2xl text-xs font-extrabold flex items-center gap-2 whitespace-nowrap transition-all cursor-pointer shrink-0 border ${
                      active
                        ? 'bg-[#00A896] text-white border-[#00A896] shadow-md shadow-teal-500/20'
                        : 'bg-white dark:bg-[#0e1e36] text-slate-700 dark:text-slate-200 border-slate-200/80 dark:border-slate-700/80 hover:border-[#00A896]/60'
                    }`}
                  >
                    <span>{tab.icon}</span>
                    <span>{isAr ? tab.labelAr : tab.labelFr}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Module Explanation + Live Interactive Static Mockup */}
          <div className="p-4 sm:p-6 space-y-5">
            {/* Explanation Banner for the Active Tab */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              <div className="lg:col-span-5 p-4 rounded-2xl bg-gradient-to-br from-slate-50 to-teal-50/60 dark:from-[#0e1c33] dark:to-[#0d2438] border border-teal-200/70 dark:border-slate-700 space-y-3">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#00A896]/15 text-[#00897B] dark:text-teal-300 text-[11px] font-black">
                  <span>{currentTabInfo.icon}</span>
                  <span>{isAr ? 'شرح الميزة' : 'À quoi sert cet onglet ?'}</span>
                </div>
                <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-snug">
                  {isAr ? currentTabInfo.titleAr : currentTabInfo.titleFr}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {isAr ? currentTabInfo.summaryAr : currentTabInfo.summaryFr}
                </p>
                <ul className="space-y-2 pt-1">
                  {(isAr ? currentTabInfo.pointsAr : currentTabInfo.pointsFr).map((pt, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                      <CheckCircle2 className="w-4 h-4 text-[#00A896] shrink-0 mt-0.5" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Right 7 Cols: Interactive Static UI Canvas */}
              <div className="lg:col-span-7 p-4 sm:p-5 rounded-2xl bg-slate-50/80 dark:bg-[#0b1628] border border-slate-200 dark:border-slate-800 space-y-4">

                {/* ════ TAB 1: AGENDA ════ */}
                {effectiveTab === 'agenda' && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-black">
                          📅 Jeu. 17 Décembre 2026
                        </span>
                        <span className="px-2.5 py-1 rounded-full bg-teal-50 dark:bg-teal-950/60 text-[#00A896] text-[11px] font-black">
                          (2 RDV)
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="px-3 py-1.5 rounded-xl bg-[#00A896] text-white text-[11px] font-black flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-xs bg-rose-400" />
                          {isAr ? 'تسجيل الحضور' : 'Pointage Comptoir'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setDemoSlotGridMode((v) => !v)}
                          className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-black cursor-pointer hover:border-[#00A896]"
                        >
                          {demoSlotGridMode ? 'Grille 5×5' : 'Vue Liste'}
                        </button>
                      </div>
                    </div>

                    {/* Active Consultation Strip */}
                    <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0e1b31] border border-teal-200 dark:border-teal-900/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-full bg-teal-100 dark:bg-teal-950 text-[#00897B] font-black text-xs flex items-center justify-center shrink-0">
                          MT
                        </div>
                        <div>
                          <div className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-2">
                            <span>Mehdi Trabelsi</span>
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[10px]">
                              {isAr ? 'في الفحص' : 'En consultation'}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500">09:00 · +216 98 412 300</div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {roleView === 'doctor' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setActiveTab('ordonnance')}
                              className="px-2.5 py-1.5 rounded-xl bg-[#00A896] text-white text-[11px] font-black cursor-pointer flex items-center gap-1"
                            >
                              <FileText className="w-3 h-3" />
                              <span>{isAr ? 'وصفة' : 'Ordonnance'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveTab('ehr')}
                              className="px-2.5 py-1.5 rounded-xl bg-[#0c2238] text-white text-[11px] font-black cursor-pointer flex items-center gap-1"
                            >
                              <Folder className="w-3 h-3 text-amber-400" />
                              <span>{isAr ? 'الملف الطبي' : 'Dossier Médical'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveTab('caisse')}
                              className="px-2.5 py-1.5 rounded-xl bg-emerald-600 text-white text-[11px] font-black cursor-pointer flex items-center gap-1"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>{isAr ? 'إنهاء الجلسة' : 'Terminer Séance'}</span>
                            </button>
                          </>
                        ) : (
                          <span className="px-2.5 py-1 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[11px] font-black flex items-center gap-1">
                            <Lock className="w-3 h-3" />
                            <span>{isAr ? 'الأفعال الطبية محجوبة عن السكرتيرة' : 'Actions médicales & Terminer masqués pour la secrétaire'}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Slots Preview */}
                    <div className={demoSlotGridMode ? 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5' : 'space-y-2'}>
                      {demoSlots.map((slot) => (
                        <div
                          key={slot.time}
                          className={`p-3 rounded-2xl border border-t-4 flex flex-col justify-between gap-2 ${
                            slot.status === 'OCCUPIED'
                              ? 'bg-sky-50/70 dark:bg-sky-950/25 border-sky-200 dark:border-sky-800 border-t-[#0086cd]'
                              : slot.status === 'COMPLETED'
                              ? 'bg-emerald-50/60 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800 border-t-emerald-500'
                              : slot.status === 'PAUSE' || slot.status === 'REST'
                              ? 'bg-rose-50/60 dark:bg-rose-950/25 border-rose-200 dark:border-rose-900 border-t-rose-500'
                              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 border-t-[#00A896]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="px-2 py-0.5 rounded-lg bg-slate-900/5 dark:bg-white/10 text-[11px] font-black tabular-nums">
                              {slot.time}
                            </span>
                            <span className="text-[10px] font-black uppercase text-slate-500">
                              {slot.status === 'OCCUPIED' ? 'RDV' : slot.status === 'COMPLETED' ? 'Terminé' : slot.status === 'PAUSE' ? 'Pause' : slot.status === 'REST' ? 'Fermé' : 'Libre'}
                            </span>
                          </div>
                          <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100 truncate">
                            {slot.status === 'FREE'
                              ? (isAr ? 'متاح للحجز' : 'Créneau Libre')
                              : slot.status === 'PAUSE'
                              ? `☕ ${slot.patient}`
                              : slot.status === 'REST'
                              ? `🔒 ${slot.patient}`
                              : slot.patient}
                          </div>
                          {slot.status === 'OCCUPIED' && (
                            <div className={`grid ${roleView === 'secretary' ? 'grid-cols-1' : 'grid-cols-2'} gap-1.5`}>
                              <button
                                type="button"
                                onClick={() => setDemoCalledName(slot.patient)}
                                className="py-1.5 px-2 rounded-xl bg-[#00A896] text-white text-[10px] font-black flex items-center justify-center gap-1 cursor-pointer"
                              >
                                <Volume2 className="w-3 h-3" />
                                <span>{isAr ? 'نداء' : 'Appeler'}</span>
                              </button>
                              {roleView === 'doctor' && (
                                <button
                                  type="button"
                                  onClick={() => setActiveTab('caisse')}
                                  className="py-1.5 px-2 rounded-xl bg-emerald-600 text-white text-[10px] font-black flex items-center justify-center gap-1 cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>{isAr ? 'إنهاء' : 'Terminer'}</span>
                                </button>
                              )}
                            </div>
                          )}
                          {slot.status === 'PAUSE' && (
                            <div className="text-[10px] font-bold text-rose-600 dark:text-rose-300 text-center bg-rose-100/70 dark:bg-rose-950/60 py-1 rounded-lg">
                              {slot.act}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* ════ TAB 2: CAISSE & HANDOFF ════ */}
                {effectiveTab === 'caisse' && (
                  <div className="space-y-4">
                    {/* KPI Row with Readable Large Formatting */}
                    <div className="grid grid-cols-3 gap-2.5">
                      <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                        <span className="text-[9px] font-black uppercase text-slate-400 block">Recettes du Jour</span>
                        <span className="text-base sm:text-xl font-black text-[#00A896] tabular-nums">1,25 Milles TND</span>
                      </div>
                      <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                        <span className="text-[9px] font-black uppercase text-slate-400 block">Comptoir (100%)</span>
                        <span className="text-base sm:text-xl font-black text-slate-900 dark:text-white tabular-nums">1,25 Milles TND</span>
                      </div>
                      <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                        <span className="text-[9px] font-black uppercase text-slate-400 block">Remb. CNAM (Info)</span>
                        <span className="text-base sm:text-xl font-black text-amber-600 tabular-nums">350 TND</span>
                      </div>
                    </div>

                    {/* Doctor vs Secretary Interactive Billing Simulator */}
                    <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-teal-200 dark:border-slate-700 space-y-3">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <BellRing className="w-4 h-4 text-[#00A896]" />
                          <span className="text-xs font-black text-slate-900 dark:text-white">
                            {roleView === 'doctor'
                              ? (isAr ? 'تحديد الأتعاب وإرسالها للسكرتيرة' : '1. Le Médecin coche ses actes & envoie')
                              : (isAr ? 'استقبال المبلغ وإضافة العناية التمريضية' : '2. La Secrétaire ajoute un soin & confirme')}
                          </span>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950 text-[#00A896] text-[11px] font-black tabular-nums">
                          Total : {demoGrandTotal} TND
                        </span>
                      </div>

                      {roleView === 'doctor' ? (
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs font-bold">
                            <span>Consultation de base</span>
                            <span className="font-black text-[#00A896]">70 TND</span>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            {docExtraCatalog.map((act) => {
                              const picked = demoConsultActs.includes(act.label);
                              return (
                                <button
                                  key={act.label}
                                  type="button"
                                  onClick={() => toggleDocAct(act.label)}
                                  className={`px-3 py-2 rounded-xl text-xs font-extrabold border flex items-center justify-between cursor-pointer transition-all ${
                                    picked
                                      ? 'bg-[#00A896] text-white border-[#00A896]'
                                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                                  }`}
                                >
                                  <span className="truncate">{picked ? '✓ ' : '+ '}{act.label}</span>
                                  <span className="tabular-nums">{act.price} TND</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          <div className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs flex items-center justify-between">
                            <span className="flex items-center gap-1.5 font-bold text-slate-600 dark:text-slate-300">
                              <Lock className="w-3.5 h-3.5 text-slate-400" />
                              Honoraires Médecin ({['Consultation', ...demoConsultActs].join(' + ')})
                            </span>
                            <span className="font-black text-slate-900 dark:text-white">{demoDocTotal} TND</span>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            {secNursingCatalog.map((act) => {
                              const picked = demoSecActs.includes(act.label);
                              return (
                                <button
                                  key={act.label}
                                  type="button"
                                  onClick={() => toggleSecAct(act.label)}
                                  className={`px-3 py-2 rounded-xl text-xs font-extrabold border flex items-center justify-between cursor-pointer transition-all ${
                                    picked
                                      ? 'bg-indigo-600 text-white border-indigo-600'
                                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                                  }`}
                                >
                                  <span className="truncate">{picked ? '✓ ' : '+ '}{act.label}</span>
                                  <span className="tabular-nums">{act.price} TND</span>
                                </button>
                              );
                            })}
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <div className="flex gap-1.5">
                              {['Espèces', 'Carte', 'Chèque'].map((m) => (
                                <button
                                  key={m}
                                  type="button"
                                  onClick={() => setDemoPayMode(m)}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-black border cursor-pointer ${
                                    demoPayMode === m
                                      ? 'bg-[#00A896] text-white border-[#00A896]'
                                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                                  }`}
                                >
                                  {m}
                                </button>
                              ))}
                            </div>
                            <button
                              type="button"
                              onClick={() => setDemoCollected(true)}
                              className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black cursor-pointer flex items-center gap-1"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{demoCollected ? `Encaissé (${demoPayMode}) ✓` : `Confirmer · ${demoGrandTotal} TND`}</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Toggle Mini 80mm Receipt Preview */}
                      <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                        <span className="text-[11px] font-bold text-slate-500">
                          {isAr ? 'معاينة الوصل الحراري المفصل:' : 'Aperçu du Reçu Thermique 80mm détaillé :'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setDemoReceiptOpen((v) => !v)}
                          className="px-3 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-teal-50 text-xs font-black text-[#00A896] flex items-center gap-1.5 cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>{demoReceiptOpen ? (isAr ? 'إخفاء الوصل' : 'Masquer Reçu') : (isAr ? 'عرض Reçu 80mm' : 'Voir Reçu 80mm')}</span>
                        </button>
                      </div>

                      {demoReceiptOpen && (
                        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border-2 border-dashed border-slate-300 dark:border-slate-700 font-mono text-xs space-y-1.5">
                          <div className="text-center font-black text-sm">CABINET DR. AMINE TRABELSI</div>
                          <div className="flex justify-between">
                            <span>Consultation de base</span>
                            <span className="font-bold">70 TND</span>
                          </div>
                          {demoConsultActs.map((lbl) => {
                            const found = docExtraCatalog.find((a) => a.label === lbl);
                            return (
                              <div key={lbl} className="flex justify-between text-slate-600 dark:text-slate-300">
                                <span>+ {lbl}</span>
                                <span>{found?.price || 0} TND</span>
                              </div>
                            );
                          })}
                          {demoSecActs.length > 0 && (
                            <div className="pt-1 border-t border-dotted border-slate-300">
                              <div className="text-[10px] font-black text-teal-700 dark:text-teal-400">SOINS SECRÉTARIAT</div>
                              {demoSecActs.map((lbl) => {
                                const found = secNursingCatalog.find((a) => a.label === lbl);
                                return (
                                  <div key={lbl} className="flex justify-between text-teal-800 dark:text-teal-300">
                                    <span>+ {lbl}</span>
                                    <span>{found?.price || 0} TND</span>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                          <div className="pt-1.5 border-t-2 border-dashed border-[#00A896]/50 flex justify-between font-black text-sm text-[#00A896]">
                            <span>ENCAISSÉ COMPTOIR :</span>
                            <span>{demoGrandTotal} TND</span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* ════ TAB 3: EHR ════ */}
                {effectiveTab === 'ehr' && (
                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#00A896] to-[#0086cd] text-white font-black flex items-center justify-center">
                          MT
                        </div>
                        <div>
                          <div className="text-sm font-black">Mehdi Trabelsi · 42 ans</div>
                          <div className="text-xs font-bold text-[#00A896] flex items-center gap-1">
                            <Phone className="w-3 h-3" />
                            <span>+216 98 412 300 (Lien auto par mobile)</span>
                          </div>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300 text-[11px] font-black">
                        Allergie : Pénicilline
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                        <span className="text-[10px] font-bold text-slate-400 block">Tension</span>
                        <span className="text-sm font-black text-slate-900 dark:text-white">12/8</span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                        <span className="text-[10px] font-bold text-slate-400 block">Groupe</span>
                        <span className="text-sm font-black text-rose-600">O+</span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                        <span className="text-[10px] font-bold text-slate-400 block">Visites</span>
                        <span className="text-sm font-black text-[#00A896]">4</span>
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 text-xs space-y-1">
                      <div className="font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                        <Activity className="w-3.5 h-3.5 text-[#00A896]" />
                        <span>Dernière observation médicale :</span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300">
                        ECG normal, bilan lipidique stable. Renouvellement traitement pour 3 mois.
                      </p>
                    </div>
                  </div>
                )}

                {/* ════ TAB 4: ORDONNANCES PCT ════ */}
                {effectiveTab === 'ordonnance' && (
                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-xs font-black uppercase text-slate-500">Ordonnance Médicale Numérique</span>
                      <div className="flex items-center gap-1.5">
                        <span className="px-2.5 py-1 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-[#00A896] text-[11px] font-black flex items-center gap-1">
                          <Mic className="w-3.5 h-3.5 animate-pulse" />
                          <span>Dictée Vocale Active</span>
                        </span>
                        <span className="px-2.5 py-1 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 text-[11px] font-black flex items-center gap-1">
                          <QrCode className="w-3.5 h-3.5" />
                          <span>QR PCT Vérifié</span>
                        </span>
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs space-y-1.5 font-medium">
                      <div className="font-black text-slate-900 dark:text-white">Rp/</div>
                      <div>1. Kardegic 75 mg — 1 sachet/jour après déjeuner (3 mois)</div>
                      <div>2. Atorvastatine 20 mg — 1 comprimé le soir (3 mois)</div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] font-bold text-slate-500">Cachet & Signature numériques appliqués ✓</span>
                      <div className="flex items-center gap-1.5">
                        <span className="px-2.5 py-1.5 rounded-xl bg-[#00A896] text-white text-[11px] font-black flex items-center gap-1">
                          <Send className="w-3 h-3" />
                          <span>Compte Patient</span>
                        </span>
                        <span className="px-2.5 py-1.5 rounded-xl bg-[#0086cd] text-white text-[11px] font-black flex items-center gap-1">
                          <Mail className="w-3 h-3" />
                          <span>Email</span>
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* ════ TAB 5: MON CABINET & SECRÉTAIRE ════ */}
                {effectiveTab === 'cabinet' && (
                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-slate-800 dark:text-white">
                        Comptes Secrétariat (Salma Gharbi · salma@cabinet.tn)
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-black">
                        Sync temps réel
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Cochez ou décochez une permission ci-dessous pour voir comment elle se met à jour en direct côté secrétaire :
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { key: 'agenda', label: '📅 Agenda & Appeler' },
                        { key: 'caisse', label: '💳 Caisse & Encaissement' },
                        { key: 'whatsapp', label: '💬 WhatsApp & SMS' },
                        { key: 'retard', label: '⏱️ Retard Cabinet' }
                      ].map((p) => {
                        const checked = demoSecPerms[p.key];
                        return (
                          <button
                            key={p.key}
                            type="button"
                            onClick={() => setDemoSecPerms((prev) => ({ ...prev, [p.key]: !prev[p.key] }))}
                            className={`px-3 py-2 rounded-xl border text-xs font-extrabold flex items-center justify-between cursor-pointer transition-all ${
                              checked
                                ? 'bg-teal-50 dark:bg-teal-950/50 border-[#00A896] text-[#00897B] dark:text-teal-300'
                                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400'
                            }`}
                          >
                            <span>{p.label}</span>
                            <Check className={`w-3.5 h-3.5 ${checked ? 'opacity-100' : 'opacity-20'}`} />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* ════ TAB 6: WHATSAPP & RETARD ════ */}
                {effectiveTab === 'whatsapp' && (
                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3.5">
                    <div className="text-xs font-black text-slate-800 dark:text-white">
                      Estimation de retard diffusée aux patients en direct :
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {[0, 15, 30, 45].map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setDemoDelayMins(m)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-black border cursor-pointer ${
                            demoDelayMins === m
                              ? 'bg-amber-500 text-white border-amber-500'
                              : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {m === 0 ? 'À l\'heure' : `+${m} min`}
                        </button>
                      ))}
                    </div>
                    <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs space-y-1">
                      <div className="font-black text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Aperçu Message WhatsApp Patient :</span>
                      </div>
                      <p className="text-slate-700 dark:text-slate-300">
                        « Bonjour Mehdi, votre RDV avec Dr. Amine Trabelsi est confirmé à 09:00. {demoDelayMins > 0 ? `Retard estimé au cabinet : +${demoDelayMins} min.` : 'Le cabinet fonctionne à l’heure.'} »
                      </p>
                    </div>
                  </div>
                )}

                {/* ════ TAB 7: CNAM & LIAISON ════ */}
                {effectiveTab === 'cnam' && (
                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-[#0086cd]">🏛️ Bulletin CNAM C1 · Code Conventionnel</span>
                      <span className="px-2 py-0.5 rounded-full bg-teal-50 text-[#00A896] text-[10px] font-black">100% Payé au cabinet</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                        <span className="text-[10px] text-slate-400 block">Filière</span>
                        <span className="font-black">Médecin de Famille / Privé</span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                        <span className="text-[10px] text-slate-400 block">Code Conventionnel</span>
                        <span className="font-black font-mono">TN-CNAM-40218</span>
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900 text-xs">
                      <span className="font-black text-sky-800 dark:text-sky-300 block mb-1">📨 Lettre de Liaison Confraternelle :</span>
                      <span className="text-slate-600 dark:text-slate-300">
                        Synthèse adressée au confrère avec motif, examens réalisés (ECG) et cachet du cabinet prête à imprimer.
                      </span>
                    </div>
                  </div>
                )}

              </div>
            </div>
          </div>
        </div>

        {/* Bottom CTA Card */}
        <div className="rounded-3xl p-6 sm:p-8 bg-gradient-to-r from-[#032b43] via-[#005f73] to-[#00A896] text-white flex flex-col md:flex-row items-center justify-between gap-4 shadow-xl">
          <div className="space-y-1 text-center md:text-start">
            <h3 className="text-lg sm:text-xl font-black">
              {isAr ? 'هل أنت مستعد لرقمنة عيادتك؟' : 'Prêt à moderniser votre cabinet sur Maw3idi ?'}
            </h3>
            <p className="text-xs sm:text-sm text-teal-100 font-medium">
              {isAr
                ? 'أنشئ حساب الطبيب في دقيقتين واستفد من الدعم الفني طوال أيام الأسبوع في تونس.'
                : 'Créez votre compte praticien en 2 minutes et bénéficiez d’un accompagnement 7j/7 en Tunisie.'}
            </p>
          </div>
          <Link
            to="/doctor/auth"
            className="px-6 py-3 rounded-2xl bg-white text-[#032b43] hover:bg-teal-50 font-black text-xs sm:text-sm shadow-lg flex items-center gap-2 shrink-0"
          >
            <span>{isAr ? 'إنشاء أو دخول فضاء الطبيب' : 'Accéder à l’Espace Praticien'}</span>
            {isAr ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
          </Link>
        </div>
      </main>
    </div>
  );
}
