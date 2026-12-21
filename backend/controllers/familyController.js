// Family members of a patient account. Each one has their own medical records,
// and only the account that added them can act for them.
const { isValidObjectId } = require('mongoose');
const User = require('../models/User');
const Appointment = require('../models/Appointment');
const Prescription = require('../models/Prescription');
const Report = require('../models/Report');
const MedicalRecord = require('../models/MedicalRecord');
const Invoice = require('../models/Invoice');
const Vital = require('../models/Vital');
const { credentials } = require('../utils/noLogin');
const { OPEN } = require('../utils/queue');
const { BLOOD_GROUPS } = require('./donorController');

const LIMIT = 10;
const RELATIONS = ['Mother', 'Father', 'Husband', 'Wife', 'Son', 'Daughter', 'Brother', 'Sister', 'Grandparent', 'Other'];
const GENDERS = ['Male', 'Female', 'Other'];

const view = (member) => ({
    id: member._id,
    name: member.name,
    relation: member.relation || 'Other',
    age: member.age ?? null,
    gender: member.gender || '',
    bloodGroup: member.bloodGroup || ''
});

// Checks what was typed; returns the fields to save or a message
const read = (body) => {
    const name = String(body.name || '').trim();
    if (!name || name.length > 80) return { problem: 'Enter the name of your family member' };
    if (!RELATIONS.includes(body.relation)) return { problem: 'Choose how they are related to you' };
    const age = body.age === '' || body.age === undefined || body.age === null ? null : Number(body.age);
    if (age !== null && !(Number.isInteger(age) && age >= 0 && age <= 120)) return { problem: 'Enter an age between 0 and 120' };
    if (body.gender && !GENDERS.includes(body.gender)) return { problem: 'Choose a gender from the list' };
    if (body.bloodGroup && !BLOOD_GROUPS.includes(body.bloodGroup)) return { problem: 'Choose a blood group from the list' };
    return { fields: { name, relation: body.relation, age, gender: body.gender || undefined, bloodGroup: body.bloodGroup || '' } };
};

const own = (req) => isValidObjectId(req.params.id)
    && User.findOne({ _id: req.params.id, managedBy: req.user._id, familyRemoved: { $ne: true } });

const fail = (res, error) => {
    console.error(error);
    res.status(500).json({ success: false, message: 'Server Error' });
};

// @route GET /api/family  (patient)
exports.list = async (req, res) => {
    try {
        const members = await User.find({ managedBy: req.user._id, familyRemoved: { $ne: true } }).sort({ createdAt: 1 }).lean();
        res.json({ success: true, data: members.map(view) });
    } catch (error) {
        fail(res, error);
    }
};

// @route POST /api/family  (patient)
exports.add = async (req, res) => {
    try {
        const { fields, problem } = read(req.body || {});
        if (problem) return res.status(400).json({ success: false, message: problem });
        const count = await User.countDocuments({ managedBy: req.user._id, familyRemoved: { $ne: true } });
        if (count >= LIMIT) return res.status(400).json({ success: false, message: `You can add up to ${LIMIT} family members` });

        const member = await User.create({
            ...fields,
            ...credentials(),
            role: 'patient',
            managedBy: req.user._id,
            // Reached on the account holder's number
            phone: req.user.phone,
            language: req.user.language
        });
        res.status(201).json({ success: true, data: view(member) });
    } catch (error) {
        fail(res, error);
    }
};

// @route PUT /api/family/:id  (patient)
exports.update = async (req, res) => {
    try {
        const member = await own(req);
        if (!member) return res.status(404).json({ success: false, message: 'Family member not found' });
        const { fields, problem } = read(req.body || {});
        if (problem) return res.status(400).json({ success: false, message: problem });
        member.set(fields);
        await member.save();
        res.json({ success: true, data: view(member) });
    } catch (error) {
        fail(res, error);
    }
};

// @route DELETE /api/family/:id  (patient)
// Medical history is never erased: a member who has any is only taken off the list.
exports.remove = async (req, res) => {
    try {
        const member = await own(req);
        if (!member) return res.status(404).json({ success: false, message: 'Family member not found' });
        if (await Appointment.exists({ patient: member._id, status: { $in: OPEN } })) {
            return res.status(400).json({ success: false, message: 'Cancel their upcoming visits first' });
        }

        const history = await Promise.all([Appointment, Prescription, Report, MedicalRecord, Invoice, Vital]
            .map((Model) => Model.exists({ patient: member._id })));
        if (history.some(Boolean)) {
            member.familyRemoved = true;
            member.emergencyCode = undefined;
            await member.save();
        } else {
            await member.deleteOne();
        }
        res.json({ success: true });
    } catch (error) {
        fail(res, error);
    }
};
