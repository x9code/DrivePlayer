import { useEffect, useRef, useState } from 'react';
import { IoAlertCircle, IoArrowBack, IoArrowForward, IoDiscOutline, IoEye, IoEyeOff } from 'react-icons/io5';
import { useAuth } from '../context/AuthContext';
import './auth-screen.css';

const emptyForm = { username: '', password: '' };

export default function AuthScreen() {
    const { login } = useAuth();
    const [mode, setMode] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [showPassword, setShowPassword] = useState(false);
    const [formData, setFormData] = useState(emptyForm);
    const initialAction = useRef(null);
    const signInButton = useRef(null);

    useEffect(() => {
        if (mode !== null || !initialAction.current) return;
        const button = signInButton;
        button.current?.focus();
    }, [mode]);

    const changeMode = nextMode => {
        if (nextMode && !mode) initialAction.current = nextMode;
        setMode(nextMode);
        setFormData(emptyForm);
        setError(null);
        setShowPassword(false);
    };

    const handleChange = event => {
        const { name, value } = event.currentTarget;
        setFormData(previous => ({ ...previous, [name]: value }));
        setError(null);
    };

    const handleSubmit = async event => {
        event.preventDefault();
        if (loading) return;
        const username = formData.username.trim();
        const password = formData.password;
        if (!username || !password) {
            setError('Enter your username and password.');
            return;
        }
        setLoading(true);
        setError(null);
        try {
            const result = await login(username, password);
            if (!result.success) setError(result.error);
        } catch {
            setError('Couldn’t reach DrivePlayer. Try again.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <main className="auth-landing">
            <div className="auth-landing-layout">
                <div className="auth-intro">
                    <div className="auth-brand">
                        <span><IoDiscOutline size={25} aria-hidden="true" /></span>
                        <strong>DrivePlayer</strong>
                    </div>
                    <h1>Your Drive.<br /><span>Your music.</span></h1>
                    <p>Stream your Google Drive library and follow along with synced lyrics.</p>
                </div>

                <section className="auth-access" aria-labelledby="auth-access-title">
                    {mode === null ? (
                        <div className="auth-panel-content" key="welcome">
                            <h2 id="auth-access-title">Start listening</h2>
                            <p>This is a private music library. Sign in with the owner account.</p>
                            <div className="auth-actions">
                                <button ref={signInButton} type="button" className="auth-button auth-button-primary" onClick={() => changeMode('sign-in')}>
                                    <span>Sign in</span><IoArrowForward size={20} aria-hidden="true" />
                                </button>

                            </div>
                        </div>
                    ) : (
                        <div className="auth-panel-content" key={mode}>
                            <button type="button" className="auth-back" onClick={() => changeMode(null)} disabled={loading}>
                                <IoArrowBack size={18} aria-hidden="true" /> Back
                            </button>
                            <h2 id="auth-access-title">Sign in</h2>
                            <form onSubmit={handleSubmit} aria-busy={loading}>
                                {error && (
                                    <div className="auth-error" role="alert">
                                        <IoAlertCircle size={18} aria-hidden="true" /> <span>{error}</span>
                                    </div>
                                )}
                                <div className="auth-field">
                                    <label htmlFor="auth-username">Username</label>
                                    <input autoFocus id="auth-username" name="username" type="text" autoComplete="username"
                                        autoCapitalize="none" spellCheck={false} required value={formData.username} onChange={handleChange} />
                                </div>
                                <div className="auth-field">
                                    <label htmlFor="auth-password">Password</label>
                                    <div className="auth-password">
                                        <input id="auth-password" name="password" type={showPassword ? 'text' : 'password'}
                                            autoComplete="current-password" required
                                            value={formData.password} onChange={handleChange} />
                                        <button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'}
                                            onClick={() => setShowPassword(previous => !previous)}>
                                            {showPassword ? <IoEyeOff size={20} aria-hidden="true" /> : <IoEye size={20} aria-hidden="true" />}
                                        </button>
                                    </div>
                                </div>
                                <button type="submit" className="auth-button auth-button-primary" disabled={loading}>
                                    <span>{loading ? 'Please wait…' : 'Sign in'}</span>
                                    {!loading && <IoArrowForward size={20} aria-hidden="true" />}
                                </button>
                            </form>

                        </div>
                    )}
                </section>
            </div>
        </main>
    );
}
