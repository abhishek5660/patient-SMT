import { useEffect, useRef, useState } from 'react';

const TEXT_FIELDS = 'textarea, [contenteditable="true"], input:not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([type="range"]):not([type="color"])';
const CLICKABLE = 'a, button, select, label, summary, [role="button"], .cursor-pointer, input, .react-datepicker__day, .recharts-bar-rectangle';
const BLOCKED = ':disabled, .cursor-not-allowed';

const stateFor = (target) => {
    if (!(target instanceof Element)) return 'default';
    if (target.closest(BLOCKED)) return 'blocked';
    if (target.closest(TEXT_FIELDS)) return 'text';
    if (target.closest(CLICKABLE)) return 'hover';
    return 'default';
};

/**
 * Stylish pointer: a gradient dot with a ring that trails behind it. Used only
 * with a mouse; touch screens keep their normal behaviour. The elements are
 * moved directly, so pointer movement never re-renders React.
 */
const CustomCursor = () => {
    const [enabled, setEnabled] = useState(() => window.matchMedia('(pointer: fine)').matches);
    const root = useRef(null);
    const dot = useRef(null);
    const ring = useRef(null);

    useEffect(() => {
        const query = window.matchMedia('(pointer: fine)');
        const update = () => setEnabled(query.matches);
        query.addEventListener('change', update);
        return () => query.removeEventListener('change', update);
    }, []);

    useEffect(() => {
        if (!enabled) return undefined;
        const html = document.documentElement;
        const node = root.current;
        const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const target = { x: 0, y: 0 };
        const trail = { x: 0, y: 0 };
        let frame = 0;
        let seen = false;

        const place = (el, p) => { el.style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`; };

        const follow = () => {
            const ease = calm ? 1 : 0.2;
            trail.x += (target.x - trail.x) * ease;
            trail.y += (target.y - trail.y) * ease;
            place(ring.current, trail);
            // The loop rests as soon as the ring has caught up
            frame = Math.abs(target.x - trail.x) + Math.abs(target.y - trail.y) > 0.1 ? requestAnimationFrame(follow) : 0;
        };

        const hide = () => { node.dataset.visible = 'false'; };

        const onMove = (e) => {
            if (e.pointerType === 'touch') {
                hide();
                html.classList.remove('mc-cursor-on');
                return;
            }
            target.x = e.clientX;
            target.y = e.clientY;
            if (!seen) {
                seen = true;
                Object.assign(trail, target);
                place(ring.current, trail);
            }
            // The normal cursor is hidden only once ours is actually on screen
            html.classList.add('mc-cursor-on');
            place(dot.current, target);
            // Frames from other websites (e.g. the payment window) draw their own cursor
            node.dataset.visible = e.target.tagName === 'IFRAME' ? 'false' : 'true';
            node.dataset.state = stateFor(e.target);
            if (!frame) frame = requestAnimationFrame(follow);
        };

        const onDown = (e) => {
            if (e.pointerType === 'touch') return;
            onMove(e); // a pen or remote pointer can press without moving first
            node.dataset.down = 'true';
            const ripple = document.createElement('span');
            ripple.className = 'mc-ripple';
            ripple.style.left = `${e.clientX}px`;
            ripple.style.top = `${e.clientY}px`;
            ripple.addEventListener('animationend', () => ripple.remove());
            node.appendChild(ripple);
            setTimeout(() => ripple.remove(), 800);
        };
        const onUp = () => { node.dataset.down = 'false'; };
        const onOver = (e) => { if (e.target.tagName === 'IFRAME') hide(); };
        const onOut = (e) => { if (!e.relatedTarget) hide(); };

        window.addEventListener('pointermove', onMove, { passive: true });
        window.addEventListener('pointerdown', onDown, { passive: true });
        window.addEventListener('pointerup', onUp, { passive: true });
        window.addEventListener('pointercancel', onUp, { passive: true });
        window.addEventListener('mouseover', onOver, { passive: true });
        window.addEventListener('mouseout', onOut, { passive: true });
        window.addEventListener('blur', onUp);

        return () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerdown', onDown);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onUp);
            window.removeEventListener('mouseover', onOver);
            window.removeEventListener('mouseout', onOut);
            window.removeEventListener('blur', onUp);
            cancelAnimationFrame(frame);
            html.classList.remove('mc-cursor-on');
        };
    }, [enabled]);

    if (!enabled) return null;

    return (
        <div ref={root} className="mc-cursor" data-visible="false" data-state="default" data-down="false" aria-hidden="true">
            <div ref={ring} className="mc-follow"><div className="mc-ring" /></div>
            <div ref={dot} className="mc-follow"><div className="mc-dot" /></div>
        </div>
    );
};

export default CustomCursor;
