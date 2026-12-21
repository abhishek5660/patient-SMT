const mongoose = require('mongoose');

const prescriptionSchema = new mongoose.Schema({
    patient: {
        type: mongoose.Schema.ObjectId,
        ref: 'User',
        required: true
    },
    doctor: {
        type: mongoose.Schema.ObjectId,
        ref: 'User',
        required: true
    },
    medicines: [
        {
            name: {
                type: String,
                required: true
            },
            dosage: {
                type: String, // e.g., '500mg'
                required: true
            },
            frequency: {
                type: String, // e.g., '1-0-1'
                required: true
            },
            duration: {
                type: String, // e.g., '5 Days'
                required: true
            }
        }
    ],
    notes: {
        type: String
    },
    followUpDate: { type: String }, // 'YYYY-MM-DD'
    // Medicine reminders: on for new prescriptions, the patient can switch them off
    reminders: { type: Boolean, default: false },
    remindersSent: { type: [String], select: false },
    // When the patient last asked for a refill, so the doctor is not asked again and again
    refillAskedAt: { type: Date, select: false },
    // Lets a pharmacist check a printed copy is genuine
    verifyCode: { type: String, select: false, index: { unique: true, sparse: true } },
    date: {
        type: Date,
        default: Date.now
    }
});

module.exports = mongoose.model('Prescription', prescriptionSchema);
