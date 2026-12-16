// Ratings and feedback for completed visits
const mongoose = require('mongoose');
const Review = require('../models/Review');
const Appointment = require('../models/Appointment');

const handleError = (res, error) => {
    console.error(error);
    res.status(500).json({ success: false, message: 'Server Error' });
};

// Average and count per doctor: { '<doctorId>': { average, count } }
const ratingsFor = async (doctorIds) => {
    const rows = await Review.aggregate([
        { $match: { doctor: { $in: doctorIds } } },
        { $group: { _id: '$doctor', average: { $avg: '$rating' }, count: { $sum: 1 } } }
    ]);
    return new Map(rows.map((r) => [String(r._id), { average: Math.round(r.average * 10) / 10, count: r.count }]));
};

// @route POST /api/reviews  { appointmentId, rating, comment }  (patient)
exports.saveReview = async (req, res) => {
    try {
        const { appointmentId, comment } = req.body || {};
        const rating = Number(req.body?.rating);
        if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
            return res.status(400).json({ success: false, message: 'Choose 1 to 5 stars' });
        }
        const appointment = mongoose.isValidObjectId(appointmentId)
            && await Appointment.findOne({ _id: appointmentId, patient: req.user._id });
        if (!appointment) return res.status(404).json({ success: false, message: 'Appointment not found' });
        if (appointment.status !== 'completed') return res.status(400).json({ success: false, message: 'You can rate a visit after it is completed' });

        await Review.findOneAndUpdate(
            { appointment: appointment._id },
            {
                $set: { rating, comment: String(comment || '').trim().slice(0, 500) },
                $setOnInsert: { doctor: appointment.doctor, patient: req.user._id }
            },
            { upsert: true, runValidators: true }
        );
        res.json({ success: true });
    } catch (error) {
        handleError(res, error);
    }
};

// @route GET /api/reviews/mine  (patient): what I rated, by appointment
exports.myReviews = async (req, res) => {
    try {
        const reviews = await Review.find({ patient: req.user._id }).select('appointment rating comment').lean();
        res.json({ success: true, data: reviews.map((r) => ({ appointment: r.appointment, rating: r.rating, comment: r.comment || '' })) });
    } catch (error) {
        handleError(res, error);
    }
};

// @route GET /api/reviews/doctor  (doctor): own score and comments, without patient names
exports.doctorReviews = async (req, res) => {
    try {
        const [summary, latest] = await Promise.all([
            ratingsFor([req.user._id]),
            Review.find({ doctor: req.user._id }).sort({ createdAt: -1 }).limit(30).select('rating comment createdAt').lean()
        ]);
        res.json({
            success: true,
            data: {
                ...(summary.get(String(req.user._id)) || { average: null, count: 0 }),
                reviews: latest.map((r) => ({ rating: r.rating, comment: r.comment || '', date: r.createdAt }))
            }
        });
    } catch (error) {
        handleError(res, error);
    }
};

exports.ratingsFor = ratingsFor;
