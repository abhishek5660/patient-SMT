import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import axios from 'axios';
import { Users } from 'lucide-react';
import API_BASE_URL from '../../config';
import { auth } from '../../live';
import { getMember, setMember } from '../../member';
import { useT } from '../../i18n/LanguageContext';

// Pages that show one person's records
export const MEMBER_PAGES = ['', 'token', 'appointments', 'prescriptions', 'reports', 'billing', 'emergency', 'vitals'];

export const useMember = () => {
    const [member, update] = useState(getMember);
    useEffect(() => {
        const sync = () => update(getMember());
        window.addEventListener('member-change', sync);
        return () => window.removeEventListener('member-change', sync);
    }, []);
    return member;
};

// "Whose records am I looking at?" Shown only when family members were added.
const MemberBar = () => {
    const { t } = useT();
    const { pathname } = useLocation();
    const member = useMember();
    const [members, setMembers] = useState([]);
    const page = pathname.replace(/^\/patient-dashboard\/?/, '').replace(/\/$/, '');

    useEffect(() => {
        axios.get(`${API_BASE_URL}/api/family`, auth()).then(({ data }) => setMembers(data.data)).catch(() => {});
    }, [pathname]);

    if (!MEMBER_PAGES.includes(page) || (!members.length && !member)) return null;

    return (
        <div className={`mb-5 flex flex-wrap items-center gap-3 border-2 border-slate-900 px-4 py-3 ${member ? 'bg-amber-50' : 'bg-white'}`}>
            <label htmlFor="member" className="flex items-center gap-2 text-sm font-bold text-slate-800">
                <Users size={18} /> {t('Showing for')}
            </label>
            <select id="member" value={member?.id || ''} onChange={(e) => setMember(members.find((m) => m.id === e.target.value) || null)} className="input-field !w-full sm:!w-auto sm:min-w-[12rem]">
                <option value="">{t('Myself')}</option>
                {members.map((m) => <option key={m.id} value={m.id}>{m.name} ({t(m.relation)})</option>)}
            </select>
            <Link to="/patient-dashboard/family" className="text-sm font-bold text-slate-600 underline">{t('Manage')}</Link>
        </div>
    );
};

export default MemberBar;
