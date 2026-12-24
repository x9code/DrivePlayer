import { createContext, useState, useContext, useEffect, useCallback } from 'react';
import axios from '../utils/apiClient';

const AuthContext = createContext(null);
const API_BASE = import.meta.env.VITE_API_URL || '';

export const AuthProvider = ({ children, fallback = null }) => {
    const [user, setUser] = useState(null);
    const [token, setToken] = useState(() => localStorage.getItem('driveplayer_token'));
    const [loading, setLoading] = useState(true);

    const logout = useCallback(() => {
        const current = localStorage.getItem('driveplayer_token');
        if (current) {
            // Clear the HttpOnly browser media cookie server-side.
            axios.post(`${API_BASE}/api/auth/logout`, {}, {
                headers: { Authorization: 'Bearer ' + current }, timeout: 5000
            }).catch(() => {});
        }
        localStorage.removeItem('driveplayer_token');
        setToken(null);
        setUser(null);
    }, []);

    useEffect(() => {
        let cancelled = false;
        const controller = new AbortController();
        const verify = async () => {
            if (!token) {
                if (!cancelled) setLoading(false);
                return;
            }
            try {
                const res = await axios.get(`${API_BASE}/api/auth/me`, {
                    signal: controller.signal, timeout: 60000
                });
                if (!cancelled) setUser(res.data);
            } catch (err) {
                if (!cancelled && [401, 403, 404].includes(err.response?.status)) logout();
            } finally {
                if (!cancelled) setLoading(false);
            }
        };
        verify();
        // Refresh a short-lived media cookie for a visible, signed-in session.
        const timer = setInterval(() => {
            if (token && document.visibilityState === 'visible') verify();
        }, 30 * 60 * 1000);
        const onVisible = () => {
            if (token && document.visibilityState === 'visible') verify();
        };
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            cancelled = true;
            controller.abort();
            clearInterval(timer);
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, [token, logout]);

    const login = async (username, password) => {
        try {
            const res = await axios.post(`${API_BASE}/api/auth/login`, { username, password }, { timeout: 60000 });
            if (!res.data?.token || !res.data?.user) throw new Error('Invalid server response');
            localStorage.setItem('driveplayer_token', res.data.token);
            setToken(res.data.token);
            setUser(res.data.user);
            return { success: true };
        } catch (err) {
            return { success: false, error: err.response?.data?.error || 'Unable to sign in. Check the server and try again.' };
        }
    };

    const updateUser = data => setUser(previous => ({ ...previous, ...data }));

    return (
        <AuthContext.Provider value={{
            user, token, loading, login, logout, updateUser, isAuthenticated: !!user,
            // Account self-service is intentionally disabled in owner-only mode.
            deleteAccount: async () => ({ success: false, error: 'Owner account is managed by the server administrator' })
        }}>
            {loading ? fallback : children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => useContext(AuthContext);
