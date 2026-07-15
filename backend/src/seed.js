import bcrypt from 'bcryptjs';
import db, { levels, zones, slots, users, vehicles, bookings } from './db.js';

async function seed() {
  console.log('Starting database seeding...');

  // Check if levels table already has rows to keep the script idempotent
  const levelCount = levels.count();
  if (levelCount > 0) {
    console.log('Database already seeded. Skipping.');
    return;
  }

  // Create Users
  console.log('Seeding users...');
  const adminPasswordHash = await bcrypt.hash('admin123', 10);
  const staffPasswordHash = await bcrypt.hash('staff123', 10);
  const driverPasswordHash = await bcrypt.hash('driver123', 10);

  const seededAdmin = users.create('Admin User', 'admin@parking.com', adminPasswordHash, 'admin');
  const seededStaff = users.create('Staff User', 'staff@parking.com', staffPasswordHash, 'staff');
  const seededDriver = users.create('Driver User', 'driver@parking.com', driverPasswordHash, 'driver');

  console.log(`Seeded users: admin (admin@parking.com), staff (staff@parking.com), driver (driver@parking.com)`);

  // Create Levels
  console.log('Seeding levels...');
  const levelData = [
    { name: 'Ground Floor', floor: 0 },
    { name: 'Level 1', floor: 1 },
    { name: 'Level 2', floor: 2 }
  ];

  const dbLevels = [];
  for (const l of levelData) {
    const lvl = levels.create(l.name, l.floor);
    dbLevels.push(lvl);
  }

  // Define Zones
  const zoneConfig = [
    { letter: 'A', name: 'Zone A - Standard', type: 'car', count: 10 },
    { letter: 'B', name: 'Zone B - Compact', type: 'car', count: 10 },
    { letter: 'C', name: 'Zone C - EV Charging', type: 'ev', count: 10 },
    { letter: 'D', name: 'Zone D - Handicap', type: 'handicap', count: 4 }
  ];

  // Seed demo vehicles for initial occupied slots
  const demoVehicles = [
    { plate: 'KA-01-ME-1234', type: 'car', ownerName: 'Alice Smith', ownerPhone: '9876543210' },
    { plate: 'DL-03-CC-5678', type: 'car', ownerName: 'Bob Jones', ownerPhone: '9876543211' },
    { plate: 'MH-12-EV-9999', type: 'ev', ownerName: 'Charlie Green', ownerPhone: '9876543212' },
    { plate: 'HR-26-AB-0001', type: 'car', ownerName: 'Diana Prince', ownerPhone: '9876543213' }
  ];

  const createdVehicles = [];
  for (const v of demoVehicles) {
    createdVehicles.push(vehicles.create(v.plate, v.type, v.ownerName, v.ownerPhone));
  }

  let vehicleIndex = 0;

  console.log('Seeding zones and slots...');
  for (const lvl of dbLevels) {
    for (const zConf of zoneConfig) {
      const z = zones.create(lvl.id, zConf.name, zConf.type);

      for (let i = 1; i <= zConf.count; i++) {
        // Code format: L<floor>-<letter>-<padded-number>
        const slotCode = `L${lvl.floor_number}-${zConf.letter}-${String(i).padStart(2, '0')}`;

        // Determine a realistic initial status:
        // Mostly free (80%), some occupied (15%), some reserved/maintenance (5%)
        let status = 'free';
        const rand = Math.random();
        
        if (rand < 0.15 && vehicleIndex < createdVehicles.length && zConf.type === createdVehicles[vehicleIndex].type) {
          status = 'occupied';
        } else if (rand >= 0.15 && rand < 0.20) {
          status = 'reserved';
        } else if (rand >= 0.95) {
          status = 'out_of_service';
        }

        const slot = slots.create(z.id, slotCode, status);

        // If status is occupied, create an active booking
        if (status === 'occupied') {
          const veh = createdVehicles[vehicleIndex];
          bookings.create(slot.id, veh.id, 40); // Standard rate of 40/hr
          vehicleIndex++;
        }
      }
    }
  }

  console.log('Database seeding completed successfully!');
}

seed().catch(err => {
  console.error('Seeding failed:', err);
  process.exit(1);
});
