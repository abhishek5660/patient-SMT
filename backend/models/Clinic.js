const mongoose = require('mongoose');

// Where the clinic is. There is only one record, written by admins and shown to everyone.
const clinicSchema = new mongoose.Schema({
    key: { type: String, default: 'main', unique: true },
    name: { type: String, maxlength: 120 },
    address: { type: String, maxlength: 300 },
    phone: { type: String, maxlength: 20 },
    lat: { type: Number },
    lng: { type: Number },
    updatedBy: { type: mongoose.Schema.ObjectId, ref: 'User' }
}, { timestamps: true });

module.exports = mongoose.model('Clinic', clinicSchema);
