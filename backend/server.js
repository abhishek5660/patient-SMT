
const express = require('express');
const dotenv = require('dotenv');
const cors = require('cors');
const helmet = require('helmet');
const { corsOptions } = require('./utils/corsPolicy');
const connectDB = require('./config/db');

// Load env vars
dotenv.config();

// Connect to database
connectDB();

const app = express();

// Behind a hosting proxy, use the visitor's address for the security log
app.set('trust proxy', 1);

// Middleware
app.use(express.json());
// Only the MedCare frontend (and localhost while developing) may call the API from a browser
app.use(cors(corsOptions()));
app.use(helmet({ crossOriginResourcePolicy: false }));

// Routes
const authRoutes = require('./routes/authRoutes');

app.use('/api/auth', authRoutes);
app.use('/api/appointments', require('./routes/appointmentRoutes'));
app.use('/api/users', require('./routes/userRoutes'));
app.use('/api/medical-records', require('./routes/medicalRecordRoutes'));
app.use('/api/payments', require('./routes/paymentRoutes'));
app.use('/api/invoices', require('./routes/invoiceRoutes'));
app.use('/api/reports', require('./routes/reportRoutes'));
app.use('/api/prescriptions', require('./routes/prescriptionRoutes'));
app.use('/api/doctor', require('./routes/doctorRoutes'));
app.use('/api/reception', require('./routes/receptionRoutes'));
app.use('/api/admin', require('./routes/adminRoutes'));
app.use('/api/notifications', require('./routes/notificationRoutes'));
app.use('/api/queue', require('./routes/queueRoutes'));
app.use('/api/public', require('./routes/publicRoutes'));
app.use('/api', require('./routes/communityRoutes'));

// Serve uploaded files: from the database, or from the folder for older ones
const path = require('path');
const { serveFile } = require('./utils/fileStore');
app.get('/uploads/:name', serveFile);
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.get('/', (req, res) => {
    res.send('API is running...');
});

// Token alerts and tokens for older bookings
require('./utils/queue').startQueueWatcher();
// Medicine and follow-up reminders
require('./utils/reminders').startReminderWatcher();

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`Server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
});

// trigger nodemon