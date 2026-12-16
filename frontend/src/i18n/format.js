import { uiLocale } from './LanguageContext';

// "14:30" on the clinic's clock, written for the reader ("2:30 pm")
export const clock = (time) => new Date(2000, 0, 1, Number(time.slice(0, 2)), Number(time.slice(3)))
    .toLocaleTimeString(uiLocale(), { hour: 'numeric', minute: '2-digit' });

const ORDER = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// [{ day, from, to }] as short lines: "Mon–Fri · 10:00 am – 2:00 pm"
export const timingLines = (timings, t) => {
    const groups = new Map();
    for (const row of timings) {
        const key = `${row.from}-${row.to}`;
        if (!groups.has(key)) groups.set(key, { from: row.from, to: row.to, days: new Set() });
        groups.get(key).days.add(row.day);
    }

    return [...groups.values()].map(({ from, to, days }) => {
        const marks = ORDER.map((day) => days.has(day));
        const runs = [];
        for (let i = 0; i < ORDER.length; i += 1) {
            if (!marks[i]) continue;
            let end = i;
            while (marks[end + 1]) end += 1;
            runs.push(end - i >= 2 ? `${t(ORDER[i])}–${t(ORDER[end])}` : ORDER.slice(i, end + 1).map(t).join(', '));
            i = end;
        }
        return { days: runs.join(', '), hours: `${clock(from)} – ${clock(to)}` };
    });
};
