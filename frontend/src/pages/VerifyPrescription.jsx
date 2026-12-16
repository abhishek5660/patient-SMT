// Opened from the QR code on a printed prescription, to check it is genuine
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import { BadgeCheck, ShieldAlert } from 'lucide-react';
import API_BASE_URL from '../config';
import { useT, uiLocale } from '../i18n/LanguageContext';
import PublicShell from '../components/ui/PublicShell';
import SlowHint from '../components/ui/SlowHint';

const VerifyPrescription = () => {
    const { code } = useParams();
    const { t } = useT();
    const [data, setData] = useState(null);
    const [problem, setProblem] = useState('');

    useEffect(() => {
        axios.get(`${API_BASE_URL}/api/public/verify/${code}`)
            .then(({ data: body }) => setData(body.data))
            .catch((error) => setProblem(error.response?.status === 404 ? 'unknown' : 'network'));
    }, [code]);

    return (
        <PublicShell>
            <h1 className="text-3xl font-semibold text-slate-800">{t('Prescription check')}</h1>

            {!data && !problem && <><p className="slot-note animate-pulse">{t('Please wait...')}</p><SlowHint /></>}
            {problem === 'unknown' && (
                <p role="alert" className="flex items-center gap-3 border-l-4 border-red-600 bg-red-50 px-4 py-4 font-semibold text-red-700">
                    <ShieldAlert size={24} className="shrink-0" /> {t('No prescription matches this code. Do not rely on this copy.')}
                </p>
            )}
            {problem === 'network' && <p className="slot-note">{t('Check your connection and try again.')}</p>}

            {data && (
                <section className="glass-card space-y-4 p-5">
                    <p className="flex items-center gap-3 border-l-4 border-emerald-600 bg-emerald-50 px-4 py-3 font-semibold text-emerald-700">
                        <BadgeCheck size={24} className="shrink-0" /> {t('Genuine prescription. Compare the details below with your copy.')}
                    </p>
                    <div className="text-sm text-slate-700">
                        <p><b>Dr. {data.doctor}</b>{data.specialization ? ` · ${data.specialization}` : ''}</p>
                        <p>{t('Patient')}: <b>{data.patient}</b></p>
                        <p>{t('Date')}: <b>{new Date(data.date).toLocaleDateString(uiLocale(), { day: 'numeric', month: 'long', year: 'numeric' })}</b></p>
                    </div>
                    <ul className="divide-y divide-slate-100 border border-slate-100">
                        {data.medicines.map((m, index) => (
                            <li key={index} className="flex flex-wrap justify-between gap-2 px-4 py-3 text-sm">
                                <span className="font-semibold text-slate-800">{m.name} · {m.dosage}</span>
                                <span className="text-slate-600">{m.frequency} · {m.duration}</span>
                            </li>
                        ))}
                    </ul>
                </section>
            )}
        </PublicShell>
    );
};

export default VerifyPrescription;
