# Parking Allotment System Backend

This is the backend API and real-time WebSocket server for the Parking Allotment System. It is built using Node.js, Express, SQLite (via `better-sqlite3`), and Socket.io.

## Features

- **Multi-Level Support**: Manage parking floors (levels) and zone configurations (Standard, Compact, EV, Handicap).
- **Auto-Assignment (Allocator)**: Automatically assign vehicles to the best available slot based on their type, prioritizing matching zone types (e.g. EV cars go to EV slots) and falling back to car zones for standard cars.
- **Real-Time Synchronisation**: Whenever a slot's status changes (occupied, free, reserved, or out of service), the update is broadcast instantly to all connected WebSocket clients.
- **Role-Based Auth (RBAC)**: Secure write operations (bookings, checkouts, maintenance updates) with JWT authentication and role checking (admin, staff, driver).
- **Billing Engine**: Automatically calculates parking costs upon checkout based on elapsed duration (rounded up to the nearest 30 minutes).

---

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) (v16+ recommended)

### Installation

1. Install dependencies:
   ```bash
   npm install
   ```

2. Configure environment variables (a default `.env` is provided):
   ```bash
   cp .env.example .env
   ```

### Running the App

1. **Seed the database** (idempotent - seeds levels, zones, slots, users, and some active bookings):
   ```bash
   npm run seed
   ```

2. **Run in development mode** (starts server on port 4000 with nodemon):
   ```bash
   npm run dev
   ```

3. **Run in production mode**:
   ```bash
   npm start
   ```

---

## API Endpoints

### 🔐 Authentication (`/api/auth`)

- `POST /api/auth/register`: Create a new user account.
  - Body: `{ name, email, password, role }` (role is optional, default: `'staff'`)
- `POST /api/auth/login`: Authenticate and receive a JWT.
  - Body: `{ email, password }`
  - Response: `{ token, user: { id, name, email, role } }`

### 🏢 Levels & Zones (`/api/levels`, `/api/zones`)

- `GET /api/levels`: List all parking levels.
- `GET /api/zones`: List all zones.
  - Query parameter: `?level_id=1` (filter zones by level ID).

### 🅿️ Slots (`/api/slots`)

- `GET /api/slots`: List all slots.
  - Query parameters: `?level_id=1&zone_id=2&status=free` (all filters are optional)
  - Returns slots joined with zone details (vehicle_type) and level details.
- `GET /api/slots/:id`: Retrieve single slot detail.
- `PATCH /api/slots/:id/status`: Manually set status of a slot.
  - Required Header: `Authorization: Bearer <JWT>`
  - Restricted to role: `admin`
  - Body: `{ status }` (one of: `'free'`, `'occupied'`, `'reserved'`, `'out_of_service'`)
  - Broadcasts `slot:update` websocket event.

### 📅 Bookings (`/api/bookings`)

- `GET /api/bookings`: Retrieve list of bookings.
  - Query parameters: `?status=active&vehicle_id=1` (optional)
- `GET /api/bookings/:id`: Retrieve booking details by ID.
- `POST /api/bookings`: Check-in / Book a spot.
  - Required Header: `Authorization: Bearer <JWT>`
  - Body: `{ plate, vehicleType, ownerName?, ownerPhone?, slotId? }`
  - Note:
    - If `slotId` is provided, it attempts to reserve that specific slot (requires `admin` or `staff` role).
    - If `slotId` is not provided, the auto-assignment allocator finds the best free slot.
    - If the vehicle plate does not exist, a new vehicle is registered automatically.
  - Response: Created booking object (201 status). Broadcasts `slot:update`.
  - Returns `409` conflict if no slot is available.
- `POST /api/bookings/:id/checkout`: End booking and compute payment.
  - Required Header: `Authorization: Bearer <JWT>`
  - Restricted to role: `admin`, `staff`
  - Body: `{ markPaid?: boolean }` (set `payment_status` to `'paid'`)
  - Computes amount due using rate per hour, rounding up the duration to the nearest 30 mins (minimum billing of 30 mins).
  - Frees the associated slot. Broadcasts `slot:update`.

### 🚗 Vehicles (`/api/vehicles`)

- `GET /api/vehicles`: Get all registered vehicles.
- `POST /api/vehicles`: Register a vehicle manually.
  - Required Header: `Authorization: Bearer <JWT>`
  - Body: `{ plate, type, ownerName?, ownerPhone? }`

### 🚧 ANPR Gates (`/api/gates`)

- `POST /api/gates/entry`: Simulates checking in a vehicle via camera capture OCR.
  - Body (Multipart Form-Data): `{ image: <file>, vehicleType: 'car'|'ev'|'handicap' }`
  - Body (JSON fallback): `{ plate: 'DL03CC5678', vehicleType: 'car' }`
  - Performs local license plate extraction via `tesseract.js`.
  - Auto-allocates a matching slot, creates booking, registers vehicle, and broadcasts slot update.
- `POST /api/gates/exit`: Simulates checkout via exit camera.
  - Body (Multipart Form-Data): `{ image: <file> }`
  - Body (JSON fallback): `{ plate: 'DL03CC5678' }`
  - Performs license plate OCR, fetches active booking, calculates billing, updates status to completed/paid, frees slot, and broadcasts update.

### 🏥 System Health

- `GET /api/health`: Check if the server is alive.
  - Response: `{ status: 'ok', timestamp: "..." }`

---

## WebSockets Integration

Clients can connect to the Socket.io server at the same port as the REST API (`http://localhost:4000`).

### Events Emitted by Server

- **`slot:update`**: Emitted whenever a slot's status changes (e.g. checked-in, checked-out, or manual maintenance update).
  - Event Payload: Full slot object.
  - Example payload:
    ```json
    {
      "id": 12,
      "zone_id": 2,
      "code": "L0-B-02",
      "status": "occupied",
      "updated_at": "2026-07-15 13:21:45",
      "zone_name": "Zone B - Compact",
      "zone_vehicle_type": "car",
      "level_name": "Ground Floor",
      "level_floor_number": 0
    }
    ```
