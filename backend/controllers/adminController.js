const mongoose = require('mongoose');
const User = require('../models/User');
const Appointment = require('../models/Appointment');
const Payment = require('../models/Payment');
const Report = require('../models/Report');
const Prescription = require('../models/Prescription');
const MedicalRecord = require('../models/MedicalRecord');
const Invoice = require('../models/Invoice');

const DAY = 24 * 60 * 60 * 1000;
const clinicZone = () => process.env.CLINIC_TIMEZONE || 'Asia/Kolkata';

// Change from the 30 days before to the last 30 days, in percent. Null when there was nothing
// before to compare with, so the screen shows no percentage instead of an invented one.
const percentChange = (now, before) => (before > 0 ? Math.round(((now - before) / before) * 1000) / 10 : null);

// Completed payments added up per calendar month for one year (12 numbers, Jan..Dec)
const monthlyRevenue = async (year) => {
    const rows = await Payment.aggregate([
        { $match: { status: 'completed' } },
        { $addFields: { when: { $ifNull: ['$paidAt', '$createdAt'] } } },
        { $addFields: { y: { $year: { date: '$when', timezone: clinicZone() } }, m: { $month: { date: '$when', timezone: clinicZone() } } } },
        { $match: { y: year } },
        { $group: { _id: '$m', total: { $sum: '$amount' } } }
    ]);
    const months = Array(12).fill(0);
    rows.forEach((row) => { months[row._id - 1] = row.total; });
    return months;
};

// @desc    Get Admin Dashboard Stats
// @route   GET /api/admin/stats
// @access  Private/Admin
exports.getAdminStats = async (req, res) => {
    try {
        const now = Date.now();
        const last30 = new Date(now - 30 * DAY);
        const before30 = new Date(now - 60 * DAY);
        const year = Number(new Intl.DateTimeFormat('en-CA', { year: 'numeric', timeZone: clinicZone() }).format(now));
        const inWindow = (field) => ({ [field]: { $gte: last30 } });
        const inPrevious = (field) => ({ [field]: { $gte: before30, $lt: last30 } });
        const paidSum = async (range) => {
            const rows = await Payment.aggregate([
                { $match: { status: 'completed' } },
                { $addFields: { when: { $ifNull: ['$paidAt', '$createdAt'] } } },
                { $match: { when: range } },
                { $group: { _id: null, total: { $sum: '$amount' } } }
            ]);
            return rows[0]?.total || 0;
        };

        const [
            patientsNow, patientsBefore, doctorsNow, doctorsBefore, apptsNow, apptsBefore, revenueNow, revenueBefore,
            thisYear, lastYear
        ] = await Promise.all([
            User.countDocuments({ role: 'patient', ...inWindow('createdAt') }),
            User.countDocuments({ role: 'patient', ...inPrevious('createdAt') }),
            User.countDocuments({ role: 'doctor', ...inWindow('createdAt') }),
            User.countDocuments({ role: 'doctor', ...inPrevious('createdAt') }),
            Appointment.countDocuments(inWindow('createdAt')),
            Appointment.countDocuments(inPrevious('createdAt')),
            paidSum({ $gte: last30 }),
            paidSum({ $gte: before30, $lt: last30 }),
            monthlyRevenue(year),
            monthlyRevenue(year - 1)
        ]);

        const [totalPatients, totalDoctors, totalAppointments, pendingPayments, payments, recentActivity] = await Promise.all([
            User.countDocuments({ role: 'patient' }),
            User.countDocuments({ role: 'doctor' }),
            Appointment.countDocuments(),
            Payment.countDocuments({ status: 'pending' }),
            Payment.find({ status: 'completed' }).select('amount').lean(),
            // Recent Activity (Example: Last 5 appointments)
            Appointment.find()
                .sort({ createdAt: -1 })
                .limit(5)
                .populate('patient', 'name')
                .populate('doctor', 'name')
        ]);

        // Calculate Revenue
        const totalRevenue = payments.reduce((acc, curr) => acc + curr.amount, 0);

        res.status(200).json({
            success: true,
            data: {
                totalPatients,
                totalDoctors,
                totalAppointments,
                totalRevenue,
                pendingPayments,
                recentActivity,
                // Real figures for the overview: new in the last 30 days and the change against the 30 days before
                trends: {
                    patients: { last30: patientsNow, change: percentChange(patientsNow, patientsBefore) },
                    doctors: { last30: doctorsNow, change: percentChange(doctorsNow, doctorsBefore) },
                    appointments: { last30: apptsNow, change: percentChange(apptsNow, apptsBefore) },
                    revenue: { last30: revenueNow, change: percentChange(revenueNow, revenueBefore) }
                },
                revenueByMonth: { year, thisYear, lastYear }
            }
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @desc    Get All Doctors
// @route   GET /api/admin/doctors
// @access  Private/Admin
exports.getAllDoctors = async (req, res) => {
    try {
        const doctors = await User.find({ role: 'doctor' }).select('-password');
        res.status(200).json({ success: true, count: doctors.length, data: doctors });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @desc    Get All Patients
// @route   GET /api/admin/patients
// @access  Private/Admin
exports.getAllPatients = async (req, res) => {
    try {
        const patients = await User.find({ role: 'patient' }).select('-password');
        res.status(200).json({ success: true, count: patients.length, data: patients });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @desc    Full history of one patient
// @route   GET /api/admin/patients/:id/history
// @access  Private/Admin
exports.getPatientHistory = async (req, res) => {
    try {
        const patient = await User.findOne({ _id: req.params.id, role: 'patient' });
        if (!patient) {
            return res.status(404).json({ success: false, message: 'Patient not found' });
        }

        const filter = { patient: patient._id };
        const [appointments, prescriptions, records, reports, invoices] = await Promise.all([
            Appointment.find(filter).populate('doctor', 'name').sort({ appointmentDate: -1 }),
            Prescription.find(filter).populate('doctor', 'name').sort({ date: -1 }),
            MedicalRecord.find(filter).populate('doctor', 'name').sort({ createdAt: -1 }),
            Report.find(filter).sort({ uploadedAt: -1 }),
            Invoice.find(filter).sort({ createdAt: -1 })
        ]);

        res.status(200).json({ success: true, data: { appointments, prescriptions, records, reports, invoices } });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @desc    Delete User (Doctor/Patient)
// @route   DELETE /api/admin/users/:id
// @access  Private/Admin
exports.deleteUser = async (req, res) => {
    try {
        const user = await User.findById(req.params.id);
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }

        // Prevent deleting other admins (safety check)
        if (user.role === 'admin') {
            return res.status(400).json({ success: false, message: 'Cannot delete admin' });
        }

        await user.deleteOne();
        res.status(200).json({ success: true, message: 'User deleted' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @desc    Get All Appointments
// @route   GET /api/admin/appointments
// @access  Private/Admin
exports.getAllAppointments = async (req, res) => {
    try {
        const appointments = await Appointment.find()
            .populate('patient', 'name email')
            .populate('doctor', 'name specialization')
            .sort({ appointmentDate: -1 });

        res.status(200).json({ success: true, count: appointments.length, data: appointments });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @desc    Get All Payments
// @route   GET /api/admin/payments
// @access  Private/Admin
exports.getAllPayments = async (req, res) => {
    try {
        const payments = await Payment.find()
            .populate('patient', 'name')
            .populate({
                path: 'appointment',
                populate: { path: 'doctor', select: 'name' }
            })
            .sort({ createdAt: -1 });

        res.status(200).json({ success: true, count: payments.length, data: payments });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @desc    Add New Doctor
// @route   POST /api/admin/doctors
// @access  Private/Admin
exports.addDoctor = async (req, res) => {
    try {
        const { name, email, password, specialization, experience, consultationFee, qualifications } = req.body;

        // Check if user exists
        let user = await User.findOne({ email });
        if (user) {
            return res.status(400).json({ success: false, message: 'User already exists' });
        }

        // Create user
        user = await User.create({
            name,
            email,
            password, // Will be hashed by pre-save hook in User model
            role: 'doctor',
            specialization,
            experience,
            consultationFee,
            qualifications,
            isApproved: true // Admin-added doctors should be approved by default
        });

        res.status(201).json({ success: true, data: user });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @desc    Show or hide a doctor on the public doctor list
// @route   PUT /api/admin/doctors/:id/approval
// @access  Private/Admin
exports.setDoctorApproval = async (req, res) => {
    try {
        const { isApproved } = req.body;
        if (typeof isApproved !== 'boolean') {
            return res.status(400).json({ success: false, message: 'isApproved must be true or false' });
        }

        // Only this one field changes, so an incomplete older profile cannot block it
        const doctor = mongoose.isValidObjectId(req.params.id) && await User.findOneAndUpdate(
            { _id: req.params.id, role: 'doctor' },
            { $set: { isApproved } },
            { new: true }
        ).select('name isApproved');
        if (!doctor) return res.status(404).json({ success: false, message: 'Doctor not found' });

        res.status(200).json({ success: true, data: doctor });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @desc    Update Doctor Details
// @route   PUT /api/admin/doctors/:id
// @access  Private/Admin
exports.updateDoctor = async (req, res) => {
    try {
        const { name, email, password, specialization, experience, consultationFee, qualifications } = req.body;

        let doctor = await User.findById(req.params.id);
        if (!doctor || doctor.role !== 'doctor') {
            return res.status(404).json({ success: false, message: 'Doctor not found' });
        }

        // Update fields
        doctor.name = name || doctor.name;
        doctor.email = email || doctor.email;
        doctor.specialization = specialization || doctor.specialization;
        doctor.experience = experience || doctor.experience;
        doctor.consultationFee = consultationFee || doctor.consultationFee;
        doctor.qualifications = qualifications || doctor.qualifications;
        if (password) doctor.password = password; // hashed by the User model before saving

        await doctor.save();
        res.status(200).json({ success: true, data: doctor });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};
