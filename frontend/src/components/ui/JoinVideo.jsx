import { useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { Video } from 'lucide-react';
import API_BASE_URL from '../../config';
import { useT } from '../../i18n/LanguageContext';

// Opens the video call for one visit
const JoinVideo = ({ appointmentId, className = 'btn-primary' }) => {
    const { t } = useT();
    const [busy, setBusy] = useState(false);

    const join = async () => {
        // The tab is opened during the click, so the browser does not block it
        const tab = window.open('', '_blank');
        setBusy(true);
        try {
            const config = { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } };
            const { data } = await axios.get(`${API_BASE_URL}/api/appointments/${appointmentId}/join`, config);
            if (tab) {
                tab.opener = null;
                tab.location.href = data.data.url;
            } else {
                window.location.assign(data.data.url);
            }
        } catch (error) {
            tab?.close();
            toast.error(error.response?.data?.message || t('Could not open the video call'));
        } finally {
            setBusy(false);
        }
    };

    return (
        <button type="button" onClick={join} disabled={busy} className={`inline-flex items-center justify-center gap-2 ${className}`}>
            <Video size={18} />
            {t('Join video call')}
        </button>
    );
};

export default JoinVideo;
