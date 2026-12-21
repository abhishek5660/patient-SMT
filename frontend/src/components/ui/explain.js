// Explains one line of a prescription in plain English and Hindi.
// No AI and no network: it only rewords what the doctor typed (name, dose, how often,
// how long), the same way the medicine reminders read it. It never adds a diagnosis
// or advice. If a line cannot be understood it is shown as written, with a note to
// ask the doctor or pharmacist.

const PARTS = ['morning', 'afternoon', 'evening', 'night'];

const WORDS = {
    en: {
        morning: 'morning', afternoon: 'afternoon', evening: 'evening', night: 'night',
        and: ' and ', half: 'half',
    },
    hi: {
        morning: 'सुबह', afternoon: 'दोपहर', evening: 'शाम', night: 'रात',
        and: ' और ', half: 'आधा',
    },
};

const list = (items, lang) => {
    if (items.length < 2) return items.join('');
    return `${items.slice(0, -1).join(', ')}${WORDS[lang].and}${items[items.length - 1]}`;
};

const amountText = (amount, lang) => (amount === '½' || amount === '1/2' || amount === '0.5' ? WORDS[lang].half : amount);

// How often: { slots: [{ part, amount }], count, asNeeded, hours, alternate, weekly } or null
const readFrequency = (frequency) => {
    const text = String(frequency || '').toLowerCase().trim();
    if (!text) return null;

    if (/\bsos\b|as needed|when needed|if needed|\bprn\b|zarurat|ज़रूरत|जरूरत/.test(text)) return { asNeeded: true };
    if (/alternate day|every other day|alternate days|एक दिन छोड़कर|ek din chhod/.test(text)) return { alternate: true };
    if (/once a week|once weekly|weekly|every week|हफ़्ते में|hafte me/.test(text)) return { weekly: true };

    const hours = text.match(/every\s*(\d+)\s*(?:h|hr|hrs|hour|hours)\b|\bq\s*(\d+)\s*h\b/);
    if (hours) return { hours: Number(hours[1] || hours[2]) };

    const amount = '[\\d.]+|½|\\d+\\/\\d+';
    const pattern = text.match(new RegExp(`^\\s*(${amount})\\s*-\\s*(${amount})\\s*-\\s*(${amount})(?:\\s*-\\s*(${amount}))?`));
    if (pattern) {
        const given = pattern.slice(1).filter((p) => p !== undefined);
        const names = given.length === 4 ? PARTS : ['morning', 'afternoon', 'night'];
        const slots = given.map((a, i) => ({ part: names[i], amount: a })).filter((s) => s.amount !== '0' && s.amount !== '0.0');
        return slots.length ? { slots, count: slots.length } : null;
    }

    const count = /four|4\s*times|\bqid\b/.test(text) ? 4
        : /thrice|three|3\s*times|\btds\b|\btid\b/.test(text) ? 3
            : /twice|two times|2\s*times|\bbd\b|\bbid\b/.test(text) ? 2
                : /once|one time|1\s*time|daily|\bod\b|every day/.test(text) ? 1 : 0;

    const named = [];
    if (/morning|subah|सुबह/.test(text)) named.push('morning');
    if (/afternoon|lunch|noon\b|dopahar|दोपहर/.test(text)) named.push('afternoon');
    if (/evening|shaam|शाम/.test(text)) named.push('evening');
    if (/night|bed\s*time|dinner|\bhs\b|raat|रात/.test(text)) named.push('night');
    if (named.length) return { slots: named.map((part) => ({ part, amount: '1' })), count: named.length };

    if (count === 1) return { slots: [], count: 1 };
    if (count === 2) return { slots: ['morning', 'night'].map((part) => ({ part, amount: '1' })), count: 2 };
    if (count === 3) return { slots: ['morning', 'afternoon', 'night'].map((part) => ({ part, amount: '1' })), count: 3 };
    if (count === 4) return { slots: PARTS.map((part) => ({ part, amount: '1' })), count: 4 };
    return null;
};

// Food: 'after' | 'before' | 'with' | 'empty' | null
const readFood = (...fields) => {
    const text = fields.filter(Boolean).join(' ').toLowerCase();
    if (/empty\s*stomach|khali\s*pet|खाली पेट/.test(text)) return 'empty';
    if (/before\s*(food|meal|eating|breakfast|lunch|dinner)|\bac\b|pre\s*meal|khane\s*(ke\s*)?(pehle|pahle)|खाने से पहले|खाने के पहले/.test(text)) return 'before';
    if (/after\s*(food|meal|eating|breakfast|lunch|dinner)|\bpc\b|post\s*meal|khane\s*ke\s*baad|खाने के बाद/.test(text)) return 'after';
    if (/with\s*(food|meal)|khane\s*ke\s*saath|खाने के साथ/.test(text)) return 'with';
    return null;
};

// How long: { days: n, unit: 'day'|'week'|'month' } | { finish: true } | { open: true } | null
const readDuration = (duration) => {
    const text = String(duration || '').toLowerCase().trim();
    if (!text) return null;
    const found = text.match(/(\d+)\s*(days?|d|weeks?|wks?|w|months?|mos?|din|hafte?|mahine)?\b/);
    if (found) {
        const raw = found[2] || 'day';
        const unit = /^w|^hafte?/.test(raw) ? 'week' : /^mo|^mahine/.test(raw) ? 'month' : 'day';
        const n = Number(found[1]);
        return n > 0 ? { n, unit } : null;
    }
    if (/as needed|when needed|if needed|\bsos\b|\bprn\b/.test(text)) return { skip: true };
    if (/finish|complete|course/.test(text)) return { finish: true };
    if (/continue|ongoing|long|regular|lifelong|always|till|until|as directed/.test(text)) return { open: true };
    return null;
};

const FOOD = {
    en: { after: 'after food', before: 'before food', with: 'with food', empty: 'on an empty stomach' },
    hi: { after: 'खाने के बाद', before: 'खाने से पहले', with: 'खाने के साथ', empty: 'खाली पेट' },
};

const HOW_LONG = {
    en: ({ n, unit, finish, open }) => {
        if (finish) return 'finish the full course';
        if (open) return 'keep taking it until your doctor tells you to stop';
        return `for ${n} ${unit}${n === 1 ? '' : 's'}`;
    },
    hi: ({ n, unit, finish, open }) => {
        if (finish) return 'पूरा कोर्स खत्म करें';
        if (open) return 'जब तक डॉक्टर न कहें, लेते रहें';
        const word = { day: 'दिन', week: n === 1 ? 'हफ़्ता' : 'हफ़्ते', month: n === 1 ? 'महीना' : 'महीने' }[unit];
        return `${n} ${word} तक`;
    },
};

const when = (freq, lang) => {
    if (freq.asNeeded) return lang === 'en' ? 'only when needed' : 'सिर्फ़ ज़रूरत पड़ने पर';
    if (freq.alternate) return lang === 'en' ? 'every other day' : 'एक दिन छोड़कर';
    if (freq.weekly) return lang === 'en' ? 'once a week' : 'हफ़्ते में एक बार';
    if (freq.hours) return lang === 'en' ? `every ${freq.hours} hours` : `हर ${freq.hours} घंटे में`;

    const times = lang === 'en'
        ? (freq.count === 1 ? 'once a day' : `${freq.count} times a day`)
        : `दिन में ${freq.count} बार`;
    if (!freq.slots.length) return times;

    const names = freq.slots.map(({ part, amount }) => {
        const name = WORDS[lang][part];
        return amount === '1' ? name : `${name} (${amountText(amount, lang)})`;
    });
    return `${list(names, lang)} — ${times}`;
};

const hasAmounts = (freq) => Boolean(freq?.slots?.some((s) => s.amount !== '1'));

// One medicine line -> { en, hi, clear }; `en` and `hi` are one readable sentence each
export const explainMedicine = (medicine) => {
    const freq = readFrequency(medicine.frequency);
    const food = readFood(medicine.frequency, medicine.dosage);
    const length = readDuration(medicine.duration);
    const dose = String(medicine.dosage || '').trim();
    const clear = Boolean(freq);

    const make = (lang) => {
        const bits = [];
        bits.push(lang === 'en' ? `Take ${dose}`.trim() : `${dose} लें`.trim());
        if (freq) bits.push(when(freq, lang));
        else if (medicine.frequency) bits.push(lang === 'en' ? `as written: “${medicine.frequency}”` : `जैसा लिखा है: “${medicine.frequency}”`);
        if (food) bits.push(FOOD[lang][food]);
        if (length?.skip) { /* "as needed" is already said by how often */ }
        else if (length) bits.push(HOW_LONG[lang](length));
        else if (medicine.duration) bits.push(lang === 'en' ? `duration as written: “${medicine.duration}”` : `अवधि जैसी लिखी है: “${medicine.duration}”`);

        let sentence = `${bits.join(', ')}${lang === 'en' ? '.' : '।'}`;
        if (hasAmounts(freq)) {
            sentence += lang === 'en' ? ' The number in brackets is how much to take at that time.' : ' कोष्ठक की संख्या बताती है कि उस समय कितना लेना है।';
        }
        if (!clear) {
            sentence += lang === 'en' ? ' Please ask your doctor or pharmacist how to take it.' : ' कैसे लेना है, यह अपने डॉक्टर या फ़ार्मासिस्ट से पूछ लें।';
        }
        return sentence;
    };

    return { en: make('en'), hi: make('hi'), clear };
};
