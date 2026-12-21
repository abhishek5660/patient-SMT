const User = require('../models/User');
const { recordSecurityEvent } = require('../utils/securityLog');
const { generateToken } = require('../utils/auth');
const { passwordProblem } = require('../utils/passwordPolicy');
const { saveFile, removeFile } = require('../utils/fileStore');
const { LANGUAGES } = require('../utils/messages');
const { cleanHours } = require('../utils/slots');
const { cleanLink } = require('../utils/video');
const { BLOOD_GROUPS } = require('./donorController');
const { lastTen, matchingPhone } = require('../utils/phone');
const { isNoLogin, cannotSignIn } = require('../utils/noLogin');

// @desc    Get a user profile (for public view of doctors)
// @route   GET /api/users/:id
// @access  Private
exports.getUserProfile = async (req, res) => {
    try {
        const user = await User.findById(req.params.id).select('-password');

        // Patients may look up doctors, doctors may also look up patients, and
        // only admins may see other admins. Everyone can see their own account.
        const visible = { patient: ['doctor'], doctor: ['doctor', 'patient'], admin: ['doctor', 'patient', 'admin'] };
        if (!user || (user.id !== req.user.id && !visible[req.user.role]?.includes(user.role))) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }

        res.status(200).json({
            success: true,
            data: user
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @desc    A doctor's saved video link
// @route   GET /api/users/meeting-link
// @access  Private/Doctor
exports.getMeetingLink = async (req, res) => {
    try {
        const doctor = await User.findById(req.user.id).select('+meetingLink').lean();
        res.status(200).json({ success: true, data: { meetingLink: doctor?.meetingLink || '' } });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @desc    Get all doctors
// @route   GET /api/users/doctors
// @access  Private
exports.getDoctors = async (req, res) => {
    try {
        const doctors = await User.find({ role: 'doctor' }).select('-password');

        res.status(200).json({
            success: true,
            count: doctors.length,
            data: doctors
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @desc    Update user profile
// @route   PUT /api/users/profile
// @access  Private
exports.updateUserProfile = async (req, res) => {
    try {
        const user = await User.findById(req.user.id);

        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }

        // A phone-only account has no real email: an empty email field means "none yet", not "remove it"
        if (isNoLogin(user.email) && !req.body.email) delete req.body.email;
        // That phone number is its sign-in name, so no other account may take it
        if (isNoLogin(user.email) && req.body.phone !== undefined) {
            const ten = lastTen(req.body.phone);
            if (!ten) return res.status(400).json({ success: false, message: 'Enter a valid 10 digit phone number' });
            const taken = (await User.find({ phone: matchingPhone(ten), _id: { $ne: user._id }, role: { $in: ['patient', 'doctor', 'receptionist'] } }).select('email')).some((other) => !cannotSignIn(other.email));
            if (taken) return res.status(400).json({ success: false, message: 'This phone number is already in use' });
        }

        // Admin sign-in details need extra proof
        if (user.role === 'admin') {
            if (req.body.password) {
                return res.status(400).json({ success: false, message: 'Change your password under Security & Password' });
            }
            if (req.body.email !== undefined && req.body.email !== user.email) {
                const withPassword = await User.findById(user._id).select('+password');
                if (typeof req.body.currentPassword !== 'string' || !(await withPassword.matchPassword(req.body.currentPassword))) {
                    return res.status(400).json({ success: false, message: 'Enter your current password to change your email' });
                }
            }
        } else if (req.body.password) {
            const problem = passwordProblem(req.body.password, user.role);
            if (problem) return res.status(400).json({ success: false, message: problem });
        }
        if (req.body.email !== undefined && req.body.email !== user.email
            && await User.exists({ email: req.body.email, _id: { $ne: user._id } })) {
            return res.status(400).json({ success: false, message: 'This email is already in use' });
        }

        // Basic Info
        if (req.body.name !== undefined) user.name = req.body.name;
        if (req.body.email !== undefined) user.email = req.body.email;
        if (req.body.phone !== undefined) user.phone = req.body.phone;
        if (req.body.address !== undefined) user.address = req.body.address;
        // An empty choice means "not set": keep what is stored instead of failing the whole save
        if (req.body.gender) user.gender = req.body.gender;

        // Language and where alerts are sent
        if (req.body.language !== undefined) {
            if (!LANGUAGES.includes(req.body.language)) return res.status(400).json({ success: false, message: 'This language is not available' });
            user.language = req.body.language;
        }
        const on = (value) => value === true || value === 'true';
        if (req.body.alertSms !== undefined) user.set('alertChannels.sms', on(req.body.alertSms));
        if (req.body.alertWhatsapp !== undefined) user.set('alertChannels.whatsapp', on(req.body.alertWhatsapp));

        // A doctor's weekly hours and visit length, used for time slot booking
        if (user.role === 'doctor') {
            if (req.body.meetingLink !== undefined) {
                const link = cleanLink(req.body.meetingLink);
                if (link === null) return res.status(400).json({ success: false, message: 'Use an https link from Google Meet, Zoom, Teams or Jitsi' });
                user.meetingLink = link || undefined;
            }
            if (req.body.slotMinutes !== undefined) {
                const minutes = req.body.slotMinutes === '' ? null : Number(req.body.slotMinutes);
                if (minutes !== null && !(Number.isInteger(minutes) && minutes >= 5 && minutes <= 120)) {
                    return res.status(400).json({ success: false, message: 'A visit can last 5 to 120 minutes' });
                }
                user.slotMinutes = minutes;
            }
            if (req.body.availableSlots !== undefined) {
                let input = req.body.availableSlots;
                if (typeof input === 'string') {
                    try { input = JSON.parse(input); } catch { return res.status(400).json({ success: false, message: 'Consulting hours are not valid' }); }
                }
                const hours = cleanHours(input);
                if (hours.error) return res.status(400).json({ success: false, message: hours.error });
                user.availableSlots = hours.rows;
            }
        }

        // Number fields
        if (req.body.age !== undefined) {
            user.age = req.body.age === '' ? null : Number(req.body.age);
        }

        if (req.body.experience !== undefined) {
            user.experience = req.body.experience === '' ? null : Number(req.body.experience);
        }

        if (req.body.consultationFee !== undefined) {
            user.consultationFee = req.body.consultationFee === '' ? null : Number(req.body.consultationFee);
        }

        // Doctor Strings
        if (req.body.specialization !== undefined) user.specialization = req.body.specialization;
        if (req.body.qualifications !== undefined) user.qualifications = req.body.qualifications;

        // Patient Strings
        if (req.body.bloodGroup !== undefined) user.bloodGroup = req.body.bloodGroup;
        if (req.body.dob !== undefined) {
            user.dob = req.body.dob === '' ? null : req.body.dob;
        }

        // Blood donor finder
        if (req.body.city !== undefined) user.city = String(req.body.city).trim().slice(0, 60);
        if (user.role === 'patient') {
            if (req.body.lastDonated !== undefined) {
                const last = req.body.lastDonated ? new Date(req.body.lastDonated) : null;
                if (last && (Number.isNaN(last.getTime()) || last > new Date())) return res.status(400).json({ success: false, message: 'The last donation date cannot be in the future' });
                user.set('donor.lastDonated', last);
            }
            if (req.body.donorAvailable !== undefined) {
                const wants = on(req.body.donorAvailable);
                if (wants && !(BLOOD_GROUPS.includes(user.bloodGroup) && user.city && String(user.phone || '').replace(/\D/g, '').length >= 10)) {
                    return res.status(400).json({ success: false, message: 'Add your blood group, city and phone number to become a donor' });
                }
                user.set('donor.available', wants);
            }
        }

        // Handle nested object
        if (req.body['emergencyContact[name]'] !== undefined || req.body['emergencyContact[phone]'] !== undefined) {
            user.emergencyContact = {
                name: req.body['emergencyContact[name]'] || user.emergencyContact?.name || '',
                phone: req.body['emergencyContact[phone]'] || user.emergencyContact?.phone || '',
                relation: user.emergencyContact?.relation || ''
            };
        } else if (req.body.emergencyContact) {
            user.emergencyContact = req.body.emergencyContact;
        }

        // Handle profile image if uploaded or deleted
        const previousImage = user.profileImage;
        if (req.body.deleteProfilePicture === 'true') {
            user.profileImage = '';
        } else if (req.file) {
            user.profileImage = await saveFile(req.file, user._id);
        }


        // Handle password change if provided (and not empty)
        const passwordChanged = Boolean(req.body.password && req.body.password.trim() !== '');
        if (passwordChanged) {
            user.password = req.body.password;
        }

        let updatedUser;
        try {
            updatedUser = await user.save();
        } catch (error) {
            // Do not keep a photo that no account points to
            if (user.profileImage !== previousImage) await removeFile(user.profileImage, user._id);
            throw error;
        }
        if (updatedUser.profileImage !== previousImage) await removeFile(previousImage, user._id);
        if (updatedUser.role === 'patient') await User.updateMany({ managedBy: updatedUser._id }, { phone: updatedUser.phone });
        if (passwordChanged) await recordSecurityEvent(user._id, 'password_changed', req);

        // Do not return password
        const userResponse = updatedUser.toObject();
        delete userResponse.password;
        delete userResponse.emergencyCode;

        res.status(200).json({
            success: true,
            data: userResponse,
            // Older logins stopped working with the new password; this keeps this device signed in
            ...(passwordChanged && updatedUser.role !== 'admin' ? { token: generateToken(updatedUser) } : {})
        });
    } catch (error) {
        console.error("Profile Update Error:", error);
        res.status(500).json({ success: false, message: 'Server Error', error: error.message });
    }
};
