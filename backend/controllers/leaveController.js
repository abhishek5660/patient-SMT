// Doctor leave: days a doctor is away. Booking and walk-ins refuse those days, and patients who
// already hold a visit in the range are told. Doctors manage their own; admins can do it for any doctor.
const { isValidObjectId } = require('mongoose');
const User = require('../models/User');
const Appointment = require('../models/Appointment');
const { isDay, addDays, clinicInstant } = require('../utils/slots');
const { today, readableDate } = require('../utils/clinicTime');
const { notifyPatient, NOTIFY_FIELDS } = require('../utils/patientNotify');
const queue = require('../utils/queue');

const MAX_SPAN_DAYS = 90;   // one entry covers at most this many days
const MAX_ENTRIES = 30;     // upcoming entries per doctor

// Doctors act on themselves; admins name the doctor in the address
const doctorOf = async (req) => {
    const id = req.user.role === 'doctor' ? req.user.id : req.params.id;
    if (!isValidObjectId(id)) return null;
    return User.findOne({ _id: id, role: 'doctor' }).select('name +daysOff');
};

const upcoming = (doctor) => (doctor.daysOff || [])
    .filter((entry) => entry.to >= today())
    .sort((a, b) => (a.from < b.from ? -1 : 1))
    .map((entry) => ({ _id: entry._id, from: entry.from, to: entry.to, note: entry.note || '' }));

const rangeText = (from, to) => {
    const start = readableDate(clinicInstant(from, '12:00'));
    return from === to ? start : `${start} to ${readableDate(clinicInstant(to, '12:00'))}`;
};

// @desc    Upcoming days off
// @route   GET /api/doctor/leave   |   GET /api/admin/doctors/:id/leave
exports.listLeave = async (req, res) => {
    try {
        const doctor = await doctorOf(req);
        if (!doctor) return res.status(404).json({ success: false, message: 'Doctor not found' });
        res.set('Cache-Control', 'no-store');
        res.json({ success: true, data: upcoming(doctor) });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @desc    Add days off. Patients who already booked in that range are told.
// @route   POST /api/doctor/leave   |   POST /api/admin/doctors/:id/leave
exports.addLeave = async (req, res) => {
    try {
        const doctor = await doctorOf(req);
        if (!doctor) return res.status(404).json({ success: false, message: 'Doctor not found' });

        const from = String(req.body.from || '');
        const to = String(req.body.to || req.body.from || '');
        const note = String(req.body.note || '').trim().slice(0, 200);
        if (!isDay(from) || !isDay(to)) return res.status(400).json({ success: false, message: 'Choose the first and last day of the leave' });
        if (from < today()) return res.status(400).json({ success: false, message: 'Leave cannot start in the past' });
        if (to < from) return res.status(400).json({ success: false, message: 'The last day must not be before the first day' });
        if (to > addDays(from, MAX_SPAN_DAYS - 1)) return res.status(400).json({ success: false, message: `One leave can cover at most ${MAX_SPAN_DAYS} days` });
        if (to > addDays(today(), 366)) return res.status(400).json({ success: false, message: 'Leave can be set up to a year ahead' });

        const current = upcoming(doctor);
        if (current.length >= MAX_ENTRIES) return res.status(400).json({ success: false, message: 'Too many upcoming leaves. Remove one first.' });
        if (current.some((entry) => entry.from === from && entry.to === to)) {
            return res.status(409).json({ success: false, message: 'That leave is already added' });
        }

        // Old, finished entries are dropped at the same time
        await User.updateOne({ _id: doctor._id }, { $pull: { daysOff: { to: { $lt: today() } } } });
        await User.updateOne({ _id: doctor._id }, { $push: { daysOff: { from, to, note } } });

        // Patients already booked in the range: tell each one, once
        const booked = await Appointment.find({
            doctor: doctor._id,
            status: { $in: queue.OPEN },
            appointmentDate: { $gte: clinicInstant(from, '00:00'), $lt: clinicInstant(addDays(to, 1), '00:00') }
        }).populate('patient', NOTIFY_FIELDS).sort('appointmentDate');

        for (const visit of booked) {
            if (!visit.patient) continue;
            notifyPatient(visit.patient, {
                key: 'leave',
                params: { doctor: doctor.name, range: rangeText(from, to), when: visit.appointmentDate },
                type: 'warning'
            }).catch((error) => console.error('Leave notice failed:', error.message));
        }

        const fresh = await User.findById(doctor._id).select('+daysOff');
        res.status(201).json({
            success: true,
            data: upcoming(fresh),
            // Visits that now fall on a day off, for the doctor or admin to move or cancel
            affected: booked.map((visit) => ({
                _id: visit._id,
                patient: visit.patient?.name || '',
                appointmentDate: visit.appointmentDate,
                reason: visit.reason
            }))
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @desc    Remove one leave entry
// @route   DELETE /api/doctor/leave/:entryId   |   DELETE /api/admin/doctors/:id/leave/:entryId
exports.removeLeave = async (req, res) => {
    try {
        const doctor = await doctorOf(req);
        if (!doctor) return res.status(404).json({ success: false, message: 'Doctor not found' });
        if (!isValidObjectId(req.params.entryId)) return res.status(404).json({ success: false, message: 'Leave not found' });
        const done = await User.updateOne({ _id: doctor._id }, { $pull: { daysOff: { _id: req.params.entryId } } });
        if (!done.modifiedCount) return res.status(404).json({ success: false, message: 'Leave not found' });
        const fresh = await User.findById(doctor._id).select('+daysOff');
        res.json({ success: true, data: upcoming(fresh) });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};
