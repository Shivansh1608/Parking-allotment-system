import { Router } from 'express';
import { levels } from '../db.js';

const router = Router();

// GET /api/levels
router.get('/', (req, res) => {
  try {
    const list = levels.getAll();
    return res.json(list);
  } catch (error) {
    console.error('Fetch levels error:', error);
    return res.status(500).json({ error: 'Internal server error while fetching levels' });
  }
});

export default router;
