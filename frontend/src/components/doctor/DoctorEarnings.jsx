import { useState, useEffect } from 'react';
import axios from 'axios';
import { DollarSign, TrendingUp, Calendar } from 'lucide-react';
import API_BASE_URL from '../../config';
import AnimatedNumber from '../ui/AnimatedNumber';

const DoctorEarnings = () => {
    const [earnings, setEarnings] = useState({ total: 0, monthly: 0, change: null, payments: [] });

    // Real figures from the server: lifetime total, this month, change on last month, latest payments
    useEffect(() => {
        const fetchEarnings = async () => {
            try {
                const token = localStorage.getItem('token');
                const config = { headers: { Authorization: `Bearer ${token}` } };
                const res = await axios.get(`${API_BASE_URL}/api/doctor/stats`, config);
                const d = res.data.data;
                setEarnings({
                    total: d.totalEarnings || 0,
                    monthly: d.monthEarnings || 0,
                    change: d.monthChange ?? null,
                    payments: d.recentPayments || []
                });
            } catch (error) {
                console.error(error);
            }
        };
        fetchEarnings();
    }, []);

    const { change } = earnings;

    return (
        <div className="space-y-6">
            <h2 className="text-2xl font-bold text-gray-900">My Earnings</h2>

            <div className="stagger grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-gradient-to-br from-teal-600 via-teal-500 to-blue-600 p-6 rounded-3xl shadow-lg text-white transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl">
                    <p className="flex items-center gap-2 text-teal-50 font-medium mb-1"><DollarSign size={18} /> Total Earnings</p>
                    <h3 className="text-4xl font-bold"><AnimatedNumber value={`$${earnings.total}`} /></h3>
                    <p className="text-sm text-teal-50 mt-4 opacity-80">Lifetime revenue from consultations</p>
                </div>
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                    <p className="flex items-center gap-2 text-gray-500 font-medium mb-1"><Calendar size={18} /> This Month</p>
                    <h3 className="text-4xl font-bold text-gray-900"><AnimatedNumber value={`$${earnings.monthly}`} /></h3>
                    {change === null ? (
                        <p className="text-sm text-gray-400 mt-4 font-medium">Nothing earned last month to compare with</p>
                    ) : (
                        <p className={`text-sm mt-4 font-medium flex items-center gap-1 ${change >= 0 ? 'text-green-600' : 'text-rose-600'}`}>
                            <TrendingUp size={16} className={change >= 0 ? '' : 'rotate-180'} /> {change >= 0 ? '+' : '-'}{Math.abs(change)}% from last month
                        </p>
                    )}
                </div>
            </div>

            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                <h3 className="text-lg font-bold text-gray-900 mb-4">Recent Transactions</h3>
                {earnings.payments.length === 0 ? (
                    <div className="text-center py-12 text-gray-400 bg-gray-50 rounded-xl border border-dashed border-gray-200">
                        <p>No payments received yet.</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="rtable w-full text-left text-sm">
                            <thead>
                                <tr className="border-b border-gray-100 text-xs font-semibold text-gray-400">
                                    <th className="py-2 pr-4">Date</th>
                                    <th className="py-2 pr-4">Patient</th>
                                    <th className="py-2 pr-4">Method</th>
                                    <th className="py-2 text-right">Amount</th>
                                </tr>
                            </thead>
                            <tbody>
                                {earnings.payments.map((p) => (
                                    <tr key={p._id} className="border-b border-gray-50">
                                        <td className="py-3 pr-4 text-gray-600">{new Date(p.paidAt).toLocaleDateString()}</td>
                                        <td className="py-3 pr-4 font-medium text-gray-900">{p.patient || '-'}</td>
                                        <td className="py-3 pr-4 text-gray-600">{p.method || '-'}</td>
                                        <td className="py-3 text-right font-bold text-gray-900">${p.amount}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
};

export default DoctorEarnings;
