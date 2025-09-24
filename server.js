const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { createServer } = require('http');
const { Server } = require('socket.io');
require('dotenv').config();

// Import routes
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/user');
const rideRoutes = require('./routes/ride');
const driverRoutes = require('./routes/driver');
const paymentRoutes = require('./routes/payment');
const adminRoutes = require('./routes/admin');
const locationRoutes = require('./routes/location');

// Import middleware
const errorHandler = require('./middleware/errorHandler');
const { initializeSocket } = require('./utils/socket');

const app = express();
const server = createServer(app);

// Initialize Socket.IO
const io = new Server(server, {
  cors: {
    origin: process.env.FRONTEND_URL || "http://localhost:3000",
    methods: ["GET", "POST"]
  }
});

// Security middleware
app.use(helmet());

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100,
  message: 'Too many requests from this IP, please try again later.'
});
app.use(limiter);

// CORS configuration
app.use(cors({
  origin: process.env.FRONTEND_URL || "http://localhost:3000",
  credentials: true
}));

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Static files
app.use('/uploads', express.static('uploads'));

// ==========================
// Database Connection
// ==========================
const connectDB = async () => {
  try {
    console.log("🔗 Connecting to MongoDB...");
    console.log("📡 Connection URI:", (process.env.MONGODB_URI || '').replace(/:[^:]*@/, ":*****@")); // hide password

    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/idhar-udhar', {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });

    console.log('✅ MongoDB connected successfully');
  } catch (err) {
    console.error('❌ MongoDB connection error:', err.message);

    // Debugging hints
    if (err.message.includes("bad auth")) {
      console.error("👉 Wrong username or password. Check MONGODB_URI in .env");
    }
    if (err.message.includes("ENOTFOUND") || err.message.includes("getaddrinfo")) {
      console.error("👉 Could not reach MongoDB. Check your cluster URI or internet connection.");
    }
    if (err.message.includes("IP")) {
      console.error("👉 IP not whitelisted. Go to Atlas > Network Access and allow your IP.");
    }

    process.exit(1); // stop server if DB fails
  }
};

connectDB();

// ==========================
// Make io accessible to routes
// ==========================
app.set('io', io);

// Initialize Socket.IO handlers
initializeSocket(io);

// ==========================
// Routes
// ==========================
app.use('/api/auth', authRoutes);
app.use('/api/user', userRoutes);
app.use('/api/ride', rideRoutes);
app.use('/api/driver', driverRoutes);
app.use('/api/payment', paymentRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/location', locationRoutes);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'success',
    message: 'Idhar Udhar API is running!',
    timestamp: new Date().toISOString()
  });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    status: 'error',
    message: 'Route not found'
  });
});

// Error handling middleware
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`📱 Frontend URL: ${process.env.FRONTEND_URL || 'http://localhost:3000'}`);
});

// ==========================
// Graceful Shutdown
// ==========================
process.on('SIGTERM', () => {
  console.log('SIGTERM received. Shutting down gracefully...');
  server.close(() => {
    console.log('Process terminated');
    mongoose.connection.close();
  });
});

module.exports = app;
