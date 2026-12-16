const mongoose = require('mongoose');

// One rating for one completed visit
const reviewSchema = new mongoose.Schema({
    appointment: { type: mongoose.Schema.ObjectId, ref: 'Appointment', required: true, unique: true },
    doctor: { type: mongoose.Schema.ObjectId, ref: 'User', required: true, index: true },
    patient: { type: mongoose.Schema.ObjectId, ref: 'User', required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, maxlength: 500 },
    createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Review', reviewSchema);
