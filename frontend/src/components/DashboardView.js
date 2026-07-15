'use client';

import React, { useState, useEffect } from 'react';
import { io } from 'socket.io-client';
import { 
  Search, LogOut, CheckCircle, AlertTriangle, Play, Pause,
  DollarSign, Activity, Compass, Info, RefreshCw, PlusCircle
} from 'lucide-react';
import styles from './DashboardView.module.css';
import ThreeParkingMap from './ThreeParkingMap';
import BookingModal from './BookingModal';

export default function DashboardView({ token, user, onSignOut }) {
  // Lists State
  const [slotsList, setSlotsList] = useState([]);
  const [levelsList, setLevelsList] = useState([]);
  const [zonesList, setZonesList] = useState([]);
  const [bookingsList, setBookingsList] = useState([]);
  
  // Selection and Filter States
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeLevelId, setActiveLevelId] = useState('');
  const [activeZoneName, setActiveZoneName] = useState('');
  const [activeStatusFilter, setActiveStatusFilter] = useState('');
  
  // Status States
  const [socketConnected, setSocketConnected] = useState(false);
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [maintLoading, setMaintLoading] = useState(false);
  const [claimedPlate, setClaimedPlate] = useState('');
  
  useEffect(() => {
    if (typeof window !== 'undefined') {
      setClaimedPlate(localStorage.getItem('parkallot_plate') || '');
    }
  }, [showBookingModal]);

  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';
  const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:4000';

  // Fetch all initial data
  const fetchData = async () => {
    try {
      const [slotsRes, levelsRes, zonesRes, bookingsRes] = await Promise.all([
        fetch(`${API_URL}/slots`),
        fetch(`${API_URL}/levels`),
        fetch(`${API_URL}/zones`),
        fetch(`${API_URL}/bookings`)
      ]);

      if (slotsRes.ok) setSlotsList(await slotsRes.json());
      if (levelsRes.ok) setLevelsList(await levelsRes.json());
      if (zonesRes.ok) setZonesList(await zonesRes.json());
      if (bookingsRes.ok) setBookingsList(await bookingsRes.json());
    } catch (error) {
      console.error('Failed to load initial data:', error);
    }
  };

  useEffect(() => {
    fetchData();

    // Set up WebSockets connection
    console.log(`🔌 Connecting to Socket.io server at: ${SOCKET_URL}`);
    const socket = io(SOCKET_URL);

    socket.on('connect', () => {
      console.log('✅ Connected to WebSocket Server!');
      setSocketConnected(true);
    });

    socket.on('disconnect', () => {
      console.log('❌ Disconnected from WebSocket Server!');
      setSocketConnected(false);
    });

    // Real-Time live slot updates
    socket.on('slot:update', (updatedSlot) => {
      console.log(`📡 WebSocket: Received slot:update for ${updatedSlot.code}`);
      
      // Update slots list in state
      setSlotsList((prevSlots) => 
        prevSlots.map((s) => s.id === updatedSlot.id ? { ...s, ...updatedSlot } : s)
      );

      // If this slot was currently selected, refresh its details
      setSelectedSlot((prevSelected) => {
        if (prevSelected && prevSelected.id === updatedSlot.id) {
          return { ...prevSelected, ...updatedSlot };
        }
        return prevSelected;
      });

      // Refresh bookings list to show any check-in or checkout updates
      fetch(`${API_URL}/bookings`)
        .then(res => res.ok ? res.json() : [])
        .then(data => setBookingsList(data))
        .catch(err => console.error(err));
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  // Stats calculation
  const totalSlotsCount = slotsList.length;
  const freeSlotsCount = slotsList.filter(s => s.status === 'free').length;
  const occupiedSlotsCount = slotsList.filter(s => s.status === 'occupied').length;
  const reservedSlotsCount = slotsList.filter(s => s.status === 'reserved').length;
  const occupancyRate = totalSlotsCount > 0 ? Math.round((occupiedSlotsCount / totalSlotsCount) * 100) : 0;
  const activeBookingsCount = bookingsList.filter(b => b.status === 'active').length;

  // Calculate revenue from completed today's bookings
  const todayRevenue = bookingsList
    .filter(b => b.status === 'completed' && b.payment_status === 'paid')
    .reduce((sum, b) => sum + (b.amount_due || 0), 0);

  // Driver spot tracking logic
  const myActiveBooking = bookingsList.find(b => 
    b.status === 'active' && 
    (b.owner_name === user.name || b.vehicle_plate === claimedPlate)
  );

  const focusMySpot = () => {
    if (myActiveBooking) {
      const targetSlot = slotsList.find(s => s.id === myActiveBooking.slot_id);
      if (targetSlot) {
        setSelectedSlot(targetSlot);
        setActiveLevelId(String(targetSlot.level_floor_number));
      }
    }
  };

  // Filter slots for table list view & search
  const filteredSlots = slotsList.filter((slot) => {
    const isFloorMatch = activeLevelId === '' || slot.level_floor_number === parseInt(activeLevelId, 10);
    const isZoneMatch = activeZoneName === '' || slot.zone_name.includes(activeZoneName);
    const isStatusMatch = activeStatusFilter === '' || slot.status === activeStatusFilter;

    // Search bar matching plate/slot code/booking ID
    let matchesSearch = true;
    if (searchQuery.trim() !== '') {
      const q = searchQuery.toLowerCase();
      
      // Check if slot code matches
      const codeMatch = slot.code.toLowerCase().includes(q);
      
      // Check if active vehicle plate matches
      let plateMatch = false;
      if (slot.status === 'occupied') {
        const activeBooking = bookingsList.find(b => b.slot_id === slot.id && b.status === 'active');
        if (activeBooking && activeBooking.vehicle_plate) {
          plateMatch = activeBooking.vehicle_plate.toLowerCase().includes(q);
        }
      }
      matchesSearch = codeMatch || plateMatch;
    }

    return isFloorMatch && isZoneMatch && isStatusMatch && matchesSearch;
  });

  // Filter bookings for drivers (privacy and relevance)
  const displayedBookings = user && (user.role === 'admin' || user.role === 'staff')
    ? bookingsList
    : bookingsList.filter(b => b.owner_name === user.name || b.vehicle_plate === claimedPlate);

  // Handle Checkout Action
  const handleCheckout = async (bookingId) => {
    if (!confirm('Are you sure you want to check-out this vehicle?')) return;
    
    setCheckoutLoading(true);
    try {
      const res = await fetch(`${API_URL}/bookings/${bookingId}/checkout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ markPaid: true }) // Automatically marks as paid
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to checkout.');
      }

      alert(`Checkout complete. Amount Charged: $${data.amount_due}`);
      setSelectedSlot(null);
    } catch (error) {
      alert(`Error during checkout: ${error.message}`);
    } finally {
      setCheckoutLoading(false);
    }
  };

  // Handle Slot Maintenance (toggle out_of_service)
  const handleSlotMaintenance = async (slotId, currentStatus) => {
    const targetStatus = currentStatus === 'out_of_service' ? 'free' : 'out_of_service';
    
    setMaintLoading(true);
    try {
      const res = await fetch(`${API_URL}/slots/${slotId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ status: targetStatus })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update slot status.');
      }

      setSelectedSlot(null);
    } catch (error) {
      alert(`Error: ${error.message}`);
    } finally {
      setMaintLoading(false);
    }
  };

  // Find active booking details for currently selected slot
  const activeBooking = selectedSlot && selectedSlot.status === 'occupied'
    ? bookingsList.find(b => b.slot_id === selectedSlot.id && b.status === 'active')
    : null;

  return (
    <div className={styles.dashboardLayout}>
      {/* Header bar */}
      <header className={styles.headerWrapper}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '2rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontFamily: 'var(--font-display)', fontSize: '1.25rem', fontWeight: 800 }}>
            <div style={{ backgroundColor: 'var(--color-primary)', color: 'white', width: '28px', height: '28px', borderRadius: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900 }}>P</div>
            <span>ParkAllot</span>
          </div>

          <div className={styles.searchBarWrapper}>
            <Search size={18} className={styles.searchIcon} />
            <input
              type="text"
              className={`inputField ${styles.searchInput}`}
              placeholder="Search plate or slot (e.g. L0-A-01)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        <div className={styles.headerActions}>
          {/* Sockets state indicator */}
          <div className={`${styles.statusIndicator} ${socketConnected ? styles.statusOnline : styles.statusOffline}`}>
            <span style={{ display: 'inline-block', width: '6px', height: '6px', borderRadius: '50%', backgroundColor: 'currentColor', marginRight: '4px' }}></span>
            {socketConnected ? 'Live Sockets' : 'Offline'}
          </div>

          {/* User role indicators */}
          <div className={styles.roleIndicator}>
            👤 {user ? user.role : 'Guest'}
          </div>

          <button className="btn btnSecondary" onClick={onSignOut} style={{ padding: '0.5rem 1rem' }}>
            <LogOut size={16} /> Sign Out
          </button>
        </div>
      </header>

      {/* Main dashboard content */}
      <main className="dashboardContent">
        <div className="flexBetween">
          <div>
            <h1 style={{ fontSize: '2.25rem', fontWeight: 800 }}>Live Parking Map</h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem' }}>Real-time slot status across all levels and zones</p>
          </div>

          <button 
            type="button" 
            className="btn btnPrimary"
            onClick={() => setShowBookingModal(true)}
          >
            <PlusCircle size={18} /> New Check-In
          </button>
        </div>

        {/* Stats Grid */}
        <section className={styles.metricsGrid}>
          {/* Card 1: Free slots */}
          <div className={`${styles.metricCard} ${styles.metricCardFree}`}>
            <div className={styles.metricInfo}>
              <span className={styles.metricTitle}>Free Slots</span>
              <span className={styles.metricVal}>{freeSlotsCount}</span>
              <span className={styles.metricSubtitle}>{totalSlotsCount - occupiedSlotsCount - reservedSlotsCount} available / {totalSlotsCount} total</span>
            </div>
            <div className={styles.metricIconWrapper}><CheckCircle size={32} /></div>
          </div>

          {/* Card 2: Occupancy Rate */}
          <div className={`${styles.metricCard} ${styles.metricCardOccupied}`}>
            <div className={styles.metricInfo}>
              <span className={styles.metricTitle}>Occupancy Rate</span>
              <span className={styles.metricVal}>{occupancyRate}%</span>
              <span className={styles.metricSubtitle}>{occupiedSlotsCount} slots filled</span>
            </div>
            <div className={styles.metricIconWrapper}><Activity size={32} /></div>
          </div>

          {/* Card 3: Active bookings */}
          <div className={`${styles.metricCard} ${styles.metricCardBookings}`}>
            <div className={styles.metricInfo}>
              <span className={styles.metricTitle}>Active Bookings</span>
              <span className={styles.metricVal}>{activeBookingsCount}</span>
              <span className={styles.metricSubtitle}>{bookingsList.filter(b => b.status === 'completed').length} checkouts completed</span>
            </div>
            <div className={styles.metricIconWrapper}><Compass size={32} /></div>
          </div>

          {/* Card 4: Revenue for Admin/Staff, or My Parking Spot for Driver */}
          {user && (user.role === 'admin' || user.role === 'staff') ? (
            <div className={`${styles.metricCard} ${styles.metricCardRevenue}`}>
              <div className={styles.metricInfo}>
                <span className={styles.metricTitle}>Today's Revenue</span>
                <span className={styles.metricVal}>${todayRevenue.toFixed(2)}</span>
                <span className={styles.metricSubtitle}>Paid invoices</span>
              </div>
              <div className={styles.metricIconWrapper}><DollarSign size={32} /></div>
            </div>
          ) : (
            <div 
              className={`${styles.metricCard} ${styles.metricCardRevenue}`}
              style={{ cursor: myActiveBooking ? 'pointer' : 'default' }}
              onClick={focusMySpot}
            >
              <div className={styles.metricInfo}>
                <span className={styles.metricTitle}>My Parking Spot</span>
                <span className={styles.metricVal}>{myActiveBooking ? myActiveBooking.slot_code : 'None'}</span>
                <span className={styles.metricSubtitle}>
                  {myActiveBooking ? 'Click to highlight on 3D map' : 'No active booking'}
                </span>
              </div>
              <div className={styles.metricIconWrapper}><PlusCircle size={32} /></div>
            </div>
          )}
        </section>

        {/* Filters and legend */}
        <section className={styles.filterBar}>
          <div className={styles.filterControls}>
            <select 
              className={styles.filterSelect}
              value={activeLevelId}
              onChange={(e) => setActiveLevelId(e.target.value)}
            >
              <option value="">All Levels</option>
              {levelsList.map(lvl => (
                <option key={lvl.id} value={lvl.floor_number}>{lvl.name} ({lvl.floor_number})</option>
              ))}
            </select>

            <select 
              className={styles.filterSelect}
              value={activeZoneName}
              onChange={(e) => setActiveZoneName(e.target.value)}
            >
              <option value="">All Zones</option>
              <option value="Zone A">Zone A - Standard</option>
              <option value="Zone B">Zone B - Compact</option>
              <option value="Zone C">Zone C - EV Charging</option>
              <option value="Zone D">Zone D - Handicap</option>
            </select>

            <select 
              className={styles.filterSelect}
              value={activeStatusFilter}
              onChange={(e) => setActiveStatusFilter(e.target.value)}
            >
              <option value="">All Statuses</option>
              <option value="free">Free</option>
              <option value="occupied">Occupied</option>
              <option value="reserved">Reserved</option>
              <option value="out_of_service">Out Of Service</option>
            </select>
          </div>

          <div className={styles.legendList}>
            <div className={styles.legendItem}>
              <span className={`${styles.dot} ${styles.dotFree}`}></span>
              <span>Free ({freeSlotsCount})</span>
            </div>
            <div className={styles.legendItem}>
              <span className={`${styles.dot} ${styles.dotOccupied}`}></span>
              <span>Occupied ({occupiedSlotsCount})</span>
            </div>
            <div className={styles.legendItem}>
              <span className={`${styles.dot} ${styles.dotReserved}`}></span>
              <span>Reserved ({reservedSlotsCount})</span>
            </div>
            <div className={styles.legendItem}>
              <span className={`${styles.dot} ${styles.dotMaint}`}></span>
              <span>Maintenance ({slotsList.filter(s => s.status === 'out_of_service').length})</span>
            </div>
          </div>
        </section>

        {/* 3D Map Grid Section */}
        <section className={styles.detailGrid}>
          {/* Interactive 3D Canvas visualizer on Left */}
          <div className="glassCard" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div className="flexBetween" style={{ borderBottom: '1px solid var(--border-color)', paddingBottom: '0.5rem' }}>
              <span style={{ fontWeight: 700, fontSize: '1rem', fontFamily: 'var(--font-display)' }}>🎮 Live 3D Parking Layout</span>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Showing {filteredSlots.length} of {slotsList.length} slots</span>
            </div>
            <ThreeParkingMap
              slotsList={slotsList}
              activeLevelId={activeLevelId}
              activeZoneName={activeZoneName}
              activeStatusFilter={activeStatusFilter}
              onSlotSelected={(slot) => setSelectedSlot(slot)}
            />
          </div>

          {/* Active slot selection panel on Right */}
          <div className="glassCard styles.detailPanel">
            <h3 className={styles.detailTitle}>📍 Slot Inspector</h3>
            {selectedSlot ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', height: '100%' }}>
                <div>
                  <div style={{ fontSize: '1.85rem', fontWeight: 800, fontFamily: 'var(--font-display)', color: 'var(--color-primary)' }}>
                    {selectedSlot.code}
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                    {selectedSlot.level_name} · {selectedSlot.zone_name}
                  </div>
                </div>

                <div className={styles.detailRow}>
                  <span className={styles.detailLabel}>Status:</span>
                  <span 
                    className={styles.detailValue}
                    style={{
                      color: selectedSlot.status === 'free' ? 'var(--color-free)' :
                             selectedSlot.status === 'occupied' ? 'var(--color-occupied)' :
                             selectedSlot.status === 'reserved' ? 'var(--color-reserved)' : 'var(--text-muted)'
                    }}
                  >
                    {selectedSlot.status.replace(/_/g, ' ').toUpperCase()}
                  </span>
                </div>

                <div className={styles.detailRow}>
                  <span className={styles.detailLabel}>Allowed Type:</span>
                  <span className={styles.detailValue} style={{ textTransform: 'capitalize' }}>
                    {selectedSlot.zone_vehicle_type}
                  </span>
                </div>

                {activeBooking ? (
                  <div style={{
                    marginTop: '0.5rem',
                    padding: '1rem',
                    backgroundColor: 'rgba(255, 255, 255, 0.02)',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.75rem'
                  }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)' }}>Occupant Details</span>
                    <div className={styles.detailRow}>
                      <span className={styles.detailLabel}>Plate Number:</span>
                      <span className={styles.detailValue}>{activeBooking.vehicle_plate}</span>
                    </div>
                    <div className={styles.detailRow}>
                      <span className={styles.detailLabel}>Driver:</span>
                      <span className={styles.detailValue}>{activeBooking.owner_name || 'Anonymous'}</span>
                    </div>
                    <div className={styles.detailRow}>
                      <span className={styles.detailLabel}>Check-In Time:</span>
                      <span className={styles.detailValue} style={{ fontSize: '0.75rem' }}>
                        {new Date(activeBooking.entry_time.replace(' ', 'T') + 'Z').toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div style={{ textAlign: 'center', padding: '2rem 1rem', border: '1px dashed var(--border-color)', borderRadius: '8px', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                    No vehicle currently checked into this slot.
                  </div>
                )}

                {/* Actions Panel */}
                <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: '0.50rem' }}>
                  {selectedSlot.status === 'free' && (
                    <button 
                      className="btn btnPrimary" 
                      onClick={() => setShowBookingModal(true)}
                      style={{ width: '100%' }}
                    >
                      <PlusCircle size={16} /> Book Slot
                    </button>
                  )}

                  {selectedSlot.status === 'occupied' && user && (user.role === 'admin' || user.role === 'staff') && (
                    <button 
                      className="btn btnDanger" 
                      onClick={() => handleCheckout(activeBooking.id)}
                      disabled={checkoutLoading}
                      style={{ width: '100%' }}
                    >
                      {checkoutLoading ? 'Processing Checkout...' : 'Check-Out Vehicle'}
                    </button>
                  )}

                  {/* Admin status maintenance override toggle */}
                  {user && user.role === 'admin' && (
                    <button 
                      className="btn btnSecondary" 
                      onClick={() => handleSlotMaintenance(selectedSlot.id, selectedSlot.status)}
                      disabled={maintLoading || selectedSlot.status === 'occupied' || selectedSlot.status === 'reserved'}
                      style={{ width: '100%', fontSize: '0.85rem' }}
                    >
                      {selectedSlot.status === 'out_of_service' ? (
                        <><Play size={14} /> Resume Service</>
                      ) : (
                        <><Pause size={14} /> Place Under Maintenance</>
                      )}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div style={{
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                alignItems: 'center',
                color: 'var(--text-muted)',
                fontSize: '0.85rem',
                gap: '0.5rem',
                textAlign: 'center',
                padding: '4rem 1rem'
              }}>
                <Info size={28} />
                <span>Click a slot in the 3D map to inspect, check-in, or check-out details.</span>
              </div>
            )}
          </div>
        </section>

        {/* Live Bookings Feed (Table View) */}
        <section className="glassCard" style={{ padding: '1.5rem' }}>
          <h3 style={{ fontSize: '1.25rem', fontFamily: 'var(--font-display)', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem', marginBottom: '1rem' }}>
            📋 Live Booking Feed
          </h3>

          <div className={styles.slotsTableWrapper}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Plate</th>
                  <th>Vehicle Type</th>
                  <th>Slot Code</th>
                  <th>Status</th>
                  <th>Check-In</th>
                  <th>Check-Out</th>
                  <th>Amount</th>
                  <th>Payment</th>
                </tr>
              </thead>
              <tbody>
                {displayedBookings.length === 0 ? (
                  <tr>
                    <td colSpan="8" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>No historical bookings found.</td>
                  </tr>
                ) : (
                  displayedBookings.map((bk) => (
                    <tr key={bk.id}>
                      <td style={{ fontWeight: 'bold' }}>{bk.vehicle_plate}</td>
                      <td style={{ textTransform: 'capitalize' }}>{bk.vehicle_type}</td>
                      <td>{bk.slot_code}</td>
                      <td>
                        <span className={`${styles.badge} ${bk.status === 'active' ? styles.badgeActive : styles.badgeCompleted}`}>
                          {bk.status}
                        </span>
                      </td>
                      <td>
                        {new Date(bk.entry_time.replace(' ', 'T') + 'Z').toLocaleString([], {
                          month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit'
                        })}
                      </td>
                      <td>
                        {bk.exit_time ? new Date(bk.exit_time.replace(' ', 'T') + 'Z').toLocaleString([], {
                          month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit'
                        }) : '—'}
                      </td>
                      <td style={{ fontWeight: 600 }}>{bk.amount_due !== null ? `$${bk.amount_due.toFixed(2)}` : '—'}</td>
                      <td>
                        <span className={`${styles.badge} ${bk.payment_status === 'paid' ? styles.badgePaid : styles.badgeUnpaid}`}>
                          {bk.payment_status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {/* Booking check-in dialog */}
      {showBookingModal && (
        <BookingModal
          onClose={() => setShowBookingModal(false)}
          onSuccess={(newBooking) => {
            setShowBookingModal(false);
            setSelectedSlot(null);
            fetchData(); // Reload stats and bookings
          }}
          selectedSlotId={selectedSlot && selectedSlot.status === 'free' ? selectedSlot.id : null}
          selectedSlotCode={selectedSlot && selectedSlot.status === 'free' ? selectedSlot.code : null}
          token={token}
          user={user}
        />
      )}
    </div>
  );
}
