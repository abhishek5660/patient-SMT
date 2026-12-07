const mongoose = require('mongoose');

// Uploaded photos and reports. They are kept in the database because the
// hosting server's disk is wiped on every restart.
const storedFileSchema = new mongoose.Schema({
    name: { type: String, required: true, unique: true },
    owner: { type: mongoose.Schema.ObjectId, ref: 'User', required: true },
    contentType: { type: String, required: true },
    data: { type: Buffer, required: true },
    createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('StoredFile', storedFileSchema);
