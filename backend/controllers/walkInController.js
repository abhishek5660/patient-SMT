// Reception gives a token to a patient standing at the counter, with or without
// a phone or an account.
const { isValidObjectId } = require('mongoose');
const User = require('../models/User');
const Appointment = require('../models/Appointment');
const queue = require('../utils/queue');
const { createNotification } = require('./notificationController');
const { today } = require('../utils/clinicTime');
const { lastTen, matchingPhone } = require('../utils/phone');
const { credentials } = require('../utils/noLogin');
const { leaveOn } = require('../utils/slots');

const GENDERS = ['Male', 'Female', 'Other'];
const literal = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// The same person coming again keeps one record: same phone and same name
const findPatient = (phone, name) => phone && User.findOne({
    role: 'patient',
    phone: matchingPhone(phone),
    name: new RegExp(`^\\s*${literal(name)}\\s*$`, 'i'),
    familyRemoved: { $ne: true }
});

// @route POST /api/admin/walk-in  (admin)
exports.createWalkIn = async (req, res) => {
    try {
        const body = req.body || {};
        const name = String(body.name || '').trim();
        const reason = String(body.reason || '').trim().slice(0, 300) || 'Walk-in visit';
        const phone = String(body.phone || '').trim() ? lastTen(body.phone) : '';
        const age = body.age === '' || body.age === undefined || body.age === null ? undefined : Number(body.age);

        if (!name || name.length > 80) return res.status(400).json({ success: false, message: 'Enter the patient’s name' });
        if (phone === null) return res.status(400).json({ success: false, message: 'Enter a 10-digit mobile number, or leave it empty' });
        if (age !== undefined && !(Number.isInteger(age) && age >= 0 && age <= 120)) return res.status(400).json({ success: false, message: 'Enter an age between 0 and 120' });
        if (body.gender && !GENDERS.includes(body.gender)) return res.status(400).json({ success: false, message: 'Choose a gender from the list' });

        const doctor = isValidObjectId(body.doctorId) && await User.findOne({ _id: body.doctorId, role: 'doctor' }).select('name specialization +daysOff');
        if (!doctor) return res.status(400).json({ success: false, message: 'Choose a doctor' });
        if (leaveOn(doctor, today())) return res.status(409).json({ success: false, message: `Dr. ${doctor.name} is on leave today` });

        // One request at a time per doctor, so a double click cannot give two tokens
        const result = await queue.withLock(`walkin|${doctor._id}`, async () => {
            let patient = await findPatient(phone, name);
            if (!patient) {
                patient = await User.create({
                    ...credentials(),
                    name,
                    role: 'patient',
                    walkIn: true,
                    phone: phone || undefined,
                    age,
                    gender: body.gender || undefined,
                    language: body.language === 'en' ? 'en' : 'hi'
                });
            }

            const existing = await Appointment.findOne({ patient: patient._id, doctor: doctor._id, 'token.day': today(), status: { $in: queue.OPEN } });
            if (existing) return { patient, appointment: existing, repeat: true };

            const now = new Date();
            const appointment = await Appointment.create({
                patient: patient._id,
                doctor: doctor._id,
                appointmentDate: now,
                reason,
                status: 'scheduled',
                token: await queue.newToken(doctor._id, now)
            });
            return { patient, appointment };
        });

        const { patient, appointment, repeat } = result;
        if (!repeat) {
            await createNotification(doctor._id, 'Walk-in patient', `${patient.name} has been given token ${queue.label(appointment.token.number)} at reception.`, 'info');
            await queue.record(req.user, 'walk-in token', appointment, patient.name);
            await queue.sendBookingNotice(appointment._id);
            await queue.queueChanged(doctor._id, appointment.token.day);
        }

        const snap = await queue.snapshot(doctor._id, appointment.token.day);
        const item = snap.items.find((row) => String(row._id) === String(appointment._id));
        res.status(repeat ? 200 : 201).json({
            success: true,
            data: {
                token: queue.label(appointment.token.number),
                patient: patient.name,
                doctor: doctor.name,
                specialization: doctor.specialization || '',
                time: appointment.appointmentDate,
                ahead: item?.ahead ?? 0,
                waitMinutes: item?.waitMinutes ?? null,
                repeat: Boolean(repeat)
            }
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};
