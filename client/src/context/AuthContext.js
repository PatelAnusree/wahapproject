import { createContext, useContext, useState, useEffect, useCallback } from "react";
import API_URL from "../config";

const AuthContext = createContext(null);

const TOKEN_KEY = "wahap_token";

// ─── helpers ──────────────────────────────────────────────────────────────────

export const getToken = () => localStorage.getItem(TOKEN_KEY);

export const setToken = (token) => localStorage.setItem(TOKEN_KEY, token);

export const removeToken = () => localStorage.removeItem(TOKEN_KEY);

export const authHeaders = () => {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
};

// ─── provider ─────────────────────────────────────────────────────────────────

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);       // full user object from API
  const [loading, setLoading] = useState(true); // true while verifying token on mount

  // Fetch current user from /api/auth/me using stored token
  const refreshUser = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }

    try {
      const res = await fetch(`${API_URL}/api/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        // Token invalid or expired
        removeToken();
        setUser(null);
      } else {
        const data = await res.json();
        setUser(data.user);
      }
    } catch {
      // Network error — keep user logged in optimistically if token exists
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  // All tabs share one login. When it changes in another tab, follow it here too,
  // so the header and pages never show a different account than the one being used.
  useEffect(() => {
    const onStorage = (event) => {
      if (event.key === TOKEN_KEY || event.key === null) refreshUser();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [refreshUser]);

  /**
   * Call after successful login / signup.
   * Stores token and sets user state.
   */
  const login = useCallback((token, userData) => {
    setToken(token);
    setUser(userData);
  }, []);

  /**
   * Clears everything.
   */
  const logout = useCallback(() => {
    removeToken();
    setUser(null);
  }, []);

  const isLoggedIn = !!user;
  const role = user?.role || null; // "user" | "organizer" | "admin" | null

  return (
    <AuthContext.Provider value={{ user, loading, isLoggedIn, role, login, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
