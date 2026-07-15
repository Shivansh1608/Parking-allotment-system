import express from 'express';
import http from 'http';
import cors from 'cors';
import dotenv from 'dotenv';
import { initSockets } from './sockets/index.js';

// Route imports
import authRoutes from './routes/auth.js';
import levelRoutes from './routes/levels.js';
import zoneRoutes from './routes/zones.js';
import slotRoutes from './routes/slots.js';
import bookingRoutes from './routes/bookings.js';
import vehicleRoutes from './routes/vehicles.js';
import gateRoutes from './routes/gates.js';

// Load environment variables
dotenv.config();

const app = express();
const server = http.createServer(app);

// Initialize Socket.io
initSockets(server);

// Enable CORS for all origins in development
app.use(cors());

// Parse JSON request bodies
app.use(express.json());

// Log incoming requests for debugging
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// Root Health Check Route
app.get('/api/health', (req, res) => {
  return res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Register Routes
app.use('/api/auth', authRoutes);
app.use('/api/levels', levelRoutes);
app.use('/api/zones', zoneRoutes);
app.use('/api/slots', slotRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/vehicles', vehicleRoutes);
app.use('/api/gates', gateRoutes);

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('Unhandled Server Error:', err);
  return res.status(500).json({ error: 'An unexpected server error occurred' });
});

// 404 Handler
app.use((req, res) => {
  return res.status(404).json({ error: 'Endpoint not found' });
});

// Start listening
const PORT = process.env.PORT || 4000;
server.listen(PORT, () => {
  console.log(`===============================================`);
  console.log(`🚀 Parking Allotment System Backend running!`);
  console.log(`📡 REST API server: http://localhost:${PORT}`);
  console.log(`🔌 WebSocket server active on the same port`);
  console.log(`===============================================`);
});
