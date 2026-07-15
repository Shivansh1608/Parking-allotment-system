import { Router } from 'express';
import multer from 'multer';
import { createWorker } from 'tesseract.js';
import { bookings, slots, vehicles } from '../db.js';
import { findAvailableSlot } from '../allocator.js';
import { broadcastSlotUpdate } from '../sockets/index.js';

const router = Router();

// Setup Multer to handle image uploads in-memory (buffer)
const storage = multer.memoryStorage();
const upload = multer({
  limits: { fileSize: 5 * 1024 * 1024 } // Limit file size to 5MB
});

// Helper to robustly parse SQLite datetime string (UTC) to JS Date
function parseSqliteTimestamp(str) {
  if (!str) return new Date();
  if (str.includes('T')) return new Date(str);
  return new Date(str.replace(' ', 'T') + 'Z');
}

/**
 * Runs OCR on an image buffer using Tesseract.js.
 * @param {Buffer} buffer - Image file buffer.
 * @returns {Promise<string>} The raw text extracted.
 */
async function performOCR(buffer) {
  console.log('📷 Initializing local Tesseract worker for ANPR...');
  const worker = await createWorker('eng');
  
  console.log('🔍 Analyzing license plate image...');
  const { data: { text } } = await worker.recognize(buffer);
  
  await worker.terminate();
  console.log(`📝 Extracted raw OCR text: "${text.trim().replace(/\n/g, ' ')}"`);
  return text;
}

/**
 * Normalizes a plate number by removing spaces, symbols, and making it uppercase.
 * @param {string} rawText 
 * @returns {string} Standardized plate number.
 */
function cleanPlateText(rawText) {
  return rawText.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

// POST /api/gates/entry
// Expects: file field "image" OR body parameter "plate"
// Expects: body parameter "vehicleType" (default: 'car')
router.post('/entry', upload.single('image'), async (req, res) => {
  const vehicleType = req.body.vehicleType || 'car';
  let plate = '';

  const validVehicleTypes = ['car', 'bike', 'ev', 'handicap'];
  if (!validVehicleTypes.includes(vehicleType.toLowerCase())) {
    return res.status(400).json({ error: `Invalid vehicleType. Must be one of: ${validVehicleTypes.join(', ')}` });
  }

  try {
    // 1. Extract plate number
    if (req.file) {
      const rawText = await performOCR(req.file.buffer);
      plate = cleanPlateText(rawText);
    } else if (req.body.plate) {
      console.log(`ℹ️ No image uploaded. Using fallback manual plate: "${req.body.plate}"`);
      plate = cleanPlateText(req.body.plate);
    }

    if (!plate || plate.length < 3) {
      return res.status(400).json({ 
        error: 'Could not recognize a valid license plate (need at least 3 alphanumeric characters). Please ensure the image is clear or provide a manual plate fallback.' 
      });
    }

    console.log(`🚗 Processed plate for entry: "${plate}" (${vehicleType})`);

    // 2. Check if vehicle is already parked (active booking exists)
    const existingVehicle = vehicles.findByPlate(plate);
    if (existingVehicle) {
      const activeBookings = bookings.getAll({ status: 'active', vehicleId: existingVehicle.id });
      if (activeBookings.length > 0) {
        return res.status(409).json({ 
          error: `Vehicle with plate ${plate} is already checked in.`,
          booking: activeBookings[0]
        });
      }
    }

    // 3. Allocate a slot
    const assignedSlot = findAvailableSlot(vehicleType);
    if (!assignedSlot) {
      return res.status(409).json({ error: `No available slots found for vehicle type: ${vehicleType}` });
    }

    // 4. Register vehicle if new
    let dbVehicle = existingVehicle;
    if (!dbVehicle) {
      dbVehicle = vehicles.create(plate, vehicleType.toLowerCase(), req.body.ownerName || null, req.body.ownerPhone || null);
    }

    // 5. Update slot and create booking
    const updatedSlot = slots.updateStatus(assignedSlot.id, 'occupied');
    const ratePerHour = 40;
    const newBooking = bookings.create(assignedSlot.id, dbVehicle.id, ratePerHour);

    // 6. Broadcast live websocket event
    broadcastSlotUpdate(updatedSlot);

    console.log(`✅ Gate Opened! Assigned slot ${assignedSlot.code} to vehicle ${plate}`);
    return res.status(201).json({
      message: 'Welcome! Gate opened.',
      plate,
      booking: newBooking
    });

  } catch (error) {
    console.error('ANPR Entry Gate error:', error);
    return res.status(500).json({ error: 'Internal server error processing entry gate camera' });
  }
});

// POST /api/gates/exit
// Expects: file field "image" OR body parameter "plate"
router.post('/exit', upload.single('image'), async (req, res) => {
  let plate = '';

  try {
    // 1. Extract plate number
    if (req.file) {
      const rawText = await performOCR(req.file.buffer);
      plate = cleanPlateText(rawText);
    } else if (req.body.plate) {
      console.log(`ℹ️ No image uploaded. Using fallback manual plate: "${req.body.plate}"`);
      plate = cleanPlateText(req.body.plate);
    }

    if (!plate || plate.length < 3) {
      return res.status(400).json({ 
        error: 'Could not recognize a valid license plate from camera capture. Please verify manually.' 
      });
    }

    console.log(`🚗 Processed plate for exit: "${plate}"`);

    // 2. Find active booking
    const dbVehicle = vehicles.findByPlate(plate);
    if (!dbVehicle) {
      return res.status(404).json({ error: `No registered vehicle found with plate: ${plate}` });
    }

    const activeBookings = bookings.getAll({ status: 'active', vehicleId: dbVehicle.id });
    if (activeBookings.length === 0) {
      return res.status(404).json({ error: `No active parking booking found for vehicle plate: ${plate}` });
    }

    const activeBooking = activeBookings[0];

    // 3. Calculate billing (minimum 30m, rounded up to nearest 30m)
    const entryTime = parseSqliteTimestamp(activeBooking.entry_time);
    const exitTime = new Date();
    const diffMs = exitTime.getTime() - entryTime.getTime();
    const diffHours = diffMs / (1000 * 60 * 60);
    const roundedHours = Math.max(0.5, Math.ceil(diffHours * 2) / 2);
    const amountDue = roundedHours * activeBooking.rate_per_hour;

    // 4. Mark completed and automatically PAID (RFID/toll gate billing simulation)
    const updatedBooking = bookings.checkout(activeBooking.id, amountDue, 'paid');
    
    // 5. Free the slot
    const freedSlot = slots.updateStatus(activeBooking.slot_id, 'free');

    // 6. Broadcast live websocket event
    broadcastSlotUpdate(freedSlot);

    console.log(`✅ Gate Opened! Vehicle ${plate} completed parking. Charged: $${amountDue}`);
    return res.json({
      message: 'Thank you for visiting! Gate opened.',
      plate,
      amountCharged: amountDue,
      paymentStatus: 'paid',
      booking: updatedBooking
    });

  } catch (error) {
    console.error('ANPR Exit Gate error:', error);
    return res.status(500).json({ error: 'Internal server error processing exit gate camera' });
  }
});

export default router;
