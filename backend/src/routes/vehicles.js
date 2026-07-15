import { Router } from 'express';
import { vehicles } from '../db.js';
import { authenticateToken } from '../middleware/auth.js';

const router = Router();

// GET /api/vehicles
router.get('/', (req, res) => {
  try {
    const list = vehicles.getAll();
    return res.json(list);
  } catch (error) {
    console.error('Fetch vehicles error:', error);
    return res.status(500).json({ error: 'Internal server error while fetching vehicles' });
  }
});

// POST /api/vehicles
// Body: { plate, type, ownerName, ownerPhone }
router.post('/', authenticateToken, (req, res) => {
  const { plate, type, ownerName, ownerPhone } = req.body;

  if (!plate || !type) {
    return res.status(400).json({ error: 'Missing required fields: plate and type are required' });
  }

  const validTypes = ['car', 'bike', 'ev', 'handicap'];
  if (!validTypes.includes(type.toLowerCase())) {
    return res.status(400).json({ error: `Invalid vehicle type. Must be one of: ${validTypes.join(', ')}` });
  }

  try {
    const existingVehicle = vehicles.findByPlate(plate);
    if (existingVehicle) {
      return res.status(409).json({ error: 'A vehicle with this plate number is already registered' });
    }

    const newVehicle = vehicles.create(plate, type.toLowerCase(), ownerName || null, ownerPhone || null);
    return res.status(201).json(newVehicle);
  } catch (error) {
    console.error('Register vehicle error:', error);
    return res.status(500).json({ error: 'Internal server error while registering vehicle' });
  }
});

export default router;
