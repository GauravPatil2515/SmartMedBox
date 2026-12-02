import React, { useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  Bluetooth,
  CheckCircle2,
  Clock,
  Info,
  Package,
  Pill,
  QrCode,
  RotateCcw,
  ShieldCheck,
  SkipForward,
  Stethoscope,
  UserCircle2,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { INITIAL_ADHERENCE_LOG, INITIAL_PATIENT, QR_PACK_CATALOG } from './data/mockDatabase';
import { playSuccessChime, startMedicationAlarm, stopMedicationAlarm } from './utils/alarmAudio';
import SmartBox3DView from './components/SmartBox3DView';
import QrScannerPanel from './components/QrScannerPanel';
import AuthOnboardingModal from './components/AuthOnboardingModal';

const STORAGE_KEY = 'smartmedbox_ciia6_state_v1';

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [patient, setPatient] = useState(INITIAL_PATIENT);
  const [medicines, setMedicines] = useState(() => Object.values(QR_PACK_CATALOG));
  const [adherenceLog, setAdherenceLog] = useState(INITIAL_ADHERENCE_LOG);
  const [bleConnected, setBleConnected] = useState(true);
  const [activeAlarmMedId, setActiveAlarmMedId] = useState(null);
  const [snoozedUntil, setSnoozedUntil] = useState(null);
  const [selectedMedId, setSelectedMedId] = useState('GLM-2026-412');
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  // Load saved state or handle ?qr= query param from physical phone scan
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.patient) setPatient(parsed.patient);
        if (parsed.medicines) setMedicines(parsed.medicines);
        if (parsed.adherenceLog) setAdherenceLog(parsed.adherenceLog);
      }
    } catch {
      // ignore storage errors
    }

    const params = new URLSearchParams(window.location.search);
    const qrParam = params.get('qr');
    if (qrParam && QR_PACK_CATALOG[qrParam.toUpperCase()]) {
      const id = qrParam.toUpperCase();
      setSelectedMedId(id);
      setActiveTab('dashboard');
      setToastMessage(`QR Verified: ${QR_PACK_CATALOG[id].name} (Batch ${QR_PACK_CATALOG[id].batchNumber})`);
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ patient, medicines, adherenceLog })
      );
    } catch {
      // ignore
    }
  }, [patient, medicines, adherenceLog]);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(''), 4500);
    return () => clearTimeout(t);
  }, [toastMessage]);

  const selectedMed = useMemo(
    () => medicines.find((m) => m.qrCodeId === selectedMedId) || medicines[0],
    [medicines, selectedMedId]
  );

  const adherenceRate = useMemo(() => {
    if (adherenceLog.length === 0) return 100;
    const taken = adherenceLog.filter((l) => l.status !== 'SKIPPED').length;
    return Math.round((taken / adherenceLog.length) * 100);
  }, [adherenceLog]);

  const appendLog = (med, status, method, remainingAfter) => {
    const now = new Date();
    const entry = {
      id: `LOG-${Date.now()}`,
      date: now.toISOString().split('T')[0],
      time: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      medicine: med.name,
      cellId: med.cellId,
      status,
      method,
      remainingAfter,
    };
    setAdherenceLog((prev) => [entry, ...prev]);
  };

  const handleTriggerAlarm = (medId = 'GLM-2026-412') => {
    setActiveAlarmMedId(medId);
    setSnoozedUntil(null);
    startMedicationAlarm();
  };

  const handleSnoozeAlarm = () => {
    stopMedicationAlarm();
    const med = medicines.find((m) => m.qrCodeId === activeAlarmMedId);
    setActiveAlarmMedId(null);
    const target = new Date(Date.now() + 10 * 60000).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
    setSnoozedUntil(target);
    setToastMessage(`Alarm snoozed for 10 min (next alert at ${target}) for ${med?.name || 'medication'}.`);
  };

  const handleManualDoseAction = (medId, status) => {
    stopMedicationAlarm();
    if (activeAlarmMedId === medId) setActiveAlarmMedId(null);

    let updatedQty = 0;
    let targetMed = null;
    setMedicines((prev) =>
      prev.map((m) => {
        if (m.qrCodeId !== medId) return m;
        const nextQty = status === 'TAKEN' ? Math.max(0, m.remainingQty - 1) : m.remainingQty;
        updatedQty = nextQty;
        targetMed = { ...m, remainingQty: nextQty };
        return targetMed;
      })
    );

    const medObj = medicines.find((m) => m.qrCodeId === medId);
    if (medObj) {
      const nextQ = status === 'TAKEN' ? Math.max(0, medObj.remainingQty - 1) : medObj.remainingQty;
      appendLog(
        medObj,
        status,
        status === 'TAKEN' ? 'Mobile App Confirmation' : 'Skipped by Patient',
        nextQ
      );
      if (status === 'TAKEN') playSuccessChime();
      setToastMessage(
        status === 'TAKEN'
          ? `Logged ${medObj.name} as TAKEN. Remaining: ${nextQ} tablets.`
          : `Marked ${medObj.name} as SKIPPED. Caregiver notified.`
      );
    }
  };

  const handleSimulateBoxRemoval = (medId) => {
    stopMedicationAlarm();
    if (activeAlarmMedId === medId) setActiveAlarmMedId(null);

    const medObj = medicines.find((m) => m.qrCodeId === medId);
    if (!medObj || medObj.remainingQty <= 0) return;
    const nextQty = medObj.remainingQty - 1;
    const deltaG = (medObj.tabletWeightMg / 1000).toFixed(2);

    setMedicines((prev) =>
      prev.map((m) => (m.qrCodeId === medId ? { ...m, remainingQty: nextQty } : m))
    );
    appendLog(medObj, 'TAKEN', `Smart Box Weight Sensor (-${deltaG} g via BLE)`, nextQty);
    playSuccessChime();
    setToastMessage(
      `Smart Box detected -${deltaG}g in ${medObj.cellId}! ${medObj.name} auto-logged (${nextQty} left).`
    );
  };

  const handleRefillCell = (medId) => {
    setMedicines((prev) =>
      prev.map((m) => (m.qrCodeId === medId ? { ...m, remainingQty: m.dispensedQty } : m))
    );
    setToastMessage('Cell weight recalibrated to full dispensed pack.');
  };

  const handleScanPack = (qrCodeId) => {
    setSelectedMedId(qrCodeId);
    setToastMessage(`Linked ${QR_PACK_CATALOG[qrCodeId].name} to ${patient.name}.`);
  };

  const handleResetDemo = () => {
    stopMedicationAlarm();
    setActiveAlarmMedId(null);
    setSnoozedUntil(null);
    setPatient(INITIAL_PATIENT);
    setMedicines(Object.values(QR_PACK_CATALOG));
    setAdherenceLog(INITIAL_ADHERENCE_LOG);
    localStorage.removeItem(STORAGE_KEY);
    setToastMessage('Demo state reset to 30/30 Glimepiride tablets.');
  };

  const activeAlarmMed = medicines.find((m) => m.qrCodeId === activeAlarmMedId);

  return (
    <div className="app-container">
      {/* Top Bar */}
      <header
        className="card"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 14,
          marginBottom: 18,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              background: 'linear-gradient(135deg, #2563eb, #0d9488)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Package size={24} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>SmartMedBox</h1>
              <span className="badge badge-blue">CIIA-6 Hardware + App</span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
              QR Verification • Smart Alarm System • Bluetooth Weight-Sensing Pillbox
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span className={`badge ${bleConnected ? 'badge-teal' : 'badge-red'}`}>
            <Bluetooth size={13} />
            {bleConnected ? 'Box BLE Online' : 'Box Offline'}
          </span>

          <button
            className="btn btn-amber"
            onClick={() => (activeAlarmMedId ? stopMedicationAlarm() || setActiveAlarmMedId(null) : handleTriggerAlarm('GLM-2026-412'))}
            style={{ padding: '8px 14px', fontSize: 13 }}
          >
            {activeAlarmMedId ? <VolumeX size={16} /> : <BellRing size={16} />}
            {activeAlarmMedId ? 'Silence Alarm' : 'Test 08:00 AM Alarm'}
          </button>

          <button
            className="btn btn-outline"
            onClick={() => setShowAuthModal(true)}
            style={{ padding: '8px 14px', fontSize: 13 }}
          >
            <UserCircle2 size={16} />
            {patient.name}
          </button>

          <button
            className="btn btn-outline"
            onClick={handleResetDemo}
            title="Reset 30-tablet demo"
            style={{ padding: '8px 12px', fontSize: 13 }}
          >
            <RotateCcw size={15} />
          </button>
        </div>
      </header>

      {/* Active Scheduled Alarm Banner */}
      {activeAlarmMed && (
        <div
          className="card alarm-pulse"
          style={{
            marginBottom: 18,
            background: '#fef2f2',
            border: '2px solid #ef4444',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Volume2 size={28} color="#dc2626" />
            <div>
              <div style={{ fontWeight: 800, fontSize: 16, color: '#991b1b' }}>
                MEDICATION ALARM: Time for {activeAlarmMed.name} ({activeAlarmMed.dosageGuide.dose})
              </div>
              <div style={{ fontSize: 13, color: '#b91c1c' }}>
                {activeAlarmMed.dosageGuide.timing} • Cell LED blinking on {activeAlarmMed.cellId}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn btn-success" onClick={() => handleManualDoseAction(activeAlarmMed.qrCodeId, 'TAKEN')}>
              <CheckCircle2 size={16} /> Mark Taken
            </button>
            <button className="btn btn-amber" onClick={handleSnoozeAlarm}>
              <Clock size={16} /> Snooze 10m
            </button>
            <button className="btn btn-outline" onClick={() => handleManualDoseAction(activeAlarmMed.qrCodeId, 'SKIPPED')}>
              <SkipForward size={16} /> Skip
            </button>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div
          style={{
            marginBottom: 16,
            padding: '12px 16px',
            borderRadius: 12,
            background: '#0f172a',
            color: '#fff',
            fontSize: 13,
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <span>✅ {toastMessage}</span>
          {snoozedUntil && <span className="badge badge-amber">Snoozed until {snoozedUntil}</span>}
        </div>
      )}

      {/* Navigation Tabs */}
      <nav style={{ display: 'flex', gap: 10, marginBottom: 20, flexWrap: 'wrap' }}>
        {[
          { id: 'dashboard', label: 'Dashboard & Drug Info', icon: Pill },
          { id: 'smartbox', label: '3D Smart Box & Weight Sensors', icon: Package },
          { id: 'qr', label: 'QR Scanner & Pack Label', icon: QrCode },
          { id: 'caregiver', label: 'Caregiver & Doctor Reports', icon: Users },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`btn ${active ? 'btn-primary' : 'btn-outline'}`}
            >
              <Icon size={16} />
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* TAB 1: DASHBOARD, ALARMS & DRUG INFORMATION */}
      {activeTab === 'dashboard' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* Top KPI Row */}
          <div className="grid-4">
            <div className="card">
              <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Primary Demo Pack</div>
              <div style={{ fontSize: 22, fontWeight: 800, marginTop: 6 }}>Glimepiride 2 mg</div>
              <div style={{ fontSize: 12, color: 'var(--primary)', marginTop: 4 }}>
                {medicines[0].remainingQty} / {medicines[0].dispensedQty} tablets left
              </div>
            </div>
            <div className="card">
              <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Adherence Score</div>
              <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--success)', marginTop: 4 }}>{adherenceRate}%</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{adherenceLog.length} logged events</div>
            </div>
            <div className="card">
              <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Smart Box Link</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--teal)', marginTop: 6 }}>
                {bleConnected ? 'Connected (BLE)' : 'Disconnected'}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>Auto weight-delta logging</div>
            </div>
            <div className="card">
              <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Linked Physician</div>
              <div style={{ fontSize: 15, fontWeight: 700, marginTop: 6 }}>{patient.linkedDoctor.name}</div>
              <div style={{ fontSize: 12, color: patient.linkedDoctor.consentGranted ? 'var(--success)' : 'var(--amber)', marginTop: 4 }}>
                {patient.linkedDoctor.consentGranted ? '✓ Live Consent Active' : 'Consent Paused'}
              </div>
            </div>
          </div>

          {/* Schedule + Drug Monograph Split */}
          <div className="grid-2">
            {/* Scheduled Doses */}
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <h2 style={{ margin: 0, fontSize: 18 }}>Today’s Medication Schedule</h2>
                <span className="badge badge-blue">Smart Reminders On</span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {medicines.map((med) => (
                  <div
                    key={med.qrCodeId}
                    onClick={() => setSelectedMedId(med.qrCodeId)}
                    style={{
                      padding: 14,
                      borderRadius: 14,
                      border: selectedMedId === med.qrCodeId ? '2px solid var(--primary)' : '1px solid var(--border)',
                      background: selectedMedId === med.qrCodeId ? 'var(--primary-soft)' : 'var(--surface-alt)',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <div>
                        <div style={{ fontWeight: 800, fontSize: 16 }}>{med.name}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          {med.dosageGuide.timing} • {med.dosageGuide.dose}
                        </div>
                      </div>
                      <span className="badge badge-teal">
                        {med.cellId}: {med.remainingQty}/{med.dispensedQty} left
                      </span>
                    </div>

                    <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                      <button
                        className="btn btn-success"
                        style={{ padding: '7px 12px', fontSize: 12 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleManualDoseAction(med.qrCodeId, 'TAKEN');
                        }}
                      >
                        <CheckCircle2 size={14} /> Mark Taken
                      </button>
                      <button
                        className="btn btn-primary"
                        style={{ padding: '7px 12px', fontSize: 12 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSimulateBoxRemoval(med.qrCodeId);
                        }}
                      >
                        <Package size={14} /> Simulate Box Take (-1)
                      </button>
                      <button
                        className="btn btn-outline"
                        style={{ padding: '7px 12px', fontSize: 12 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleManualDoseAction(med.qrCodeId, 'SKIPPED');
                        }}
                      >
                        Skip
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Drug Information Panel (Step 5) */}
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <span className="badge badge-green">
                  <ShieldCheck size={14} /> {selectedMed.authenticityStatus}
                </span>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  Batch {selectedMed.batchNumber} • Exp {selectedMed.expiryDate}
                </span>
              </div>

              <h2 style={{ margin: '0 0 4px', fontSize: 20 }}>{selectedMed.name}</h2>
              <p style={{ margin: '0 0 14px', fontSize: 13, color: 'var(--text-muted)' }}>
                Brand: {selectedMed.brandName} • {selectedMed.manufacturer}
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13 }}>
                <div style={{ padding: 10, borderRadius: 10, background: 'var(--surface-alt)' }}>
                  <strong>Composition:</strong> {selectedMed.composition}
                </div>
                <div style={{ padding: 10, borderRadius: 10, background: 'var(--surface-alt)' }}>
                  <strong>Uses:</strong> {selectedMed.uses}
                </div>
                <div style={{ padding: 10, borderRadius: 10, background: 'var(--amber-soft)' }}>
                  <strong>Dosage Guide:</strong> {selectedMed.dosageGuide.dose} ({selectedMed.dosageGuide.frequency}) — {selectedMed.dosageGuide.timing}
                </div>
                <div style={{ padding: 10, borderRadius: 10, background: 'var(--danger-soft)' }}>
                  <strong>Side Effects &amp; Warnings:</strong> {selectedMed.sideEffects} <em>{selectedMed.warnings}</em>
                </div>
                <div style={{ padding: 10, borderRadius: 10, background: 'var(--primary-soft)' }}>
                  <Info size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                  <strong>Storage Instructions:</strong> {selectedMed.storage}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: 3D SMART BOX & WEIGHT SENSORS */}
      {activeTab === 'smartbox' && (
        <SmartBox3DView
          medicines={medicines}
          bleConnected={bleConnected}
          onToggleBle={() => setBleConnected((v) => !v)}
          onSimulateBoxRemoval={handleSimulateBoxRemoval}
          onRefillCell={handleRefillCell}
          activeAlarmCellId={activeAlarmMed?.cellId || null}
        />
      )}

      {/* TAB 3: QR SCANNER & PRINTABLE LABEL */}
      {activeTab === 'qr' && (
        <QrScannerPanel linkedPacks={medicines} onScanPack={handleScanPack} />
      )}

      {/* TAB 4: CAREGIVER & DOCTOR PORTAL */}
      {activeTab === 'caregiver' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="grid-3">
            <div className="card">
              <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Patient Monitored</div>
              <div style={{ fontSize: 20, fontWeight: 800, marginTop: 4 }}>{patient.name}</div>
              <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>{patient.condition}</div>
            </div>
            <div className="card">
              <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Primary Caregiver</div>
              <div style={{ fontSize: 18, fontWeight: 800, marginTop: 4 }}>{patient.caregiverName}</div>
              <div style={{ fontSize: 13, color: 'var(--primary)', marginTop: 4 }}>{patient.caregiverPhone}</div>
            </div>
            <div className="card">
              <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Doctor Visibility</div>
              <div style={{ fontSize: 16, fontWeight: 800, marginTop: 4 }}>
                <Stethoscope size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                {patient.linkedDoctor.name}
              </div>
              <div style={{ fontSize: 12, color: 'var(--success)', marginTop: 4 }}>
                {patient.linkedDoctor.consentGranted ? 'Real-time adherence sync enabled' : 'Disabled by patient'}
              </div>
            </div>
          </div>

          <div className="card">
            <h2 style={{ margin: '0 0 14px', fontSize: 18 }}>Real-Time Dose History &amp; Weight Sensor Audit</h2>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ textAlign: 'left', borderBottom: '2px solid var(--border)', color: 'var(--text-muted)' }}>
                    <th style={{ padding: '10px 8px' }}>Date &amp; Time</th>
                    <th style={{ padding: '10px 8px' }}>Medicine</th>
                    <th style={{ padding: '10px 8px' }}>Cell</th>
                    <th style={{ padding: '10px 8px' }}>Status</th>
                    <th style={{ padding: '10px 8px' }}>Detection Method</th>
                    <th style={{ padding: '10px 8px' }}>Qty Left</th>
                  </tr>
                </thead>
                <tbody>
                  {adherenceLog.map((log) => (
                    <tr key={log.id} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '10px 8px' }}>{log.date} • {log.time}</td>
                      <td style={{ padding: '10px 8px', fontWeight: 700 }}>{log.medicine}</td>
                      <td style={{ padding: '10px 8px' }}>{log.cellId}</td>
                      <td style={{ padding: '10px 8px' }}>
                        <span className={`badge ${log.status === 'SKIPPED' ? 'badge-red' : 'badge-green'}`}>
                          {log.status}
                        </span>
                      </td>
                      <td style={{ padding: '10px 8px', color: 'var(--text-muted)' }}>{log.method}</td>
                      <td style={{ padding: '10px 8px', fontWeight: 700 }}>{log.remainingAfter} tabs</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {showAuthModal && (
        <AuthOnboardingModal
          patient={patient}
          onUpdatePatient={setPatient}
          onClose={() => setShowAuthModal(false)}
        />
      )}
    </div>
  );
}
