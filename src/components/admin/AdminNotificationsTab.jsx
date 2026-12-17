import React, { useState, useEffect, useCallback } from 'react';
import {
  Send, Mail, MessageSquare, Clock, RefreshCw, Copy, Trash2,
  FlaskConical, CheckCircle2, AlertTriangle, FileText, Users, Sparkles
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useSocket } from '../../context/SocketContext';
import api from '../../services/api';

const TEMPLATES = {
  rappel_rdv: {
    label: '⏰ Rappel de Consultation RDV',
    title: '[Rappel RDV] Votre consultation approche sur Maw3idi',
    message: 'Bonjour, nous vous rappelons votre rendez-vous médical prévu prochainement. Pensez à vérifier votre horaire et votre position en salle d\'attente sur Maw3idi.'
  },
  praticien_valide: {
    label: '🩺 Annonce Praticiens & Cabinets',
    title: '[Maw3idi Pro] Nouvelles fonctionnalités pour votre cabinet',
    message: 'Cher(e) Docteur, votre espace praticien Maw3idi a été mis à jour avec la salle d\'attente en temps réel et les ordonnances sécurisées QR.'
  },
  alerte_securite: {
    label: '🛡️ Sécurité & Protection INPDP',
    title: '[Sécurité Maw3idi] Protection de votre compte santé',
    message: 'Pour votre sécurité (conformité INPDP), vérifiez régulièrement vos informations de contact et ne partagez jamais vos codes de vérification.'
  },
  campagne_vaccin: {
    label: '📢 Campagne Santé Publique',
    title: '[Santé Publique] Campagne de prévention & vaccination',
    message: 'Maw3idi vous informe de l\'ouverture de la campagne de vaccination saisonnière. Prenez rendez-vous en un clic auprès des médecins conventionnés.'
  }
};

export default function AdminNotificationsTab({ onRefresh }) {
  const { t } = useLanguage();
  const { socket } = useSocket();

  // Stats, providers, doctors & campaign history from MySQL
  const [loading, setLoading] = useState(true);
  const [kpis, setKpis] = useState({
    totalCampaigns: 0,
    totalSent: 0,
    totalDelivered: 0,
    totalOpened: 0,
    totalClicked: 0,
    totalFailed: 0,
    deliveryRate: 0,
    emailOpenRate: 0,
    pushClickRate: 0,
    failureRate: 0
  });
  const [providers, setProviders] = useState({
    pushConfigured: true,
    emailConfigured: false,
    emailProvider: 'SIMULATED',
    whatsappConfigured: false
  });
  const [doctors, setDoctors] = useState([]);
  const [governorates, setGovernorates] = useState([]);
  const [campaigns, setCampaigns] = useState([]);

  // Composer state
  const [template, setTemplate] = useState('campagne_vaccin');
  const [channels, setChannels] = useState({ push: true, whatsapp: false, email: true });
  const [targetRole, setTargetRole] = useState('patients');
  const [targetGovernorate, setTargetGovernorate] = useState('all');
  const [targetDoctorId, setTargetDoctorId] = useState('all');
  const [triggerState, setTriggerState] = useState('active');
  const [scheduledAt, setScheduledAt] = useState('');

  const [campaignTitle, setCampaignTitle] = useState(TEMPLATES.campagne_vaccin.title);
  const [campaignMessage, setCampaignMessage] = useState(TEMPLATES.campagne_vaccin.message);

  // Audience estimate state
  const [estimate, setEstimate] = useState({ count: 0, breakdown: { patients: 0, doctors: 0, withEmail: 0, withPhone: 0 } });
  const [estimating, setEstimating] = useState(false);

  // Preview & action states
  const [previewMode, setPreviewMode] = useState('push'); // push | whatsapp | email
  const [sending, setSending] = useState(false);
  const [testing, setTesting] = useState(false);
  const [feedback, setFeedback] = useState(null); // { type: 'success' | 'error', text }
  const [liveProgress, setLiveProgress] = useState(null); // { campaignId, status, sent, total, delivered, failed }

  const showFeedback = (type, text) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 5000);
  };

  const fetchCampaignStats = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.getCampaignStats();
      if (res?.success) {
        if (res.kpis) setKpis(res.kpis);
        if (res.providers) {
          setProviders(res.providers);
          setChannels(prev => ({
            ...prev,
            email: prev.email && res.providers.emailConfigured ? true : prev.email,
            whatsapp: res.providers.whatsappConfigured ? prev.whatsapp : false
          }));
        }
        if (Array.isArray(res.doctors)) setDoctors(res.doctors);
        if (Array.isArray(res.governorates)) setGovernorates(res.governorates);
        if (Array.isArray(res.campaigns)) setCampaigns(res.campaigns);
      }
    } catch (err) {
      console.warn('[AdminNotificationsTab] fetch stats error:', err?.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCampaignStats();
  }, [fetchCampaignStats]);

  // Live audience estimator whenever targeting filters change
  useEffect(() => {
    let active = true;
    setEstimating(true);
    const timer = setTimeout(async () => {
      try {
        const res = await api.estimateCampaignAudience({
          targetRole,
          targetGovernorate,
          targetDoctorId,
          triggerState
        });
        if (active && res?.success) {
          setEstimate({
            count: res.count || 0,
            breakdown: res.breakdown || { patients: 0, doctors: 0, withEmail: 0, withPhone: 0 }
          });
        }
      } catch {
        // ignore transient error
      } finally {
        if (active) setEstimating(false);
      }
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [targetRole, targetGovernorate, targetDoctorId, triggerState]);

  // Real-time Socket.io progress listener
  useEffect(() => {
    if (!socket) return;
    const handleProgress = (data) => {
      if (!data?.campaignId) return;
      if (data.status === 'COMPLETED' || data.status === 'FAILED') {
        setLiveProgress(null);
        fetchCampaignStats(true);
      } else {
        setLiveProgress(data);
      }
    };
    socket.on('campaign:progress', handleProgress);
    return () => {
      socket.off('campaign:progress', handleProgress);
    };
  }, [socket, fetchCampaignStats]);

  const handleTemplateChange = (tmplKey) => {
    setTemplate(tmplKey);
    const tpl = TEMPLATES[tmplKey];
    if (tpl) {
      setCampaignTitle(tpl.title);
      setCampaignMessage(tpl.message);
    }
  };

  const handleTestOnMyAccount = async () => {
    if (!campaignTitle.trim() || !campaignMessage.trim()) {
      showFeedback('error', 'Veuillez saisir un titre et un message avant de tester.');
      return;
    }
    setTesting(true);
    try {
      const res = await api.sendTestCampaign({
        title: campaignTitle.trim(),
        message: campaignMessage.trim(),
        channels: {
          push: channels.push,
          email: channels.email
        }
      });
      if (res?.success) {
        showFeedback('success', res.message || 'Test envoyé sur votre compte administrateur.');
      } else {
        showFeedback('error', res?.message || 'Échec de l\'envoi du test.');
      }
    } catch (err) {
      showFeedback('error', err?.message || 'Erreur lors du test.');
    } finally {
      setTesting(false);
    }
  };

  const handleSendCampaign = async () => {
    if (!campaignTitle.trim() || !campaignMessage.trim()) {
      showFeedback('error', 'Le titre et le message de la campagne sont requis.');
      return;
    }
    if (!channels.push && !channels.email && !channels.whatsapp) {
      showFeedback('error', 'Sélectionnez au moins un canal de diffusion.');
      return;
    }
    if (estimate.count === 0) {
      showFeedback('error', 'Aucun destinataire ne correspond à vos filtres actuels.');
      return;
    }

    setSending(true);
    try {
      const res = await api.sendCampaign({
        title: campaignTitle.trim(),
        message: campaignMessage.trim(),
        channels,
        targetRole,
        targetGovernorate,
        targetDoctorId,
        triggerState,
        scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : null
      });
      if (res?.success) {
        showFeedback('success', res.message || 'Campagne lancée avec succès !');
        setScheduledAt('');
        await fetchCampaignStats(true);
        if (onRefresh) onRefresh();
      } else {
        showFeedback('error', res?.message || 'Impossible de lancer la campagne.');
      }
    } catch (err) {
      showFeedback('error', err?.message || 'Erreur lors du lancement de la campagne.');
    } finally {
      setSending(false);
    }
  };

  const handleDuplicateCampaign = (c) => {
    setCampaignTitle(c.title || '');
    setCampaignMessage(c.message || '');
    setChannels({
      push: Boolean(c.channels?.push),
      email: Boolean(c.channels?.email),
      whatsapp: Boolean(c.channels?.whatsapp && providers.whatsappConfigured)
    });
    setTargetRole(c.targetRole || 'all');
    setTargetGovernorate(c.targetGovernorate || 'all');
    setTargetDoctorId(c.targetDoctorId || 'all');
    setTriggerState(c.triggerState || 'active');
    setScheduledAt('');
    showFeedback('success', 'Campagne chargée dans le créateur. Vous pouvez la modifier et la relancer.');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteCampaign = async (id) => {
    try {
      const res = await api.deleteCampaign(id);
      if (res?.success) {
        setCampaigns(prev => prev.filter(c => c.id !== id));
        fetchCampaignStats(true);
        showFeedback('success', 'Campagne supprimée de l\'historique.');
      }
    } catch (err) {
      showFeedback('error', err?.message || 'Erreur lors de la suppression.');
    }
  };

  const nowTime = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const nowDate = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

  const statusBadge = (status) => {
    const map = {
      COMPLETED: { label: 'Terminée', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800' },
      SENDING: { label: 'En cours...', cls: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800 animate-pulse' },
      SCHEDULED: { label: 'Planifiée', cls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800' },
      QUEUED: { label: 'En file', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800' },
      FAILED: { label: 'Échec', cls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800' }
    };
    const cfg = map[status] || map.QUEUED;
    return (
      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black border ${cfg.cls}`}>
        {cfg.label}
      </span>
    );
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">

      {/* ════════ HERO CARD ════════ */}
      <div className="bg-gradient-to-r from-[#0086CD] to-[#00A896] text-white rounded-3xl p-6 sm:p-7 relative overflow-hidden shadow-md">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span className="inline-block bg-white/15 text-teal-50 text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider mb-2">
              {t('admin_notif_hero_badge', 'SUPER ADMIN CONSOLE • MOTEUR RÉEL')}
            </span>
            <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight flex items-center gap-2">
              <span>📢</span>
              <span>{t('admin_notif_hero_title', 'Centre de Notifications Multi–Canal & Campagnes')}</span>
            </h1>
            <p className="text-xs sm:text-sm text-white/90 mt-1 max-w-2xl leading-relaxed">
              {t('admin_notif_hero_desc', "Créez, testez, planifiez et déployez des campagnes multi-canaux réelles (Push FCM/In-App, Email Resend, WhatsApp) avec ciblage MySQL en direct.")}
            </p>
          </div>

          <div className="flex items-center gap-2 self-start md:self-center">
            <button
              type="button"
              onClick={() => fetchCampaignStats()}
              className="bg-white/15 hover:bg-white/25 text-white font-bold text-xs px-3.5 py-2.5 rounded-xl flex items-center gap-1.5 transition-all cursor-pointer active:scale-95"
              title="Actualiser les statistiques"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </button>
            <button
              type="button"
              onClick={() => handleTemplateChange('campagne_vaccin')}
              className="bg-white/95 hover:bg-white text-slate-800 font-extrabold text-xs px-4 py-2.5 rounded-xl flex items-center gap-2 transition-all cursor-pointer shadow-sm active:scale-95 whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5 text-[#00A896]" />
              <span>{t('admin_notif_load_template', 'Charger Modèle')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ════════ LIVE FEEDBACK / PROGRESS BANNERS ════════ */}
      {feedback && (
        <div className={`rounded-2xl px-4 py-3 text-xs font-bold flex items-center gap-2.5 border shadow-xs ${
          feedback.type === 'success'
            ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800'
            : 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800'
        }`}>
          {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {liveProgress && (
        <div className="bg-white dark:bg-[#0c162d] rounded-2xl p-4 border border-teal-200 dark:border-teal-800 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-xs font-extrabold text-slate-800 dark:text-white">
            <span className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#00A896] animate-spin" />
              Envoi en cours par lots asynchrones...
            </span>
            <span className="text-[#00A896]">
              {liveProgress.sent || 0} / {liveProgress.total || 0} ({liveProgress.total ? Math.round(((liveProgress.sent || 0) / liveProgress.total) * 100) : 0}%)
            </span>
          </div>
          <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#0086CD] to-[#00A896] transition-all duration-300"
              style={{ width: `${liveProgress.total ? Math.min(100, Math.round(((liveProgress.sent || 0) / liveProgress.total) * 100)) : 5}%` }}
            />
          </div>
        </div>
      )}

      {/* ════════ 4 REAL-TIME STAT CARDS ROW ════════ */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">

        {/* Card 1: Campagnes & Messages Envoyés */}
        <div className="bg-white dark:bg-[#0c162d] rounded-2xl p-5 border border-slate-100 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase text-slate-400 tracking-wider">
              {t('admin_notif_stat_campaigns', 'MESSAGES ENVOYÉS')}
            </span>
            <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full">
              {kpis.totalCampaigns} camp.
            </span>
          </div>
          <p className="text-3xl font-black text-slate-900 dark:text-white mt-2">
            {kpis.totalSent.toLocaleString('fr-FR')}
          </p>
          <p className="text-xs font-bold text-emerald-600 mt-1 flex items-center gap-1">
            <span>✓</span> {kpis.deliveryRate}% {t('admin_notif_stat_delivered', 'Délivrés')} ({kpis.totalDelivered})
          </p>
        </div>

        {/* Card 2: Taux Ouverture Email */}
        <div className="bg-white dark:bg-[#0c162d] rounded-2xl p-5 border border-slate-100 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase text-slate-400 tracking-wider">
              {t('admin_notif_stat_open_rate', "OUVERTURE EMAIL")}
            </span>
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
              providers.emailConfigured
                ? 'text-teal-700 bg-teal-50 dark:bg-teal-950/60 dark:text-teal-300'
                : 'text-slate-500 bg-slate-100 dark:bg-slate-800'
            }`}>
              {providers.emailConfigured ? 'Resend Live' : 'Hors-ligne'}
            </span>
          </div>
          <p className="text-3xl font-black text-slate-900 dark:text-white mt-2">
            {kpis.emailOpenRate}%
          </p>
          <p className="text-xs font-medium text-slate-400 mt-1">
            {kpis.totalOpened} ouvertures suivies
          </p>
        </div>

        {/* Card 3: Tap Push & Deep Links */}
        <div className="bg-white dark:bg-[#0c162d] rounded-2xl p-5 border border-slate-100 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase text-slate-400 tracking-wider">
              {t('admin_notif_stat_push_tap', 'CLICS PUSH & IN-APP')}
            </span>
            <span className="text-[10px] font-bold text-amber-600 bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 rounded-full">
              FCM + WS
            </span>
          </div>
          <p className="text-3xl font-black text-slate-900 dark:text-white mt-2">
            {kpis.pushClickRate}%
          </p>
          <p className="text-xs text-slate-400 mt-1 font-medium">
            {kpis.totalClicked} clics enregistrés
          </p>
        </div>

        {/* Card 4: Échecs & Rebounds */}
        <div className="bg-white dark:bg-[#0c162d] rounded-2xl p-5 border border-slate-100 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase text-slate-400 tracking-wider">
              {t('admin_notif_stat_failures', 'ÉCHECS & REBONDS')}
            </span>
            <span className="text-[10px] font-bold text-rose-600 bg-rose-50 dark:bg-rose-950/60 px-2 py-0.5 rounded-full">
              MySQL
            </span>
          </div>
          <p className="text-3xl font-black text-rose-500 mt-2">
            {kpis.totalFailed}
          </p>
          <p className="text-xs text-slate-400 mt-1 font-medium">
            {kpis.failureRate}% {t('admin_notif_stat_gateway_err', 'taux d\'erreur')}
          </p>
        </div>

      </div>

      {/* ════════ TWO COLUMNS: CREATOR & LIVE MOBILE PREVIEW ════════ */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

        {/* LEFT COLUMN (7 COLS): CRÉATEUR DE CAMPAGNES */}
        <div className="lg:col-span-7 bg-white dark:bg-[#0c162d] rounded-3xl p-6 sm:p-7 border border-slate-100 dark:border-slate-800 shadow-xs space-y-5">

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                {t('admin_notif_composer_title', '1. Créateur de Campagnes Multi–Canal')}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {t('admin_notif_composer_sub', 'Composez, ciblez sur MySQL et prévisualisez en temps réel.')}
              </p>
            </div>

            <select
              value={template}
              onChange={(e) => handleTemplateChange(e.target.value)}
              className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 outline-none cursor-pointer focus:border-[#00A896]"
            >
              {Object.entries(TEMPLATES).map(([key, tpl]) => (
                <option key={key} value={key}>{tpl.label}</option>
              ))}
            </select>
          </div>

          {/* Section: Canaux de Diffusion */}
          <div>
            <span className="text-[11px] font-black text-slate-400 uppercase tracking-wider block mb-2.5">
              {t('admin_notif_channels_title', 'CANAUX DE DIFFUSION')}
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                {
                  key: 'push',
                  label: 'Push Mobile & In-App',
                  badge: 'Actif',
                  available: true
                },
                {
                  key: 'email',
                  label: 'Email Santé (Resend)',
                  badge: providers.emailConfigured ? 'Actif' : 'Hors-ligne',
                  available: providers.emailConfigured
                },
                {
                  key: 'whatsapp',
                  label: 'WhatsApp Business',
                  badge: providers.whatsappConfigured ? 'Actif' : 'À configurer',
                  available: providers.whatsappConfigured
                }
              ].map((c) => {
                const isSelected = Boolean(channels[c.key]);
                return (
                  <button
                    key={c.key}
                    type="button"
                    disabled={!c.available}
                    onClick={() => setChannels(prev => ({ ...prev, [c.key]: !prev[c.key] }))}
                    className={`p-3 rounded-2xl border text-left transition-all flex flex-col gap-1.5 ${
                      !c.available
                        ? 'bg-slate-50/70 dark:bg-slate-900/50 border-slate-200/70 dark:border-slate-800 text-slate-400 opacity-75 cursor-not-allowed'
                        : isSelected
                          ? 'bg-teal-50 dark:bg-teal-950/60 border-teal-300 dark:border-teal-700 text-teal-900 dark:text-teal-100 shadow-xs cursor-pointer'
                          : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500 cursor-pointer hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className={`w-4 h-4 rounded-md flex items-center justify-center text-[10px] font-black ${
                        isSelected && c.available ? 'bg-[#00A896] text-white' : 'border border-slate-300 dark:border-slate-700'
                      }`}>
                        {isSelected && c.available ? '✓' : ''}
                      </span>
                      <span className={`text-[9px] font-black px-2 py-0.5 rounded-full uppercase ${
                        c.available
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300'
                          : 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300'
                      }`}>
                        {c.badge}
                      </span>
                    </div>
                    <span className="text-xs font-extrabold">{c.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Section: 2. Segmentation d'Audience Réelle (MySQL) */}
          <div>
            <span className="text-[11px] font-black text-slate-400 uppercase tracking-wider block mb-2.5">
              {t('admin_notif_audience_title', "2. SEGMENTATION D'AUDIENCE RÉELLE (MYSQL)")}
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] font-bold text-slate-400 block mb-1">Rôle Cible</label>
                <select
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 outline-none focus:border-[#00A896]"
                >
                  <option value="patients">Patients uniquement</option>
                  <option value="doctors">Médecins & Praticiens</option>
                  <option value="all">Tous les utilisateurs</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-400 block mb-1">Gouvernorat (24 Wilayas)</label>
                <select
                  value={targetGovernorate}
                  onChange={(e) => setTargetGovernorate(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 outline-none focus:border-[#00A896]"
                >
                  <option value="all">Toute la Tunisie (24 gouvernorats)</option>
                  {governorates.map(g => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-400 block mb-1">Cabinet / Praticien</label>
                <select
                  value={targetDoctorId}
                  onChange={(e) => setTargetDoctorId(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 outline-none focus:border-[#00A896]"
                >
                  <option value="all">Tous les cabinets ({doctors.length})</option>
                  {doctors.map(d => (
                    <option key={d.id} value={d.id}>
                      {d.name}{d.specialty ? ` — ${d.specialty}` : ''}{d.governorate ? ` (${d.governorate})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-400 block mb-1">Déclencheur d'État</label>
                <select
                  value={triggerState}
                  onChange={(e) => setTriggerState(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 outline-none focus:border-[#00A896]"
                >
                  <option value="active">Comptes Actifs</option>
                  <option value="rdv_tomorrow">RDV confirmé dans les 24h</option>
                  <option value="inactive_30d">Inactifs depuis &gt; 30 jours</option>
                  <option value="all">Tous les statuts</option>
                </select>
              </div>
            </div>
          </div>

          {/* Form inputs */}
          <div className="space-y-3">
            <div>
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                Titre de la Campagne & Sujet Email
              </label>
              <input
                type="text"
                value={campaignTitle}
                onChange={(e) => setCampaignTitle(e.target.value)}
                maxLength={180}
                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-800 dark:text-white outline-none focus:border-[#00A896]"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                Message Push / Email / Contenu
              </label>
              <textarea
                value={campaignMessage}
                onChange={(e) => setCampaignMessage(e.target.value)}
                rows={3}
                maxLength={1500}
                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 text-xs font-medium text-slate-800 dark:text-white outline-none focus:border-[#00A896]"
              />
            </div>

            {/* Optional Scheduler */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-3.5 py-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
                <Clock className="w-4 h-4 text-[#0086CD]" />
                <span>Planifier l'envoi (optionnel)</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="datetime-local"
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                  className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 outline-none focus:border-[#00A896]"
                />
                {scheduledAt && (
                  <button
                    type="button"
                    onClick={() => setScheduledAt('')}
                    className="text-[11px] font-bold text-slate-400 hover:text-rose-500 cursor-pointer"
                  >
                    Effacer
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Audience Count + Test & Deploy Buttons */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-medium">
              <Users className="w-4 h-4 text-[#00A896] shrink-0" />
              <div>
                <span>Audience réelle : </span>
                <strong className="text-slate-900 dark:text-white">
                  {estimating ? '...' : `${estimate.count} destinataire${estimate.count > 1 ? 's' : ''}`}
                </strong>
                {!estimating && estimate.count > 0 && (
                  <span className="block text-[10px] text-slate-400">
                    {estimate.breakdown.patients} patient(s) · {estimate.breakdown.doctors} médecin(s) · {estimate.breakdown.withEmail} email(s)
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleTestOnMyAccount}
                disabled={testing || sending}
                className="bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-extrabold text-xs px-4 py-2.5 rounded-xl flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 disabled:opacity-50"
              >
                <FlaskConical className="w-3.5 h-3.5 text-[#0086CD]" />
                <span>{testing ? 'Envoi test...' : 'Tester sur mon compte'}</span>
              </button>

              <button
                type="button"
                onClick={handleSendCampaign}
                disabled={sending || estimate.count === 0}
                className="bg-gradient-to-r from-[#0086CD] to-[#00A896] hover:opacity-95 text-white font-extrabold text-xs px-5 py-2.5 rounded-xl shadow-sm flex items-center gap-2 transition-all cursor-pointer active:scale-95 disabled:opacity-50"
              >
                {scheduledAt ? <Clock className="w-3.5 h-3.5" /> : <Send className="w-3.5 h-3.5 rtl:rotate-180" />}
                <span>
                  {sending
                    ? 'Déploiement...'
                    : scheduledAt
                      ? 'Planifier la Campagne'
                      : 'Déployer la Campagne'}
                </span>
              </button>
            </div>
          </div>

        </div>

        {/* RIGHT COLUMN (5 COLS): LIVE MOBILE PREVIEW */}
        <div className="lg:col-span-5 bg-white dark:bg-[#0c162d] rounded-3xl p-6 border border-slate-100 dark:border-slate-800 shadow-xs flex flex-col items-center">

          <div className="w-full flex items-center justify-between pb-4 mb-4 border-b border-slate-100 dark:border-slate-800">
            <span className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              <span>APERÇU EN DIRECT</span>
            </span>

            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900 p-0.5 rounded-xl text-xs font-bold">
              {[
                { id: 'push', label: 'PUSH' },
                { id: 'email', label: 'EMAIL' },
                { id: 'whatsapp', label: 'WA' }
              ].map(mode => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setPreviewMode(mode.id)}
                  className={`px-2.5 py-1 rounded-lg uppercase text-[10px] font-black transition-all cursor-pointer ${
                    previewMode === mode.id
                      ? 'bg-[#00A896] text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>

          {/* Smartphone Mockup */}
          <div className="w-68 sm:w-72 bg-slate-950 rounded-[44px] p-3 shadow-2xl border-4 border-slate-800 relative">
            <div className="bg-gradient-to-b from-slate-900 via-slate-900 to-[#052e3a] rounded-[36px] overflow-hidden p-4 min-h-[460px] text-white flex flex-col justify-between relative">
              <div>
                <div className="flex items-center justify-between text-[11px] font-bold px-2 pt-1 text-slate-300">
                  <span>{nowTime}</span>
                  <div className="w-20 h-4 bg-black rounded-full mx-auto"></div>
                  <span>5G</span>
                </div>

                {previewMode === 'push' && (
                  <>
                    <div className="text-center mt-6">
                      <span className="text-[10px] text-slate-400 block font-medium capitalize">{nowDate}</span>
                      <span className="text-4xl font-extralight tracking-tight block mt-0.5">{nowTime}</span>
                    </div>

                    <div className="mt-8 bg-white/95 backdrop-blur-md text-slate-900 rounded-2xl p-3.5 shadow-xl border border-white/20">
                      <div className="flex items-center justify-between text-[11px] pb-1.5 border-b border-slate-200/70">
                        <div className="flex items-center gap-1.5 font-black tracking-tight">
                          <span className="w-4 h-4 rounded-md bg-gradient-to-r from-[#0086CD] to-[#00A896] text-white text-[9px] flex items-center justify-center font-black">M</span>
                          <span>MAW3IDI</span>
                        </div>
                        <span className="text-[10px] text-slate-400">maintenant</span>
                      </div>
                      <div className="mt-2 text-xs">
                        <h4 className="font-extrabold text-slate-900 text-xs leading-snug break-words">
                          {campaignTitle || 'Titre de la campagne'}
                        </h4>
                        <p className="text-[11px] text-slate-600 mt-1 leading-relaxed break-words">
                          {campaignMessage || 'Contenu de votre notification...'}
                        </p>
                      </div>
                    </div>
                  </>
                )}

                {previewMode === 'email' && (
                  <div className="mt-5 bg-white text-slate-900 rounded-2xl overflow-hidden shadow-xl">
                    <div className="bg-gradient-to-r from-[#0086CD] to-[#00A896] px-3.5 py-3 text-white">
                      <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider opacity-90">
                        <Mail className="w-3 h-3" />
                        <span>Maw3idi Santé</span>
                      </div>
                      <h4 className="font-black text-xs mt-1 leading-snug break-words">
                        {campaignTitle || 'Sujet de l\'email'}
                      </h4>
                    </div>
                    <div className="p-3.5 text-[11px] text-slate-600 leading-relaxed space-y-2.5">
                      <p className="font-semibold text-slate-800">Bonjour,</p>
                      <p className="break-words">{campaignMessage || 'Contenu de l\'email...'}</p>
                      <div className="pt-1">
                        <span className="inline-block bg-[#00A896] text-white font-bold text-[10px] px-3 py-1.5 rounded-lg">
                          Ouvrir Maw3idi
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {previewMode === 'whatsapp' && (
                  <div className="mt-5 space-y-3">
                    <div className="flex items-center gap-2 bg-[#075E54] rounded-xl px-3 py-2">
                      <span className="w-6 h-6 rounded-full bg-[#25D366] text-white flex items-center justify-center text-[11px] font-black">M</span>
                      <div>
                        <p className="text-[11px] font-extrabold leading-tight">Maw3idi Officiel</p>
                        <p className="text-[9px] text-emerald-200">Compte professionnel vérifié</p>
                      </div>
                    </div>
                    <div className="bg-[#DCF8C6] text-slate-900 rounded-2xl rounded-tl-none p-3 shadow-md text-[11px] leading-relaxed">
                      <p className="font-extrabold text-slate-900 mb-1 break-words">*{campaignTitle || 'Titre'}*</p>
                      <p className="text-slate-700 break-words">{campaignMessage || 'Message WhatsApp...'}</p>
                      <span className="block text-right text-[9px] text-slate-500 mt-1">{nowTime} ✓✓</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-6 pb-1 text-center">
                <div className="w-28 h-1 bg-white/40 rounded-full mx-auto"></div>
              </div>
            </div>
          </div>

        </div>

      </div>

      {/* ════════ CAMPAIGN HISTORY TABLE (MYSQL) ════════ */}
      <div className="bg-white dark:bg-[#0c162d] rounded-3xl p-6 border border-slate-100 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#00A896]" />
              <span>Historique des Campagnes ({campaigns.length})</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Suivi persistant MySQL des campagnes envoyées, planifiées et de leurs performances réelles.
            </p>
          </div>
        </div>

        {campaigns.length === 0 ? (
          <div className="text-center py-10 px-4 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-dashed border-slate-200 dark:border-slate-800">
            <p className="text-sm font-bold text-slate-600 dark:text-slate-300">Aucune campagne enregistrée pour le moment</p>
            <p className="text-xs text-slate-400 mt-1">
              Utilisez « Tester sur mon compte » puis « Déployer la Campagne » pour lancer votre première diffusion réelle.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] font-black uppercase tracking-wider text-slate-400">
                  <th className="py-3 pr-3">Campagne</th>
                  <th className="py-3 px-3">Canaux</th>
                  <th className="py-3 px-3">Ciblage</th>
                  <th className="py-3 px-3">Statut</th>
                  <th className="py-3 px-3 text-right">Envoyés</th>
                  <th className="py-3 px-3 text-right">Ouverts</th>
                  <th className="py-3 px-3 text-right">Clics</th>
                  <th className="py-3 px-3 text-right">Échecs</th>
                  <th className="py-3 pl-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {campaigns.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors">
                    <td className="py-3.5 pr-3 max-w-[260px]">
                      <p className="font-extrabold text-slate-900 dark:text-white truncate">{c.title}</p>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">{c.message}</p>
                      <span className="text-[10px] text-slate-400">
                        {c.scheduledAt && c.status === 'SCHEDULED'
                          ? `Prévue le ${new Date(c.scheduledAt).toLocaleString('fr-FR')}`
                          : new Date(c.createdAt).toLocaleString('fr-FR')}
                      </span>
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="flex flex-wrap gap-1">
                        {c.channels?.push && (
                          <span className="px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 text-[10px] font-black">Push</span>
                        )}
                        {c.channels?.email && (
                          <span className="px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 text-[10px] font-black">Email</span>
                        )}
                        {c.channels?.whatsapp && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-black">WA</span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-3 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      <span className="capitalize">{c.targetRole === 'patients' ? 'Patients' : c.targetRole === 'doctors' ? 'Médecins' : 'Tous'}</span>
                      {c.targetGovernorate && c.targetGovernorate !== 'all' && (
                        <span className="block text-[10px] text-slate-400">{c.targetGovernorate}</span>
                      )}
                    </td>
                    <td className="py-3.5 px-3">{statusBadge(c.status)}</td>
                    <td className="py-3.5 px-3 text-right font-extrabold text-slate-800 dark:text-white">
                      {c.sentCount || 0} <span className="text-[10px] font-medium text-slate-400">/ {c.audienceCount || 0}</span>
                    </td>
                    <td className="py-3.5 px-3 text-right font-bold text-sky-600">{c.openedCount || 0}</td>
                    <td className="py-3.5 px-3 text-right font-bold text-teal-600">{c.clickedCount || 0}</td>
                    <td className="py-3.5 px-3 text-right font-bold text-rose-500">{c.failedCount || 0}</td>
                    <td className="py-3.5 pl-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDuplicateCampaign(c)}
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                          title="Dupliquer dans le créateur"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCampaign(c.id)}
                          className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900/60 text-rose-600 cursor-pointer"
                          title={c.status === 'SCHEDULED' ? 'Annuler la campagne' : 'Supprimer'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

    </div>
  );
}
