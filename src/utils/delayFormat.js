/**
 * Shared delay formatting helpers across Doctor, Secretary, and Patient views.
 * Convention:
 *   0        -> On time (À l'heure)
 *  -1        -> Unspecified delay (Retard en cours, durée non précisée)
 *   1..1440  -> Exact delay in minutes
 */

export const UNSPECIFIED_DELAY = -1;

export function hasActiveDelay(minutes) {
  return minutes === UNSPECIFIED_DELAY || (typeof minutes === 'number' && minutes > 0);
}

export function isUnspecifiedDelay(minutes) {
  return minutes === UNSPECIFIED_DELAY;
}

/**
 * Formats a positive minute count as "+15 min", "+1h", "+1h 15", etc.
 */
export function formatDelayDuration(minutes, isAr = false, { compact = false } = {}) {
  if (minutes === UNSPECIFIED_DELAY) {
    return isAr ? 'تأخير (غير محدد)' : (compact ? 'Retard' : 'Retard en cours');
  }
  const m = Number(minutes) || 0;
  if (m <= 0) {
    return isAr ? 'في الموعد' : "À l'heure";
  }
  if (m >= 60) {
    const h = Math.floor(m / 60);
    const rem = m % 60;
    if (isAr) {
      return rem > 0 ? `+${h} س ${rem} دق` : `+${h} س`;
    }
    return rem > 0 ? `+${h}h ${String(rem).padStart(2, '0')}` : `+${h}h`;
  }
  if (isAr) {
    return `+${m} دق`;
  }
  return compact ? `+${m}m` : `+${m} min`;
}
