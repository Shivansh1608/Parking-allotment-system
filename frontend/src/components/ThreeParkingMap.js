'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Center } from '@react-three/drei';
import * as THREE from 'three';

// Procedural 3D Low-Poly Voxel Car Model
function ThreeCar({ type = 'car', isGhost = false }) {
  let carColor = '#3b82f6'; // Blue for car
  if (type === 'ev') carColor = '#10b981'; // Green for EV
  if (type === 'handicap') carColor = '#8b5cf6'; // Purple for handicap

  const opacity = isGhost ? 0.15 : 1.0;

  return (
    <group position={[0, 0.18, 0]}>
      {/* Lower body */}
      <mesh castShadow receiveShadow>
        <boxGeometry args={[0.85, 0.25, 0.45]} />
        <meshStandardMaterial 
          color={carColor} 
          roughness={0.5} 
          transparent={isGhost}
          opacity={opacity}
        />
      </mesh>
      {/* Cabin */}
      <mesh position={[-0.05, 0.20, 0]} castShadow>
        <boxGeometry args={[0.45, 0.20, 0.38]} />
        <meshStandardMaterial 
          color="#0f172a" 
          roughness={0.2} 
          metalness={0.8}
          transparent={isGhost}
          opacity={opacity}
        />
      </mesh>
      {/* Wheels */}
      {[-0.25, 0.25].map((xOffset) => 
        [-0.24, 0.24].map((zOffset) => (
          <mesh 
            key={`${xOffset}-${zOffset}`} 
            position={[xOffset, -0.12, zOffset]} 
            rotation={[Math.PI / 2, 0, 0]}
          >
            <cylinderGeometry args={[0.1, 0.1, 0.06, 8]} />
            <meshStandardMaterial 
              color="#020617" 
              roughness={0.9}
              transparent={isGhost}
              opacity={opacity}
            />
          </mesh>
        ))
      )}
    </group>
  );
}

// 3D Parking Slot Mesh Component
function ThreeSlot({ slot, activeLevelId, activeZoneName, activeStatusFilter, hoveredSlotId, setHoveredSlotId, onClick }) {
  const parts = slot.code.split('-');
  const floorNum = slot.level_floor_number ?? 0;
  const zoneLetter = parts[1] || 'A';
  const slotNum = parseInt(parts[2] || '1', 10);

  // Filter Checks
  const isFloorMatch = activeLevelId === '' || slot.level_floor_number === parseInt(activeLevelId, 10);
  const isZoneMatch = activeZoneName === '' || slot.zone_name.includes(activeZoneName);
  const isStatusMatch = activeStatusFilter === '' || slot.status === activeStatusFilter;

  // Visual highlight parameters
  const isHighlighted = isFloorMatch && isZoneMatch && isStatusMatch;
  const isGhost = !isFloorMatch; // Fade out slots on other floors
  const isHovered = hoveredSlotId === slot.id && !isGhost;

  // Spatial Layout calculations
  // y: stacked floors
  const y = floorNum * 3.5; 

  // x: horizontal spacing of zones
  let xOffset = 0;
  switch (zoneLetter) {
    case 'A': xOffset = -7.5; break;
    case 'B': xOffset = -2.5; break;
    case 'C': xOffset = 2.5; break;
    case 'D': xOffset = 7.5; break;
    default: xOffset = 0;
  }

  // Grid offsets within each zone: 2 columns, rows going back in Z
  const col = (slotNum - 1) % 2;
  const row = Math.floor((slotNum - 1) / 2);
  const x = xOffset + (col - 0.5) * 1.5;
  const z = (row - 2) * 1.35;

  // Determine slot box color
  let slotColor = '#10b981'; // free (Green)
  if (slot.status === 'occupied') slotColor = '#ef4444'; // occupied (Red)
  if (slot.status === 'reserved') slotColor = '#8b5cf6'; // reserved (Purple)
  if (slot.status === 'out_of_service') slotColor = '#4b5563'; // maintenance (Gray)

  // Scale slot size on hover
  const slotScale = isHovered ? [1.1, 1.2, 1.1] : [1, 1, 1];
  const slotYPos = y + (isHovered ? 0.08 : 0);

  return (
    <group 
      position={[x, slotYPos, z]}
      onClick={(e) => {
        e.stopPropagation();
        if (!isGhost) onClick(slot);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        if (!isGhost) setHoveredSlotId(slot.id);
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        if (hoveredSlotId === slot.id) setHoveredSlotId(null);
      }}
    >
      {/* The base floor slot slab */}
      <mesh castShadow receiveShadow scale={slotScale}>
        <boxGeometry args={[1.2, 0.1, 1.1]} />
        <meshStandardMaterial 
          color={slotColor} 
          roughness={0.4} 
          metalness={0.1}
          transparent
          opacity={isGhost ? 0.08 : (isHighlighted ? 0.95 : 0.35)}
        />
      </mesh>

      {/* Yellow border markings */}
      <mesh position={[0, 0.055, 0]}>
        <boxGeometry args={[1.25, 0.01, 1.15]} />
        <meshBasicMaterial 
          color="#eab308" 
          wireframe 
          transparent
          opacity={isGhost ? 0.02 : 0.2}
        />
      </mesh>

      {/* Render a voxel car if the slot is occupied */}
      {slot.status === 'occupied' && (
        <ThreeCar type={slot.zone_vehicle_type} isGhost={isGhost} />
      )}
    </group>
  );
}

// 3D Level Floor Plates
function ThreeFloorPlate({ floorNumber, name, activeLevelId }) {
  const isSelected = activeLevelId !== '' && parseInt(activeLevelId, 10) === floorNumber;
  const isHidden = activeLevelId !== '' && parseInt(activeLevelId, 10) !== floorNumber;
  
  if (isHidden) return null;

  const y = floorNumber * 3.5;

  return (
    <group position={[0, y - 0.15, 0]}>
      {/* Semi-transparent ground mesh */}
      <mesh receiveShadow>
        <boxGeometry args={[20, 0.1, 10]} />
        <meshStandardMaterial 
          color="#0f172a" 
          roughness={0.9} 
          transparent 
          opacity={0.4}
        />
      </mesh>
      {/* Level text label */}
      {/* We can use standard grid lines to make it look premium */}
      <gridHelper args={[20, 10, '#1e293b', '#0f172a']} position={[0, 0.06, 0]} />
    </group>
  );
}

export default function ThreeParkingMap({ slotsList, activeLevelId, activeZoneName, activeStatusFilter, onSlotSelected }) {
  const [mounted, setMounted] = useState(false);
  const [hoveredSlotId, setHoveredSlotId] = useState(null);
  
  const orbitControlsRef = useRef(null);

  // Prevent SSR issues by mounting canvas only in browser
  useEffect(() => {
    setMounted(true);
  }, []);

  // Update Camera Focus when active floor changes
  useEffect(() => {
    if (!mounted || !orbitControlsRef.current) return;
    
    const controls = orbitControlsRef.current;
    if (activeLevelId !== '') {
      const targetY = parseInt(activeLevelId, 10) * 3.5;
      // Animate orbit control targets smoothly
      controls.target.set(0, targetY, 0);
    } else {
      controls.target.set(0, 3.5, 0); // Focus in center of all floors
    }
    controls.update();
  }, [activeLevelId, mounted]);

  if (!mounted) {
    return (
      <div style={{
        height: '450px',
        width: '100%',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#0c1224',
        border: '1px solid rgba(255, 255, 255, 0.08)',
        borderRadius: '16px',
        color: 'var(--text-secondary)'
      }}>
        Loading 3D Visualizer Engine...
      </div>
    );
  }

  // Retrieve unique floors
  const floors = [
    { number: 0, name: 'Ground Floor' },
    { number: 1, name: 'Level 1' },
    { number: 2, name: 'Level 2' }
  ];

  return (
    <div style={{
      height: '480px',
      width: '100%',
      backgroundColor: '#070b14',
      border: '1px solid rgba(255, 255, 255, 0.08)',
      borderRadius: '16px',
      position: 'relative',
      overflow: 'hidden'
    }}>
      {/* 3D Canvas */}
      <Canvas 
        shadows 
        camera={{ position: [12, 10, 14], fov: 40 }}
        gl={{ antialias: true }}
      >
        {/* Sleek Space Lighting */}
        <color attach="background" args={['#070b14']} />
        <ambientLight intensity={0.65} />
        
        <directionalLight 
          position={[10, 15, 10]} 
          intensity={1.2} 
          castShadow 
          shadow-mapSize-width={1024} 
          shadow-mapSize-height={1024} 
        />
        
        <pointLight position={[-10, 5, -10]} intensity={0.5} />

        <Center>
          {/* Ground plates */}
          {floors.map((fl) => (
            <ThreeFloorPlate 
              key={fl.number} 
              floorNumber={fl.number} 
              name={fl.name}
              activeLevelId={activeLevelId}
            />
          ))}

          {/* Slots layout */}
          {slotsList.map((slot) => (
            <ThreeSlot
              key={slot.id}
              slot={slot}
              activeLevelId={activeLevelId}
              activeZoneName={activeZoneName}
              activeStatusFilter={activeStatusFilter}
              hoveredSlotId={hoveredSlotId}
              setHoveredSlotId={setHoveredSlotId}
              onClick={onSlotSelected}
            />
          ))}
        </Center>

        <OrbitControls 
          ref={orbitControlsRef}
          enableDamping 
          dampingFactor={0.08}
          minDistance={6}
          maxDistance={35}
          maxPolarAngle={Math.PI / 2.1} // Prevent camera going under floor
        />
      </Canvas>

      {/* Floating Instructions HUD */}
      <div style={{
        position: 'absolute',
        bottom: '12px',
        left: '12px',
        backgroundColor: 'rgba(12, 18, 36, 0.85)',
        border: '1px solid rgba(255, 255, 255, 0.08)',
        backdropFilter: 'blur(6px)',
        padding: '0.5rem 0.75rem',
        borderRadius: '8px',
        pointerEvents: 'none',
        fontSize: '0.75rem',
        color: 'var(--text-secondary)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.15rem'
      }}>
        <div>🖱️ <strong>Left Click + Drag:</strong> Rotate Orbit</div>
        <div>🖱️ <strong>Right Click + Drag:</strong> Pan Map</div>
        <div>🔍 <strong>Scroll:</strong> Zoom In / Out</div>
        <div>👆 <strong>Click Slot:</strong> Select & Check-In / Check-Out</div>
      </div>
    </div>
  );
}
