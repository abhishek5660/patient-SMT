// What a helper sees after scanning a patient's emergency QR code
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import { Phone, Siren } from 'lucide-react';
import API_BASE_URL from '../config';
import { useT } from '../i18n/LanguageContext';
import PublicShell from '../components/ui/PublicShell';
import SlowHint from '../components/ui/SlowHint';

const Row = ({ label, value }) => (
    <div className="border-l-4 border-slate-200 bg-slate-50 px-4 py-3">
        <p className="text-xs font-bold text-slate-500">{label}</p>
        <p className="whitespace-pre-line text-lg font-semibold text-slate-900">{value}</p>
    </div>
);

const EmergencyView = () => {
    const { code } = useParams();
    const { t } = useT();
    const [card, setCard] = useState(null);
    const [problem, setProblem] = useState('');

    useEffect(() => {
        axios.get(`${API_BASE_URL}/api/public/emergency/${code}`)
            .then(({ data }) => setCard(data.data))
            .catch((error) => setProblem(error.response?.status === 404 ? 'gone' : 'network'));
    }, [code]);

    return (
        <PublicShell>
            <h1 className="flex items-center gap-3 text-3xl font-semibold text-red-600"><Siren size={30} /> {t('Emergency card')}</h1>

            {!card && !problem && <><p className="slot-note animate-pulse">{t('Please wait...')}</p><SlowHint /></>}
            {problem === 'gone' && <p className="slot-note">{t('This emergency card is not active.')}</p>}
            {problem === 'network' && <p className="slot-note">{t('Check your connection and try again.')}</p>}

            {card && (
                <section className="glass-card space-y-4 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <p className="text-2xl font-semibold text-slate-900">{card.name}</p>
                            <p className="text-sm font-semibold text-slate-500">
                                {[card.age ? t('{n} years', { n: card.age }) : '', card.gender ? t(card.gender) : ''].filter(Boolean).join(' · ')}
                            </p>
                        </div>
                        <div className="bg-red-600 px-5 py-2 text-center text-white">
                            <p className="text-[11px] font-bold">{t('Blood Group')}</p>
                            <p className="text-3xl font-bold">{card.bloodGroup || '—'}</p>
                        </div>
                    </div>
                    <Row label={t('Allergies')} value={card.allergies || t('None recorded')} />
                    <Row label={t('Medical conditions')} value={card.medicalConditions || t('None recorded')} />
                    {(card.contact.name || card.contact.phone) && (
                        <Row label={t('Emergency contact')} value={[card.contact.name, card.contact.relation].filter(Boolean).join(' · ') || card.contact.phone} />
                    )}
                    {card.contact.phone && (
                        <a href={`tel:${card.contact.phone}`} className="btn-primary flex items-center justify-center gap-2 text-lg">
                            <Phone size={20} /> {t('Call {phone}', { phone: card.contact.phone })}
                        </a>
                    )}
                    <p className="text-xs font-medium text-slate-500">{t('Shared by the patient. In an emergency, also call your local ambulance service.')}</p>
                </section>
            )}
        </PublicShell>
    );
};

export default EmergencyView;
