import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { Copy, Printer, RefreshCw, Siren } from 'lucide-react';
import API_BASE_URL from '../../config';
import { useT } from '../../i18n/LanguageContext';
import { QrCode } from '../ui/qr';
import { printCard } from '../ui/print';
import { PageSkeleton } from '../ui/Loaders';

const GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const auth = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });
const label = 'mb-1 block text-xs font-bold text-slate-500';

// The patient's details and the QR code a helper can scan
const MyEmergencyCard = () => {
    const { t } = useT();
    const [card, setCard] = useState(null);
    const [busy, setBusy] = useState(false);
    const cardRef = useRef(null);

    useEffect(() => {
        axios.get(`${API_BASE_URL}/api/emergency/mine`, auth())
            .then(({ data }) => setCard(data.data))
            .catch(() => toast.error(t('Failed to load profile')));
    }, [t]);

    if (!card) return <PageSkeleton />;

    const set = (change) => setCard({ ...card, ...change });
    const link = card.code ? `${window.location.origin}/emergency/${card.code}` : '';

    const save = async (change, message) => {
        setBusy(true);
        try {
            const { bloodGroup, allergies, medicalConditions, contactName, contactPhone, contactRelation } = card;
            const { data } = await axios.put(`${API_BASE_URL}/api/emergency/mine`,
                { bloodGroup, allergies, medicalConditions, contactName, contactPhone, contactRelation, ...change }, auth());
            setCard(data.data);
            toast.success(message);
        } catch (error) {
            toast.error(error.response?.data?.message || t('Operation failed'));
        } finally {
            setBusy(false);
        }
    };

    const input = (key, text, extra = {}) => (
        <label className="block">
            <span className={label}>{t(text)}</span>
            <input value={card[key]} onChange={(e) => set({ [key]: e.target.value })} className="input-field w-full" {...extra} />
        </label>
    );

    return (
        <div className="space-y-6 pb-10">
            <div>
                <h1 className="flex items-center gap-3 text-3xl font-semibold tracking-tight text-slate-800"><Siren size={28} className="text-red-600" /> {t('Emergency Card')}</h1>
                <p className="mt-1 font-medium text-slate-500">{t('A QR code that shows your blood group, allergies and contact in an emergency.')}</p>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
                <form onSubmit={(e) => { e.preventDefault(); save({}, t('Saved')); }} className="glass-card space-y-3 p-5">
                    <label className="block">
                        <span className={label}>{t('Blood Group')}</span>
                        <select value={card.bloodGroup} onChange={(e) => set({ bloodGroup: e.target.value })} className="input-field w-full">
                            <option value="">{t('Select')}</option>
                            {GROUPS.map((g) => <option key={g}>{g}</option>)}
                        </select>
                    </label>
                    {input('allergies', 'Allergies', { maxLength: 300 })}
                    {input('medicalConditions', 'Medical conditions', { maxLength: 300 })}
                    {input('contactName', 'Contact Name', { maxLength: 80 })}
                    {input('contactPhone', 'Contact Phone', { type: 'tel', maxLength: 20 })}
                    {input('contactRelation', 'Relation', { maxLength: 40 })}
                    <button type="submit" disabled={busy} className="btn-primary w-full">{t('Save details')}</button>
                </form>

                <section className="glass-card space-y-4 p-5 text-center">
                    {!card.enabled ? (
                        <>
                            <p className="slot-note text-left">{t('Your card is off. When you turn it on, anyone who scans the code can see your name, age, gender, blood group, allergies, conditions and emergency contact, without signing in.')}</p>
                            <button type="button" disabled={busy} onClick={() => save({ enabled: true }, t('Emergency card is on'))} className="btn-primary w-full">{t('Turn on my emergency card')}</button>
                        </>
                    ) : (
                        <>
                            <div ref={cardRef} className="mx-auto max-w-xs border-2 border-slate-900 bg-white p-4">
                                <p className="font-bold text-red-600">{t('Emergency card')}</p>
                                <p className="text-lg font-semibold text-slate-900">{card.name}</p>
                                <p className="text-2xl font-bold text-slate-900">{card.bloodGroup || '—'}</p>
                                <QrCode text={link} label={t('Emergency card QR code')} className="mx-auto w-52" />
                                <p className="text-xs font-semibold text-slate-600">{t('Scan in an emergency')}</p>
                            </div>
                            <p className="text-xs font-medium text-slate-500">{t('Print it for your wallet, or keep a screenshot on your phone’s lock screen.')}</p>
                            <div className="grid gap-2 sm:grid-cols-2">
                                <button type="button" onClick={() => printCard(cardRef.current)} className="btn-outline flex items-center justify-center gap-2"><Printer size={16} /> {t('Print')}</button>
                                <button type="button" onClick={() => navigator.clipboard?.writeText(link).then(() => toast.success(t('Link copied')))} className="btn-outline flex items-center justify-center gap-2"><Copy size={16} /> {t('Copy link')}</button>
                                <button type="button" disabled={busy} onClick={() => window.confirm(t('Make a new code? Old printed cards will stop working.')) && save({ enabled: true, newCode: true }, t('New code made'))} className="btn-outline flex items-center justify-center gap-2"><RefreshCw size={16} /> {t('New code')}</button>
                                <button type="button" disabled={busy} onClick={() => save({ enabled: false }, t('Emergency card is off'))} className="btn-outline">{t('Turn off')}</button>
                            </div>
                        </>
                    )}
                </section>
            </div>
        </div>
    );
};

export default MyEmergencyCard;
