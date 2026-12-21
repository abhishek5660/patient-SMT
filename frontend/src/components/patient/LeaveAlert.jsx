import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { Navigation } from 'lucide-react';
import API_BASE_URL from '../../config';
import { useT } from '../../i18n/LanguageContext';
import { MODES, distanceKm, leaveInMinutes, travelMinutes, validPoint } from '../ui/travel';

const REFRESH_MS = 90 * 1000;
const alerted = new Set(); // visits already told "leave now", for this page load

// Tells a waiting patient when to leave home, from where they are and the live wait.
// The location stays on this phone: nothing about it is sent to MedCare.
const LeaveAlert = ({ visit }) => {
    const { t } = useT();
    const [on, setOn] = useState(() => sessionStorage.getItem('leaveAlert') === 'on');
    const [mode, setMode] = useState(() => (MODES.some((m) => m.key === localStorage.getItem('travelMode')) ? localStorage.getItem('travelMode') : 'bike'));
    const [clinic, setClinic] = useState(null); // null = not asked yet, false = no location set
    const [here, setHere] = useState(null);
    const [problem, setProblem] = useState('');
    const timer = useRef(null);

    const locate = useCallback(() => {
        if (!navigator.geolocation) { setProblem(t('This phone cannot share its location.')); return; }
        navigator.geolocation.getCurrentPosition(
            (pos) => { setProblem(''); setHere({ lat: pos.coords.latitude, lng: pos.coords.longitude }); },
            (error) => setProblem(error.code === 1 ? t('Allow location to get this alert.') : t('Could not find your location. Try again.')),
            { enableHighAccuracy: false, maximumAge: 60000, timeout: 15000 }
        );
    }, [t]);

    const turnOn = async () => {
        setProblem('');
        try {
            const res = await axios.get(`${API_BASE_URL}/api/public/clinic`);
            const place = res.data?.data || res.data;
            if (!validPoint(place)) { setClinic(false); return; }
            setClinic({ lat: Number(place.lat), lng: Number(place.lng), name: place.name });
        } catch {
            setProblem(t('Could not load the clinic location. Try again.'));
            return;
        }
        sessionStorage.setItem('leaveAlert', 'on');
        setOn(true);
        locate();
        if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
    };

    const turnOff = () => {
        sessionStorage.removeItem('leaveAlert');
        setOn(false);
        setHere(null);
    };

    // After a page refresh the alert stays on: fetch the clinic again and find the phone again
    useEffect(() => {
        if (!on || clinic !== null) return undefined;
        const start = setTimeout(() => {
            axios.get(`${API_BASE_URL}/api/public/clinic`).then((res) => {
                const place = res.data?.data || res.data;
                setClinic(validPoint(place) ? { lat: Number(place.lat), lng: Number(place.lng), name: place.name } : false);
            }).catch(() => {});
            locate();
        }, 0);
        return () => clearTimeout(start);
    }, [on, clinic, locate]);

    // Keep the position fresh while the alert is on
    useEffect(() => {
        if (!on) return undefined;
        timer.current = setInterval(locate, REFRESH_MS);
        return () => clearInterval(timer.current);
    }, [on, locate]);

    const km = here && clinic ? distanceKm(here, clinic) : null;
    const travel = km !== null ? travelMinutes(km, mode) : null;
    const leaveIn = travel !== null && visit.waitMinutes !== null && visit.waitMinutes !== undefined ? leaveInMinutes(visit.waitMinutes, travel) : null;
    const goNow = leaveIn !== null && leaveIn <= 5;

    // Once per visit: a message here, and a phone notification if the person allowed those
    useEffect(() => {
        if (!goNow || alerted.has(visit.id)) return;
        alerted.add(visit.id);
        toast.warn(t('Time to leave for the clinic.'));
        if ('Notification' in window && Notification.permission === 'granted') {
            try { new Notification('MedCare', { body: t('Time to leave for the clinic.') }); } catch { /* some phones refuse */ }
        }
    }, [goNow, visit.id, t]);

    if (clinic === false) {
        return <p className="slot-note">{t('The clinic has not set its location yet, so a leave-time alert is not available.')}</p>;
    }

    if (!on) {
        return (
            <div className="space-y-1">
                <button type="button" onClick={turnOn} className="btn-outline flex w-full items-center justify-center gap-2 !px-3 !py-2 text-sm">
                    <Navigation size={16} /> {t('Tell me when to leave')}
                </button>
                {problem && <p className="text-sm font-semibold text-red-600" role="alert">{problem}</p>}
            </div>
        );
    }

    return (
        <div className="space-y-3 border border-slate-200 bg-white p-3" aria-live="polite">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-slate-500">{t('When to leave')}</p>
                <button type="button" onClick={turnOff} className="text-xs font-bold text-slate-500 underline">{t('Turn off')}</button>
            </div>

            <div className="lang-switch" role="group" aria-label={t('How will you travel?')}>
                {MODES.map(({ key, label }) => (
                    <button key={key} type="button" aria-pressed={mode === key} onClick={() => { setMode(key); localStorage.setItem('travelMode', key); }}>
                        {t(label)}
                    </button>
                ))}
            </div>

            {problem && <p className="text-sm font-semibold text-red-600" role="alert">{problem}</p>}
            {!here && !problem && <p className="slot-note">{t('Finding your location…')}</p>}

            {leaveIn !== null && (
                <p className={`border-l-4 px-4 py-3 text-sm font-semibold ${goNow ? 'border-blue-500 bg-blue-50 text-slate-800' : 'border-slate-200 bg-slate-50 text-slate-700'}`}>
                    {goNow
                        ? t('Leave now. About {minutes} min to reach the clinic.', { minutes: travel })
                        : t('Leave in about {minutes} min.', { minutes: leaveIn })}
                    <span className="mt-1 block text-xs font-medium text-slate-500">
                        {t('{km} km away · about {minutes} min to reach', { km: km.toFixed(1), minutes: travel })}
                    </span>
                </p>
            )}
            {here && leaveIn === null && <p className="slot-note">{t('The wait time is not known yet.')}</p>}

            <p className="text-[11px] text-slate-400">
                {t('This is a guess from the distance in a straight line and the live wait. Traffic can change it. Your location stays on this phone. The alert works while this page is open on your phone.')}
            </p>
        </div>
    );
};

export default LeaveAlert;
