import { DatabaseSync } from 'node:sqlite';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// DB file located in the backend/ directory
const dbPath = path.resolve(__dirname, '../parking.db');
const db = new DatabaseSync(dbPath);

// Enable foreign keys
db.exec('PRAGMA foreign_keys = ON');

// Initialize schema
db.exec(`
  CREATE TABLE IF NOT EXISTS levels (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    floor_number INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS zones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    level_id INTEGER NOT NULL REFERENCES levels(id),
    name TEXT NOT NULL,
    vehicle_type TEXT NOT NULL DEFAULT 'car'
  );

  CREATE TABLE IF NOT EXISTS slots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    zone_id INTEGER NOT NULL REFERENCES zones(id),
    code TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'free',
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS vehicles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    plate TEXT NOT NULL UNIQUE,
    type TEXT NOT NULL DEFAULT 'car',
    owner_name TEXT,
    owner_phone TEXT
  );

  CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slot_id INTEGER NOT NULL REFERENCES slots(id),
    vehicle_id INTEGER NOT NULL REFERENCES vehicles(id),
    status TEXT NOT NULL DEFAULT 'active',
    entry_time TEXT DEFAULT CURRENT_TIMESTAMP,
    exit_time TEXT,
    rate_per_hour REAL NOT NULL DEFAULT 40,
    amount_due REAL,
    payment_status TEXT NOT NULL DEFAULT 'unpaid'
  );

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'staff'
  );
`);

// ==========================================
// Database Query Abstractions
// ==========================================

export const users = {
  create: (name, email, passwordHash, role = 'staff') => {
    const stmt = db.prepare(`
      INSERT INTO users (name, email, password_hash, role)
      VALUES (?, ?, ?, ?)
    `);
    const info = stmt.run(name, email, passwordHash, role);
    return { id: Number(info.lastInsertRowid), name, email, role };
  },

  findByEmail: (email) => {
    const stmt = db.prepare(`SELECT * FROM users WHERE email = ?`);
    return stmt.get(email);
  },

  findById: (id) => {
    const stmt = db.prepare(`SELECT id, name, email, role FROM users WHERE id = ?`);
    return stmt.get(id);
  }
};

export const levels = {
  getAll: () => {
    const stmt = db.prepare(`SELECT * FROM levels ORDER BY floor_number ASC`);
    return stmt.all();
  },

  count: () => {
    const stmt = db.prepare(`SELECT COUNT(*) as count FROM levels`);
    return stmt.get().count;
  },

  create: (name, floorNumber) => {
    const stmt = db.prepare(`
      INSERT INTO levels (name, floor_number)
      VALUES (?, ?)
    `);
    const info = stmt.run(name, floorNumber);
    return { id: Number(info.lastInsertRowid), name, floor_number: floorNumber };
  }
};

export const zones = {
  getAll: (levelId) => {
    if (levelId !== undefined) {
      const stmt = db.prepare(`SELECT * FROM zones WHERE level_id = ?`);
      return stmt.all(levelId);
    }
    const stmt = db.prepare(`SELECT * FROM zones`);
    return stmt.all();
  },

  create: (levelId, name, vehicleType) => {
    const stmt = db.prepare(`
      INSERT INTO zones (level_id, name, vehicle_type)
      VALUES (?, ?, ?)
    `);
    const info = stmt.run(levelId, name, vehicleType);
    return { id: Number(info.lastInsertRowid), level_id: levelId, name, vehicle_type: vehicleType };
  }
};

export const slots = {
  getAll: ({ levelId, zoneId, status } = {}) => {
    let query = `
      SELECT s.*, 
             z.name as zone_name, z.vehicle_type as zone_vehicle_type,
             l.name as level_name, l.floor_number as level_floor_number
      FROM slots s
      JOIN zones z ON s.zone_id = z.id
      JOIN levels l ON z.level_id = l.id
      WHERE 1=1
    `;
    const params = [];

    if (levelId !== undefined && levelId !== '') {
      query += ` AND z.level_id = ?`;
      params.push(levelId);
    }
    if (zoneId !== undefined && zoneId !== '') {
      query += ` AND s.zone_id = ?`;
      params.push(zoneId);
    }
    if (status !== undefined && status !== '') {
      query += ` AND s.status = ?`;
      params.push(status);
    }

    query += ` ORDER BY l.floor_number ASC, z.name ASC, s.code ASC`;
    const stmt = db.prepare(query);
    return stmt.all(...params);
  },

  findById: (id) => {
    const stmt = db.prepare(`
      SELECT s.*, 
             z.name as zone_name, z.vehicle_type as zone_vehicle_type,
             l.name as level_name, l.floor_number as level_floor_number
      FROM slots s
      JOIN zones z ON s.zone_id = z.id
      JOIN levels l ON z.level_id = l.id
      WHERE s.id = ?
    `);
    return stmt.get(id);
  },

  updateStatus: (id, status) => {
    const stmt = db.prepare(`
      UPDATE slots 
      SET status = ?, updated_at = CURRENT_TIMESTAMP 
      WHERE id = ?
    `);
    stmt.run(status, id);
    return slots.findById(id);
  },

  create: (zoneId, code, status = 'free') => {
    const stmt = db.prepare(`
      INSERT INTO slots (zone_id, code, status)
      VALUES (?, ?, ?)
    `);
    const info = stmt.run(zoneId, code, status);
    return { id: Number(info.lastInsertRowid), zone_id: zoneId, code, status };
  }
};

export const vehicles = {
  getAll: () => {
    const stmt = db.prepare(`SELECT * FROM vehicles`);
    return stmt.all();
  },

  findByPlate: (plate) => {
    const stmt = db.prepare(`SELECT * FROM vehicles WHERE plate = ?`);
    return stmt.get(plate);
  },

  create: (plate, type = 'car', ownerName = null, ownerPhone = null) => {
    const stmt = db.prepare(`
      INSERT INTO vehicles (plate, type, owner_name, owner_phone)
      VALUES (?, ?, ?, ?)
    `);
    const info = stmt.run(plate, type, ownerName, ownerPhone);
    return { id: Number(info.lastInsertRowid), plate, type, owner_name: ownerName, owner_phone: ownerPhone };
  }
};

export const bookings = {
  getAll: ({ status, vehicleId } = {}) => {
    let query = `
      SELECT b.*,
             s.code as slot_code, s.status as slot_status,
             v.plate as vehicle_plate, v.type as vehicle_type, v.owner_name, v.owner_phone
      FROM bookings b
      JOIN slots s ON b.slot_id = s.id
      JOIN vehicles v ON b.vehicle_id = v.id
      WHERE 1=1
    `;
    const params = [];

    if (status !== undefined && status !== '') {
      query += ` AND b.status = ?`;
      params.push(status);
    }
    if (vehicleId !== undefined && vehicleId !== '') {
      query += ` AND b.vehicle_id = ?`;
      params.push(vehicleId);
    }

    query += ` ORDER BY b.id DESC`;
    const stmt = db.prepare(query);
    return stmt.all(...params);
  },

  findById: (id) => {
    const stmt = db.prepare(`
      SELECT b.*,
             s.code as slot_code, s.status as slot_status,
             v.plate as vehicle_plate, v.type as vehicle_type, v.owner_name, v.owner_phone
      FROM bookings b
      JOIN slots s ON b.slot_id = s.id
      JOIN vehicles v ON b.vehicle_id = v.id
      WHERE b.id = ?
    `);
    return stmt.get(id);
  },

  create: (slotId, vehicleId, ratePerHour = 40) => {
    const stmt = db.prepare(`
      INSERT INTO bookings (slot_id, vehicle_id, rate_per_hour, status, payment_status)
      VALUES (?, ?, ?, 'active', 'unpaid')
    `);
    const info = stmt.run(slotId, vehicleId, ratePerHour);
    return bookings.findById(Number(info.lastInsertRowid));
  },

  checkout: (id, amountDue, paymentStatus = 'unpaid') => {
    const stmt = db.prepare(`
      UPDATE bookings
      SET exit_time = CURRENT_TIMESTAMP,
          amount_due = ?,
          payment_status = ?,
          status = 'completed'
      WHERE id = ?
    `);
    stmt.run(amountDue, paymentStatus, id);
    return bookings.findById(id);
  }
};

export default db;
