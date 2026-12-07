const crypto = require('crypto');
const path = require('path');
const StoredFile = require('../models/StoredFile');

const TYPES = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.pdf': 'application/pdf',
    '.doc': 'application/msword',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
};
const PREFIX = '/uploads/';

const typeFor = (filename) => TYPES[path.extname(filename).toLowerCase()];

// Saves an upload and returns the address it is served from
const saveFile = async (file, owner) => {
    // The random name is what keeps the address from being guessed
    const name = `${file.fieldname}-${crypto.randomBytes(16).toString('hex')}${path.extname(file.originalname).toLowerCase()}`;
    await StoredFile.create({ name, owner, contentType: typeFor(name), data: file.buffer });
    return PREFIX + name;
};

const removeFile = async (url, owner) => {
    if (typeof url !== 'string' || !url.startsWith(PREFIX)) return;
    await StoredFile.deleteOne({ name: url.slice(PREFIX.length), owner });
};

// GET /uploads/:name. Anything not in the database falls through to the disk,
// where files uploaded before this change may still be.
const serveFile = async (req, res, next) => {
    try {
        const file = await StoredFile.findOne({ name: req.params.name });
        if (!file) return next();
        res.set({ 'Content-Type': file.contentType, 'Cache-Control': 'private, max-age=86400' });
        res.send(file.data);
    } catch (error) {
        next(error);
    }
};

module.exports = { typeFor, saveFile, removeFile, serveFile };
