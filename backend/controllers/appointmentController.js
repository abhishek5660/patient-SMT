const Appointment = require('../models/Appointment');
const User = require('../models/User');
const { createNotification } = require('./notificationController');
const queue = require('../utils/queue');
const { dayOf, today } = require('../utils/clinicTime');

// @desc    Book an appointment
// @route   POST /api/appointments
// @access  Private/Patient
exports.bookAppointment = async (req, res) => {
    try {
        const { doctorId, appointmentDate, reason } = req.body;

        const doctor = await User.findById(doctorId);
        if (!doctor || doctor.role !== 'doctor') {
            return res.status(404).json({ success: false, message: 'Doctor not found' });
        }

        const when = new Date(appointmentDate);
        if (!appointmentDate || Number.isNaN(when.getTime()) || dayOf(when) < today()) {
            return res.status(400).json({ success: false, message: 'Choose today or a later date' });
        }
        if (!String(reason || '').trim()) {
            return res.status(400).json({ success: false, message: 'Tell us the reason for your visit' });
        }

        // The token follows booking order within this doctor's day
        const appointment = await Appointment.create({
            patient: req.user.id,
            doctor: doctorId,
            appointmentDate: when,
            reason,
            token: await queue.newToken(doctor._id, when)
        });

        // Notify Doctor
        const patient = await User.findById(req.user.id);
        await createNotification(
            doctorId,
            'New Appointment Request',
            `Patient ${patient.name} has requested an appointment on ${new Date(appointmentDate).toLocaleDateString()}.`,
            'info'
        );

        await queue.sendBookingNotice(appointment._id);
        await queue.queueChanged(doctor._id, appointment.token.day);

        res.status(201).json({
            success: true,
            data: appointment,
            // Everything the patient needs to see straight away
            ticket: {
                token: appointment.token.number,
                appointmentDate: appointment.appointmentDate,
                doctorName: doctor.name
            }
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @desc    Get all appointments for a user (doctor or patient)
// @route   GET /api/appointments
// @access  Private
exports.getAppointments = async (req, res) => {
    try {
        let query;

        if (req.user.role === 'patient') {
            query = { patient: req.user.id };
        } else if (req.user.role === 'doctor') {
            query = { doctor: req.user.id };
        } else {
            // Admin sees all
            query = {};
        }

        const appointments = await Appointment.find(query)
            .populate('patient', 'name email')
            .populate('doctor', 'name specialization');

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

// @desc    Update appointment status/details
// @route   PUT /api/appointments/:id
// @access  Private
exports.updateAppointmentStatus = async (req, res) => {
    try {
        let appointment = await Appointment.findById(req.params.id);

        if (!appointment) {
            return res.status(404).json({ success: false, message: 'Appointment not found' });
        }

        const isUserPatient = req.user.role === 'patient';
        const isUserDoctor = req.user.role === 'doctor';
        const isUserAdmin = req.user.role === 'admin';

        // Ownership checks
        if (isUserPatient && appointment.patient.toString() !== req.user.id) {
            return res.status(401).json({ success: false, message: 'Not authorized to update this appointment' });
        }
        if (isUserDoctor && appointment.doctor.toString() !== req.user.id) {
            return res.status(401).json({ success: false, message: 'Not authorized to update this appointment' });
        }

        // Doctors cannot move an appointment to another patient or doctor
        if (isUserDoctor && !Object.keys(req.body).every((key) => ['status', 'appointmentDate', 'reason', 'notes'].includes(key))) {
            return res.status(400).json({ success: false, message: 'Invalid updates for doctor role' });
        }

        // Data restriction for patients
        if (isUserPatient) {
            const allowedFields = ['status', 'appointmentDate', 'reason'];
            const updates = Object.keys(req.body);
            const isValidOperation = updates.every((update) => allowedFields.includes(update));

            if (!isValidOperation) {
                return res.status(400).json({ success: false, message: 'Invalid updates for patient role' });
            }

            // Patients can only set status to 'cancelled'
            if (req.body.status && req.body.status !== 'cancelled') {
                return res.status(400).json({ success: false, message: 'Patients can only set status to cancelled' });
            }
        }

        // Tokens are written by the queue only, whoever is editing
        for (const key of Object.keys(req.body)) {
            if (key === 'token' || key.startsWith('token.') || key.startsWith('$')) delete req.body[key];
        }
        if (isUserPatient && ['completed', 'no-show'].includes(appointment.status)) {
            return res.status(400).json({ success: false, message: 'This visit is already closed' });
        }
        if (isUserPatient && req.body.appointmentDate !== undefined) {
            const when = new Date(req.body.appointmentDate);
            if (Number.isNaN(when.getTime()) || dayOf(when) < today()) {
                return res.status(400).json({ success: false, message: 'Choose today or a later date' });
            }
        }

        const before = appointment.toObject();
        const oldStatus = appointment.status;
        appointment = await Appointment.findByIdAndUpdate(req.params.id, req.body, {
            new: true,
            runValidators: true
        }).populate('doctor', 'name').populate('patient', 'name');

        // Notify relevant parties
        if (req.body.status && req.body.status !== oldStatus) {
            if (isUserDoctor || isUserAdmin) {
                // Notify Patient about status change
                await createNotification(
                    appointment.patient._id,
                    `Appointment ${req.body.status.charAt(0).toUpperCase() + req.body.status.slice(1)}`,
                    `Your appointment with Dr. ${appointment.doctor.name} has been ${req.body.status}.`,
                    req.body.status === 'approved' ? 'success' : 'warning'
                );
            } else if (isUserPatient && req.body.status === 'cancelled') {
                // Notify Doctor about patient cancellation
                await createNotification(
                    appointment.doctor._id,
                    'Appointment Cancelled',
                    `Patient ${appointment.patient.name} has cancelled their appointment scheduled for ${new Date(appointment.appointmentDate).toLocaleDateString()}.`,
                    'warning'
                );
            }
        }

        await queue.afterEdit(before, appointment._id);
        const saved = await Appointment.findById(appointment._id);
        await queue.record(req.user, req.body.status && req.body.status !== oldStatus ? `status ${req.body.status}` : 'edited', saved);

        res.status(200).json({
            success: true,
            data: appointment
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @desc    Delete appointment
// @route   DELETE /api/appointments/:id
// @access  Private/Admin
exports.deleteAppointment = async (req, res) => {
    try {
        const appointment = await Appointment.findById(req.params.id);

        if (!appointment) {
            return res.status(404).json({ success: false, message: 'Appointment not found' });
        }

        // Only admin can delete appointments for now
        if (req.user.role !== 'admin') {
            return res.status(401).json({ success: false, message: 'Not authorized to delete this appointment' });
        }

        await appointment.deleteOne();
        await queue.record(req.user, 'deleted', appointment);
        await queue.queueChanged(appointment.doctor, appointment.token?.day, [appointment.patient]);

        res.status(200).json({
            success: true,
            data: {}
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};
