/**
 * Automated ANPR Gate Integration Test Script.
 * Verifies that the camera-based OCR entry/exit gate flow is working.
 * Run this while the server is running on http://localhost:4000.
 */

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BASE_URL = 'http://localhost:4000/api';

async function runANPRTests() {
  console.log('🏁 Starting ANPR Gate verification tests...\n');

  try {
    // -------------------------------------------------------------
    // Test 1: Verify test image file exists
    // -------------------------------------------------------------
    const imagePath = path.resolve(__dirname, '../test_images/test_plate_dl03cc5678.png');
    try {
      await fs.access(imagePath);
      console.log('✅ Found test license plate image.');
    } catch {
      throw new Error(`Test image not found at: ${imagePath}`);
    }

    // -------------------------------------------------------------
    // Test 2: ANPR Entry Gate Image Upload Check-in
    // -------------------------------------------------------------
    console.log('\n🧪 Test 2: Uploading image to Entry Gate (POST /api/gates/entry)...');
    
    // Read the image file buffer and construct a Blob
    const fileBuffer = await fs.readFile(imagePath);
    const blob = new Blob([fileBuffer], { type: 'image/png' });

    // Prepare FormData
    const entryForm = new FormData();
    entryForm.append('image', blob, 'test_plate_dl03cc5678.png');
    entryForm.append('vehicleType', 'car');
    entryForm.append('ownerName', 'ANPR Test Driver');

    console.log('⏳ Uploading image and waiting for local OCR processing (Tesseract)...');
    const entryStart = Date.now();
    const entryRes = await fetch(`${BASE_URL}/gates/entry`, {
      method: 'POST',
      body: entryForm
    });
    const entryData = await entryRes.json();
    const entryDuration = ((Date.now() - entryStart) / 1000).toFixed(2);

    if (entryRes.ok) {
      console.log(`✅ Entry OCR completed in ${entryDuration} seconds!`);
      console.log(`👉 Extracted Plate: "${entryData.plate}" (Expected: DL03CC5678)`);
      console.log(`📡 Assigned Slot: ${entryData.booking.slot_code} (Booking ID: ${entryData.booking.id})`);
      console.log(`💬 Message: "${entryData.message}"`);
    } else {
      throw new Error(`ANPR Entry failed: ${JSON.stringify(entryData)}`);
    }

    // -------------------------------------------------------------
    // Test 3: Duplication Guard Check
    // -------------------------------------------------------------
    console.log('\n🧪 Test 3: Uploading same image again (should fail 409 already check-in)...');
    const doubleEntryRes = await fetch(`${BASE_URL}/gates/entry`, {
      method: 'POST',
      body: entryForm
    });
    const doubleEntryData = await doubleEntryRes.json();
    if (doubleEntryRes.status === 409) {
      console.log('✅ Correctly blocked duplicate check-in (409 Conflict).');
      console.log(`💬 Error response: "${doubleEntryData.error}"`);
    } else {
      throw new Error(`Duplicate entry returned status ${doubleEntryRes.status} instead of 409.`);
    }

    // -------------------------------------------------------------
    // Test 4: Manual Fallback Route Check
    // -------------------------------------------------------------
    console.log('\n🧪 Test 4: Testing manual fallback checking (no image, direct plate text)...');
    const fallbackRes = await fetch(`${BASE_URL}/gates/entry`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        plate: 'MH 12 EV 9999', // should clean to MH12EV9999
        vehicleType: 'ev',
        ownerName: 'Manual Fallback EV'
      })
    });
    const fallbackData = await fallbackRes.json();
    if (fallbackRes.ok) {
      console.log('✅ Fallback check-in succeeded.');
      console.log(`👉 Cleaned Plate: "${fallbackData.plate}"`);
      console.log(`📡 Assigned Slot: ${fallbackData.booking.slot_code} (Booking ID: ${fallbackData.booking.id})`);
    } else {
      throw new Error(`Manual fallback check-in failed: ${JSON.stringify(fallbackData)}`);
    }

    // -------------------------------------------------------------
    // Test 5: ANPR Exit Gate Image Upload Checkout
    // -------------------------------------------------------------
    console.log('\n🧪 Test 5: Uploading image to Exit Gate (POST /api/gates/exit)...');
    const exitForm = new FormData();
    exitForm.append('image', blob, 'test_plate_dl03cc5678.png');

    console.log('⏳ Uploading image and waiting for local OCR exit processing...');
    const exitStart = Date.now();
    const exitRes = await fetch(`${BASE_URL}/gates/exit`, {
      method: 'POST',
      body: exitForm
    });
    const exitData = await exitRes.json();
    const exitDuration = ((Date.now() - exitStart) / 1000).toFixed(2);

    if (exitRes.ok) {
      console.log(`✅ Exit OCR completed in ${exitDuration} seconds!`);
      console.log(`👉 Extracted Plate: "${exitData.plate}"`);
      console.log(`💸 Amount Billed: $${exitData.amountCharged}`);
      console.log(`💳 Payment Status: ${exitData.paymentStatus} (RFID auto-billing complete)`);
      console.log(`💬 Message: "${exitData.message}"`);
    } else {
      throw new Error(`ANPR Exit failed: ${JSON.stringify(exitData)}`);
    }

    // -------------------------------------------------------------
    // Test 6: Exit Gate Manual Fallback Clean Up (for EV)
    // -------------------------------------------------------------
    console.log('\n🧪 Test 6: Cleaning up fallback EV vehicle through manual plate exit...');
    const fallbackExitRes = await fetch(`${BASE_URL}/gates/exit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plate: 'MH12EV9999' })
    });
    const fallbackExitData = await fallbackExitRes.json();
    if (fallbackExitRes.ok) {
      console.log('✅ Manual fallback checkout succeeded.');
      console.log(`👉 Plate: "${fallbackExitData.plate}"`);
      console.log(`💸 Charged: $${fallbackExitData.amountCharged}`);
    } else {
      throw new Error(`Manual fallback checkout failed: ${JSON.stringify(fallbackExitData)}`);
    }

    console.log('\n🎉 ALL ANPR GATE TESTS PASSED SUCCESSFULLY!');
  } catch (error) {
    console.error('\n❌ ANPR integration tests failed:', error.message);
    process.exit(1);
  }
}

runANPRTests();
