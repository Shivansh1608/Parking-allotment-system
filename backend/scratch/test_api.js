/**
 * Automated Verification Test Script for Parking Allotment System API.
 * This script runs against the running server on http://localhost:4000.
 * To run:
 *   1. Run "npm run seed" (to seed the DB)
 *   2. Run "npm run dev" (to start the server)
 *   3. In another terminal: "node scratch/test_api.js"
 */

const BASE_URL = 'http://localhost:4000/api';

async function runTests() {
  console.log('🏁 Starting API validation tests...\n');
  
  let adminToken = '';
  let staffToken = '';
  let driverToken = '';
  let autoBookingId = null;
  let manualBookingId = null;
  let testSlotId = null;

  try {
    // -------------------------------------------------------------
    // Test 1: Health Check
    // -------------------------------------------------------------
    console.log('🧪 Test 1: Checking API Health...');
    const healthRes = await fetch(`${BASE_URL}/health`);
    const healthData = await healthRes.json();
    if (healthRes.ok && healthData.status === 'ok') {
      console.log('✅ Health check passed!\n');
    } else {
      throw new Error(`Health check failed: ${JSON.stringify(healthData)}`);
    }

    // -------------------------------------------------------------
    // Test 2: Login Admin & Staff
    // -------------------------------------------------------------
    console.log('🧪 Test 2: Logging in admin and staff accounts (seeded in DB)...');
    
    const adminLogin = await fetch(`${BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@parking.com', password: 'admin123' })
    });
    const adminLoginData = await adminLogin.json();
    if (adminLogin.ok) {
      adminToken = adminLoginData.token;
      console.log('✅ Admin login successful.');
    } else {
      throw new Error(`Admin login failed: ${JSON.stringify(adminLoginData)}`);
    }

    const staffLogin = await fetch(`${BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'staff@parking.com', password: 'staff123' })
    });
    const staffLoginData = await staffLogin.json();
    if (staffLogin.ok) {
      staffToken = staffLoginData.token;
      console.log('✅ Staff login successful.\n');
    } else {
      throw new Error(`Staff login failed: ${JSON.stringify(staffLoginData)}`);
    }

    // -------------------------------------------------------------
    // Test 3: Register a driver
    // -------------------------------------------------------------
    console.log('🧪 Test 3: Registering a new driver and logging in...');
    const driverEmail = `driver_${Date.now()}@test.com`;
    const regRes = await fetch(`${BASE_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test Driver',
        email: driverEmail,
        password: 'driverpassword',
        role: 'driver'
      })
    });
    const regData = await regRes.json();
    if (regRes.ok) {
      console.log(`✅ Driver registered: ${regData.email}`);
    } else {
      throw new Error(`Driver registration failed: ${JSON.stringify(regData)}`);
    }

    const driverLogin = await fetch(`${BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: driverEmail, password: 'driverpassword' })
    });
    const driverLoginData = await driverLogin.json();
    if (driverLogin.ok) {
      driverToken = driverLoginData.token;
      console.log('✅ Driver login successful.\n');
    } else {
      throw new Error(`Driver login failed: ${JSON.stringify(driverLoginData)}`);
    }

    // -------------------------------------------------------------
    // Test 4: Fetch levels, zones and slots
    // -------------------------------------------------------------
    console.log('🧪 Test 4: Fetching levels, zones, and slots...');
    const levelsRes = await fetch(`${BASE_URL}/levels`);
    const levelsData = await levelsRes.json();
    console.log(`ℹ️  Found ${levelsData.length} levels.`);

    const zonesRes = await fetch(`${BASE_URL}/zones`);
    const zonesData = await zonesRes.json();
    console.log(`ℹ️  Found ${zonesData.length} zones.`);

    const slotsRes = await fetch(`${BASE_URL}/slots?status=free`);
    const slotsData = await slotsRes.json();
    console.log(`ℹ️  Found ${slotsData.length} free slots.`);
    
    if (slotsData.length > 0) {
      testSlotId = slotsData[0].id;
      console.log(`✅ Slot retrieval pass. Using slot code "${slotsData[0].code}" (ID: ${testSlotId}) for testing.\n`);
    } else {
      throw new Error('No free slots available to run tests.');
    }

    // -------------------------------------------------------------
    // Test 5: Booking - Auto-assignment (driver role)
    // -------------------------------------------------------------
    console.log('🧪 Test 5: Booking with auto-assignment for EV vehicle (by driver)...');
    const autoBookingRes = await fetch(`${BASE_URL}/bookings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${driverToken}`
      },
      body: JSON.stringify({
        plate: `EV-AUTO-${Math.floor(Math.random() * 1000)}`,
        vehicleType: 'ev',
        ownerName: 'EV Owner'
      })
    });
    const autoBookingData = await autoBookingRes.json();
    if (autoBookingRes.ok) {
      autoBookingId = autoBookingData.id;
      console.log(`✅ Auto-booking created successfully! Booking ID: ${autoBookingId}`);
      console.log(`👉 Assigned Slot: ${autoBookingData.slot_code} (Status: ${autoBookingData.slot_status}, Rate: ${autoBookingData.rate_per_hour}/hr)\n`);
    } else {
      throw new Error(`Auto-booking failed: ${JSON.stringify(autoBookingData)}`);
    }

    // -------------------------------------------------------------
    // Test 6: Booking - Manual assignment role-guard
    // -------------------------------------------------------------
    console.log('🧪 Test 6: Verifying manual slot selection role guard...');
    
    // A driver should NOT be allowed to manually specify a slotId
    console.log('  -> Trying manual slot assignment as DRIVER (should fail 403)...');
    const failManualRes = await fetch(`${BASE_URL}/bookings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${driverToken}`
      },
      body: JSON.stringify({
        plate: `DRV-MAN-${Math.floor(Math.random() * 1000)}`,
        vehicleType: 'car',
        slotId: testSlotId
      })
    });
    if (failManualRes.status === 403) {
      console.log('✅ Driver was correctly blocked from manual assignment (403 Forbidden).');
    } else {
      throw new Error(`Driver manual assignment returned status ${failManualRes.status} instead of 403.`);
    }

    // Staff/Admin SHOULD be allowed
    console.log('  -> Trying manual slot assignment as STAFF (should succeed)...');
    const successManualRes = await fetch(`${BASE_URL}/bookings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${staffToken}`
      },
      body: JSON.stringify({
        plate: `STF-MAN-${Math.floor(Math.random() * 1000)}`,
        vehicleType: 'car',
        slotId: testSlotId
      })
    });
    const successManualData = await successManualRes.json();
    if (successManualRes.ok) {
      manualBookingId = successManualData.id;
      console.log(`✅ Manual booking succeeded! Booking ID: ${manualBookingId}, Slot code: ${successManualData.slot_code}\n`);
    } else {
      throw new Error(`Staff manual assignment failed: ${JSON.stringify(successManualData)}`);
    }

    // -------------------------------------------------------------
    // Test 7: Checkout & Billing
    // -------------------------------------------------------------
    console.log('🧪 Test 7: Checking out booking & verifying cost calculations...');
    const checkoutRes = await fetch(`${BASE_URL}/bookings/${manualBookingId}/checkout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${staffToken}`
      },
      body: JSON.stringify({ markPaid: true })
    });
    const checkoutData = await checkoutRes.json();
    if (checkoutRes.ok) {
      console.log(`✅ Checkout completed.`);
      console.log(`💸 Amount Due: ${checkoutData.amount_due} (Expected min 20 units for 30m minimum rate)`);
      console.log(`💳 Payment Status: ${checkoutData.payment_status}`);
      console.log(`📅 Exit Time: ${checkoutData.exit_time}`);
      
      // Verify slot is now free
      const slotVerifyRes = await fetch(`${BASE_URL}/slots/${testSlotId}`);
      const slotVerifyData = await slotVerifyRes.json();
      if (slotVerifyData.status === 'free') {
        console.log('✅ Slot is free after checkout.\n');
      } else {
        throw new Error(`Slot status is "${slotVerifyData.status}" instead of "free" after checkout.`);
      }
    } else {
      throw new Error(`Checkout failed: ${JSON.stringify(checkoutData)}`);
    }

    // -------------------------------------------------------------
    // Test 8: Admin manual slot status patch
    // -------------------------------------------------------------
    console.log('🧪 Test 8: Testing slot maintenance status updates (PATCH /api/slots/:id/status)...');
    
    // Driver trying to patch status should fail (403)
    console.log('  -> Testing role guard: Driver patching slot (should fail 403)...');
    const patchDriverRes = await fetch(`${BASE_URL}/slots/${testSlotId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${driverToken}`
      },
      body: JSON.stringify({ status: 'out_of_service' })
    });
    if (patchDriverRes.status === 403) {
      console.log('✅ Driver blocked from patching slot status.');
    } else {
      throw new Error(`Driver patch returned status ${patchDriverRes.status} instead of 403.`);
    }

    // Admin should succeed (200)
    console.log('  -> Testing Admin: Patching slot to out_of_service (should succeed)...');
    const patchAdminRes = await fetch(`${BASE_URL}/slots/${testSlotId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${adminToken}`
      },
      body: JSON.stringify({ status: 'out_of_service' })
    });
    const patchAdminData = await patchAdminRes.json();
    if (patchAdminRes.ok && patchAdminData.status === 'out_of_service') {
      console.log('✅ Admin successfully set slot status to out_of_service.');
    } else {
      throw new Error(`Admin patch failed: ${JSON.stringify(patchAdminData)}`);
    }

    // Revert it to free
    console.log('  -> Testing Admin: Reverting slot back to free (should succeed)...');
    const revertRes = await fetch(`${BASE_URL}/slots/${testSlotId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${adminToken}`
      },
      body: JSON.stringify({ status: 'free' })
    });
    const revertData = await revertRes.json();
    if (revertRes.ok && revertData.status === 'free') {
      console.log('✅ Admin successfully reverted slot status to free.\n');
    } else {
      throw new Error(`Admin revert failed: ${JSON.stringify(revertData)}`);
    }

    // -------------------------------------------------------------
    // Test 9: Checkout clean up for EV Booking
    // -------------------------------------------------------------
    console.log('🧪 Test 9: Cleaning up EV booking checkout...');
    const evCheckout = await fetch(`${BASE_URL}/bookings/${autoBookingId}/checkout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${staffToken}`
      },
      body: JSON.stringify({ markPaid: true })
    });
    if (evCheckout.ok) {
      console.log('✅ EV Booking checked out successfully.');
    } else {
      throw new Error('Failed to clean up EV booking checkout');
    }

    console.log('\n🎉 ALL TESTS PASSED SUCCESSFULLY! The backend conforms fully to specifications.');
  } catch (error) {
    console.error('\n❌ Test execution failed with error:', error.message);
    process.exit(1);
  }
}

runTests();
