// Health camps, vaccination days and tips: admins write them, everyone can read them
const mongoose = require('mongoose');
const HealthPost = require('../models/HealthPost');
const { today } = require('../utils/clinicTime');
const { isDay } = require('../utils/slots');
const { readPoint } = require('../utils/geo');

const view = (post) => ({
    id: post._id, kind: post.kind, title: post.title, details: post.details,
    date: post.date || '', time: post.time || '', place: post.place || '', city: post.city || '',
    lat: post.lat ?? null, lng: post.lng ?? null
});

const handleError = (res, error) => {
    console.error(error);
    res.status(500).json({ success: false, message: 'Server Error' });
};

// @route GET /api/public/health-posts
exports.listPublic = async (req, res) => {
    try {
        const [events, tips] = await Promise.all([
            HealthPost.find({ kind: { $in: ['camp', 'vaccination'] }, date: { $gte: today() } }).sort({ date: 1 }).limit(50).lean(),
            HealthPost.find({ kind: 'tip' }).sort({ createdAt: -1 }).limit(20).lean()
        ]);
        res.set('Cache-Control', 'public, max-age=60');
        res.json({ success: true, data: { events: events.map(view), tips: tips.map(view) } });
    } catch (error) {
        handleError(res, error);
    }
};

// @route GET /api/admin/health-posts
exports.listAll = async (req, res) => {
    try {
        const posts = await HealthPost.find().sort({ createdAt: -1 }).limit(200).lean();
        res.json({ success: true, data: posts.map(view) });
    } catch (error) {
        handleError(res, error);
    }
};

// @route POST /api/admin/health-posts
exports.create = async (req, res) => {
    try {
        const clean = (key) => String(req.body?.[key] ?? '').trim();
        const post = { kind: clean('kind'), title: clean('title'), details: clean('details'), time: clean('time'), place: clean('place'), city: clean('city') };
        const refuse = (message) => res.status(400).json({ success: false, message });

        if (!['camp', 'vaccination', 'tip'].includes(post.kind)) return refuse('Choose camp, vaccination or health tip');
        if (!post.title || !post.details) return refuse('Add a title and the details');
        if (post.title.length > 120 || post.details.length > 2000 || post.time.length > 40 || post.place.length > 160 || post.city.length > 60) {
            return refuse('One of the fields is too long');
        }
        if (post.kind !== 'tip') {
            post.date = clean('date');
            if (!isDay(post.date) || post.date < today()) return refuse('Choose today or a later date');
            const point = readPoint(req.body?.lat, req.body?.lng);
            if (point === false) return refuse('The map location is not valid');
            Object.assign(post, point);
        }

        const saved = await HealthPost.create({ ...post, createdBy: req.user._id });
        res.status(201).json({ success: true, data: view(saved) });
    } catch (error) {
        handleError(res, error);
    }
};

// @route DELETE /api/admin/health-posts/:id
exports.remove = async (req, res) => {
    try {
        const removed = mongoose.isValidObjectId(req.params.id) && await HealthPost.findByIdAndDelete(req.params.id);
        if (!removed) return res.status(404).json({ success: false, message: 'Post not found' });
        res.json({ success: true });
    } catch (error) {
        handleError(res, error);
    }
};
