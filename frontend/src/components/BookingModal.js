'use client';

import React, { useState, useRef } from 'react';
import { X, Upload, Camera, FileImage, ShieldAlert, Check } from 'lucide-react';
import styles from './BookingModal.module.css';

export default function BookingModal({ onClose, onSuccess, selectedSlotId, selectedSlotCode, token, user }) {
  const [activeTab, setActiveTab] = useState('form'); // 'form' | 'camera'
  
  // Regular Form State
  const [plate, setPlate] = useState('');
  const [vehicleType, setVehicleType] = useState('car');
  const [ownerName, setOwnerName] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  
  // Camera/ANPR State
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  
  // General State
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  
  const fileInputRef = useRef(null);
  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

  const canManuallyAssign = user && (user.role === 'admin' || user.role === 'staff');

  const handleFileChange = (e) => {
    const selectedFile = e.target.files[0];
    if (selectedFile) {
      if (!selectedFile.type.startsWith('image/')) {
        setError('Please upload an image file.');
        return;
      }
      setFile(selectedFile);
      const reader = new FileReader();
      reader.onloadend = () => {
        setPreview(reader.result);
      };
      reader.readAsDataURL(selectedFile);
      setError('');
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const handleDrop = (e) => {
    e.preventDefault();
    const droppedFile = e.dataTransfer.files[0];
    if (droppedFile) {
      if (!droppedFile.type.startsWith('image/')) {
        setError('Please drop an image file.');
        return;
      }
      setFile(droppedFile);
      const reader = new FileReader();
      reader.onloadend = () => {
        setPreview(reader.result);
      };
      reader.readAsDataURL(droppedFile);
      setError('');
    }
  };

  const removeFile = () => {
    setFile(null);
    setPreview(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      let res;
      let data;

      if (activeTab === 'form') {
        if (!plate) {
          throw new Error('Plate number is required.');
        }

        const body = {
          plate,
          vehicleType,
          ownerName: ownerName || undefined,
          ownerPhone: ownerPhone || undefined,
          slotId: selectedSlotId || undefined
        };

        res = await fetch(`${API_URL}/bookings`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify(body)
        });
        
        data = await res.json();
      } else {
        // AI ANPR Camera upload flow
        if (!file && !plate) {
          throw new Error('Please upload a license plate image or type a manual plate fallback.');
        }

        const formData = new FormData();
        if (file) {
          formData.append('image', file);
        } else {
          formData.append('plate', plate);
        }
        formData.append('vehicleType', vehicleType);
        if (ownerName) formData.append('ownerName', ownerName);
        if (ownerPhone) formData.append('ownerPhone', ownerPhone);

        res = await fetch(`${API_URL}/gates/entry`, {
          method: 'POST',
          body: formData // Note: Fetch automatically sets Content-Type for FormData
        });

        data = await res.json();
      }

      if (!res.ok) {
        throw new Error(data.error || 'Check-in failed. Please try again.');
      }

      // Succeeded! Save plate for driver tracking, then return the booking details
      if (user && user.role === 'driver') {
        const checkinPlate = plate || (data.booking ? data.booking.vehicle_plate : data.plate);
        if (checkinPlate) {
          localStorage.setItem('parkallot_plate', checkinPlate.replace(/[^A-Za-z0-9]/g, '').toUpperCase());
        }
      }
      onSuccess(data.booking || data);
    } catch (err) {
      console.error('Booking submission error:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.modalOverlay}>
      <div className={styles.modalContent}>
        <div className={styles.modalHeader}>
          <h3 className={styles.modalTitle}>New Vehicle Check-In</h3>
          <button className={styles.closeBtn} onClick={onClose} aria-label="Close modal">
            <X size={24} />
          </button>
        </div>

        <div className={styles.tabHeader}>
          <button
            type="button"
            className={`${styles.tabBtn} ${activeTab === 'form' ? styles.activeTab : ''}`}
            onClick={() => { setActiveTab('form'); setError(''); }}
          >
            Form Booking
          </button>
          <button
            type="button"
            className={`${styles.tabBtn} ${activeTab === 'camera' ? styles.activeTab : ''}`}
            onClick={() => { setActiveTab('camera'); setError(''); }}
          >
            AI Gate Camera
          </button>
        </div>

        {error && (
          <div style={{
            backgroundColor: 'rgba(239, 68, 68, 0.1)',
            border: '1px solid rgba(239, 68, 68, 0.2)',
            color: '#f87171',
            padding: '0.75rem 1rem',
            borderRadius: '8px',
            fontSize: '0.85rem',
            marginBottom: '1rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem'
          }}>
            <ShieldAlert size={18} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className={styles.formGrid}>
          {activeTab === 'form' ? (
            <>
              {/* Form Tab fields */}
              <div className={styles.row}>
                <div className={styles.col}>
                  <label className="formLabel" style={{ display: 'block', marginBottom: '0.35rem' }}>License Plate</label>
                  <input
                    type="text"
                    className="inputField"
                    placeholder="e.g. KA-01-ME-1234"
                    value={plate}
                    onChange={(e) => setPlate(e.target.value)}
                    required
                  />
                </div>
                <div className={styles.col}>
                  <label className="formLabel" style={{ display: 'block', marginBottom: '0.35rem' }}>Vehicle Type</label>
                  <select
                    className={styles.selectInput}
                    value={vehicleType}
                    onChange={(e) => setVehicleType(e.target.value)}
                  >
                    <option value="car">Standard (Car)</option>
                    <option value="ev">Electric Vehicle (EV)</option>
                    <option value="handicap">Handicapped</option>
                    <option value="bike">Motorbike</option>
                  </select>
                </div>
              </div>

              {selectedSlotCode && (
                <div className={styles.manualSlotInfo}>
                  📌 <strong>Manual Selection:</strong> Booking slot <strong>{selectedSlotCode}</strong>.
                  {!canManuallyAssign && " (Requires Staff/Admin access - will auto-assign instead)"}
                </div>
              )}
            </>
          ) : (
            <>
              {/* Camera Tab fields */}
              <div
                className={`${styles.uploadArea} ${file ? styles.uploadActive : ''}`}
                onClick={() => fileInputRef.current.click()}
                onDragOver={handleDragOver}
                onDrop={handleDrop}
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  style={{ display: 'none' }}
                  onChange={handleFileChange}
                  accept="image/*"
                />
                
                {preview ? (
                  <div className={styles.previewContainer}>
                    <img src={preview} alt="Plate preview" className={styles.previewImage} />
                    <button type="button" className={styles.previewRemove} onClick={(e) => { e.stopPropagation(); removeFile(); }}>
                      Remove Image
                    </button>
                  </div>
                ) : (
                  <>
                    <Upload size={32} className={styles.uploadIcon} />
                    <div className={styles.uploadText}>Drag & drop plate image here, or <strong>click to browse</strong></div>
                    <div className={styles.uploadSubtext}>Simulates OCR camera gate recognition</div>
                  </>
                )}
              </div>

              <div className={styles.row}>
                <div className={styles.col}>
                  <label className="formLabel" style={{ display: 'block', marginBottom: '0.35rem' }}>Vehicle Classification</label>
                  <select
                    className={styles.selectInput}
                    value={vehicleType}
                    onChange={(e) => setVehicleType(e.target.value)}
                  >
                    <option value="car">Standard (Car)</option>
                    <option value="ev">Electric Vehicle (EV)</option>
                    <option value="handicap">Handicapped</option>
                    <option value="bike">Motorbike</option>
                  </select>
                </div>
                {!file && (
                  <div className={styles.col}>
                    <label className="formLabel" style={{ display: 'block', marginBottom: '0.35rem' }}>Plate Fallback (No Image)</label>
                    <input
                      type="text"
                      className="inputField"
                      placeholder="e.g. DL-03-CC-5678"
                      value={plate}
                      onChange={(e) => setPlate(e.target.value)}
                    />
                  </div>
                )}
              </div>
            </>
          )}

          {/* Owner details (Optional) */}
          <div className={styles.row}>
            <div className={styles.col}>
              <label className="formLabel" style={{ display: 'block', marginBottom: '0.35rem' }}>Driver Name (Optional)</label>
              <input
                type="text"
                className="inputField"
                placeholder="e.g. Alice Smith"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
              />
            </div>
            <div className={styles.col}>
              <label className="formLabel" style={{ display: 'block', marginBottom: '0.35rem' }}>Driver Phone (Optional)</label>
              <input
                type="tel"
                className="inputField"
                placeholder="e.g. 9876543210"
                value={ownerPhone}
                onChange={(e) => setOwnerPhone(e.target.value)}
              />
            </div>
          </div>

          <div className={styles.actions}>
            <button type="button" className="btn btnSecondary" onClick={onClose} disabled={loading}>
              Cancel
            </button>
            <button type="submit" className="btn btnPrimary" disabled={loading}>
              {loading ? 'Processing...' : (activeTab === 'camera' ? 'Trigger AI Gate' : 'Confirm Check-In')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
