const Appointment = require('../models/Appointment');
const User = require('../models/User');
const Prescription = require('../models/Prescription');
const Payment = require('../models/Payment');
const queue = require('../utils/queue');
const { dayOf, today } = require('../utils/clinicTime');
const { leaveOn } = require('../utils/slots');

// @desc    Book a visit for one of this doctor's patients
// @route   POST /api/doctor/appointments
// @access  Private/Doctor
exports.bookForPatient = async (req, res) => {
    try {
        const { patientId, appointmentDate, reason } = req.body;

        // Only people who have already booked with this doctor, and only into
        // this doctor's own queue
        const known = /^[a-f\d]{24}$/i.test(String(patientId || ''))
            && await Appointment.exists({ doctor: req.user._id, patient: patientId });
        const patient = known && await User.findOne({ _id: patientId, role: 'patient' });
        if (!patient) {
            return res.status(404).json({ success: false, message: 'Choose one of your patients' });
        }

        const when = new Date(appointmentDate);
        if (!appointmentDate || Number.isNaN(when.getTime()) || dayOf(when) < today()) {
            return res.status(400).json({ success: false, message: 'Choose today or a later date' });
        }
        if (!String(reason || '').trim()) {
            return res.status(400).json({ success: false, message: 'Enter the reason for the visit' });
        }
        const me = await User.findById(req.user._id).select('+daysOff');
        if (leaveOn(me, dayOf(when))) {
            return res.status(400).json({ success: false, message: 'You are on leave that day. Choose another date or remove the leave first.' });
        }

        const appointment = await Appointment.create({
            patient: patient._id,
            doctor: req.user._id,
            appointmentDate: when,
            reason: String(reason).trim(),
            status: 'scheduled', // booked by the doctor, so already confirmed
            token: await queue.newToken(req.user._id, when)
        });

        await queue.record(req.user, 'booked for patient', appointment);
        await queue.sendBookingNotice(appointment._id);
        await queue.queueChanged(req.user._id, appointment.token.day);

        res.status(201).json({ success: true, data: appointment });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @desc    Get Doctor Dashboard Stats
// @route   GET /api/doctor/stats
// @access  Private/Doctor
exports.getDoctorStats = async (req, res) => {
    try {
        const doctorId = req.user.id;

        const [totalAppointments, pendingAppointments, completedAppointments, appointments, uniquePatients] = await Promise.all([
            Appointment.countDocuments({ doctor: doctorId }),
            Appointment.countDocuments({ doctor: doctorId, status: { $in: queue.OPEN } }),
            Appointment.countDocuments({ doctor: doctorId, status: 'completed' }),
            Appointment.find({ doctor: doctorId }).select('_id').lean(),
            // Unique patients
            Appointment.distinct('patient', { doctor: doctorId })
        ]);

        // Total earnings: completed payments for this doctor's appointments
        const payments = await Payment.find({
            appointment: { $in: appointments.map(a => a._id) },
            status: 'completed'
        }).select('amount').lean();

        const totalEarnings = payments.reduce((acc, curr) => acc + curr.amount, 0);

        // This month and last month (clinic time), plus the latest payments for the table
        const zone = process.env.CLINIC_TIMEZONE || 'Asia/Kolkata';
        const monthKey = (date) => new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', timeZone: zone }).format(date);
        const thisMonth = monthKey(new Date());
        const lastMonthDate = new Date();
        lastMonthDate.setDate(1);
        lastMonthDate.setMonth(lastMonthDate.getMonth() - 1);
        const lastMonth = monthKey(lastMonthDate);
        const mine = await Payment.find({ appointment: { $in: appointments.map(a => a._id) }, status: 'completed' })
            .select('amount method paidAt createdAt patient')
            .populate('patient', 'name')
            .sort('-createdAt')
            .lean();
        const paidOn = (p) => new Date(p.paidAt || p.createdAt);
        const sumFor = (key) => mine.filter(p => monthKey(paidOn(p)) === key).reduce((acc, p) => acc + p.amount, 0);
        const monthEarnings = sumFor(thisMonth);
        const lastMonthEarnings = sumFor(lastMonth);
        const recentPayments = mine
            .sort((x, y) => paidOn(y) - paidOn(x))
            .slice(0, 10)
            .map(p => ({ _id: p._id, amount: p.amount, method: p.method || '', patient: p.patient?.name || '', paidAt: paidOn(p) }));

        res.status(200).json({
            success: true,
            data: {
                totalPatients: uniquePatients.length,
                totalAppointments,
                pendingAppointments,
                completedAppointments,
                totalEarnings,
                monthEarnings,
                // Null when last month had nothing to compare with
                monthChange: lastMonthEarnings > 0 ? Math.round(((monthEarnings - lastMonthEarnings) / lastMonthEarnings) * 1000) / 10 : null,
                recentPayments
            }
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @desc    Get Doctor's Appointments with filters
// @route   GET /api/doctor/appointments
// @access  Private/Doctor
exports.getDoctorAppointments = async (req, res) => {
    try {
        const { status, date } = req.query;
        let query = { doctor: req.user.id };

        if (status && status !== 'all') {
            query.status = status;
        }

        if (date) {
            // Match specific date (ignoring time)
            const startDate = new Date(date);
            const endDate = new Date(date);
            endDate.setDate(endDate.getDate() + 1);
            query.appointmentDate = { $gte: startDate, $lt: endDate };
        }

        const appointments = await Appointment.find(query)
            .populate('patient', 'name age gender profileImage')
            .sort({ appointmentDate: 1 });

        res.status(200).json({
            success: true,
            count: appointments.length,
            data: appointments
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @desc    Get Doctor's Patients
// @route   GET /api/doctor/patients
// @access  Private/Doctor
exports.getDoctorPatients = async (req, res) => {
    try {
        // Find all appointments for this doctor and populate patient details
        const appointments = await Appointment.find({ doctor: req.user.id }).populate('patient', 'name email phone age gender address profileImage');

        // Extract unique patients manually
        const patientsMap = new Map();
        appointments.forEach(appt => {
            if (appt.patient && !patientsMap.has(appt.patient._id.toString())) {
                patientsMap.set(appt.patient._id.toString(), appt.patient);
            }
        });

        const patients = Array.from(patientsMap.values());

        res.status(200).json({
            success: true,
            count: patients.length,
            data: patients
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @desc    Update Appointment Status
// @route   PUT /api/doctor/appointments/:id
// @access  Private/Doctor
exports.updateAppointmentStatus = async (req, res) => {
    try {
        const { status } = req.body;
        const appointment = await Appointment.findById(req.params.id);

        if (!appointment) {
            return res.status(404).json({ success: false, message: 'Appointment not found' });
        }

        if (appointment.doctor.toString() !== req.user.id) {
            return res.status(401).json({ success: false, message: 'Not authorized' });
        }

        const before = appointment.toObject();
        appointment.status = status;
        await appointment.save();
        await queue.afterEdit(before, appointment._id);
        await queue.record(req.user, `status ${status}`, appointment);

        res.status(200).json({
            success: true,
            data: appointment
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};
