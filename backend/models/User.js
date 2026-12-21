const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { newSessionKey } = require('../utils/auth');
const { isNoLogin } = require('../utils/noLogin');

const userSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, 'Please add a name']
    },
    email: {
        type: String,
        required: [true, 'Please add an email'],
        unique: true,
        validate: {
            validator: (value) => isNoLogin(value) || /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/.test(value),
            message: 'Please add a valid email'
        }
    },
    password: {
        type: String,
        required: [true, 'Please add a password'],
        minlength: 6,
        select: false
    },
    role: {
        type: String,
        enum: ['patient', 'doctor', 'admin', 'receptionist'],
        default: 'patient'
    },
    isApproved: { // For doctors
        type: Boolean,
        default: false
    },
    // Patient specific fields
    bloodGroup: {
        type: String
    },
    dob: {
        type: Date
    },
    phone: {
        type: String
    },
    age: {
        type: Number
    },
    gender: {
        type: String,
        enum: ['Male', 'Female', 'Other']
    },
    address: {
        type: String
    },
    profileImage: {
        type: String, // URL/Path to image
        default: 'default-profile.png'
    },
    emergencyContact: {
        name: String,
        phone: String,
        relation: String
    },
    // Doctor Specific Fields
    specialization: {
        type: String
    },
    experience: {
        type: Number // Years of experience
    },
    qualifications: {
        type: String
    },
    consultationFee: {
        type: Number
    },
    availableSlots: [{
        day: String,
        startTime: String,
        endTime: String
    }],
    // Days the doctor is away (clinic dates, YYYY-MM-DD, both ends included). Hidden from normal
    // queries, so the private note never reaches patients; ask for it with select('+daysOff').
    daysOff: {
        type: [{ from: String, to: String, note: String }],
        select: false,
        default: undefined
    },
    availabilitySchedule: {
        type: [String], // e.g., ["Mon: 10am-2pm", "Wed: 4pm-8pm"]
        default: []
    },
    // Minutes per visit when booking by time slot (blank = the clinic default)
    slotMinutes: {
        type: Number
    },

    // Set on a family member's record: the account that manages it
    managedBy: { type: mongoose.Schema.ObjectId, ref: 'User', index: true },
    relation: { type: String },
    familyRemoved: { type: Boolean },
    // Created at the reception counter for a patient without an account
    walkIn: { type: Boolean },

    // Blood donor finder: only patients who switch this on are listed
    city: { type: String, maxlength: 60 },
    donor: {
        available: { type: Boolean, default: false },
        lastDonated: Date
    },

    // Emergency card, shown to whoever scans the patient's QR code
    allergies: { type: String, maxlength: 300 },
    medicalConditions: { type: String, maxlength: 300 },
    emergencyCode: { type: String, select: false, index: { unique: true, sparse: true } },

    // A doctor's own video call room, if they prefer it over the built-in one
    meetingLink: { type: String, select: false },

    // Language of the app and of the alerts sent to this person
    language: {
        type: String,
        enum: ['en', 'hi'],
        default: 'en'
    },
    // Where token and booking alerts are texted, besides the app and email
    alertChannels: {
        sms: { type: Boolean, default: true },
        whatsapp: { type: Boolean, default: false }
    },

    // Set only by the setup script or by accepting an admin invitation
    adminAuthorizedAt: {
        type: Date
    },
    adminSessionKey: {
        type: String,
        select: false
    },
    emailVerifiedAt: {
        type: Date
    },
    invitedBy: {
        type: mongoose.Schema.ObjectId,
        ref: 'User'
    },

    // Account security (hidden from normal queries)
    passwordChangedAt: {
        type: Date
    },
    // Patient and doctor logins issued before this time stop working ("sign out of all devices")
    tokensValidFrom: {
        type: Date
    },
    resetPasswordToken: {
        type: String,
        select: false
    },
    resetPasswordExpire: {
        type: Date,
        select: false
    },
    securityLog: {
        type: [{
            _id: false,
            event: String,
            ip: String,
            device: String,
            at: Date
        }],
        select: false,
        default: undefined
    },

    createdAt: {
        type: Date,
        default: Date.now
    }
});

// Records without a sign-in have no real email address to show
userSchema.set('toJSON', {
    transform: (doc, ret) => {
        if (isNoLogin(ret.email)) ret.email = '';
        return ret;
    }
});

// Encrypt password using bcrypt
userSchema.pre('save', async function (next) {
    if (!this.isModified('password')) {
        return next();
    }
    if (!this.isNew) {
        this.passwordChangedAt = new Date();
        // A new password signs out every older admin session
        if (this.role === 'admin') this.adminSessionKey = newSessionKey();
    }
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
});

// Match user entered password to hashed password in database
userSchema.methods.matchPassword = async function (enteredPassword) {
    return await bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model('User', userSchema);
