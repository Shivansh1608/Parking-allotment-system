import { Router } from 'express';
import { bookings, slots, vehicles } from '../db.js';
import { findAvailableSlot } from '../allocator.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import { broadcastSlotUpdate } from '../sockets/index.js';

const router = Router();

// Helper to robustly parse SQLite datetime string (UTC) to JS Date
function parseSqliteTimestamp(str) {
  if (!str) return new Date();
  if (str.includes('T')) return new Date(str);
  // SQLite format: YYYY-MM-DD HH:MM:SS
  return new Date(str.replace(' ', 'T') + 'Z');
}

// GET /api/bookings
// Query filters: status, vehicle_id
router.get('/', (req, res) => {
  const { status, vehicle_id } = req.query;

  try {
    const list = bookings.getAll({ status, vehicleId: vehicle_id });
    return res.json(list);
  } catch (error) {
    console.error('Fetch bookings error:', error);
    return res.status(500).json({ error: 'Internal server error while fetching bookings' });
  }
});

// GET /api/bookings/:id
router.get('/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) {
    return res.status(400).json({ error: 'Invalid booking ID' });
  }

  try {
    const booking = bookings.findById(id);
    if (!booking) {
      return res.status(404).json({ error: 'Booking not found' });
    }
    return res.json(booking);
  } catch (error) {
    console.error('Fetch booking error:', error);
    return res.status(500).json({ error: 'Internal server error while fetching booking details' });
  }
});

// POST /api/bookings
// Body: { plate, vehicleType, ownerName, ownerPhone, slotId }
// Protected with JWT middleware
router.post('/', authenticateToken, (req, res) => {
  const { plate, vehicleType, ownerName, ownerPhone, slotId } = req.body;

  // Validate inputs
  if (!plate || !vehicleType) {
    return res.status(400).json({ error: 'Missing required fields: plate and vehicleType are required' });
  }

  const validVehicleTypes = ['car', 'bike', 'ev', 'handicap'];
  if (!validVehicleTypes.includes(vehicleType.toLowerCase())) {
    return res.status(400).json({ 
      error: `Invalid vehicleType. Must be one of: ${validVehicleTypes.join(', ')}` 
    });
  }

  // Handle slot assignment
  let targetSlotId;
  const isManualAssignment = slotId !== undefined && slotId !== null;

  if (isManualAssignment) {
    // Manual slot assignment requires staff or admin role
    if (req.user.role !== 'admin' && req.user.role !== 'staff') {
      return res.status(403).json({ error: 'Manual slot assignment is restricted to admin and staff' });
    }

    targetSlotId = parseInt(slotId, 10);
    if (isNaN(targetSlotId)) {
      return res.status(400).json({ error: 'Invalid slotId' });
    }

    // Check if slot exists and is free
    const targetSlot = slots.findById(targetSlotId);
    if (!targetSlot) {
      return res.status(404).json({ error: 'Specified slot not found' });
    }

    if (targetSlot.status !== 'free') {
      return res.status(409).json({ error: `Slot ${targetSlot.code} is currently ${targetSlot.status}` });
    }
  } else {
    // Auto-assignment
    const assignedSlot = findAvailableSlot(vehicleType);
    if (!assignedSlot) {
      return res.status(409).json({ error: `No available slots found for vehicle type: ${vehicleType}` });
    }
    targetSlotId = assignedSlot.id;
  }

  try {
    // Find or create vehicle
    let dbVehicle = vehicles.findByPlate(plate);
    if (!dbVehicle) {
      dbVehicle = vehicles.create(plate, vehicleType.toLowerCase(), ownerName || null, ownerPhone || null);
    }

    // Double check that the vehicle type matches or fits if specified?
    // The requirement says: "Create the vehicle record if the plate doesn't exist yet."

    // Set slot status to 'occupied'
    const updatedSlot = slots.updateStatus(targetSlotId, 'occupied');

    // Create the booking
    const ratePerHour = 40; // Default rate
    const newBooking = bookings.create(targetSlotId, dbVehicle.id, ratePerHour);

    // Emit live WebSocket update
    broadcastSlotUpdate(updatedSlot);

    return res.status(201).json(newBooking);
  } catch (error) {
    console.error('Create booking error:', error);
    return res.status(500).json({ error: 'Internal server error while creating booking' });
  }
});

// POST /api/bookings/:id/checkout
// Body: { markPaid: boolean }
// Restricted to admin and staff
router.post('/:id/checkout', authenticateToken, requireRole(['admin', 'staff']), (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { markPaid } = req.body;

  if (isNaN(id)) {
    return res.status(400).json({ error: 'Invalid booking ID' });
  }

  try {
    const booking = bookings.findById(id);
    if (!booking) {
      return res.status(404).json({ error: 'Booking not found' });
    }

    if (booking.status !== 'active') {
      return res.status(400).json({ error: 'Booking is already checked out or cancelled' });
    }

    // Calculate duration
    const entryTime = parseSqliteTimestamp(booking.entry_time);
    const exitTime = new Date();
    
    // Time difference in hours
    const diffMs = exitTime.getTime() - entryTime.getTime();
    const diffHours = diffMs / (1000 * 60 * 60);

    // Round up to the nearest 30 minutes (0.5 hour increments, minimum of 0.5 hour)
    const roundedHours = Math.max(0.5, Math.ceil(diffHours * 2) / 2);
    const amountDue = roundedHours * booking.rate_per_hour;

    const paymentStatus = markPaid === true ? 'paid' : 'unpaid';

    // Complete booking in DB (updates status to 'completed', sets amount_due and payment_status)
    const updatedBooking = bookings.checkout(id, amountDue, paymentStatus);

    // Free the slot
    const updatedSlot = slots.updateStatus(booking.slot_id, 'free');

    // Emit live WebSocket update
    broadcastSlotUpdate(updatedSlot);

    return res.json(updatedBooking);
  } catch (error) {
    console.error('Checkout booking error:', error);
    return res.status(500).json({ error: 'Internal server error during checkout' });
  }
});

export default router;
