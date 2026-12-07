const multer = require('multer');
const { typeFor } = require('../utils/fileStore');

// Check file type
function checkFileType(file, cb) {
    // Allowed mime types
    const filetypes = /jpeg|jpg|png|pdf|doc|docx/;
    // The extension decides how the file is served later, so it must be a known one
    const extname = Boolean(typeFor(file.originalname));
    // Check mime
    const mimetype = filetypes.test(file.mimetype);

    if (mimetype && extname) {
        return cb(null, true);
    } else {
        cb('Error: Images and Documents Only!');
    }
}

// Init upload. Files are held in memory and then saved to the database.
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5000000 }, // 5MB limit
    fileFilter: function (req, file, cb) {
        checkFileType(file, cb);
    }
});

module.exports = upload;
