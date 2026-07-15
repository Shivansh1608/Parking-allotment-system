import { Router } from 'express';
import { slots } from '../db.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import { broadcastSlotUpdate } from '../sockets/index.js';

const router = Router();

// GET /api/slots
// Filters: level_id, zone_id, status
router.get('/', (req, res) => {
  const { level_id, zone_id, status } = req.query;

  try {
    const list = slots.getAll({ levelId: level_id, zoneId: zone_id, status });
    return res.json(list);
  } catch (error) {
    console.error('Fetch slots error:', error);
    return res.status(500).json({ error: 'Internal server error while fetching slots' });
  }
});

// GET /api/slots/:id
router.get('/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) {
    return res.status(400).json({ error: 'Invalid slot ID' });
  }

  try {
    const slot = slots.findById(id);
    if (!slot) {
      return res.status(404).json({ error: 'Slot not found' });
    }
    return res.json(slot);
  } catch (error) {
    console.error('Fetch slot error:', error);
    return res.status(500).json({ error: 'Internal server error while fetching slot details' });
  }
});

// PATCH /api/slots/:id/status
// Admin-only route to set a slot to out_of_service / free (for maintenance)
router.patch('/:id/status', authenticateToken, requireRole(['admin']), (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { status } = req.body;

  if (isNaN(id)) {
    return res.status(400).json({ error: 'Invalid slot ID' });
  }

  const validStatuses = ['free', 'occupied', 'reserved', 'out_of_service'];
  if (!status || !validStatuses.includes(status)) {
    return res.status(400).json({ error: `Invalid status. Must be one of: ${validStatuses.join(', ')}` });
  }

  try {
    const existingSlot = slots.findById(id);
    if (!existingSlot) {
      return res.status(404).json({ error: 'Slot not found' });
    }

    // Update status
    const updatedSlot = slots.updateStatus(id, status);

    // Broadcast the update via WebSockets
    broadcastSlotUpdate(updatedSlot);

    return res.json(updatedSlot);
  } catch (error) {
    console.error('Update slot status error:', error);
    return res.status(500).json({ error: 'Internal server error while updating slot status' });
  }
});

export default router;
