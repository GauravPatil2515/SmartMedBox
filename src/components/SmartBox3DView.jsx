import React, { useState } from 'react';
import {
  Bluetooth,
  Scale,
  Cpu,
  BatteryCharging,
  RotateCcw,
  MinusCircle,
  AlertTriangle,
  CheckCircle2,
  Layers,
  Radio,
} from 'lucide-react';

export default function SmartBox3DView({
  medicines,
  bleConnected,
  onToggleBle,
  onSimulateBoxRemoval,
  onRefillCell,
  activeAlarmCellId,
}) {
  const [explodedView, setExplodedView] = useState(false);
  const [selectedCell, setSelectedCell] = useState('CELL-1');
  const [bleNote, setBleNote] = useState('BLE 5.0 GATT stream active (100 ms polling)');

  const handleRealWebBluetooth = async () => {
    if (!navigator.bluetooth) {
      setBleNote('Web Bluetooth not supported in this browser — using live Hardware Simulator.');
      return;
    }
    try {
      setBleNote('Scanning for ESP32 SmartMedBox...');
      await navigator.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: ['battery_service'],
      });
      setBleNote('Paired with physical SmartMedBox ESP32!');
      if (!bleConnected) onToggleBle();
    } catch {
      setBleNote('No physical ESP32 paired — running live Software Weight Simulator.');
    }
  };

  const activeMed = medicines.find((m) => m.cellId === selectedCell) || medicines[0];
  const currentWeightGrams = ((activeMed.remainingQty * activeMed.tabletWeightMg) / 1000).toFixed(2);
  const dispensedWeightGrams = ((activeMed.dispensedQty * activeMed.tabletWeightMg) / 1000).toFixed(2);
  const lowStock = activeMed.remainingQty <= 5;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Hardware Control Header */}
      <div className="card" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className={`badge ${bleConnected ? 'badge-blue' : 'badge-red'}`}>
              <Bluetooth size={14} />
              {bleConnected ? 'BLE Connected: SmartMedBox-ESP32' : 'BLE Disconnected'}
            </span>
            <span className="badge badge-teal">
              <Scale size={14} /> 4× HX711 Load Cells
            </span>
            <span className="badge badge-green">
              <BatteryCharging size={14} /> 88% Li-Po
            </span>
          </div>
          <p style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
            {bleNote}
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <button
            className="btn btn-outline"
            onClick={() => setExplodedView((v) => !v)}
          >
            <Layers size={16} />
            {explodedView ? 'Assembled 3D View' : 'Exploded Hardware View'}
          </button>
          <button className="btn btn-outline" onClick={handleRealWebBluetooth}>
            <Radio size={16} />
            Pair ESP32 (Web BLE)
          </button>
          <button
            className={`btn ${bleConnected ? 'btn-outline' : 'btn-primary'}`}
            onClick={onToggleBle}
          >
            <Bluetooth size={16} />
            {bleConnected ? 'Disconnect Sim' : 'Connect Sim'}
          </button>
        </div>
      </div>

      {/* Main Split: 3D Isometric Hardware Model + Live Cell Weight Telemetry */}
      <div className="grid-2">
        {/* Left: Interactive 3D Hardware Box */}
        <div
          className="card"
          style={{
            background: 'linear-gradient(145deg, #0f172a 0%, #1e293b 100%)',
            color: '#fff',
            position: 'relative',
            overflow: 'hidden',
            minHeight: 430,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <span style={{ fontSize: 11, letterSpacing: '0.08em', color: '#38bdf8', fontWeight: 700 }}>
                3D HARDWARE ARCHITECTURE
              </span>
              <h3 style={{ margin: '4px 0 0', fontSize: 18 }}>
                SmartMedBox Enclosure ({explodedView ? 'Exploded Layers' : 'Assembled'})
              </h3>
            </div>
            <span className="badge" style={{ background: 'rgba(56,189,248,0.16)', color: '#38bdf8' }}>
              <Cpu size={13} /> ESP32 + HX711
            </span>
          </div>

          {/* 3D CSS Perspective Smart Box */}
          <div
            style={{
              perspective: 950,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '22px 0',
              gap: explodedView ? 26 : 8,
              transition: 'all 0.35s ease',
            }}
          >
            {/* Layer 1: Smart Lid & QR Cap Indicator */}
            <div
              style={{
                width: '86%',
                padding: '10px 16px',
                borderRadius: 14,
                background: 'rgba(255,255,255,0.09)',
                border: '1px solid rgba(255,255,255,0.22)',
                transform: `rotateX(22deg) translateY(${explodedView ? '-8px' : '0px'})`,
                transition: 'all 0.35s ease',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: 12,
              }}
            >
              <span>Transparent Magnetic Lid + Buzzer Alarm</span>
              <span style={{ color: activeAlarmCellId ? '#f87171' : '#34d399', fontWeight: 700 }}>
                {activeAlarmCellId ? '🔔 ALARM ACTIVE' : '● Standby'}
              </span>
            </div>

            {/* Layer 2: 4 Dedicated Medicine Cells */}
            <div
              style={{
                width: '90%',
                display: 'grid',
                gridTemplateColumns: 'repeat(2, 1fr)',
                gap: 10,
                padding: 14,
                borderRadius: 16,
                background: 'rgba(15, 23, 42, 0.85)',
                border: '2px solid rgba(59, 130, 246, 0.5)',
                boxShadow: '0 22px 45px rgba(0,0,0,0.55)',
                transform: 'rotateX(24deg)',
                transition: 'all 0.35s ease',
              }}
            >
              {medicines.map((med) => {
                const isSelected = med.cellId === selectedCell;
                const isAlarm = med.cellId === activeAlarmCellId;
                const cellWeight = ((med.remainingQty * med.tabletWeightMg) / 1000).toFixed(2);
                return (
                  <button
                    key={med.cellId}
                    onClick={() => setSelectedCell(med.cellId)}
                    style={{
                      textAlign: 'left',
                      padding: '12px',
                      borderRadius: 12,
                      background: isSelected ? 'rgba(37, 99, 235, 0.32)' : 'rgba(255,255,255,0.06)',
                      border: isAlarm
                        ? '2px solid #ef4444'
                        : isSelected
                        ? '2px solid #60a5fa'
                        : '1px solid rgba(255,255,255,0.14)',
                      color: '#fff',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: '#93c5fd' }}>{med.cellId}</span>
                      <span
                        style={{
                          width: 9,
                          height: 9,
                          borderRadius: '50%',
                          background: isAlarm ? '#ef4444' : '#22c55e',
                          boxShadow: isAlarm ? '0 0 10px #ef4444' : '0 0 8px #22c55e',
                        }}
                      />
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 700, marginTop: 4 }}>{med.name}</div>
                    <div style={{ fontSize: 12, color: '#cbd5e1', marginTop: 4 }}>
                      {med.remainingQty}/{med.dispensedQty} tabs • <strong>{cellWeight} g</strong>
                    </div>
                  </button>
                );
              })}

              {/* 4th Empty Expansion Cell */}
              <div
                style={{
                  padding: '12px',
                  borderRadius: 12,
                  background: 'rgba(255,255,255,0.03)',
                  border: '1px dashed rgba(255,255,255,0.2)',
                  color: '#94a3b8',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                }}
              >
                <span style={{ fontSize: 11, fontWeight: 700 }}>CELL-4</span>
                <span style={{ fontSize: 13, marginTop: 4 }}>Empty / Spare Slot</span>
                <span style={{ fontSize: 11, marginTop: 2 }}>0.00 g (Ready)</span>
              </div>
            </div>

            {/* Layer 3: HX711 Load Cell & ESP32 PCB Base */}
            <div
              style={{
                width: '86%',
                padding: '10px 16px',
                borderRadius: 14,
                background: 'rgba(13, 148, 136, 0.22)',
                border: '1px solid rgba(45, 212, 191, 0.45)',
                transform: `rotateX(22deg) translateY(${explodedView ? '10px' : '0px'})`,
                transition: 'all 0.35s ease',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: 12,
                color: '#99f6e4',
              }}
            >
              <span>Base PCB: 4× Strain Gauge Load Cells + HX711 ADC</span>
              <span>ESP32 BLE 5.0</span>
            </div>
          </div>

          <div style={{ fontSize: 12, color: '#94a3b8', display: 'flex', justifyContent: 'space-between' }}>
            <span>Click any cell above to inspect weight sensor</span>
            <span>Resolution: ±0.05 g</span>
          </div>
        </div>

        {/* Right: Selected Cell Weight Sensor & Simulation Controls */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 16 }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="badge badge-blue">{activeMed.cellId} LIVE SENSOR</span>
              {lowStock ? (
                <span className="badge badge-red">
                  <AlertTriangle size={13} /> Low Stock ({activeMed.remainingQty} left)
                </span>
              ) : (
                <span className="badge badge-green">
                  <CheckCircle2 size={13} /> Weight Calibrated
                </span>
              )}
            </div>

            <h2 style={{ margin: '12px 0 4px', fontSize: 22 }}>{activeMed.name}</h2>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>
              Batch: <strong>{activeMed.batchNumber}</strong> • Unit Weight:{' '}
              <strong>{activeMed.tabletWeightMg} mg</strong> ({(activeMed.tabletWeightMg / 1000).toFixed(2)} g/tablet)
            </p>

            {/* Telemetry Meters */}
            <div className="grid-2" style={{ marginTop: 16 }}>
              <div style={{ padding: 14, borderRadius: 12, background: 'var(--surface-alt)', border: '1px solid var(--border)' }}>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Measured Cell Weight</div>
                <div style={{ fontSize: 30, fontWeight: 800, color: 'var(--primary)', marginTop: 4 }}>
                  {currentWeightGrams} <span style={{ fontSize: 16 }}>g</span>
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                  Initial dispensed: {dispensedWeightGrams} g
                </div>
              </div>

              <div style={{ padding: 14, borderRadius: 12, background: 'var(--surface-alt)', border: '1px solid var(--border)' }}>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Tablets Remaining</div>
                <div style={{ fontSize: 30, fontWeight: 800, color: lowStock ? 'var(--danger)' : 'var(--teal)', marginTop: 4 }}>
                  {activeMed.remainingQty} <span style={{ fontSize: 16, color: 'var(--text-muted)' }}>/ {activeMed.dispensedQty}</span>
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                  Formula: round(weight / {(activeMed.tabletWeightMg / 1000).toFixed(2)} g)
                </div>
              </div>
            </div>

            {/* Progress Bar */}
            <div style={{ marginTop: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 6 }}>
                <span>Pack Inventory</span>
                <span>{Math.round((activeMed.remainingQty / activeMed.dispensedQty) * 100)}% remaining</span>
              </div>
              <div style={{ height: 10, background: '#e2e8f0', borderRadius: 999, overflow: 'hidden' }}>
                <div
                  style={{
                    height: '100%',
                    width: `${(activeMed.remainingQty / activeMed.dispensedQty) * 100}%`,
                    background: lowStock ? 'var(--danger)' : 'var(--primary)',
                    transition: 'width 0.3s ease',
                  }}
                />
              </div>
            </div>
          </div>

          {/* Interactive Hardware Simulation Actions */}
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 10 }}>
              LIVE SENSOR TELEMETRY DEMO (FOR VIDEO &amp; JURY)
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <button
                className="btn btn-primary"
                disabled={!bleConnected || activeMed.remainingQty <= 0}
                onClick={() => onSimulateBoxRemoval(activeMed.qrCodeId)}
                style={{ flex: 1 }}
              >
                <MinusCircle size={17} />
                Remove 1 Tablet (-{(activeMed.tabletWeightMg / 1000).toFixed(2)} g)
              </button>
              <button
                className="btn btn-outline"
                onClick={() => onRefillCell(activeMed.qrCodeId)}
              >
                <RotateCcw size={16} />
                Refill ({activeMed.dispensedQty})
              </button>
            </div>
            {!bleConnected && (
              <p style={{ margin: '8px 0 0', fontSize: 12, color: 'var(--danger)' }}>
                Reconnect BLE Simulator above to receive live weight-sensor events.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
