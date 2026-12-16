import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { toast } from 'react-toastify';
import { CalendarPlus, Pencil, Trash2, Users } from 'lucide-react';
import API_BASE_URL from '../../config';
import { auth } from '../../live';
import { getMember, setMember } from '../../member';
import { useT } from '../../i18n/LanguageContext';

const RELATIONS = ['Mother', 'Father', 'Husband', 'Wife', 'Son', 'Daughter', 'Brother', 'Sister', 'Grandparent', 'Other'];
const GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const EMPTY = { name: '', relation: '', age: '', gender: '', bloodGroup: '' };
const label = 'mb-1 block text-xs font-bold text-slate-500';

const FamilyMembers = () => {
    const { t } = useT();
    const navigate = useNavigate();
    const [members, setMembers] = useState(null);
    const [form, setForm] = useState(EMPTY);
    const [editing, setEditing] = useState(null);
    const [saving, setSaving] = useState(false);

    const load = useCallback(() => {
        axios.get(`${API_BASE_URL}/api/family`, auth())
            .then(({ data }) => setMembers(data.data))
            .catch(() => { setMembers([]); toast.error(t('Could not check right now. Please try again.')); });
    }, [t]);
    useEffect(() => { load(); }, [load]);

    const reset = () => { setForm(EMPTY); setEditing(null); };

    const save = async (event) => {
        event.preventDefault();
        setSaving(true);
        try {
            const url = `${API_BASE_URL}/api/family${editing ? `/${editing}` : ''}`;
            const { data } = await axios[editing ? 'put' : 'post'](url, form, auth());
            toast.success(t('Saved'));
            if (getMember()?.id === data.data.id) setMember(data.data);
            reset();
            load();
        } catch (error) {
            toast.error(t(error.response?.data?.message || 'Operation failed'));
        } finally {
            setSaving(false);
        }
    };

    const remove = async (member) => {
        if (!window.confirm(t('Remove {name} from your family list?', { name: member.name }))) return;
        try {
            await axios.delete(`${API_BASE_URL}/api/family/${member.id}`, auth());
            if (getMember()?.id === member.id) setMember(null);
            if (editing === member.id) reset();
            load();
        } catch (error) {
            toast.error(t(error.response?.data?.message || 'Operation failed'));
        }
    };

    const book = (member) => {
        setMember(member);
        navigate('/patient-dashboard/appointments');
    };

    const select = (key, text, options, required) => (
        <label className="block">
            <span className={label}>{t(text)}</span>
            <select value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className="input-field w-full" required={required}>
                <option value="">{t('Select')}</option>
                {options.map((o) => <option key={o} value={o}>{key === 'bloodGroup' ? o : t(o)}</option>)}
            </select>
        </label>
    );

    return (
        <div className="space-y-6 pb-10">
            <div>
                <h1 className="flex items-center gap-3 text-3xl font-semibold tracking-tight text-slate-800"><Users size={28} /> {t('Family Members')}</h1>
                <p className="mt-1 font-medium text-slate-500">{t('Book visits and keep records for your family from your own account.')}</p>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
                <form onSubmit={save} className="glass-card space-y-3 p-5">
                    <h2 className="text-lg font-semibold text-slate-800">{editing ? t('Edit family member') : t('Add a family member')}</h2>
                    <label className="block">
                        <span className={label}>{t('Full Name')}</span>
                        <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="input-field w-full" required maxLength={80} />
                    </label>
                    {select('relation', 'Relation', RELATIONS, true)}
                    <label className="block">
                        <span className={label}>{t('Age')}</span>
                        <input type="number" min="0" max="120" value={form.age} onChange={(e) => setForm({ ...form, age: e.target.value })} className="input-field w-full" />
                    </label>
                    {select('gender', 'Gender', ['Male', 'Female', 'Other'])}
                    {select('bloodGroup', 'Blood Group', GROUPS)}
                    <button type="submit" disabled={saving} className="btn-primary w-full">{editing ? t('Save details') : t('Add member')}</button>
                    {editing && <button type="button" onClick={reset} className="btn-outline w-full">{t('Cancel')}</button>}
                </form>

                <section className="space-y-3">
                    {members === null && <p className="slot-note animate-pulse">{t('Please wait...')}</p>}
                    {members?.length === 0 && <p className="slot-note">{t('No family members added yet.')}</p>}
                    {members?.map((member) => (
                        <article key={member.id} className="glass-card space-y-3 p-4">
                            <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <p className="font-semibold text-slate-800">{member.name}</p>
                                    <p className="text-sm text-slate-500">
                                        {[t(member.relation), member.age === null ? '' : t('{n} years', { n: member.age }), member.bloodGroup].filter(Boolean).join(' · ')}
                                    </p>
                                </div>
                                <div className="flex gap-1">
                                    <button type="button" aria-label={`${t('Edit')} ${member.name}`} onClick={() => { setEditing(member.id); setForm({ ...EMPTY, ...member, age: member.age ?? '' }); }} className="p-2 text-slate-600 hover:bg-slate-100"><Pencil size={18} /></button>
                                    <button type="button" aria-label={`${t('Delete')} ${member.name}`} onClick={() => remove(member)} className="p-2 text-rose-500 hover:bg-rose-50"><Trash2 size={18} /></button>
                                </div>
                            </div>
                            <button type="button" onClick={() => book(member)} className="btn-outline flex w-full items-center justify-center gap-2 !py-2 text-sm">
                                <CalendarPlus size={16} /> {t('Book and see records')}
                            </button>
                        </article>
                    ))}
                </section>
            </div>
        </div>
    );
};

export default FamilyMembers;
