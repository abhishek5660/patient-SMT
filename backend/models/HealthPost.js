const mongoose = require('mongoose');

// Health camps, vaccination days and health tips published by admins for everyone
const healthPostSchema = new mongoose.Schema({
    kind: { type: String, enum: ['camp', 'vaccination', 'tip'], required: true },
    title: { type: String, required: true, maxlength: 120 },
    details: { type: String, required: true, maxlength: 2000 },
    date: { type: String }, // 'YYYY-MM-DD' for camps and vaccination days
    time: { type: String, maxlength: 40 },
    place: { type: String, maxlength: 160 },
    city: { type: String, maxlength: 60 },
    // Pin on the map (optional)
    lat: { type: Number },
    lng: { type: Number },
    createdBy: { type: mongoose.Schema.ObjectId, ref: 'User' },
    createdAt: { type: Date, default: Date.now }
});

healthPostSchema.index({ kind: 1, date: 1 });

module.exports = mongoose.model('HealthPost', healthPostSchema);
