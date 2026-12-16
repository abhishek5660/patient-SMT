import { useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { LocateFixed, Search, X } from 'lucide-react';
import API_BASE_URL from '../../config';
import { auth } from '../../live';
import MapView from '../ui/MapView';
import { hasPoint, parsePoint } from '../ui/geo';

// Choose a spot on the map: by name, by pasted link, or from where the admin is standing
const LocationPicker = ({ value, onChange, suggestion = '' }) => {
    const [text, setText] = useState('');
    const [busy, setBusy] = useState(false);

    const find = async () => {
        const typed = text.trim() || suggestion.trim();
        if (!typed) return toast.error('Type a place name, or paste a Google Maps link');
        const point = parsePoint(typed);
        if (point) return onChange(point);
        if (/^https?:/i.test(typed)) return toast.error('That short link has no location in it. Open it, then copy the full address from the browser.');

        setBusy(true);
        try {
            const { data } = await axios.get(`${API_BASE_URL}/api/places/find`, { ...auth(), params: { q: typed } });
            if (!data.data) return toast.error('Place not found. Try the town name, or paste a Google Maps link.');
            onChange({ lat: data.data.lat, lng: data.data.lng });
            toast.info(`Found: ${data.data.name}. Check the pin on the map.`);
        } catch (error) {
            toast.error(error.response?.data?.message || 'Map search is not available right now');
        } finally {
            setBusy(false);
        }
    };

    const here = () => {
        if (!navigator.geolocation) return toast.error('This device cannot tell its location');
        setBusy(true);
        navigator.geolocation.getCurrentPosition(
            ({ coords }) => {
                onChange({ lat: Number(coords.latitude.toFixed(6)), lng: Number(coords.longitude.toFixed(6)) });
                setBusy(false);
            },
            () => {
                toast.error('Could not get the location. Allow location access and try again.');
                setBusy(false);
            },
            { enableHighAccuracy: true, timeout: 15000 }
        );
    };

    return (
        <fieldset className="space-y-2">
            <legend className="mb-1 text-xs font-bold text-slate-500">Map location (optional)</legend>
            <div className="flex gap-2">
                <input
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); find(); } }}
                    placeholder="Place name or Google Maps link"
                    aria-label="Place name or Google Maps link"
                    className="input-field min-w-0 flex-1"
                />
                <button type="button" onClick={find} disabled={busy} className="btn-outline flex items-center gap-2 !px-3 !py-2 text-sm"><Search size={16} /> Find</button>
            </div>
            <div className="flex flex-wrap gap-2">
                <button type="button" onClick={here} disabled={busy} className="btn-outline flex items-center gap-2 !px-3 !py-2 text-sm"><LocateFixed size={16} /> Use my current location</button>
                {hasPoint(value) && <button type="button" onClick={() => onChange(null)} className="btn-outline flex items-center gap-2 !px-3 !py-2 text-sm"><X size={16} /> Remove pin</button>}
            </div>
            {hasPoint(value) && <MapView lat={value.lat} lng={value.lng} title="Chosen location" className="h-52" />}
        </fieldset>
    );
};

export default LocationPicker;
