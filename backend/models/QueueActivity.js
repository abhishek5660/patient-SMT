const mongoose = require('mongoose');

// Who changed what in a queue, and when
const queueActivitySchema = new mongoose.Schema({
    appointment: { type: mongoose.Schema.ObjectId, ref: 'Appointment' },
    doctor: { type: mongoose.Schema.ObjectId, ref: 'User' },
    day: String,
    token: Number,
    action: { type: String, required: true },
    detail: String,
    actor: { type: mongoose.Schema.ObjectId, ref: 'User' },
    actorName: String,
    actorRole: String,
    at: { type: Date, default: Date.now }
});

queueActivitySchema.index({ at: -1 });
queueActivitySchema.index({ day: 1, at: -1 });

module.exports = mongoose.model('QueueActivity', queueActivitySchema);
