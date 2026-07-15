import { slots } from './db.js';

/**
 * Finds the best available free slot for a given vehicle type.
 * 
 * Auto-assignment rules:
 * 1. Look for a free slot whose zone's vehicle_type matches exactly (e.g., ev vehicle -> ev zone).
 *    Return the match with the lowest slot ID.
 * 2. If no exact match and the vehicle type is 'car', fall back to any free slot in a car-type zone
 *    (e.g., 'car' or 'compact' zones). Return the one with the lowest slot ID.
 * 3. If the vehicle type is 'ev' or 'handicap' and no exact-zone slot is free, return null.
 * 
 * @param {string} vehicleType - The type of vehicle ('car', 'ev', 'handicap', etc.)
 * @returns {object|null} The assigned slot object, or null if no slot is available.
 */
export function findAvailableSlot(vehicleType) {
  const freeSlots = slots.getAll({ status: 'free' });

  if (freeSlots.length === 0) {
    return null;
  }

  // 1. Try to find exact match of zone's vehicle_type to vehicle's type
  const exactMatches = freeSlots.filter(
    slot => slot.zone_vehicle_type.toLowerCase() === vehicleType.toLowerCase()
  );

  if (exactMatches.length > 0) {
    // Return the match with the lowest ID
    return exactMatches.reduce((lowest, current) => 
      current.id < lowest.id ? current : lowest, exactMatches[0]
    );
  }

  // 2. If no exact match and the vehicle is a car, fall back to any free slot in a car-type zone
  // (which could be 'car' or 'compact')
  if (vehicleType.toLowerCase() === 'car') {
    const carTypeMatches = freeSlots.filter(
      slot => slot.zone_vehicle_type.toLowerCase() === 'car' || 
              slot.zone_vehicle_type.toLowerCase() === 'compact'
    );

    if (carTypeMatches.length > 0) {
      return carTypeMatches.reduce((lowest, current) => 
        current.id < lowest.id ? current : lowest, carTypeMatches[0]
      );
    }
  }

  // 3. For other types or if no fallback matches, return null
  return null;
}
