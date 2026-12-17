import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

const ThemeContext = createContext();

const syncDocumentTheme = (dark) => {
  const mode = dark ? 'dark' : 'light';
  if (dark) {
    document.documentElement.classList.add('dark');
    document.body?.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
    document.body?.classList.remove('dark');
  }
  // Explicitly lock color-scheme to the in-app preference so phone/OS dark mode never overrides light mode
  document.documentElement.style.colorScheme = mode;
  const csMeta = document.querySelector('meta[name="color-scheme"]');
  if (csMeta) csMeta.setAttribute('content', mode);
};

export const ThemeProvider = ({ children }) => {
  // Always default to light mode unless the user explicitly chose 'dark' inside the app.
  // Never inherit the phone/OS system prefers-color-scheme.
  const [isDark, setIsDark] = useState(() => {
    try {
      return localStorage.getItem('sahatn_theme') === 'dark';
    } catch (e) {
      return false;
    }
  });

  // Apply theme to DOM and persist to localStorage
  useEffect(() => {
    try {
      syncDocumentTheme(isDark);
      localStorage.setItem('sahatn_theme', isDark ? 'dark' : 'light');

      window.dispatchEvent(
        new CustomEvent('sahatn:themechange', { detail: { isDark, theme: isDark ? 'dark' : 'light' } })
      );
    } catch (e) {
      console.warn('Error applying theme:', e);
    }
  }, [isDark]);

  // Synchronize across browser tabs
  useEffect(() => {
    const handleStorage = (e) => {
      if (e.key === 'sahatn_theme') {
        setIsDark(e.newValue === 'dark');
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const toggleTheme = useCallback(() => {
    setIsDark((prev) => !prev);
  }, []);

  const setTheme = useCallback((theme) => {
    setIsDark(theme === 'dark');
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        isDark,
        theme: isDark ? 'dark' : 'light',
        toggleTheme,
        setTheme
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    // Fallback if rendered outside ThemeProvider
    const isDark = typeof document !== 'undefined' && (document.documentElement.classList.contains('dark') || localStorage.getItem('sahatn_theme') === 'dark');
    return {
      isDark,
      theme: isDark ? 'dark' : 'light',
      toggleTheme: () => {
        const next = !isDark;
        syncDocumentTheme(next);
        localStorage.setItem('sahatn_theme', next ? 'dark' : 'light');
      },
      setTheme: (t) => {
        const next = t === 'dark';
        syncDocumentTheme(next);
        localStorage.setItem('sahatn_theme', next ? 'dark' : 'light');
      }
    };
  }
  return context;
};

export default ThemeContext;

