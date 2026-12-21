import { useEffect } from 'react';
import { INTRO_KEY, SHOW_MS } from './introState';

const IntroSplash = ({ onDone }) => {
    useEffect(() => {
        try { sessionStorage.setItem(INTRO_KEY, '1'); } catch { /* private mode */ }
        const timer = setTimeout(onDone, SHOW_MS);
        return () => clearTimeout(timer);
    }, [onDone]);

    return (
        <div className="intro" role="status" aria-label="MedCare" onClick={onDone}>
            <div className="intro-scene" aria-hidden="true">
                <div className="intro-stage">
                    <div className="intro-tile intro-a" />
                    <div className="intro-tile intro-b" />
                    <div className="intro-tile intro-c" />
                    <div className="intro-tile intro-d">
                        <span className="intro-plus"><i /><i /></span>
                    </div>
                </div>
                <div className="intro-shadow" />
            </div>
            <p className="intro-word" aria-hidden="true"><span>Med</span><b>Care</b></p>
        </div>
    );
};

export default IntroSplash;
