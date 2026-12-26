import React from 'react';
import { buildApiUrl } from '../../services/api';

function generateErrorRef() {
  return `ERR-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null, errorRef: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error, errorRef: generateErrorRef() };
  }

  componentDidCatch(error, errorInfo) {
    const errorRef = this.state.errorRef || generateErrorRef();
    if (import.meta.env.DEV) {
      console.error(`[ErrorBoundary][${errorRef}]`, error, errorInfo);
    }
    this.setState({ errorInfo, errorRef });

    const msg = error?.message || String(error);
    if (/failed to fetch dynamically imported module|importing a module script failed|error loading dynamically imported module/i.test(msg)) {
      const lastReload = Number(sessionStorage.getItem('sahatn_dyn_import_reloaded_at') || 0);
      if (!lastReload || (Date.now() - lastReload) > 15000) {
        sessionStorage.setItem('sahatn_dyn_import_reloaded_at', String(Date.now()));
        window.location.reload();
        return;
      }
    }

    // Silently report crash details to backend audit_logs (users never see code/stack traces)
    try {
      const payload = {
        errorRef,
        message: String(msg).slice(0, 400),
        stack: String(error?.stack || '').slice(0, 800),
        componentStack: String(errorInfo?.componentStack || '').slice(0, 800),
        url: typeof window !== 'undefined' ? window.location.pathname : ''
      };
      fetch(buildApiUrl('/api/client-errors'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true
      }).catch(() => {});
    } catch {}
  }

  handleReset = () => {
    sessionStorage.removeItem('sahatn_dyn_import_reloaded_at');
    this.setState({ hasError: false, error: null, errorInfo: null, errorRef: null });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      const isAr = typeof localStorage !== 'undefined' && localStorage.getItem('sahatn_lang') === 'ar';
      const showDevDetails = Boolean(import.meta.env.DEV);

      return (
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          className="min-h-[70vh] bg-slate-50 dark:bg-[#071322] flex items-center justify-center p-4"
        >
          <div className="max-w-lg w-full bg-white dark:bg-[#0c1a2e] rounded-3xl p-6 sm:p-8 shadow-2xl border border-slate-100 dark:border-slate-800 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-500 border border-amber-200 dark:border-amber-800 flex items-center justify-center text-2xl mx-auto font-black shadow-inner">
              ⚠️
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
              {isAr ? 'حدث خطأ غير متوقع' : 'Une erreur inattendue est survenue'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium leading-relaxed">
              {isAr
                ? 'واجهت الصفحة مشكلة مؤقتة في العرض. تم إرسال إشعار تقني تلقائي لفريقنا. يمكنك إعادة تحميل الصفحة أو العودة إلى الرئيسية.'
                : "La page a rencontré un problème temporaire d'affichage. Notre équipe technique a été notifiée automatiquement. Vous pouvez recharger la page ou revenir à l'accueil."}
            </p>

            {/* Support Reference Code (Zero code lines or stack traces exposed in production) */}
            {this.state.errorRef && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-[11px] font-mono font-bold text-slate-500 dark:text-slate-300">
                <span>{isAr ? 'مرجع الدعم:' : 'Réf :'}</span>
                <span className="text-[#00A896]">{this.state.errorRef}</span>
              </div>
            )}

            {/* Local Development ONLY — never rendered in production builds */}
            {showDevDetails && this.state.error && (
              <div className="text-left bg-rose-50/70 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-2xl p-3.5 space-y-2">
                <div className="text-xs font-mono font-bold text-rose-800 dark:text-rose-200 break-words">
                  {this.state.error.name ? `${this.state.error.name}: ` : ''}{this.state.error.message || String(this.state.error)}
                </div>
                {this.state.errorInfo?.componentStack && (
                  <details className="text-[11px] font-mono text-slate-600 dark:text-slate-400">
                    <summary className="cursor-pointer font-bold text-teal-600 dark:text-teal-400 select-none">
                      Détails techniques (Dev uniquement)
                    </summary>
                    <pre className="mt-2 p-2 bg-slate-900 text-slate-100 rounded-lg overflow-x-auto text-[10px] leading-tight max-h-48 whitespace-pre-wrap">
                      {this.state.errorInfo.componentStack}
                    </pre>
                  </details>
                )}
              </div>
            )}

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={this.handleReset}
                className="px-5 py-2.5 rounded-xl bg-[#0086cd] hover:bg-[#0074b3] text-white text-xs sm:text-sm font-bold shadow-md cursor-pointer transition-all active:scale-95"
              >
                {isAr ? 'إعادة تحميل الصفحة' : 'Recharger la page'}
              </button>
              <a
                href="/"
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-bold transition-all"
              >
                {isAr ? 'العودة إلى الرئيسية' : "Retour à l'accueil"}
              </a>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
