import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import api from '../services/api';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    try {
      const cached = localStorage.getItem('sahatn_user') || localStorage.getItem('sahatn_doctor_user');
      return cached ? JSON.parse(cached) : null;
    } catch (e) {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem('sahatn_token') || null);
  // Instant boot: if we already have cached user OR no token at all, don't block UI on a spinner
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem('sahatn_token') && !(localStorage.getItem('sahatn_user') || localStorage.getItem('sahatn_doctor_user'))));
  const [pending2FA, setPending2FA] = useState(null); // { tempToken, user, role }

  // Monotonic session generation prevents stale in-flight getMe() calls from resurrecting a logged-out session
  const sessionGenRef = useRef(0);
  const skipNextMeTokenRef = useRef(null);

  const setAuthSession = useCallback((newUser, newToken) => {
    sessionGenRef.current += 1;
    if (newToken) {
      skipNextMeTokenRef.current = newToken;
      localStorage.setItem('sahatn_token', newToken);
      setToken(newToken);
    }
    if (newUser) {
      localStorage.setItem('sahatn_user', JSON.stringify(newUser));
      if (newUser.role === 'DOCTOR' || newUser.doctorId) {
        localStorage.setItem('sahatn_doctor_user', JSON.stringify(newUser));
        localStorage.setItem('sahatn_doctor_authenticated', 'true');
        sessionStorage.setItem('sahatn_doctor_authenticated', 'true');
        sessionStorage.setItem('sahatn_doctor_active_session', 'true');
        sessionStorage.removeItem('sahatn_doctor_session_locked');
        if (newUser.doctorId) {
          localStorage.setItem('sahatn_active_doctor_id', newUser.doctorId);
        }
      } else {
        localStorage.removeItem('sahatn_doctor_user');
        localStorage.removeItem('sahatn_doctor_authenticated');
        localStorage.removeItem('sahatn_active_doctor_id');
        sessionStorage.removeItem('sahatn_doctor_authenticated');
        sessionStorage.removeItem('sahatn_doctor_active_session');
      }
      setUser(newUser);
    }
    setLoading(false);
  }, []);

  const clearLocalAuth = useCallback(() => {
    localStorage.removeItem('sahatn_token');
    localStorage.removeItem('sahatn_user');
    localStorage.removeItem('sahatn_user_v2');
    localStorage.removeItem('sahatn_doctor_user');
    localStorage.removeItem('sahatn_doctor_authenticated');
    localStorage.removeItem('sahatn_active_doctor_id');
    sessionStorage.removeItem('sahatn_doctor_authenticated');
    sessionStorage.removeItem('sahatn_doctor_active_session');
    setToken(null);
    setUser(null);
    setPending2FA(null);
    setLoading(false);
  }, []);

  useEffect(() => {
    const gen = sessionGenRef.current;

    if (!token) {
      setLoading(false);
      return;
    }

    // Skip redundant /me round-trip right after fresh login/register/Google sign-in
    if (skipNextMeTokenRef.current && skipNextMeTokenRef.current === token) {
      skipNextMeTokenRef.current = null;
      setLoading(false);
      return;
    }

    let cancelled = false;
    async function initUser() {
      try {
        const res = await api.getMe();
        if (cancelled || gen !== sessionGenRef.current) return;
        if (res.success && res.user) {
          setUser(res.user);
          localStorage.setItem('sahatn_user', JSON.stringify(res.user));
          if (res.user.role === 'DOCTOR' || res.user.doctorId) {
            localStorage.setItem('sahatn_doctor_user', JSON.stringify(res.user));
            localStorage.setItem('sahatn_doctor_authenticated', 'true');
            sessionStorage.setItem('sahatn_doctor_authenticated', 'true');
            sessionStorage.setItem('sahatn_doctor_active_session', 'true');
            sessionStorage.removeItem('sahatn_doctor_session_locked');
          } else {
            localStorage.removeItem('sahatn_doctor_user');
            localStorage.removeItem('sahatn_doctor_authenticated');
            localStorage.removeItem('sahatn_active_doctor_id');
            sessionStorage.removeItem('sahatn_doctor_authenticated');
          }
        } else if (res?.status === 401 || res?.unauthorized) {
          clearLocalAuth();
        }
      } catch (err) {
        if (cancelled || gen !== sessionGenRef.current) return;
        // Only clear session on explicit 401/403 auth rejection — never kick out on brief network blips
        const status = err?.status || err?.response?.status;
        if (status === 401 || status === 403) {
          clearLocalAuth();
        } else {
          console.warn('[Auth] Background /me sync skipped (network):', err?.message || err);
        }
      } finally {
        if (!cancelled && gen === sessionGenRef.current) {
          setLoading(false);
        }
      }
    }
    initUser();
    return () => {
      cancelled = true;
    };
  }, [token, clearLocalAuth]);

  const login = async (emailOrUser, passwordOrToken) => {
    // Handle direct user session setting e.g. from onboarding finalization
    if (typeof emailOrUser === 'object' && emailOrUser !== null) {
      setAuthSession(emailOrUser, passwordOrToken);
      return { success: true, user: emailOrUser };
    }

    const res = await api.login({ email: emailOrUser, password: passwordOrToken });
    if (res.requires2FA) {
      setPending2FA({
        tempToken: res.tempToken,
        user: res.user,
        role: res.role,
        maskedEmail: res.maskedEmail
      });
      return { requires2FA: true };
    }

    if (res.success && res.token) {
      setAuthSession(res.user, res.token);
      return { success: true, user: res.user };
    }

    throw new Error(res.message || 'Échec de connexion');
  };

  const loginWithGoogle = async (googlePayload) => {
    const res = await api.googleLogin(googlePayload);
    if (res.success && res.token) {
      setAuthSession(res.user, res.token);
      return { success: true, user: res.user, isNewUser: res.isNewUser };
    }
    throw new Error(res.message || 'Échec de connexion avec Google');
  };

  const confirm2FA = async (code) => {
    if (!pending2FA) throw new Error('Aucune session 2FA en attente');
    const res = await api.verify2FA({
      tempToken: pending2FA.tempToken,
      code
    });

    if (res.success && res.token) {
      setAuthSession(res.user, res.token);
      setPending2FA(null);
      return { success: true, user: res.user };
    }
    throw new Error(res.message || 'Code 2FA invalide');
  };

  const cancel2FA = () => {
    setPending2FA(null);
  };

  const register = async (userData) => {
    const res = await api.register(userData);
    if (res.success && res.token) {
      setAuthSession(res.user, res.token);
      return { success: true, user: res.user };
    }
    return res;
  };

  const updateProfile = async (profileData) => {
    const res = await api.updateProfile(profileData);
    if (res.success && res.user) {
      setUser(res.user);
      localStorage.setItem('sahatn_user', JSON.stringify(res.user));
      return res;
    }
    throw new Error(res.message || 'Échec de mise à jour du profil');
  };

  // Bridge auth session to Flutter native shell for FCM push token registration
  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.Maw2idiAuth && typeof window.Maw2idiAuth.postMessage === 'function') {
        if (user && token) {
          window.Maw2idiAuth.postMessage(JSON.stringify({
            action: 'LOGIN',
            token,
            userId: user.uuid || user.id || null,
            role: user.role || 'PATIENT',
            doctorId: user.doctorId || user.doctor_id || null,
            lang: localStorage.getItem('sahatn_lang') || 'fr'
          }));
        }
      }
    } catch {
      // Ignore outside Flutter WebView
    }
  }, [user, token]);

  const logout = useCallback(() => {
    // 0ms INSTANT optimistic logout — never block UI waiting for server response!
    sessionGenRef.current += 1;
    skipNextMeTokenRef.current = null;
    const prevToken = token || localStorage.getItem('sahatn_token') || null;

    // 1. Notify Flutter native shell immediately
    try {
      if (typeof window !== 'undefined' && window.Maw2idiAuth && typeof window.Maw2idiAuth.postMessage === 'function') {
        window.Maw2idiAuth.postMessage(JSON.stringify({
          action: 'LOGOUT',
          token: prevToken
        }));
      }
    } catch {}

    // 2. Clear all local & React auth state synchronously (0ms)
    clearLocalAuth();

    // 3. Notify backend in the background (non-blocking, fire-and-forget)
    if (prevToken) {
      Promise.resolve(api.logout()).catch(() => {});
    }
  }, [token, clearLocalAuth]);

  return (
    <AuthContext.Provider value={{
      user,
      token,
      loading,
      isAuthenticated: !!user,
      role: user?.role || null,
      pending2FA,
      login,
      loginWithGoogle,
      setAuthSession,
      confirm2FA,
      cancel2FA,
      register,
      logout,
      updateProfile,
      setUser
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
export default AuthContext;
