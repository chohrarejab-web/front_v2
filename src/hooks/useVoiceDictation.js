import { useState, useEffect, useRef, useCallback } from 'react';

const getSpeechRecognitionCtor = () => {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
};

/**
 * Zero-dependency React hook for live continuous voice-to-text dictation
 * using the browser Web Speech API (Chrome, Edge, Safari).
 */
export function useVoiceDictation({
  value = '',
  onChange,
  defaultLang = 'fr-FR'
} = {}) {
  const [isListening, setIsListening] = useState(false);
  const [dictationLang, setDictationLang] = useState(defaultLang);
  const [interimText, setInterimText] = useState('');
  const [error, setError] = useState('');

  const recognitionRef = useRef(null);
  const baseTextRef = useRef('');
  const finalTranscriptRef = useRef('');
  const shouldKeepListeningRef = useRef(false);
  const latestValueRef = useRef(value);
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    latestValueRef.current = value || '';
  }, [value]);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    setDictationLang(defaultLang);
  }, [defaultLang]);

  const isSupported = Boolean(getSpeechRecognitionCtor());

  const stop = useCallback(() => {
    shouldKeepListeningRef.current = false;
    setIsListening(false);
    setInterimText('');
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
    }
  }, []);

  const start = useCallback((overrideLang) => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setError('unsupported');
      return;
    }

    setError('');
    const activeLang = overrideLang || dictationLang || 'fr-FR';

    // Stop any previous instance cleanly
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {}
    }

    baseTextRef.current = String(latestValueRef.current || '').trimEnd();
    finalTranscriptRef.current = '';
    shouldKeepListeningRef.current = true;

    const recognition = new Ctor();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = activeLang;

    recognition.onstart = () => {
      setIsListening(true);
      setError('');
    };

    recognition.onresult = (event) => {
      let newlyFinal = '';
      let currentInterim = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const transcript = (res[0]?.transcript || '').trim();
        if (!transcript) continue;
        if (res.isFinal) {
          newlyFinal += (newlyFinal ? ' ' : '') + transcript;
        } else {
          currentInterim += (currentInterim ? ' ' : '') + transcript;
        }
      }

      if (newlyFinal) {
        finalTranscriptRef.current = finalTranscriptRef.current
          ? `${finalTranscriptRef.current} ${newlyFinal}`
          : newlyFinal;
      }

      setInterimText(currentInterim);

      const spoken = [finalTranscriptRef.current, currentInterim].filter(Boolean).join(' ').trim();
      if (spoken && typeof onChangeRef.current === 'function') {
        const prefix = baseTextRef.current;
        const combined = prefix ? `${prefix} ${spoken}` : spoken;
        onChangeRef.current(combined);
      }
    };

    recognition.onerror = (event) => {
      const code = event?.error || 'unknown';
      if (code === 'aborted') return;
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        setError('permission-denied');
        shouldKeepListeningRef.current = false;
        setIsListening(false);
      } else if (code === 'audio-capture') {
        setError('no-microphone');
        shouldKeepListeningRef.current = false;
        setIsListening(false);
      } else if (code === 'network') {
        setError('network');
        shouldKeepListeningRef.current = false;
        setIsListening(false);
      } else if (code === 'no-speech') {
        // Ignore brief silence when continuous
      } else {
        setError('generic');
      }
    };

    recognition.onend = () => {
      setInterimText('');
      // Auto-resume if browser ended after a pause while user didn't click Stop
      if (shouldKeepListeningRef.current) {
        baseTextRef.current = String(latestValueRef.current || '').trimEnd();
        finalTranscriptRef.current = '';
        try {
          recognition.start();
        } catch {
          shouldKeepListeningRef.current = false;
          setIsListening(false);
        }
      } else {
        setIsListening(false);
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setError('generic');
      shouldKeepListeningRef.current = false;
      setIsListening(false);
    }
  }, [dictationLang]);

  const toggle = useCallback(() => {
    if (isListening) {
      stop();
    } else {
      start();
    }
  }, [isListening, start, stop]);

  const switchLang = useCallback((nextLang) => {
    setDictationLang(nextLang);
    if (isListening) {
      stop();
      setTimeout(() => start(nextLang), 120);
    }
  }, [isListening, start, stop]);

  useEffect(() => {
    return () => {
      shouldKeepListeningRef.current = false;
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.abort();
        } catch {}
      }
    };
  }, []);

  return {
    isSupported,
    isListening,
    interimText,
    error,
    dictationLang,
    start,
    stop,
    toggle,
    switchLang,
    clearError: () => setError('')
  };
}

export default useVoiceDictation;
