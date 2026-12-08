const mongoose = require('mongoose');

// One per doctor per day: the last token handed out and whether calling is paused
const doctorQueueSchema = new mongoose.Schema({
    doctor: { type: mongoose.Schema.ObjectId, ref: 'User', required: true },
    day: { type: String, required: true },
    lastToken: { type: Number, default: 0 },
    paused: { type: Boolean, default: false }
});

doctorQueueSchema.index({ doctor: 1, day: 1 }, { unique: true });

module.exports = mongoose.model('DoctorQueue', doctorQueueSchema);
