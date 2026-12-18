import React, { useState, useEffect, useMemo } from 'react';
import { UserCheck, Calendar, Bell, BellOff, Trash2, Send, Plus, Phone, ShieldCheck, CheckCircle2, Info } from 'lucide-react';
import { useLanguage } from '../../../context/LanguageContext';
import api from '../../../services/api';

function toIsoDate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatDisplayDate(iso, isAr = false) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return iso || '';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return isAr ? `${y}/${m}/${d}` : `${d}/${m}/${y}`;
}

export default function CabinetReplacementSection({
  doctorId = 'doc-1',
  doctorName = 'Dr. Selim Ben Ali',
  doctorSpecialty = '',
  onReplacementsChange
}) {
  const { lang } = useLanguage();
  const isAr = lang === 'ar';

  const todayIso = useMemo(() => toIsoDate(new Date()), []);

  const [replacements, setReplacements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [notifyingId, setNotifyingId] = useState(null);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  // Form state
  const [replacementName, setReplacementName] = useState('');
  const [specialty, setSpecialty] = useState(doctorSpecialty || '');
  const [phone, setPhone] = useState('');
  const [cnom, setCnom] = useState('');
  const [startDate, setStartDate] = useState(todayIso);
  const [endDate, setEndDate] = useState(todayIso);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [autoNotifyPatients, setAutoNotifyPatients] = useState(true);

  useEffect(() => {
    if (doctorSpecialty && !specialty) {
      setSpecialty(doctorSpecialty);
    }
  }, [doctorSpecialty]);

  const showBanner = (type, text) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback({ type: '', text: '' }), 6000);
  };

  const syncGlobalReplacement = (list, activeRep) => {
    setReplacements(list);
    onReplacementsChange?.(list, activeRep);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('sahatn:replacement-updated', {
        detail: { doctorId, replacements: list, activeReplacement: activeRep }
      }));
    }
  };

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    api.getDoctorReplacements(doctorId)
      .then((res) => {
        if (!mounted || !res) return;
        const list = Array.isArray(res.replacements) ? res.replacements : [];
        syncGlobalReplacement(list, res.activeReplacement || null);
      })
      .catch((err) => {
        console.warn('Could not load replacements:', err);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => { mounted = false; };
  }, [doctorId]);

  const applyQuickRange = (daysOffsetStart, durationDays) => {
    const start = new Date();
    start.setDate(start.getDate() + daysOffsetStart);
    const end = new Date(start);
    end.setDate(end.getDate() + durationDays);
    setStartDate(toIsoDate(start));
    setEndDate(toIsoDate(end));
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!replacementName.trim()) {
      showBanner('error', isAr ? 'يرجى إدخال اسم الطبيب المعوّض.' : 'Veuillez saisir le nom du médecin remplaçant.');
      return;
    }
    if (!startDate || !endDate || endDate < startDate) {
      showBanner('error', isAr ? 'تاريخ النهاية يجب أن يكون بعد تاريخ البداية.' : 'La date de fin doit être postérieure ou égale à la date de début.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.addDoctorReplacement(doctorId, {
        replacementName: replacementName.trim(),
        specialty: specialty.trim(),
        phone: phone.trim(),
        cnom: cnom.trim(),
        startDate,
        endDate,
        reason: reason.trim(),
        note: note.trim()
      });

      const list = Array.isArray(res?.replacements) ? res.replacements : [];
      syncGlobalReplacement(list, res?.activeReplacement || null);

      let notifySummary = '';
      if (autoNotifyPatients && res?.replacement) {
        try {
          const bRes = await api.broadcastReplacementCommunications({
            doctorId,
            doctorName,
            replacementName: res.replacement.replacementName,
            startDate: res.replacement.startDate,
            endDate: res.replacement.endDate,
            reason: res.replacement.reason
          });
          const count = bRes?.count || 0;
          notifySummary = count > 0
            ? (isAr ? ` وتم إعلام ${count} مريض عبر واتساب/SMS.` : ` ${count} patient(s) avec RDV informé(s) par WhatsApp/SMS.`)
            : (isAr ? ' (لا يوجد مرضى محجوزون في هذه الفترة حالياً).' : ' (Aucun RDV existant sur cette période pour le moment.)');
        } catch (bErr) {
          console.warn('Replacement broadcast warning:', bErr);
        }
      }

      showBanner(
        'success',
        (isAr
          ? `✓ تم تسجيل التعويض بواسطة ${res?.replacement?.replacementName || replacementName}.`
          : `✓ Remplacement par ${res?.replacement?.replacementName || replacementName} activé.`) + notifySummary
      );

      // Reset form fields except specialty
      setReplacementName('');
      setPhone('');
      setCnom('');
      setReason('');
      setNote('');
    } catch (err) {
      showBanner('error', err?.message || (isAr ? 'تعذر حفظ التعويض.' : "Impossible d'enregistrer le remplacement."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (repId) => {
    try {
      const res = await api.deleteDoctorReplacement(doctorId, repId);
      const list = Array.isArray(res?.replacements) ? res.replacements : replacements.filter(r => r.id !== repId);
      syncGlobalReplacement(list, res?.activeReplacement || null);
      showBanner('success', isAr ? '✓ تم إنهاء وحذف فترة التعويض.' : '✓ Période de remplacement annulée.');
    } catch (err) {
      showBanner('error', err?.message || (isAr ? 'تعذر الحذف.' : 'Erreur lors de la suppression.'));
    }
  };

  const handleManualNotify = async (rep) => {
    setNotifyingId(rep.id);
    try {
      const bRes = await api.broadcastReplacementCommunications({
        doctorId,
        doctorName,
        replacementName: rep.replacementName,
        startDate: rep.startDate,
        endDate: rep.endDate,
        reason: rep.reason
      });
      const count = bRes?.count || 0;
      showBanner(
        'success',
        count > 0
          ? (isAr ? `✓ تم إرسال إشعار التعويض إلى ${count} مريض.` : `✓ ${count} patient(s) informé(s) par WhatsApp & SMS.`)
          : (isAr ? 'ℹ️ لا يوجد مرضى لديهم موعد في هذه الفترة حالياً.' : 'ℹ️ Aucun patient avec un RDV confirmé sur cette période.')
      );
    } catch (err) {
      showBanner('error', isAr ? 'تعذر إرسال الإشعارات.' : "Erreur lors de l'envoi des notifications.");
    } finally {
      setNotifyingId(null);
    }
  };

  const reasonSuggestions = isAr
    ? ['مؤتمر طبي', 'عطلة سنوية', 'تكوين طبي', 'التزام عائلي']
    : ['Congrès médical', 'Congés annuels', 'Formation médicale', 'Absence exceptionnelle'];

  return (
    <div className="bg-white dark:bg-[#0c162d] rounded-3xl p-5 sm:p-7 border border-slate-100 dark:border-slate-800 shadow-xs space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center text-indigo-600 dark:text-indigo-300 shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
              {isAr ? 'الطبيب المعوّض / المناوب (Remplacement)' : 'Médecin Remplaçant au Cabinet'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
              {isAr
                ? 'أعلن عن طبيب معوّض أثناء غيابك حتى تبقى الاستشارات مفتوحة ويعرف المرضى ذلك مسبقاً.'
                : 'Désignez un confrère remplaçant pendant votre absence. Les patients sont informés automatiquement avant et lors de la réservation.'}
            </p>
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback.text && (
        <div className={`p-3.5 rounded-2xl border text-xs sm:text-sm font-bold flex items-center gap-2 animate-in fade-in duration-200 ${
          feedback.type === 'error'
            ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
            : 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
        }`}>
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Creation Form */}
      <form onSubmit={handleCreate} className="rounded-2xl bg-slate-50/70 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
            <Plus className="w-3.5 h-3.5 text-indigo-600" />
            {isAr ? 'برمجة تعويض جديد' : 'Programmer un Remplacement'}
          </span>

          {/* Quick date range pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => applyQuickRange(0, 0)}
              className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:border-indigo-400 cursor-pointer"
            >
              {isAr ? 'اليوم فقط' : "Aujourd'hui"}
            </button>
            <button
              type="button"
              onClick={() => applyQuickRange(1, 0)}
              className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:border-indigo-400 cursor-pointer"
            >
              {isAr ? 'غداً' : 'Demain'}
            </button>
            <button
              type="button"
              onClick={() => applyQuickRange(0, 5)}
              className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:border-indigo-400 cursor-pointer"
            >
              {isAr ? 'هذا الأسبوع (5 أيام)' : 'Cette semaine (5j)'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
              {isAr ? 'اسم الطبيب المعوّض *' : 'Nom du Médecin Remplaçant *'}
            </label>
            <input
              type="text"
              required
              value={replacementName}
              onChange={(e) => setReplacementName(e.target.value)}
              placeholder={isAr ? 'مثال: د. أمين بن يوسف' : 'Ex: Dr. Amine Ben Youssef'}
              className="w-full h-10 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
              {isAr ? 'تاريخ البداية *' : 'Date de début *'}
            </label>
            <input
              type="date"
              required
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                if (endDate < e.target.value) setEndDate(e.target.value);
              }}
              className="w-full h-10 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
              {isAr ? 'تاريخ النهاية *' : 'Date de fin *'}
            </label>
            <input
              type="date"
              required
              min={startDate}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full h-10 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
              {isAr ? 'الاختصاص (اختياري)' : 'Spécialité (optionnel)'}
            </label>
            <input
              type="text"
              value={specialty}
              onChange={(e) => setSpecialty(e.target.value)}
              placeholder={isAr ? 'طب عام / قلب...' : 'Ex: Cardiologie'}
              className="w-full h-10 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 text-xs sm:text-sm font-medium text-slate-900 dark:text-white outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
              {isAr ? 'رقم الهاتف أو عمادة الأطباء (اختياري)' : 'Téléphone / N° CNOM (optionnel)'}
            </label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder={isAr ? '+216 ...' : 'Ex: +216 98 000 000'}
              className="w-full h-10 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 text-xs sm:text-sm font-medium text-slate-900 dark:text-white outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
              {isAr ? 'رسالة مطمئنة للمرضى (اختياري)' : 'Note rassurante aux patients (optionnel)'}
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={isAr ? 'مقيم سابق بمستشفى شارل نيكول...' : 'Ex: Ancien résident CHU Charles Nicolle'}
              className="w-full h-10 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 text-xs sm:text-sm font-medium text-slate-900 dark:text-white outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        {/* Reason chips */}
        <div className="space-y-2">
          <span className="block text-[11px] font-bold text-slate-500 dark:text-slate-400">
            {isAr ? 'سبب الغياب (اختياري) :' : "Motif d'absence (optionnel) :"}
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {reasonSuggestions.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setReason((prev) => (prev === item ? '' : item))}
                className={`px-2.5 py-1 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                  reason === item
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                }`}
              >
                {item}
              </button>
            ))}
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={isAr ? 'أو اكتب سبباً آخر...' : 'Ou saisissez un motif...'}
              className="flex-1 min-w-[160px] h-8 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-xs font-medium text-slate-800 dark:text-white outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        {/* Bottom row: Auto-notify toggle + Submit */}
        <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setAutoNotifyPatients((v) => !v)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer self-start ${
              autoNotifyPatients
                ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
                : 'bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700'
            }`}
          >
            {autoNotifyPatients ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
            <span>
              {autoNotifyPatients
                ? (isAr ? 'إعلام المرضى المحجوزين تلقائياً (واتساب / SMS)' : 'Informer automatiquement les patients avec RDV (WhatsApp/SMS)')
                : (isAr ? 'حفظ بدون إرسال رسائل الآن' : 'Enregistrer sans envoyer de SMS/WhatsApp')}
            </span>
          </button>

          <button
            type="submit"
            disabled={submitting || !replacementName.trim()}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs sm:text-sm font-black shadow-xs inline-flex items-center justify-center gap-2 cursor-pointer active:scale-95 transition-all"
          >
            <UserCheck className="w-4 h-4" />
            <span>{submitting ? (isAr ? 'جارٍ الحفظ...' : 'Enregistrement...') : (isAr ? 'تفعيل الطبيب المعوّض' : 'Activer le Remplacement')}</span>
          </button>
        </div>
      </form>

      {/* Active & Scheduled Replacements List */}
      <div className="space-y-3">
        <h3 className="text-xs font-black uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-2">
          <Calendar className="w-3.5 h-3.5 text-indigo-500" />
          <span>{isAr ? 'فترات التعويض المسجلة' : 'Remplacements Actifs & Programmés'}</span>
          <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px]">
            {replacements.length}
          </span>
        </h3>

        {loading ? (
          <p className="text-xs text-slate-400">{isAr ? 'جارٍ التحميل...' : 'Chargement...'}</p>
        ) : replacements.length === 0 ? (
          <div className="p-5 rounded-2xl bg-slate-50/70 dark:bg-slate-900/40 border border-dashed border-slate-200 dark:border-slate-800 text-center space-y-1">
            <Info className="w-6 h-6 mx-auto text-slate-300 dark:text-slate-600" />
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
              {isAr ? 'لا يوجد طبيب معوّض مسجل حالياً' : 'Aucun remplacement programmé pour le moment'}
            </p>
            <p className="text-[11px] text-slate-400 dark:text-slate-500">
              {isAr ? 'أضف فترة تعويض أعلاه لإعلام مرضاك مسبقاً.' : 'Ajoutez une période ci-dessus pour informer vos patients en toute transparence.'}
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {replacements.map((rep) => {
              const isActive = rep.startDate <= todayIso && rep.endDate >= todayIso;
              const isPast = rep.endDate < todayIso;
              return (
                <div
                  key={rep.id}
                  className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    isActive
                      ? 'bg-indigo-50/70 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700'
                      : isPast
                        ? 'bg-slate-50/50 dark:bg-slate-900/30 border-slate-200/70 dark:border-slate-800 opacity-70'
                        : 'bg-white dark:bg-slate-900/60 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-black text-slate-900 dark:text-white">
                        🩺 {rep.replacementName}
                      </span>
                      {isActive ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300">
                          ● {isAr ? 'نشط حالياً' : 'En cours'}
                        </span>
                      ) : isPast ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 dark:bg-slate-800 text-slate-500">
                          {isAr ? 'منتهي' : 'Terminé'}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300">
                          📅 {isAr ? 'مبرمج' : 'À venir'}
                        </span>
                      )}
                    </div>

                    <div className="text-xs font-bold text-indigo-700 dark:text-indigo-300">
                      {rep.startDate === rep.endDate
                        ? (isAr ? `يوم ${formatDisplayDate(rep.startDate, true)}` : `Le ${formatDisplayDate(rep.startDate)}`)
                        : (isAr
                          ? `من ${formatDisplayDate(rep.startDate, true)} إلى ${formatDisplayDate(rep.endDate, true)}`
                          : `Du ${formatDisplayDate(rep.startDate)} au ${formatDisplayDate(rep.endDate)}`)}
                      {rep.specialty ? ` · ${rep.specialty}` : ''}
                    </div>

                    {(rep.reason || rep.note || rep.phone) && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-1">
                        {rep.reason && <span>📌 {rep.reason}</span>}
                        {rep.note && <span>💬 {rep.note}</span>}
                        {rep.phone && (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="w-3 h-3" /> {rep.phone}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!isPast && (
                      <button
                        type="button"
                        disabled={notifyingId === rep.id}
                        onClick={() => handleManualNotify(rep)}
                        className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                        title={isAr ? 'إرسال تذكير للمرضى المحجوزين' : 'Notifier les patients ayant un RDV sur cette période'}
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{notifyingId === rep.id ? '...' : (isAr ? 'إعلام المرضى' : 'Notifier patients')}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDelete(rep.id)}
                      className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-400 cursor-pointer transition-colors"
                      title={isAr ? 'حذف / إنهاء التعويض' : 'Supprimer / Arrêter le remplacement'}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
