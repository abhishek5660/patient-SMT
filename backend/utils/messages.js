// Every alert sent to a patient, in the language they chose.
// To add a language: add it to LANGUAGES and give each template below a version.
const { readableDate, readableTime } = require('./clinicTime');

const LANGUAGES = ['en', 'hi'];
const localeOf = (lang) => (lang === 'hi' ? 'hi-IN' : 'en-IN');
const pad = (number) => String(number).padStart(3, '0');

const STATUS_HI = { pending: 'लंबित', scheduled: 'निर्धारित', completed: 'पूरी हुई', cancelled: 'रद्द', 'no-show': 'अनुपस्थित' };
const capitalise = (word) => word.charAt(0).toUpperCase() + word.slice(1);

const templates = {
    // Booking confirmation, and the same details again after a change
    booking: {
        en: (p) => ({
            title: `${{ confirmed: 'Appointment confirmed', updated: 'Appointment updated', token: 'Token updated' }[p.kind]}: Token ${p.token}`,
            message: `${p.name}, your appointment with Dr. ${p.doctor} is on ${p.date} at ${p.time}. Your token number is ${p.token}.`,
            lines: [['Doctor', `Dr. ${p.doctor}`], ['Date', p.date], ['Expected time', p.time], ['Token number', p.token]]
        }),
        hi: (p) => ({
            title: `${{ confirmed: 'अपॉइंटमेंट पक्की हुई', updated: 'अपॉइंटमेंट बदली गई', token: 'टोकन बदला गया' }[p.kind]}: टोकन ${p.token}`,
            message: `${p.name}, Dr. ${p.doctor} के साथ आपकी अपॉइंटमेंट ${p.date} को ${p.time} पर है। आपका टोकन नंबर ${p.token} है।`,
            lines: [['डॉक्टर', `Dr. ${p.doctor}`], ['तारीख', p.date], ['अनुमानित समय', p.time], ['टोकन नंबर', p.token]]
        })
    },
    approaching: {
        en: (p) => ({
            title: `Token ${p.token} is approaching`,
            message: 'Your token number is approaching. Your turn is expected in approximately 15 minutes. Please be ready.'
        }),
        hi: (p) => ({
            title: `टोकन ${p.token} की बारी पास है`,
            message: 'आपका टोकन नंबर पास आ रहा है। आपकी बारी लगभग 15 मिनट में आएगी। कृपया तैयार रहें।'
        })
    },
    turn: {
        en: (p) => ({
            title: `Token ${p.token}: it is your turn`,
            message: 'Your token number is now active. Please proceed for your consultation.'
        }),
        hi: (p) => ({
            title: `टोकन ${p.token}: आपकी बारी आ गई है`,
            message: 'आपका टोकन नंबर अब चल रहा है। कृपया परामर्श के लिए आएँ।'
        })
    },
    absent: {
        en: (p) => ({
            title: `Token ${p.token} marked absent`,
            message: 'You were marked as not present when your token was called. Please contact the front desk.'
        }),
        hi: (p) => ({
            title: `टोकन ${p.token} अनुपस्थित दर्ज हुआ`,
            message: 'आपके टोकन की बारी पर आप मौजूद नहीं थे, इसलिए अनुपस्थित दर्ज किया गया। कृपया फ्रंट डेस्क से संपर्क करें।'
        })
    },
    cancelled: {
        en: (p) => ({
            title: 'Appointment cancelled',
            message: `Your appointment on ${p.date} at ${p.time} has been cancelled.`
        }),
        hi: (p) => ({
            title: 'अपॉइंटमेंट रद्द हुई',
            message: `${p.date} को ${p.time} पर आपकी अपॉइंटमेंट रद्द कर दी गई है।`
        })
    },
    medicine: {
        en: (p) => ({ title: 'Medicine reminder', message: `Time to take your medicine: ${p.list}.` }),
        hi: (p) => ({ title: 'दवा लेने का समय', message: `अपनी दवा लेने का समय हो गया है: ${p.list}।` })
    },
    refill: {
        en: (p) => ({ title: 'Medicine ending soon', message: `Tomorrow is the last day of: ${p.list}. If you still need it, ask for a refill in My Prescriptions or see your doctor.` }),
        hi: (p) => ({ title: 'दवा खत्म होने वाली है', message: `कल इन दवाओं का आख़िरी दिन है: ${p.list}। ज़रूरत हो तो "मेरे पर्चे" में रिफ़िल माँगें या डॉक्टर से मिलें।` })
    },
    followup: {
        en: (p) => ({
            title: p.today ? 'Follow-up visit today' : 'Follow-up visit tomorrow',
            message: `Dr. ${p.doctor} asked you to come for a follow-up on ${p.date}. Book your visit if you have not already.`
        }),
        hi: (p) => ({
            title: p.today ? 'आज फ़ॉलो-अप विज़िट है' : 'कल फ़ॉलो-अप विज़िट है',
            message: `Dr. ${p.doctor} ने आपको ${p.date} को दोबारा दिखाने के लिए कहा है। अगर अपॉइंटमेंट नहीं ली है तो बुक कर लें।`
        })
    },
    // A doctor or admin changed the status of a visit
    status: {
        en: (p) => ({
            title: `Appointment ${capitalise(p.status)}`,
            message: `Your appointment with Dr. ${p.doctor} has been ${p.status}.`
        }),
        hi: (p) => ({
            title: `अपॉइंटमेंट: ${STATUS_HI[p.status] || p.status}`,
            message: `Dr. ${p.doctor} के साथ आपकी अपॉइंटमेंट की स्थिति बदलकर "${STATUS_HI[p.status] || p.status}" हो गई है।`
        })
    }
};

const languageOf = (lang) => (LANGUAGES.includes(lang) ? lang : 'en');

// { title, message, lines? } for a template, filled in for one patient
const compose = (lang, key, params = {}) => {
    const language = languageOf(lang);
    const filled = {
        ...params,
        token: params.token == null ? undefined : pad(params.token),
        date: params.when ? readableDate(params.when, localeOf(language)) : undefined,
        time: params.when ? readableTime(params.when, localeOf(language)) : undefined
    };
    return templates[key][language](filled);
};

module.exports = { LANGUAGES, compose, languageOf };
