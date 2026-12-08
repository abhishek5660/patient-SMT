// Live updates. One shared connection per signed-in tab; the server only says
// that something changed, and each screen reloads what it may see.
import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import API_BASE_URL from './config';

export const auth = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });

const listeners = new Set();
let control = null;

const emit = (event) => listeners.forEach((listener) => {
    if (event === '*' || listener.event === event) listener.run();
});

const connect = async (own) => {
    let delay = 3000;
    let connectedBefore = false;
    while (!own.signal.aborted) {
        try {
            // The sign-in token travels in a header, never in the address
            const res = await fetch(`${API_BASE_URL}/api/queue/stream`, { ...auth(), signal: own.signal });
            if (res.ok && res.body) {
                if (connectedBefore) emit('*'); // catch up after a gap
                connectedBefore = true;
                delay = 3000;
                const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
                let buffer = '';
                for (;;) {
                    const { value, done } = await reader.read();
                    if (done) break;
                    const lines = (buffer + value).split('\n');
                    buffer = lines.pop();
                    lines.filter((line) => line.startsWith('event: ')).forEach((line) => emit(line.slice(7).trim()));
                }
            } else {
                delay = res.status === 401 || res.status === 403 ? 60000 : Math.min(delay * 2, 30000);
            }
        } catch {
            delay = Math.min(delay * 2, 30000);
        }
        if (!own.signal.aborted) await new Promise((resolve) => setTimeout(resolve, delay));
    }
};

const subscribe = (listener) => {
    listeners.add(listener);
    if (!control) {
        control = new AbortController();
        connect(control);
    }
    return () => {
        listeners.delete(listener);
        if (!listeners.size && control) {
            control.abort();
            control = null;
        }
    };
};

// Runs `run` whenever the server reports `event` ('queue' or 'notification')
export const useLive = (event, run) => {
    const latest = useRef(run);
    latest.current = run;
    useEffect(() => {
        let timer;
        const stop = subscribe({
            event,
            // Several changes close together cause one reload
            run: () => {
                clearTimeout(timer);
                timer = setTimeout(() => latest.current(), 250);
            }
        });
        return () => {
            clearTimeout(timer);
            stop();
        };
    }, [event]);
};

// Data that stays current: reloads on queue changes, and every 30 seconds as a backup
export const useQueueData = (path) => {
    const [state, setState] = useState({ data: null, loading: true, error: false });
    const request = useRef(0);

    const reload = useCallback(async () => {
        const id = ++request.current;
        try {
            const res = await axios.get(`${API_BASE_URL}${path}`, auth());
            if (id === request.current) setState({ data: res.data.data, loading: false, error: false });
        } catch (error) {
            console.error(error);
            if (id === request.current) setState((old) => ({ ...old, loading: false, error: true }));
        }
    }, [path]);

    useEffect(() => {
        reload();
        const timer = setInterval(reload, 30000);
        return () => clearInterval(timer);
    }, [reload]);
    useLive('queue', reload);

    return { ...state, reload };
};
