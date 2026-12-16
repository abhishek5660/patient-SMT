import { embedUrl } from './geo';

const MapView = ({ lat, lng, title, span = 0.006, marker = true, className = 'h-64' }) => (
    <iframe
        title={title}
        src={embedUrl({ lat, lng }, span, marker)}
        loading="lazy"
        referrerPolicy="strict-origin-when-cross-origin"
        className={`block w-full border-2 border-slate-900 bg-slate-100 ${className}`}
    />
);

export default MapView;
