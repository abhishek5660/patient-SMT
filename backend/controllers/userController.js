const User = require('../models/User');
const { recordSecurityEvent } = require('../utils/securityLog');
const { passwordProblem } = require('../utils/passwordPolicy');
const { saveFile, removeFile } = require('../utils/fileStore');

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
        if (req.body.gender !== undefined) user.gender = req.body.gender;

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
        if (passwordChanged) await recordSecurityEvent(user._id, 'password_changed', req);

        // Do not return password
        const userResponse = updatedUser.toObject();
        delete userResponse.password;

        res.status(200).json({
            success: true,
            data: userResponse
        });
    } catch (error) {
        console.error("Profile Update Error:", error);
        res.status(500).json({ success: false, message: 'Server Error', error: error.message });
    }
};
