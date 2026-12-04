import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { Search, User, Stethoscope } from 'lucide-react';
import API_BASE_URL from '../../config';

const PER_GROUP = 5;

// Top-bar search across patients and doctors. Ctrl+K (or ⌘K) jumps to it.
const GlobalSearch = () => {
    const [query, setQuery] = useState('');
    const [open, setOpen] = useState(false);
    const [people, setPeople] = useState(null);
    const [highlight, setHighlight] = useState(0);
    const input = useRef(null);
    const navigate = useNavigate();

    useEffect(() => {
        const onKey = (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                input.current?.focus();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    // Fresh lists each time the box is focused, so new accounts show up
    const load = async () => {
        setOpen(true);
        try {
            const config = { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } };
            const [patients, doctors] = await Promise.all([
                axios.get(`${API_BASE_URL}/api/admin/patients`, config),
                axios.get(`${API_BASE_URL}/api/admin/doctors`, config),
            ]);
            setPeople({ patients: patients.data.data, doctors: doctors.data.data });
        } catch (error) {
            console.error(error);
            setPeople({ patients: [], doctors: [] });
        }
    };

    const term = query.trim().toLowerCase();
    const match = (p) => [p.name, p.email, p.specialization].some((v) => v?.toLowerCase().includes(term));
    const results = term && people
        ? [
            ...people.patients.filter(match).slice(0, PER_GROUP).map((p) => ({ ...p, kind: 'patients' })),
            ...people.doctors.filter(match).slice(0, PER_GROUP).map((p) => ({ ...p, kind: 'doctors' })),
        ]
        : [];

    const choose = (person) => {
        navigate(`/admin-dashboard/${person.kind}`, { state: { search: person.email } });
        setQuery('');
        setOpen(false);
        input.current?.blur();
    };

    const onKeyDown = (e) => {
        if (e.key === 'Escape') input.current?.blur();
        if (!results.length) return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setHighlight((h) => (h + (e.key === 'ArrowDown' ? 1 : results.length - 1)) % results.length);
        }
        if (e.key === 'Enter') choose(results[highlight] || results[0]);
    };

    return (
        <div className="hidden md:flex items-center relative max-w-md w-full">
            <div className="absolute left-4 text-slate-400">
                <Search size={18} />
            </div>
            <input
                ref={input}
                type="text"
                value={query}
                onChange={(e) => { setQuery(e.target.value); setHighlight(0); setOpen(true); }}
                onFocus={load}
                onBlur={() => setOpen(false)}
                onKeyDown={onKeyDown}
                placeholder="Search patients, doctors..."
                className="w-full pl-11 pr-14 py-2.5 bg-white border border-slate-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary text-sm font-medium shadow-sm transition-all"
            />
            <div className="absolute right-2 px-2 py-1 bg-slate-100 rounded-lg text-[10px] font-bold text-slate-500">
                Ctrl K
            </div>

            {open && term && (
                <div className="absolute left-0 right-0 top-full z-50 mt-2 max-h-80 overflow-y-auto rounded-2xl border border-slate-100 bg-white p-2 shadow-2xl">
                    {!people && <p className="p-4 text-center text-xs font-semibold text-slate-400">Searching...</p>}
                    {people && results.length === 0 && <p className="p-4 text-center text-xs font-semibold text-slate-400">No matches found</p>}
                    {results.map((person, i) => (
                        <button
                            key={person._id}
                            type="button"
                            // Chosen on mouse down, before the input loses focus
                            onMouseDown={(e) => { e.preventDefault(); choose(person); }}
                            onMouseEnter={() => setHighlight(i)}
                            className={`flex w-full items-center gap-3 rounded-xl p-3 text-left transition-colors ${i === highlight ? 'bg-blue-50' : ''}`}
                        >
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-primary">
                                {person.kind === 'doctors' ? <Stethoscope size={17} /> : <User size={17} />}
                            </div>
                            <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-semibold text-slate-800">{person.kind === 'doctors' ? `Dr. ${person.name}` : person.name}</p>
                                <p className="truncate text-xs text-slate-400">{person.email}</p>
                            </div>
                            <span className="text-[10px] font-bold text-slate-400">{person.kind === 'doctors' ? 'Doctor' : 'Patient'}</span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
};

export default GlobalSearch;
