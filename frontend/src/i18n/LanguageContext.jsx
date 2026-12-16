import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import API_BASE_URL from '../config';
import { useAuth } from '../context/AuthContext';
import hi from './hi';

// To add a language: add it here, add its words in a file like hi.js, and add its
// code to LANGUAGES in backend/utils/messages.js (with the alert texts).
export const LANGUAGES = [
    { code: 'en', label: 'English', short: 'EN' },
    { code: 'hi', label: 'हिन्दी', short: 'हिं' },
];
const words = { hi };

// The language being shown, for helpers that run outside React (date formats)
const shown = { lang: 'en' };
export const uiLocale = () => (shown.lang === 'hi' ? 'hi-IN' : undefined);

const fill = (text, vars) => (vars ? text.replace(/\{(\w+)\}/g, (_, key) => (vars[key] ?? `{${key}}`)) : text);

const LanguageContext = createContext({ lang: 'en', setLang: () => {}, available: false, t: fill });
export const useT = () => useContext(LanguageContext);

// English text is the key: anything without a translation simply stays in English.
// Only patients (and visitors) get a language choice; staff screens stay in English.
export const LanguageProvider = ({ children }) => {
    const { user, setUser } = useAuth();
    const [choice, setChoice] = useState(() => (localStorage.getItem('lang') === 'hi' ? 'hi' : 'en'));
    const available = !user || user.role === 'patient';
    const lang = available ? choice : 'en';
    shown.lang = lang;

    useEffect(() => {
        document.documentElement.lang = lang;
    }, [lang]);

    const save = useCallback((code) => {
        axios.put(`${API_BASE_URL}/api/users/profile`, { language: code }, { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } }).catch(() => {});
    }, []);

    // When a patient signs in: a language picked on the sign-in page wins and is saved;
    // otherwise the language saved on their account is used, on any device.
    useEffect(() => {
        if (user?.role !== 'patient') return;
        const picked = sessionStorage.getItem('pendingLang');
        if (picked) {
            setChoice(picked);
            localStorage.setItem('lang', picked);
            if (picked === user.language) {
                sessionStorage.removeItem('pendingLang');
            } else {
                save(picked);
                setUser((u) => ({ ...u, language: picked }));
            }
        } else if (LANGUAGES.some((l) => l.code === user.language)) {
            setChoice(user.language);
            localStorage.setItem('lang', user.language);
        }
    }, [user?._id, user?.role, user?.language, save, setUser]);

    const setLang = useCallback((code) => {
        if (!LANGUAGES.some((l) => l.code === code)) return;
        setChoice(code);
        localStorage.setItem('lang', code);
        if (user?.role === 'patient') {
            setUser((u) => ({ ...u, language: code }));
            save(code);
        } else {
            sessionStorage.setItem('pendingLang', code);
        }
    }, [user?.role, setUser, save]);

    const t = useCallback((text, vars) => fill((lang !== 'en' && words[lang]?.[text]) || text, vars), [lang]);
    const value = useMemo(() => ({ lang, setLang, available, t }), [lang, setLang, available, t]);

    return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

// Small two-button switch, shown wherever a patient or visitor may change language
export const LanguageSwitch = ({ className = '' }) => {
    const { lang, setLang, available } = useT();
    if (!available) return null;

    return (
        <div className={`lang-switch ${className}`} role="group" aria-label="Language">
            {LANGUAGES.map(({ code, label, short }) => (
                <button
                    key={code}
                    type="button"
                    lang={code}
                    title={label}
                    aria-pressed={lang === code}
                    onClick={() => setLang(code)}
                >
                    {short}
                </button>
            ))}
        </div>
    );
};
