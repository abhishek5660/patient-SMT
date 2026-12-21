const mongoose = require('mongoose');

const appointmentSchema = new mongoose.Schema({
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
    appointmentDate: {
        type: Date,
        required: true
    },
    reason: {
        type: String,
        required: true
    },
    status: {
        type: String,
        enum: ['pending', 'scheduled', 'completed', 'cancelled', 'no-show'],
        default: 'pending'
    },
    notes: {
        type: String
    },
    mode: {
        type: String,
        enum: ['in_person', 'video'],
        default: 'in_person'
    },
    // Name of the video room for this visit; handed out only to its patient and doctor
    videoRoom: {
        type: String,
        select: false
    },
    // The visit time each reminder was sent for. A moved visit has a new time, so it gets
    // its reminders again. Only the server writes this.
    visitReminders: {
        evening: Date,
        soon: Date
    },
    // Place in the doctor's queue for the day. Only the server writes this.
    token: {
        number: Number,
        day: String,
        position: Number, // calling order; moves when a patient is skipped or recalled
        state: { type: String, enum: ['waiting', 'called', 'serving'] },
        calledAt: Date,
        startedAt: Date,
        finishedAt: Date,
        skippedAt: Date,
        // When each alert was sent, so none is sent twice
        alerts: {
            approaching: Date,
            turn: Date
        }
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
});

// No two appointments can hold the same token in one doctor's day
appointmentSchema.index(
    { doctor: 1, 'token.day': 1, 'token.number': 1 },
    { unique: true, partialFilterExpression: { 'token.number': { $exists: true } } }
);
appointmentSchema.index({ patient: 1, appointmentDate: -1 });

module.exports = mongoose.model('Appointment', appointmentSchema);
