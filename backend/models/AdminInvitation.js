const mongoose = require('mongoose');

const adminInvitationSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    email: {
        type: String,
        required: true,
        lowercase: true,
        trim: true,
        index: true
    },
    // Only a hash of the emailed token is stored
    tokenHash: {
        type: String,
        required: true,
        unique: true,
        select: false
    },
    invitedBy: {
        type: mongoose.Schema.ObjectId,
        ref: 'User',
        required: true
    },
    expiresAt: {
        type: Date,
        required: true
    },
    acceptedAt: {
        type: Date,
        default: null
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
});

module.exports = mongoose.model('AdminInvitation', adminInvitationSchema);
