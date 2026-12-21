const Appointment = require('../models/Appointment');
const User = require('../models/User');
const { createNotification } = require('./notificationController');
const queue = require('../utils/queue');
const { dayOf, today } = require('../utils/clinicTime');
const { slotsForDay, slotProblem, isDay, addDays } = require('../utils/slots');
const { compose } = require('../utils/messages');
const { isValidObjectId } = require('mongoose');
const { newCode } = require('../utils/codes');
const { joinLink } = require('../utils/video');

// @desc    Book an appointment
// @route   POST /api/appointments
// @access  Private/Patient
exports.bookAppointment = async (req, res) => {
    try {
        const { doctorId, appointmentDate, reason } = req.body;
        const video = req.body.mode === 'video';

        const doctor = await User.findById(doctorId).select('+daysOff');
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

        // One patient per time slot. The check and the booking happen together, so two
        // people choosing the same slot at once cannot both get it.
        const booked = await queue.withLock(`slot|${doctor._id}|${dayOf(when)}`, async () => {
            const problem = await slotProblem(doctor, when);
            if (problem) return { problem };
            // The token follows booking order within this doctor's day
            return {
                appointment: await Appointment.create({
                    patient: req.user.id,
                    doctor: doctorId,
                    appointmentDate: when,
                    reason,
                    mode: video ? 'video' : 'in_person',
                    videoRoom: video ? newCode() : undefined,
                    token: await queue.newToken(doctor._id, when)
                })
            };
        });
        if (booked.problem) return res.status(409).json({ success: false, message: booked.problem });
        const appointment = booked.appointment;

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

        appointment.videoRoom = undefined;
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

// @desc    Free and taken time slots for a doctor on one day
// @route   GET /api/appointments/slots?doctorId=&date=YYYY-MM-DD[&excludeId=]
// @access  Private
exports.getSlots = async (req, res) => {
    try {
        const { doctorId, date, excludeId } = req.query;
        if (!isValidObjectId(doctorId)) return res.status(400).json({ success: false, message: 'Choose a doctor' });
        if (!isDay(date) || date < today()) return res.status(400).json({ success: false, message: 'Choose today or a later date' });
        if (date > addDays(today(), 120)) return res.status(400).json({ success: false, message: 'Bookings open up to 120 days ahead' });

        const doctor = await User.findOne({ _id: doctorId, role: 'doctor' }).select('name availableSlots slotMinutes +daysOff');
        if (!doctor) return res.status(404).json({ success: false, message: 'Doctor not found' });

        // When rescheduling, the patient's own slot counts as free
        const own = isValidObjectId(excludeId) && await Appointment.exists({ _id: excludeId, patient: req.user.id });
        const day = await slotsForDay(doctor, date, { excludeId: own ? excludeId : undefined });

        res.set('Cache-Control', 'no-store');
        res.status(200).json({
            success: true,
            data: {
                date,
                doctor: { id: doctor._id, name: doctor.name },
                slotMinutes: day.minutes,
                closed: day.closed,
                onLeave: day.onLeave || null,
                weekdays: day.weekdays,
                slots: day.slots.filter((s) => !s.past).map((s) => ({ time: s.time, startsAt: s.start.toISOString(), available: s.available }))
            }
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @desc    The video call link for one visit
// @route   GET /api/appointments/:id/join
// @access  Private (that visit's patient or doctor)
exports.getJoinLink = async (req, res) => {
    try {
        const mine = req.user.role === 'doctor' ? 'doctor' : 'patient';
        const appointment = isValidObjectId(req.params.id)
            && await Appointment.findOne({ _id: req.params.id, [mine]: req.user.id }).select('+videoRoom');
        if (!appointment || appointment.mode !== 'video') return res.status(404).json({ success: false, message: 'Video visit not found' });
        if (!queue.OPEN.includes(appointment.status)) return res.status(400).json({ success: false, message: 'This visit is closed' });

        res.set('Cache-Control', 'no-store');
        res.status(200).json({ success: true, data: { url: await joinLink(appointment) } });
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

        // A patient moving a visit must land on a free time slot
        const moved = isUserPatient && req.body.appointmentDate !== undefined
            && new Date(req.body.appointmentDate).getTime() !== appointment.appointmentDate.getTime();
        const save = async () => {
            if (moved) {
                const doctor = await User.findById(appointment.doctor).select('+daysOff');
                const problem = doctor && await slotProblem(doctor, new Date(req.body.appointmentDate), appointment._id);
                if (problem) return problem;
            }
            appointment = await Appointment.findByIdAndUpdate(req.params.id, req.body, {
                new: true,
                runValidators: true
            }).populate('doctor', 'name').populate('patient', 'name language');
            return null;
        };
        const refused = moved
            ? await queue.withLock(`slot|${appointment.doctor}|${dayOf(req.body.appointmentDate)}`, save)
            : await save();
        if (refused) return res.status(409).json({ success: false, message: refused });

        // Notify relevant parties
        if (req.body.status && req.body.status !== oldStatus) {
            if (isUserDoctor || isUserAdmin) {
                // Notify Patient about status change, in their language
                const note = compose(appointment.patient.language, 'status', { status: req.body.status, doctor: appointment.doctor.name });
                await createNotification(
                    appointment.patient._id,
                    note.title,
                    note.message,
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
