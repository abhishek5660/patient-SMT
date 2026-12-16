import { useEffect, useState } from 'react';
import axios from 'axios';
import API_BASE_URL from '../../config';
import { Stars } from '../ui/Stars';

// What patients said after their visits (names are not shown)
const MyFeedback = () => {
    const [data, setData] = useState(null);

    useEffect(() => {
        axios.get(`${API_BASE_URL}/api/reviews/doctor`, { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } })
            .then(({ data: body }) => setData(body.data))
            .catch(() => {});
    }, []);

    if (!data) return null;

    return (
        <section className="glass-card space-y-4 p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-lg font-bold text-gray-900">Patient Feedback</h3>
                {data.count > 0 && (
                    <p className="flex items-center gap-2 text-sm font-semibold text-gray-700">
                        <Stars value={data.average} /> {data.average} from {data.count} {data.count === 1 ? 'rating' : 'ratings'}
                    </p>
                )}
            </div>
            {data.count === 0 && <p className="text-sm font-medium text-gray-500">No ratings yet. Patients can rate a visit after it is completed.</p>}
            <ul className="divide-y divide-slate-100">
                {data.reviews.map((review, index) => (
                    <li key={index} className="space-y-1 py-3">
                        <p className="flex items-center justify-between gap-3">
                            <Stars value={review.rating} />
                            <span className="text-xs text-gray-400">{new Date(review.date).toLocaleDateString()}</span>
                        </p>
                        {review.comment && <p className="text-sm text-gray-700">{review.comment}</p>}
                    </li>
                ))}
            </ul>
        </section>
    );
};

export default MyFeedback;
