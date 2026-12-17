/**
 * Logical working-hours validation for Tunisian medical cabinets.
 * Enforces coherent morning, lunch break, and afternoon ranges.
 */

export function timeToMinutes(t) {
  if (!t || typeof t !== 'string' || !/^\d{2}:\d{2}$/.test(t.trim())) return null;
  const [h, m] = t.trim().split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export function validateDaySchedule(d, isAr = false) {
  if (!d || !d.isWork) return [];

  const errors = [];
  const hasPause = Boolean(
    d.pauseEnd && d.pauseStart && d.pauseStart !== 'Sans coupure' && d.pauseStart !== '--'
  );
  const hasAprem = Boolean(
    d.apremEnd && d.apremStart && d.apremStart !== 'Après-midi fermé' && d.apremStart !== '--'
  );

  const mStart = timeToMinutes(d.matinStart);
  const mEnd = timeToMinutes(d.matinEnd);

  // 1. Plage Matin: début 06:00–12:00, fin > début (≤ 14:00 si après-midi, ≤ 16:00 si séance continue)
  if (mStart === null || mEnd === null) {
    errors.push(isAr ? 'فترة الصباح غير مكتملة.' : 'Plage matin incomplète.');
  } else {
    if (mStart < 6 * 60 || mStart > 12 * 60) {
      errors.push(
        isAr
          ? 'بداية الصباح يجب أن تكون بين 06:00 و 12:00.'
          : 'Début du matin doit être entre 06:00 et 12:00.'
      );
    }
    const maxMatinEnd = hasAprem ? 14 * 60 : 16 * 60;
    if (mEnd > maxMatinEnd) {
      errors.push(
        isAr
          ? `نهاية الصباح لا تتجاوز ${hasAprem ? '14:00' : '16:00'}.`
          : `Fin du matin ne doit pas dépasser ${hasAprem ? '14:00' : '16:00'}.`
      );
    }
    if (mEnd <= mStart + 29) {
      errors.push(
        isAr
          ? 'نهاية الصباح يجب أن تكون بعد البداية بـ 30 دقيقة على الأقل.'
          : 'La fin du matin doit être au moins 30 min après le début.'
      );
    }
  }

  // 2. Pause Déjeuner: entre 11:00 et 16:30, après la fin du matin, fin > début
  const pStart = hasPause ? timeToMinutes(d.pauseStart) : null;
  const pEnd = hasPause ? timeToMinutes(d.pauseEnd) : null;
  if (hasPause) {
    if (pStart === null || pEnd === null) {
      errors.push(isAr ? 'أوقات استراحة الغداء غير مكتملة.' : 'Pause déjeuner incomplète.');
    } else {
      if (pStart < 11 * 60 || pStart > 15 * 60 + 30) {
        errors.push(
          isAr
            ? 'بداية استراحة الغداء يجب أن تكون بين 11:00 و 15:30.'
            : 'La pause déjeuner doit débuter entre 11:00 et 15:30.'
        );
      }
      if (mEnd !== null && pStart < mEnd) {
        errors.push(
          isAr
            ? 'استراحة الغداء لا يمكن أن تبدأ قبل نهاية الصباح.'
            : 'La pause déjeuner ne peut pas commencer avant la fin du matin.'
        );
      }
      if (pEnd <= pStart || pEnd > 16 * 60 + 30) {
        errors.push(
          isAr
            ? 'نهاية الاستراحة يجب أن تكون بعد بدايتها ولا تتجاوز 16:30.'
            : 'Fin de pause invalide (doit être après le début et ≤ 16:30).'
        );
      }
    }
  }

  // 3. Plage Après-Midi: début 12:00–19:00, ≥ fin matin & ≥ fin pause, fin > début et ≤ 22:00
  const aStart = hasAprem ? timeToMinutes(d.apremStart) : null;
  const aEnd = hasAprem ? timeToMinutes(d.apremEnd) : null;
  if (hasAprem) {
    if (aStart === null || aEnd === null) {
      errors.push(isAr ? 'فترة بعد الظهر غير مكتملة.' : 'Plage après-midi incomplète.');
    } else {
      if (aStart < 12 * 60 || aStart > 19 * 60) {
        errors.push(
          isAr
            ? 'بداية بعد الظهر يجب أن تكون بين 12:00 و 19:00.'
            : "Le début d'après-midi doit être entre 12:00 et 19:00."
        );
      }
      if (mEnd !== null && aStart < mEnd) {
        errors.push(
          isAr
            ? 'فترة بعد الظهر لا يمكن أن تبدأ قبل نهاية الصباح.'
            : "L'après-midi ne peut pas débuter avant la fin du matin."
        );
      }
      if (pEnd !== null && aStart < pEnd) {
        errors.push(
          isAr
            ? 'فترة بعد الظهر لا يمكن أن تبدأ قبل نهاية استراحة الغداء.'
            : "L'après-midi ne peut pas débuter avant la fin de la pause déjeuner."
        );
      }
      if (aEnd <= aStart + 29) {
        errors.push(
          isAr
            ? 'نهاية بعد الظهر يجب أن تكون بعد البداية بـ 30 دقيقة على الأقل.'
            : "La fin d'après-midi doit être au moins 30 min après le début."
        );
      }
      if (aEnd > 22 * 60) {
        errors.push(
          isAr
            ? 'نهاية بعد الظهر لا تتجاوز 22:00.'
            : "La fin d'après-midi ne doit pas dépasser 22:00."
        );
      }
    }
  }

  return errors;
}

export function validateWeeklySchedule(days = [], isAr = false) {
  const byDay = {};
  let firstError = null;
  for (const d of days) {
    const errs = validateDaySchedule(d, isAr);
    if (errs.length > 0) {
      byDay[d.key] = errs;
      if (!firstError) {
        firstError = `${d.label || d.key} : ${errs[0]}`;
      }
    }
  }
  return {
    valid: Object.keys(byDay).length === 0,
    byDay,
    firstError
  };
}
