const Prescription = require('../models/Prescription');
const { createNotification } = require('./notificationController');
const User = require('../models/User');
const { newCode, isCode } = require('../utils/codes');
const { today } = require('../utils/clinicTime');
const { isDay, addDays } = require('../utils/slots');
const { publishNotification } = require('../utils/realtime');
const { scheduleOf } = require('../utils/reminders');

// @desc    Get my prescriptions
// @route   GET /api/prescriptions
// @access  Private/Patient
exports.getMyPrescriptions = async (req, res) => {
    try {
        const prescriptions = await Prescription.find({ patient: req.user.id })
            .select('+verifyCode')
            .populate('doctor', 'name specialization')
            .sort({ date: -1 });

        // Prescriptions written before printed copies could be checked get a code now
        for (const prescription of prescriptions) {
            if (prescription.verifyCode) continue;
            const code = newCode();
            await Prescription.updateOne({ _id: prescription._id, verifyCode: null }, { $set: { verifyCode: code } });
            prescription.verifyCode = (await Prescription.findById(prescription._id).select('+verifyCode').lean()).verifyCode;
        }

        res.status(200).json({
            success: true,
            count: prescriptions.length,
            data: prescriptions.map((p) => ({ ...p.toObject(), schedule: scheduleOf(p) }))
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @desc    Add prescription (Doctor only - for testing/future)
// @route   POST /api/prescriptions
// @access  Private/Doctor
exports.addPrescription = async (req, res) => {
    try {
        if (req.user.role !== 'doctor') {
            return res.status(403).json({ success: false, message: 'Not authorized' });
        }

        const { patientId, medicines, notes } = req.body;
        const followUpDate = req.body.followUpDate || undefined;
        if (followUpDate && (!isDay(followUpDate) || followUpDate < today())) {
            return res.status(400).json({ success: false, message: 'The follow-up date must be today or later' });
        }

        const prescription = await Prescription.create({
            doctor: req.user.id,
            patient: patientId,
            medicines,
            notes,
            followUpDate,
            reminders: true,
            verifyCode: newCode()
        });

        // Notify Patient
        const doctor = await User.findById(req.user.id);
        await createNotification(
            patientId,
            'New Prescription Added',
            `Dr. ${doctor.name} has added a new prescription for you. Please check your dashboard.`,
            'success'
        );

        res.status(201).json({
            success: true,
            data: prescription
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @desc    Switch medicine reminders on or off
// @route   PUT /api/prescriptions/:id/reminders  { on }
// @access  Private/Patient
exports.setReminders = async (req, res) => {
    try {
        if (typeof req.body?.on !== 'boolean') return res.status(400).json({ success: false, message: 'on must be true or false' });
        const done = /^[a-f\d]{24}$/i.test(req.params.id) && await Prescription.updateOne(
            { _id: req.params.id, patient: req.user.id },
            { $set: { reminders: req.body.on } }
        );
        if (!done || !done.matchedCount) return res.status(404).json({ success: false, message: 'Prescription not found' });
        res.status(200).json({ success: true, data: { reminders: req.body.on } });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @desc    Tell the prescribing doctor that medicines are ending and more are needed
// @route   POST /api/prescriptions/:id/refill
// @access  Private/Patient
const REFILL_WAIT_MS = 24 * 60 * 60 * 1000;
exports.askRefill = async (req, res) => {
    try {
        const script = /^[a-f\d]{24}$/i.test(req.params.id)
            && await Prescription.findOne({ _id: req.params.id, patient: req.user.id }).select('+refillAskedAt').populate('doctor', 'name');
        if (!script) return res.status(404).json({ success: false, message: 'Prescription not found' });
        if (!script.doctor) return res.status(409).json({ success: false, message: 'This doctor account no longer exists' });
        if (script.refillAskedAt && Date.now() - script.refillAskedAt.getTime() < REFILL_WAIT_MS) {
            return res.status(429).json({ success: false, message: 'You already asked for a refill today. The doctor has been told.' });
        }

        // Only medicines that end within 3 days (or ended in the last 2 weeks) count
        const day = today();
        const soon = addDays(day, 3);
        const recent = addDays(day, -14);
        const ending = scheduleOf(script).filter((m) => m.until && m.until <= soon && m.until >= recent).map((m) => m.name);
        if (!ending.length) return res.status(400).json({ success: false, message: 'None of these medicines is ending soon' });

        // Mark first, so two quick taps cannot tell the doctor twice
        const marked = await Prescription.updateOne(
            { _id: script._id, $or: [{ refillAskedAt: { $exists: false } }, { refillAskedAt: { $lt: new Date(Date.now() - REFILL_WAIT_MS) } }] },
            { $set: { refillAskedAt: new Date() } }
        );
        if (!marked.modifiedCount) return res.status(429).json({ success: false, message: 'You already asked for a refill today. The doctor has been told.' });

        await createNotification(
            script.doctor._id,
            'Refill request',
            `${req.user.name} has asked for a refill of ${ending.join(', ')} (prescription of ${new Date(script.date).toLocaleDateString('en-IN')}).`,
            'warning'
        );
        publishNotification(script.doctor._id);
        res.status(200).json({ success: true, data: { asked: true } });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// "Neha Sharma" -> "N*** S*****": enough to compare with the person, not to identify them
const masked = (name) => String(name || '').split(/\s+/).filter(Boolean).map((w) => w[0] + '*'.repeat(Math.max(w.length - 1, 2))).join(' ');

// @route   GET /api/public/verify/:code
exports.verify = async (req, res) => {
    try {
        const found = isCode(req.params.code)
            && await Prescription.findOne({ verifyCode: req.params.code })
                .populate('doctor', 'name specialization')
                .populate('patient', 'name');
        res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' });
        if (!found) return res.status(404).json({ success: false, message: 'No prescription matches this code' });

        res.json({
            success: true,
            data: {
                doctor: found.doctor?.name || '',
                specialization: found.doctor?.specialization || '',
                patient: masked(found.patient?.name),
                date: found.date,
                medicines: found.medicines.map((m) => ({ name: m.name, dosage: m.dosage, frequency: m.frequency, duration: m.duration }))
            }
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};
