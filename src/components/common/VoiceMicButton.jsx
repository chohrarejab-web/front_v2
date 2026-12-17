import React from 'react';
import { Mic, MicOff, Square } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useVoiceDictation } from '../../hooks/useVoiceDictation';

/**
 * Compact, modern Voice-to-Text dictation control for clinical textareas.
 * Designed for PC clinics (Chrome / Edge / Safari) with FR & AR toggle.
 */
export default function VoiceMicButton({
  value = '',
  onChange,
  compact = false,
  className = ''
}) {
  const { lang } = useLanguage();
  const isAr = lang === 'ar';
  const defaultSpeechLang = isAr ? 'ar-TN' : 'fr-FR';

  const {
    isSupported,
    isListening,
    error,
    dictationLang,
    toggle,
    switchLang
  } = useVoiceDictation({
    value,
    onChange,
    defaultLang: defaultSpeechLang
  });

  const errorText = (() => {
    if (!error) return '';
    if (error === 'permission-denied') {
      return isAr
        ? 'يرجى السماح بالوصول إلى الميكروفون في المتصفح.'
        : 'Autorisez le microphone dans les paramètres du navigateur.';
    }
    if (error === 'no-microphone') {
      return isAr ? 'لم يتم العثور على ميكروفون متصل.' : 'Aucun microphone détecté sur ce PC.';
    }
    if (error === 'network') {
      return isAr
        ? 'الخدمة الصوتية محجوبة في هذا المتصفح (جرب Chrome أو Edge).'
        : 'Dictée vocale bloquée par ce navigateur (utilisez Chrome ou Edge).';
    }
    if (error === 'unsupported') {
      return isAr
        ? 'المتصفح لا يدعم الإملاء الصوتي (استخدم Chrome أو Edge).'
        : 'Navigateur non compatible (utilisez Chrome ou Edge).';
    }
    return isAr ? 'تعذر تشغيل الإملاء الصوتي.' : 'Impossible de démarrer la dictée vocale.';
  })();

  const isDictatingAr = dictationLang.startsWith('ar');

  return (
    <div className={`inline-flex flex-col items-end gap-1 ${className}`}>
      <div className="inline-flex items-center gap-1.5">
        {/* Quick FR / AR dictation language pill */}
        {isSupported && (
          <button
            type="button"
            onClick={() => switchLang(isDictatingAr ? 'fr-FR' : 'ar-TN')}
            title={isAr ? 'تغيير لغة الإملاء الصوتي (فرنسية / عربية)' : 'Changer la langue de dictée (FR / AR)'}
            className="px-2 py-1 rounded-lg text-[10px] font-black tracking-wide border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:border-teal-400 hover:text-teal-700 dark:hover:text-teal-300 transition-colors cursor-pointer"
          >
            {isDictatingAr ? 'AR' : 'FR'}
          </button>
        )}

        {/* Main Mic / Stop button */}
        <button
          type="button"
          onClick={toggle}
          disabled={!isSupported}
          title={
            !isSupported
              ? (isAr ? 'استخدم Chrome أو Edge للإملاء الصوتي' : 'Utilisez Chrome ou Edge pour la dictée vocale')
              : isListening
                ? (isAr ? 'إيقاف الإملاء الصوتي' : 'Arrêter la dictée vocale')
                : (isAr ? 'الكتابة بالصوت (ميكروفون)' : 'Dicter par la voix (Micro)')
          }
          className={`inline-flex items-center gap-1.5 rounded-xl font-bold transition-all cursor-pointer select-none ${
            compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
          } ${
            !isSupported
              ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 border border-slate-200 dark:border-slate-700 cursor-not-allowed'
              : isListening
                ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-md shadow-rose-500/30 ring-2 ring-rose-300/60 animate-pulse'
                : 'bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/60 dark:hover:bg-teal-900/60 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800'
          }`}
        >
          {!isSupported ? (
            <MicOff className="w-3.5 h-3.5 shrink-0" />
          ) : isListening ? (
            <>
              <span className="w-2 h-2 rounded-full bg-white animate-ping" />
              <Square className="w-3 h-3 fill-current shrink-0" />
              <span>{isAr ? 'إيقاف...' : 'Écoute...'}</span>
            </>
          ) : (
            <>
              <Mic className="w-3.5 h-3.5 shrink-0" />
              <span>{isAr ? 'إملاء صوتي' : 'Dicter'}</span>
            </>
          )}
        </button>
      </div>

      {errorText && (
        <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 text-right max-w-xs">
          {errorText}
        </span>
      )}
    </div>
  );
}
