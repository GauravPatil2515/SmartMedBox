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

const TABS = [
  { id: 'dashboard', label: 'Home', icon: Pill },
  { id: 'smartbox', label: 'Smart Box', icon: Package },
  { id: 'qr', label: 'Scan QR', icon: QrCode },
  { id: 'caregiver', label: 'Reports', icon: Users },
];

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
      // ignore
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
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ patient, medicines, adherenceLog }));
    } catch {
      // ignore
    }
  }, [patient, medicines, adherenceLog]);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(''), 4000);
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
    setToastMessage(`Snoozed ${med?.name || 'dose'} until ${target}.`);
  };

  const handleManualDoseAction = (medId, status) => {
    stopMedicationAlarm();
    if (activeAlarmMedId === medId) setActiveAlarmMedId(null);

    const medObj = medicines.find((m) => m.qrCodeId === medId);
    if (!medObj) return;
    const nextQty = status === 'TAKEN' ? Math.max(0, medObj.remainingQty - 1) : medObj.remainingQty;

    setMedicines((prev) =>
      prev.map((m) => (m.qrCodeId === medId ? { ...m, remainingQty: nextQty } : m))
    );
    appendLog(
      medObj,
      status,
      status === 'TAKEN' ? 'App Confirmation' : 'Skipped by Patient',
      nextQty
    );
    if (status === 'TAKEN') playSuccessChime();
    setToastMessage(
      status === 'TAKEN'
        ? `${medObj.name} marked TAKEN (${nextQty} left)`
        : `${medObj.name} marked SKIPPED`
    );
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
    appendLog(medObj, 'TAKEN', `Smart Box Sensor (-${deltaG} g BLE)`, nextQty);
    playSuccessChime();
    setToastMessage(`Smart Box: -${deltaG}g detected in ${medObj.cellId} • ${nextQty} tablets left`);
  };

  const handleRefillCell = (medId) => {
    setMedicines((prev) =>
      prev.map((m) => (m.qrCodeId === medId ? { ...m, remainingQty: m.dispensedQty } : m))
    );
    setToastMessage('Cell refilled and weight recalibrated.');
  };

  const handleScanPack = (qrCodeId) => {
    setSelectedMedId(qrCodeId);
    setToastMessage(`Verified & linked ${QR_PACK_CATALOG[qrCodeId].name}`);
  };

  const handleResetDemo = () => {
    stopMedicationAlarm();
    setActiveAlarmMedId(null);
    setSnoozedUntil(null);
    setPatient(INITIAL_PATIENT);
    setMedicines(Object.values(QR_PACK_CATALOG));
    setAdherenceLog(INITIAL_ADHERENCE_LOG);
    localStorage.removeItem(STORAGE_KEY);
    setToastMessage('Demo reset to 30/30 Glimepiride tablets.');
  };

  const activeAlarmMed = medicines.find((m) => m.qrCodeId === activeAlarmMedId);

  return (
    <div className="app-shell">
      {/* Clean Sticky App Header */}
      <header className="top-bar">
        <div className="top-bar-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: 11,
                background: 'linear-gradient(135deg, #2563eb, #0d9488)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Package size={20} />
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: 17, lineHeight: 1.1 }}>SmartMedBox</div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                {bleConnected ? '● BLE Pillbox Connected' : '○ Pillbox Offline'}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              className="btn btn-amber"
              onClick={() =>
                activeAlarmMedId
                  ? stopMedicationAlarm() || setActiveAlarmMedId(null)
                  : handleTriggerAlarm('GLM-2026-412')
              }
              style={{ padding: '7px 12px', fontSize: 12.5 }}
            >
              {activeAlarmMedId ? <VolumeX size={15} /> : <BellRing size={15} />}
              {activeAlarmMedId ? 'Stop' : 'Alarm'}
            </button>

            <button
              className="btn btn-outline"
              onClick={() => setShowAuthModal(true)}
              style={{ padding: '7px 12px', fontSize: 12.5 }}
            >
              <UserCircle2 size={15} />
              {patient.name.split(' ')[0]}
            </button>

            <button
              className="btn btn-outline"
              onClick={handleResetDemo}
              title="Reset Demo"
              style={{ padding: '7px 10px' }}
            >
              <RotateCcw size={14} />
            </button>
          </div>
        </div>
      </header>

      <main className="app-main">
        {/* Desktop Segmented Navigation */}
        <div className="segmented-nav">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`segmented-btn ${activeTab === tab.id ? 'active' : ''}`}
              >
                <Icon size={16} />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Active Alarm Banner */}
        {activeAlarmMed && (
          <div
            className="card alarm-pulse"
            style={{
              marginBottom: 16,
              background: '#fef2f2',
              border: '2px solid #ef4444',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <Volume2 size={24} color="#dc2626" />
              <div>
                <div style={{ fontWeight: 800, fontSize: 15, color: '#991b1b' }}>
                  Time for {activeAlarmMed.name} ({activeAlarmMed.dosageGuide.dose})
                </div>
                <div style={{ fontSize: 12.5, color: '#b91c1c' }}>
                  {activeAlarmMed.dosageGuide.timing} • {activeAlarmMed.cellId} LED blinking
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-success" onClick={() => handleManualDoseAction(activeAlarmMed.qrCodeId, 'TAKEN')}>
                <CheckCircle2 size={15} /> Taken
              </button>
              <button className="btn btn-amber" onClick={handleSnoozeAlarm}>
                <Clock size={15} /> Snooze
              </button>
              <button className="btn btn-outline" onClick={() => handleManualDoseAction(activeAlarmMed.qrCodeId, 'SKIPPED')}>
                <SkipForward size={15} /> Skip
              </button>
            </div>
          </div>
        )}

        {/* Toast */}
        {toastMessage && (
          <div
            style={{
              marginBottom: 16,
              padding: '10px 14px',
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
            <span>✓ {toastMessage}</span>
            {snoozedUntil && <span className="badge badge-amber">Snoozed to {snoozedUntil}</span>}
          </div>
        )}

        {/* TAB 1: HOME (SIMPLE APP SCREEN) */}
        {activeTab === 'dashboard' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {/* Clean Summary Banner */}
            <div
              className="card"
              style={{
                background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
                color: '#fff',
                border: 'none',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 16,
              }}
            >
              <div>
                <div style={{ fontSize: 12.5, opacity: 0.85, fontWeight: 600 }}>
                  {patient.condition}
                </div>
                <h2 style={{ margin: '4px 0 6px', fontSize: 22 }}>Hello, {patient.name.split(' ')[0]}</h2>
                <div style={{ fontSize: 13, opacity: 0.9 }}>
                  Next dose: <strong>Glimepiride 2 mg</strong> at <strong>08:00 AM</strong> ({medicines[0].remainingQty}/{medicines[0].dispensedQty} tablets left)
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 28, fontWeight: 800, lineHeight: 1 }}>{adherenceRate}%</div>
                  <div style={{ fontSize: 11.5, opacity: 0.85 }}>Adherence</div>
                </div>
                <button
                  className="btn"
                  style={{ background: '#fff', color: '#1d4ed8' }}
                  onClick={() => handleSimulateBoxRemoval('GLM-2026-412')}
                >
                  <Package size={15} /> Log Box Dose (-1)
                </button>
              </div>
            </div>

            <div className="grid-2">
              {/* Today's Medicines List */}
              <div className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                  <h3 style={{ margin: 0, fontSize: 16 }}>Your Medicines</h3>
                  <span className="badge badge-blue">{medicines.length} Active</span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {medicines.map((med) => {
                    const isSelected = selectedMedId === med.qrCodeId;
                    return (
                      <div
                        key={med.qrCodeId}
                        onClick={() => setSelectedMedId(med.qrCodeId)}
                        style={{
                          padding: 14,
                          borderRadius: 14,
                          border: isSelected ? '2px solid var(--primary)' : '1px solid var(--border)',
                          background: isSelected ? 'var(--primary-soft)' : '#fff',
                          cursor: 'pointer',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <div>
                            <div style={{ fontWeight: 700, fontSize: 15 }}>{med.name}</div>
                            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                              {med.dosageGuide.timing} • {med.dosageGuide.dose}
                            </div>
                          </div>
                          <span className="badge badge-teal">
                            {med.remainingQty}/{med.dispensedQty} left
                          </span>
                        </div>

                        <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                          <button
                            className="btn btn-success"
                            style={{ padding: '6px 12px', fontSize: 12 }}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleManualDoseAction(med.qrCodeId, 'TAKEN');
                            }}
                          >
                            <CheckCircle2 size={14} /> Take
                          </button>
                          <button
                            className="btn btn-outline"
                            style={{ padding: '6px 12px', fontSize: 12 }}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleTriggerAlarm(med.qrCodeId);
                            }}
                          >
                            <BellRing size={14} /> Alarm
                          </button>
                          <button
                            className="btn btn-outline"
                            style={{ padding: '6px 12px', fontSize: 12 }}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleManualDoseAction(med.qrCodeId, 'SKIPPED');
                            }}
                          >
                            Skip
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Clean Drug Info Sheet */}
              <div className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <span className="badge badge-green">
                    <ShieldCheck size={13} /> Verified Pack
                  </span>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    Batch {selectedMed.batchNumber} • Exp {selectedMed.expiryDate}
                  </span>
                </div>

                <h3 style={{ margin: '0 0 2px', fontSize: 18 }}>{selectedMed.name}</h3>
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 14 }}>
                  {selectedMed.composition}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13, lineHeight: 1.45 }}>
                  <div>
                    <div style={{ fontWeight: 700, color: 'var(--text)' }}>Uses</div>
                    <div style={{ color: 'var(--text-muted)' }}>{selectedMed.uses}</div>
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, color: 'var(--text)' }}>Dosage Guide</div>
                    <div style={{ color: 'var(--text-muted)' }}>
                      {selectedMed.dosageGuide.dose} • {selectedMed.dosageGuide.frequency} ({selectedMed.dosageGuide.timing})
                    </div>
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, color: 'var(--danger)' }}>Side Effects &amp; Warnings</div>
                    <div style={{ color: 'var(--text-muted)' }}>
                      {selectedMed.sideEffects} {selectedMed.warnings}
                    </div>
                  </div>
                  <div style={{ padding: 10, borderRadius: 10, background: 'var(--surface-alt)', fontSize: 12.5 }}>
                    <Info size={14} style={{ verticalAlign: 'middle', marginRight: 5, color: 'var(--primary)' }} />
                    <strong>Storage:</strong> {selectedMed.storage}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: SMART BOX */}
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

        {/* TAB 3: QR SCANNER */}
        {activeTab === 'qr' && (
          <QrScannerPanel linkedPacks={medicines} onScanPack={handleScanPack} />
        )}

        {/* TAB 4: CAREGIVER & DOCTOR REPORTS */}
        {activeTab === 'caregiver' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="grid-3">
              <div className="card">
                <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Patient</div>
                <div style={{ fontSize: 18, fontWeight: 800, marginTop: 4 }}>{patient.name}</div>
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{patient.phone}</div>
              </div>
              <div className="card">
                <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Caregiver</div>
                <div style={{ fontSize: 17, fontWeight: 800, marginTop: 4 }}>{patient.caregiverName}</div>
                <div style={{ fontSize: 12.5, color: 'var(--primary)' }}>{patient.caregiverPhone}</div>
              </div>
              <div className="card">
                <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Linked Doctor</div>
                <div style={{ fontSize: 15, fontWeight: 800, marginTop: 4 }}>
                  <Stethoscope size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                  {patient.linkedDoctor.name}
                </div>
                <div style={{ fontSize: 12, color: patient.linkedDoctor.consentGranted ? 'var(--success)' : 'var(--amber)' }}>
                  {patient.linkedDoctor.consentGranted ? '✓ Consent Granted' : 'Consent Paused'}
                </div>
              </div>
            </div>

            <div className="card">
              <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Dose History &amp; Weight Sensor Log</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {adherenceLog.map((log) => (
                  <div
                    key={log.id}
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                      padding: '10px 12px',
                      borderRadius: 12,
                      background: 'var(--surface-alt)',
                      fontSize: 13,
                    }}
                  >
                    <div>
                      <strong>{log.medicine}</strong> <span style={{ color: 'var(--text-muted)' }}>({log.cellId})</span>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {log.date} at {log.time} • {log.method}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ fontSize: 12, fontWeight: 600 }}>{log.remainingAfter} left</span>
                      <span className={`badge ${log.status === 'SKIPPED' ? 'badge-red' : 'badge-green'}`}>
                        {log.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="bottom-nav">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`bottom-nav-btn ${activeTab === tab.id ? 'active' : ''}`}
            >
              <Icon size={19} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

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
