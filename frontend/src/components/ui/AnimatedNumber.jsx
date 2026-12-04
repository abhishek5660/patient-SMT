import { useEffect, useState } from 'react';

const DURATION = 900;

/**
 * Counts up to the number inside `value` (e.g. 1248, "$48,250", "$860").
 * The final frame is always the original value, untouched.
 */
const AnimatedNumber = ({ value }) => {
    const [display, setDisplay] = useState(value);

    useEffect(() => {
        const text = String(value);
        const match = text.match(/^(\D*)([\d,]+)(\D*)$/);
        const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        if (!match || reduce) {
            setDisplay(value);
            return undefined;
        }

        const [, prefix, digits, suffix] = match;
        const target = Number(digits.replace(/,/g, ''));
        const grouped = digits.includes(',');
        let frame;
        let start;

        const tick = (now) => {
            start ??= now;
            const progress = Math.min((now - start) / DURATION, 1);
            if (progress === 1) {
                setDisplay(value);
                return;
            }
            const current = Math.round(target * (1 - Math.pow(1 - progress, 3)));
            setDisplay(`${prefix}${grouped ? current.toLocaleString('en-US') : current}${suffix}`);
            frame = requestAnimationFrame(tick);
        };

        frame = requestAnimationFrame(tick);
        // Background tabs pause animation frames; make sure the real value lands.
        const settle = setTimeout(() => setDisplay(value), DURATION + 150);

        return () => {
            cancelAnimationFrame(frame);
            clearTimeout(settle);
        };
    }, [value]);

    return display;
};

export default AnimatedNumber;
