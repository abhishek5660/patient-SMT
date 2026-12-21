const mongoose = require('mongoose');

// One reading a patient wrote down: blood pressure, heart rate and/or blood sugar.
// Each reading belongs to one person (the account or one of its family members).
const vitalSchema = new mongoose.Schema({
    patient: { type: mongoose.Schema.ObjectId, ref: 'User', required: true },
    systolic: { type: Number },
    diastolic: { type: Number },
    heartRate: { type: Number },
    glucose: { type: Number },
    glucoseTiming: { type: String, enum: ['fasting', 'after-meal', 'random'] },
    takenAt: { type: Date, required: true },
    note: { type: String, maxlength: 200 }
}, { timestamps: true });

vitalSchema.index({ patient: 1, takenAt: -1 });

module.exports = mongoose.model('Vital', vitalSchema);
