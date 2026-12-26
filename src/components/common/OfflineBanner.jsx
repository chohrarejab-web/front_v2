import React, { useEffect, useState } from 'react';
import { WifiOff, RefreshCw, CheckCircle2, CloudUpload } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { subscribeOfflineState, getOfflineState } from '../../utils/offlineStore';
import { syncOfflineQueue } from '../../services/api';

export default function OfflineBanner() {
  const [netState, setNetState] = useState(() => getOfflineState());
  const [showSyncedToast, setShowSyncedToast] = useState(false);
  const { lang } = useLanguage();
  const isAr = lang === 'ar';

  useEffect(() => {
    const unsub = subscribeOfflineState((next) => {
      setNetState(next);
    });
    const onSynced = (e) => {
      const count = e?.detail?.synced || 0;
      if (count > 0) {
        setShowSyncedToast(true);
        setTimeout(() => setShowSyncedToast(false), 4500);
      }
    };
    window.addEventListener('maw3idi:offline-synced', onSynced);
    return () => {
      unsub();
      window.removeEventListener('maw3idi:offline-synced', onSynced);
    };
  }, []);

  const handleManualSync = () => {
    syncOfflineQueue().catch(() => {});
  };

  // 1. Offline Mode Active (Amber)
  if (!netState.online) {
    return (
      <div className="sticky top-0 z-[100] w-full bg-amber-600 text-white text-xs font-bold py-2 px-4 flex flex-wrap items-center justify-center gap-2 shadow-md">
        <WifiOff className="w-4 h-4 shrink-0" />
        <span>
          {isAr
            ? 'وضع عدم الاتصال نشط — الجدول والملفات الأخيرة وطباعة PDF متاحة محلياً'
            : 'Mode Hors-Ligne actif — Agenda, dossiers récents et PDF disponibles localement'}
        </span>
        {netState.pendingCount > 0 && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/20 text-[11px] font-black">
            <CloudUpload className="w-3.5 h-3.5" />
            {isAr
              ? `${netState.pendingCount} عملية بانتظار المزامنة`
              : `${netState.pendingCount} action(s) en attente de synchronisation`}
          </span>
        )}
      </div>
    );
  }

  // 2. Back Online & Syncing / Pending Queue (Teal)
  if (netState.syncing || netState.pendingCount > 0) {
    return (
      <div className="sticky top-0 z-[100] w-full bg-[#007F73] text-white text-xs font-bold py-2 px-4 flex flex-wrap items-center justify-center gap-2.5 shadow-md">
        <RefreshCw className={`w-4 h-4 shrink-0 ${netState.syncing ? 'animate-spin' : ''}`} />
        <span>
          {netState.syncing
            ? (isAr
                ? `عادت الشبكة — جاري مزامنة ${netState.pendingCount} عملية مع الخادم...`
                : `Connexion rétablie — Synchronisation de ${netState.pendingCount} action(s) en cours...`)
            : (isAr
                ? `توجد ${netState.pendingCount} عملية محلية بانتظار المزامنة`
                : `${netState.pendingCount} action(s) hors-ligne en attente de synchronisation`)}
        </span>
        {!netState.syncing && (
          <button
            type="button"
            onClick={handleManualSync}
            className="px-2.5 py-0.5 rounded-full bg-white text-[#007F73] hover:bg-teal-50 text-[11px] font-black cursor-pointer transition-colors"
          >
            {isAr ? 'مزامنة الآن' : 'Synchroniser'}
          </button>
        )}
      </div>
    );
  }

  // 3. Sync Completed Confirmation (Emerald, auto-hides)
  if (showSyncedToast && netState.lastSyncedCount > 0) {
    return (
      <div className="sticky top-0 z-[100] w-full bg-emerald-600 text-white text-xs font-bold py-2 px-4 flex items-center justify-center gap-2 shadow-md animate-in fade-in duration-200">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span>
          {isAr
            ? `✓ تمت مزامنة ${netState.lastSyncedCount} عملية بنجاح مع الخادم`
            : `✓ ${netState.lastSyncedCount} action(s) hors-ligne synchronisée(s) avec succès`}
        </span>
      </div>
    );
  }

  return null;
}
