import { Router } from 'express';
import { zones } from '../db.js';

const router = Router();

// GET /api/zones
router.get('/', (req, res) => {
  const { level_id } = req.query;
  
  try {
    let list;
    if (level_id !== undefined) {
      const parsedId = parseInt(level_id, 10);
      if (isNaN(parsedId)) {
        return res.status(400).json({ error: 'Invalid level_id. Must be a number.' });
      }
      list = zones.getAll(parsedId);
    } else {
      list = zones.getAll();
    }
    return res.json(list);
  } catch (error) {
    console.error('Fetch zones error:', error);
    return res.status(500).json({ error: 'Internal server error while fetching zones' });
  }
});

export default router;
