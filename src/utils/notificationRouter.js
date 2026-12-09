import { ENABLE_REVIEWS, ENABLE_TELECONSULTATION } from '../config/features';

const VALID_DOCTOR_TABS = new Set([
  'agenda',
  'caisse',
  'ehr',
  'cabinet',
  'whatsapp',
  'ordonnance',
  'cnam',
  'retard',
  'liaison',
  'reputation',
  'teleconsult',
  'abonnement'
]);

/**
 * Determine which Doctor Dashboard tab (or profile modal) a notification should open.
 */
export function resolveDoctorNotificationTarget(notif) {
  if (!notif) return { tab: 'agenda' };

  // 1. Respect explicit ?tab=... in actionUrl if valid
  if (typeof notif.actionUrl === 'string' && notif.actionUrl.includes('tab=')) {
    const match = notif.actionUrl.match(/[?&]tab=([a-z_-]+)/i);
    if (match && VALID_DOCTOR_TABS.has(match[1].toLowerCase())) {
      const tab = match[1].toLowerCase();
      if (tab === 'reputation' && !ENABLE_REVIEWS) return { tab: 'agenda' };
      if (tab === 'teleconsult' && !ENABLE_TELECONSULTATION) return { tab: 'agenda' };
      return { tab };
    }
  }

  const cat = String(notif.category || '').toLowerCase();
  const text = `${notif.title || ''} ${notif.message || ''}`.toLowerCase();

  // Reviews / Reputation
  if (cat === 'avis' || cat === 'review' || /avis|réputation|note|étoile|تقييم|رأي/.test(text)) {
    return { tab: ENABLE_REVIEWS ? 'reputation' : 'agenda' };
  }

  // Subscription / Offline Payments
  if (cat === 'subscription' || cat === 'payment' || cat === 'paiement' || /abonnement|paiement|reçu|facture abonnement|اشتراك|دفع|إيصال/.test(text)) {
    return { tab: 'abonnement' };
  }

  // Caisse / Revenue
  if (cat === 'caisse' || /caisse|recette|encaissement|صندوق|مداخيل/.test(text)) {
    return { tab: 'caisse' };
  }

  // CNAM
  if (cat === 'cnam' || /cnam|remboursement|كنام|استرجاع/.test(text)) {
    return { tab: 'cnam' };
  }

  // Delay / Retard
  if (cat === 'retard' || cat === 'delay' || /retard|décalage|تأخير/.test(text)) {
    return { tab: 'retard' };
  }

  // Ordonnance / Prescription
  if (cat === 'ordonnance' || cat === 'prescription' || /ordonnance|prescription|médicament|وصفة/.test(text)) {
    return { tab: 'ordonnance' };
  }

  // EHR / Medical documents
  if (cat === 'ehr' || cat === 'dossier' || cat === 'document' || /dossier médical|document médical|bilan|ehr|ملف طبي|تحليل/.test(text)) {
    return { tab: 'ehr' };
  }

  // Referral / Liaison letters
  if (cat === 'liaison' || cat === 'referral' || /liaison|confrère|orientation|إحالة/.test(text)) {
    return { tab: 'liaison' };
  }

  // WhatsApp
  if (cat === 'whatsapp' || /whatsapp|واتساب/.test(text)) {
    return { tab: 'whatsapp' };
  }

  // Settings / Cabinet / Profile / Schedule / Leave
  if (
    cat === 'cabinet' ||
    cat === 'settings' ||
    cat === 'profile' ||
    cat === 'profil' ||
    /paramètre|profil|cabinet|horaire|congé|tarif|photo|mot de passe|إعداد|ملف شخصي|عيادة|أوقات|إجازة|تعريفة|كلمة المرور/.test(text)
  ) {
    return { tab: 'cabinet' };
  }

  // Default: Appointments / Queue / Patient arrival / Urgence
  return { tab: 'agenda' };
}

/**
 * Determine full SPA route for any user role when clicking a notification.
 */
export function resolveNotificationRoute(notif, role = 'PATIENT') {
  const upperRole = String(role || notif?.space || 'PATIENT').toUpperCase();
  const cat = String(notif?.category || '').toLowerCase();
  const text = `${notif?.title || ''} ${notif?.message || ''}`.toLowerCase();

  if (upperRole === 'DOCTOR' || upperRole === 'PRATICIEN' || upperRole === 'SECRETARY' || notif?.space === 'doctor' || notif?.space === 'secretaire') {
    const { tab } = resolveDoctorNotificationTarget(notif);
    return `/doctor/dashboard?tab=${tab}`;
  }

  if (upperRole === 'ADMIN' || upperRole === 'SUPER_ADMIN' || notif?.space === 'admin') {
    if (cat === 'praticien' || /praticien|demande|dossier|طبيب/.test(text)) {
      return '/admin/dashboard?tab=demandes';
    }
    if (cat === 'payment' || /paiement|abonnement|دفع/.test(text)) {
      return '/admin/dashboard?tab=payments';
    }
    if (cat === 'system' || /sql|mysql|backup|sauvegarde/.test(text)) {
      return '/admin/dashboard?tab=sql';
    }
    return '/admin/dashboard';
  }

  // Patient space
  if (cat === 'ordonnance' || cat === 'prescription' || /ordonnance|prescription|وصفة/.test(text)) {
    return '/patient/dashboard?tab=prescriptions';
  }
  if (cat === 'ehr' || cat === 'document' || cat === 'dossier' || cat === 'sante' || /dossier|document|bilan|santé|ملف|تحليل/.test(text)) {
    return '/patient/dashboard?tab=ehr';
  }
  if (cat === 'settings' || cat === 'profile' || cat === 'profil' || /paramètre|profil|compte|mot de passe|إعداد|حساب|كلمة المرور/.test(text)) {
    return '/settings';
  }
  return '/patient/dashboard?tab=appointments';
}
