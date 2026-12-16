import { Star } from 'lucide-react';

export const Stars = ({ value, size = 16 }) => (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={`${value} / 5`}>
        {[1, 2, 3, 4, 5].map((n) => (
            <Star key={n} size={size} className={n <= Math.round(value) ? 'fill-amber-400 text-amber-500' : 'text-slate-300'} />
        ))}
    </span>
);

export const StarInput = ({ value, onChange, label }) => (
    <div className="flex gap-1" role="radiogroup" aria-label={label}>
        {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} / 5`} onClick={() => onChange(n)} className="p-2">
                <Star size={30} className={n <= value ? 'fill-amber-400 text-amber-500' : 'text-slate-300'} />
            </button>
        ))}
    </div>
);
