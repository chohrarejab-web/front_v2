import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X, Plus, Trash2, RefreshCw, BookmarkPlus, Star, Send, FileDown, Loader2, Pill
} from 'lucide-react';
import api from '../../services/api';
import { downloadQuickPrescriptionPdf } from '../../utils/medicalCertificatePdf';

const DEFAULT_PROTOCOLS = [
  {
    id: 'proto-grippe',
    name: 'Grippe / Syndrome Viral',
    drugs: [
      { name: 'Paracétamol 1g (Doliprane)', dose: '1 cp x 3/jour si fièvre', duration: '5 jours', moment: 'Toutes les 8h' },
      { name: 'Vitamine C 1000mg', dose: '1 cp effervescent/jour', duration: '10 jours', moment: 'Le matin' },
      { name: 'Sérum physiologique nasal', dose: '2 lavages/jour', duration: '5 jours', moment: 'Matin et soir' }
    ],
    advice: 'Hydratation abondante et repos. Reconsulter si fièvre persistante > 72h.'
  },
  {
    id: 'proto-hta',
    name: 'Protocole HTA (Renouvellement)',
    drugs: [
      { name: 'Amlodipine 5mg', dose: '1 cp / jour', duration: '3 mois', moment: 'Le matin' },
      { name: 'Valsartan 80mg', dose: '1 cp / jour', duration: '3 mois', moment: 'Le matin' }
    ],
    advice: 'Régime hyposodé, automesure tensionnelle 2x/semaine, contrôle dans 3 mois.'
  },
  {
    id: 'proto-angine',
    name: 'Angine / Infection ORL',
    drugs: [
      { name: 'Amoxicilline 1g', dose: '1 cp matin et soir', duration: '6 jours', moment: 'Au milieu des repas' },
      { name: 'Paracétamol 1g', dose: '1 cp si douleur/fièvre', duration: '5 jours', moment: 'Max 3g/jour' }
    ],
    advice: 'Bien terminer la durée complète du traitement antibiotique.'
  }
];

export default function QuickPrescriptionModal({
  isOpen,
  onClose,
  autoRenew = false,
  lastPrescription = null,
  patientName = 'Patient',
  patientId = null,
  patientPhone = '',
  doctorId = 'doc-1',
  doctorName = 'Médecin Praticien',
  doctorSpecialty = '',
  orderNumber = '14092',
  cabinetAddress = '',
  cabinetPhone = '',
  cabinetCity = 'Tunis',
  doctorSignature = null,
  doctorStamp = null,
  isAr = false,
  onPrescriptionSaved
}) {
  const protocolsKey = `maw3idi_doctor_rx_protocols_${doctorId || 'default'}`;

  const [protocols, setProtocols] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(protocolsKey) || 'null');
      if (Array.isArray(saved) && saved.length > 0) return saved;
    } catch {}
    return DEFAULT_PROTOCOLS;
  });

  const [drugs, setDrugs] = useState([
    { name: '', dose: '', duration: '7 jours', moment: '' }
  ]);
  const [medicalAdvice, setMedicalAdvice] = useState('');
  const [newProtocolName, setNewProtocolName] = useState('');
  const [showSaveProto, setShowSaveProto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  // Pre-fill when opened with 1-click Renew
  useEffect(() => {
    if (!isOpen) return;
    setStatusMsg('');
    if (autoRenew && lastPrescription && Array.isArray(lastPrescription.drugs) && lastPrescription.drugs.length > 0) {
      setDrugs(lastPrescription.drugs.map((d) => ({
        name: d.name || d.drug || '',
        dose: d.dose || d.posology || '',
        duration: d.duration || '1 mois',
        moment: d.moment || ''
      })));
      setMedicalAdvice(lastPrescription.medicalAdvice || '');
    } else {
      setDrugs([{ name: '', dose: '', duration: '7 jours', moment: '' }]);
      setMedicalAdvice('');
    }
  }, [isOpen, autoRenew, lastPrescription]);

  if (!isOpen || typeof document === 'undefined') return null;

  const applyLastPrescription = () => {
    if (!lastPrescription?.drugs?.length) return;
    setDrugs(lastPrescription.drugs.map((d) => ({
      name: d.name || d.drug || '',
      dose: d.dose || d.posology || '',
      duration: d.duration || '1 mois',
      moment: d.moment || ''
    })));
    setMedicalAdvice(lastPrescription.medicalAdvice || '');
    setStatusMsg(isAr ? '✓ تم نسخ آخر وصفة طبية للمريض بنجاح' : '✓ Dernière ordonnance clonée avec succès');
  };

  const applyProtocol = (proto) => {
    setDrugs((proto.drugs || []).map((d) => ({ ...d })));
    setMedicalAdvice(proto.advice || '');
    setStatusMsg(isAr ? `✓ تم تطبيق البروتوكول: ${proto.name}` : `✓ Protocole appliqué : ${proto.name}`);
  };

  const saveCurrentAsProtocol = () => {
    const validDrugs = drugs.filter((d) => d.name.trim());
    if (!newProtocolName.trim() || validDrugs.length === 0) return;
    const next = [
      {
        id: `proto-${Date.now()}`,
        name: newProtocolName.trim(),
        drugs: validDrugs,
        advice: medicalAdvice.trim()
      },
      ...protocols
    ];
    setProtocols(next);
    try {
      localStorage.setItem(protocolsKey, JSON.stringify(next));
    } catch {}
    setNewProtocolName('');
    setShowSaveProto(false);
    setStatusMsg(isAr ? '✓ تم حفظ البروتوكول في قائمتك السريعة' : '✓ Protocole enregistré dans vos favoris');
  };

  const deleteProtocol = (id) => {
    const next = protocols.filter((p) => p.id !== id);
    setProtocols(next);
    try {
      localStorage.setItem(protocolsKey, JSON.stringify(next));
    } catch {}
  };

  const updateDrug = (idx, field, val) => {
    setDrugs((prev) => prev.map((d, i) => (i === idx ? { ...d, [field]: val } : d)));
  };

  const addDrugRow = () => {
    setDrugs((prev) => [...prev, { name: '', dose: '', duration: '7 jours', moment: '' }]);
  };

  const removeDrugRow = (idx) => {
    setDrugs((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  };

  const handleSaveAndPdf = async (downloadPdf = true) => {
    const validDrugs = drugs.filter((d) => d.name.trim());
    if (validDrugs.length === 0) return;

    setSaving(true);
    setStatusMsg('');
    try {
      const todayIso = new Date().toISOString().slice(0, 10);
      const res = await api.createPrescription({
        patientId: patientId || `pat-${Date.now()}`,
        patientName,
        doctorId,
        doctorName,
        specialty: doctorSpecialty || 'Médecine Générale',
        cabinetAddress,
        cabinetPhone,
        medicalAdvice: medicalAdvice.trim(),
        date: todayIso,
        drugs: validDrugs
      });

      const created = res?.data || res?.prescription || {
        id: `ord-${Date.now()}`,
        drugs: validDrugs,
        medicalAdvice: medicalAdvice.trim(),
        date: todayIso
      };

      if (downloadPdf) {
        await downloadQuickPrescriptionPdf({
          prescriptionId: created.id,
          verifyUrl: `https://maw3iditn.com/verify/${created.qrHash || created.id}`,
          drugs: validDrugs,
          medicalAdvice: medicalAdvice.trim(),
          patientName,
          doctorName,
          doctorSpecialty,
          orderNumber,
          cabinetAddress,
          cabinetPhone,
          cabinetCity,
          doctorSignature,
          doctorStamp,
          isAr
        });
      }

      if (typeof onPrescriptionSaved === 'function') {
        onPrescriptionSaved(created);
      }
      onClose();
    } catch (err) {
      setStatusMsg(err?.message || (isAr ? 'حدث خطأ أثناء الحفظ.' : 'Erreur lors de l\'enregistrement.'));
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      onClick={() => !saving && onClose()}
      className="fixed inset-0 z-[9995] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-[#0c162d] rounded-3xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800 shadow-2xl"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 bg-gradient-to-r from-[#071a2b] to-[#005f73] text-white">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-white/15 flex items-center justify-center">
              <Pill className="w-5 h-5 text-teal-200" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black">
                {isAr ? 'وصفة طبية سريعة (دون مغادرة المكتب)' : 'Ordonnance Rapide (Bureau Docteur)'}
              </h3>
              <p className="text-[11px] text-teal-200 font-bold">
                {isAr ? `المريض: ${patientName}` : `Patient : ${patientName}`} · QR + PDF A4
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {/* 1-Click Renew Banner if patient has previous prescription */}
          {lastPrescription?.drugs?.length > 0 && (
            <div className="p-3 rounded-2xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 flex items-center justify-between gap-3 flex-wrap">
              <div className="text-xs">
                <p className="font-black text-teal-900 dark:text-teal-100 flex items-center gap-1.5">
                  <RefreshCw className="w-3.5 h-3.5 text-[#00A896]" />
                  <span>
                    {isAr
                      ? `آخر وصفة (${lastPrescription.date || ''}) — ${lastPrescription.drugs.length} أدوية`
                      : `Dernière ordonnance (${lastPrescription.date || ''}) — ${lastPrescription.drugs.length} médicament(s)`}
                  </span>
                </p>
                <p className="text-[11px] text-teal-700 dark:text-teal-300 mt-0.5 truncate max-w-md">
                  {lastPrescription.drugs.map((d) => d.name || d.drug).filter(Boolean).join(' · ')}
                </p>
              </div>
              <button
                type="button"
                onClick={applyLastPrescription}
                className="px-3.5 py-1.5 rounded-xl bg-[#00A896] hover:bg-[#008F80] text-white text-[11px] font-black flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{isAr ? 'تجديد بنقرة واحدة' : 'Renouveler en 1 clic'}</span>
              </button>
            </div>
          )}

          {/* Saved Doctor Protocols */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Star className="w-3.5 h-3.5 text-amber-500" />
                <span>{isAr ? 'بروتوكولاتي السريعة المحفوظة' : 'Mes Protocoles Rapides'}</span>
              </span>
              <button
                type="button"
                onClick={() => setShowSaveProto((v) => !v)}
                className="text-[11px] font-extrabold text-[#00A896] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>{isAr ? 'حفظ الحالية كبروتوكول' : 'Enregistrer comme protocole'}</span>
              </button>
            </div>

            {showSaveProto && (
              <div className="flex items-center gap-2 p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
                <input
                  type="text"
                  value={newProtocolName}
                  onChange={(e) => setNewProtocolName(e.target.value)}
                  placeholder={isAr ? 'اسم البروتوكول (مثال: بروتوكول سكري)' : 'Nom du protocole (ex: Protocole Diabète)...'}
                  className="flex-1 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                />
                <button
                  type="button"
                  onClick={saveCurrentAsProtocol}
                  className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-black cursor-pointer"
                >
                  {isAr ? 'حفظ' : 'Sauver'}
                </button>
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              {protocols.map((p) => (
                <div
                  key={p.id}
                  className="inline-flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => applyProtocol(p)}
                    className="px-2.5 py-1.5 text-[11px] font-extrabold text-slate-700 dark:text-slate-200 hover:bg-teal-50 dark:hover:bg-teal-950/50 hover:text-[#007F73] cursor-pointer transition-colors"
                  >
                    ⚡ {p.name} ({p.drugs?.length || 0})
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteProtocol(p.id)}
                    className="px-1.5 py-1.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                    title={isAr ? 'حذف البروتوكول' : 'Supprimer ce protocole'}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Drugs Editor */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-black text-slate-800 dark:text-slate-100">
                {isAr ? 'الأدوية والجرعات:' : 'Médicaments & Posologies :'}
              </label>
              <button
                type="button"
                onClick={addDrugRow}
                className="px-2.5 py-1 rounded-lg bg-teal-50 dark:bg-teal-950/50 text-[#007F73] dark:text-teal-300 text-[11px] font-black flex items-center gap-1 cursor-pointer hover:bg-teal-100"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isAr ? 'إضافة دواء' : 'Ajouter médicament'}</span>
              </button>
            </div>

            <div className="space-y-2">
              {drugs.map((d, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                >
                  <input
                    type="text"
                    value={d.name}
                    onChange={(e) => updateDrug(idx, 'name', e.target.value)}
                    placeholder={isAr ? 'اسم الدواء (مثال: Doliprane 1g)' : 'Médicament (ex: Doliprane 1g)'}
                    className="sm:col-span-5 px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                  />
                  <input
                    type="text"
                    value={d.dose}
                    onChange={(e) => updateDrug(idx, 'dose', e.target.value)}
                    placeholder={isAr ? 'الجرعة (مثال: 1×3/يوم)' : 'Posologie (ex: 1 cp x 2/j)'}
                    className="sm:col-span-4 px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-medium"
                  />
                  <input
                    type="text"
                    value={d.duration}
                    onChange={(e) => updateDrug(idx, 'duration', e.target.value)}
                    placeholder={isAr ? 'المدة' : 'Durée'}
                    className="sm:col-span-2 px-2.5 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => removeDrugRow(idx)}
                    disabled={drugs.length <= 1}
                    className="sm:col-span-1 p-2 rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-30 cursor-pointer flex items-center justify-center"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Medical Advice */}
          <div>
            <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1">
              {isAr ? 'نصائح وإرشادات للمريض (اختياري):' : 'Recommandations & Conseils (optionnel) :'}
            </label>
            <textarea
              rows={2}
              value={medicalAdvice}
              onChange={(e) => setMedicalAdvice(e.target.value)}
              placeholder={isAr ? 'أضف إرشادات المتابعة...' : 'Ex: Régime hyposodé, contrôle dans 1 mois...'}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-medium resize-none"
            />
          </div>

          {statusMsg && (
            <p className="text-xs font-bold text-[#007F73] dark:text-teal-300">{statusMsg}</p>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-end gap-2 bg-slate-50/70 dark:bg-slate-900/60">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
          >
            {isAr ? 'إلغاء' : 'Annuler'}
          </button>
          <button
            type="button"
            disabled={saving || !drugs.some((d) => d.name.trim())}
            onClick={() => handleSaveAndPdf(false)}
            className="px-4 py-2.5 rounded-xl text-xs font-black bg-[#0c2238] hover:bg-[#123354] text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5 text-teal-300" />
            <span>{isAr ? 'إرسال للمريض فقط' : 'Envoyer au Patient'}</span>
          </button>
          <button
            type="button"
            disabled={saving || !drugs.some((d) => d.name.trim())}
            onClick={() => handleSaveAndPdf(true)}
            className="px-5 py-2.5 rounded-xl text-xs font-black bg-[#00A896] hover:bg-[#008F80] text-white shadow-md shadow-teal-500/20 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
            <span>{isAr ? 'إرسال + تحميل PDF (QR)' : 'Envoyer & Télécharger PDF (QR)'}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
