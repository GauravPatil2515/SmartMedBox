import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellRing,
  Bluetooth,
  CheckCircle2,
  Clock,
  Info,
  Moon,
  Package,
  Pill,
  QrCode,
  RotateCcw,
  Search,
  ShieldCheck,
  SkipForward,
  Sparkles,
  Star,
  Stethoscope,
  Sun,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { INITIAL_ADHERENCE_LOG, INITIAL_PATIENT, QR_PACK_CATALOG } from './data/mockDatabase';
import { playSuccessChime, startMedicationAlarm, stopMedicationAlarm } from './utils/alarmAudio';
import SmartBox3DView from './components/SmartBox3DView';
import QrScannerPanel from './components/QrScannerPanel';
import AuthOnboardingModal from './components/AuthOnboardingModal';

const STORAGE_KEY = 'smartmedbox_app_state_v2';

const TABS = [
  { id: 'dashboard', label: 'Home', icon: Pill },
  { id: 'smartbox', label: 'Smart Box', icon: Package },
  { id: 'qr', label: 'Scan QR', icon: QrCode },
  { id: 'caregiver', label: 'Care', icon: Users },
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
  const [searchQuery, setSearchQuery] = useState('');
  const [timeFilter, setTimeFilter] = useState('all');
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
      setToastMessage(`Verified ${QR_PACK_CATALOG[id].name} • Batch ${QR_PACK_CATALOG[id].batchNumber}`);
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

  const filteredMedicines = useMemo(() => {
    return medicines.filter((m) => {
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.brandName.toLowerCase().includes(q) ||
        m.batchNumber.toLowerCase().includes(q);
      if (!matchesSearch) return false;
      if (timeFilter === 'morning') return m.dosageGuide.timing.includes('AM');
      if (timeFilter === 'evening') return m.dosageGuide.timing.includes('PM');
      if (timeFilter === 'weekly') return m.dosageGuide.frequency.toLowerCase().includes('weekly');
      return true;
    });
  }, [medicines, searchQuery, timeFilter]);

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
    setToastMessage(`Snoozed ${med?.name || 'dose'} until ${target}`);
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
      status === 'TAKEN' ? 'App Confirmation' : 'Skipped',
      nextQty
    );
    if (status === 'TAKEN') playSuccessChime();
    setToastMessage(
      status === 'TAKEN'
        ? `${medObj.name} logged as taken (${nextQty} left)`
        : `${medObj.name} marked skipped`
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
    appendLog(medObj, 'TAKEN', `Smart Box Weight (-${deltaG} g)`, nextQty);
    playSuccessChime();
    setToastMessage(`Smart Box: -${deltaG}g in ${medObj.cellId} • ${nextQty} tablets remaining`);
  };

  const handleRefillCell = (medId) => {
    setMedicines((prev) =>
      prev.map((m) => (m.qrCodeId === medId ? { ...m, remainingQty: m.dispensedQty } : m))
    );
    setToastMessage('Pack refilled and cell weight recalibrated.');
  };

  const handleScanPack = (qrCodeId) => {
    setSelectedMedId(qrCodeId);
    setToastMessage(`Verified & linked ${QR_PACK_CATALOG[qrCodeId].name}`);
  };

  const handleReset = () => {
    stopMedicationAlarm();
    setActiveAlarmMedId(null);
    setSnoozedUntil(null);
    setPatient(INITIAL_PATIENT);
    setMedicines(Object.values(QR_PACK_CATALOG));
    setAdherenceLog(INITIAL_ADHERENCE_LOG);
    localStorage.removeItem(STORAGE_KEY);
    setToastMessage('Medication schedule reset to 30/30 tablets.');
  };

  const activeAlarmMed = medicines.find((m) => m.qrCodeId === activeAlarmMedId);
  const primaryMed = medicines[0];
  const initials = patient.name
    .split(' ')
    .map((n) => n[0])
    .slice(0, 2)
    .join('');

  return (
    <div className="app-shell">
      <main className="app-main">
        {/* Modern Greeting Header (Dribbble Style) */}
        <header
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 18,
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              onClick={() => setShowAuthModal(true)}
              style={{
                width: 46,
                height: 46,
                borderRadius: '50%',
                border: '2px solid #fff',
                background: 'var(--primary-grad)',
                color: '#fff',
                fontWeight: 800,
                fontSize: 15,
                boxShadow: '0 6px 16px rgba(68, 97, 242, 0.25)',
              }}
              title="Profile & Doctor Settings"
            >
              {initials}
            </button>
            <div>
              <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--text)' }}>
                Hi, {patient.name.split(' ')[0]}
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)', fontWeight: 500 }}>
                {bleConnected ? 'Smart Box Connected • BLE' : 'Smart Box Offline'}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              className="icon-circle"
              onClick={() =>
                activeAlarmMedId
                  ? stopMedicationAlarm() || setActiveAlarmMedId(null)
                  : handleTriggerAlarm('GLM-2026-412')
              }
              title={activeAlarmMedId ? 'Silence Alarm' : 'Test Reminder Alarm'}
              style={
                activeAlarmMedId
                  ? { background: '#fef2f2', color: '#ef4444', borderColor: '#fecaca' }
                  : undefined
              }
            >
              {activeAlarmMedId ? <VolumeX size={18} /> : <Bell size={18} />}
            </button>
            <button className="icon-circle" onClick={handleReset} title="Reset Schedule">
              <RotateCcw size={17} />
            </button>
          </div>
        </header>

        {/* Active Alarm Banner */}
        {activeAlarmMed && (
          <div
            className="card alarm-pulse"
            style={{
              marginBottom: 18,
              background: '#fef2f2',
              border: '1.5px solid #fca5a5',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 14,
                  background: '#fee2e2',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#dc2626',
                }}
              >
                <Volume2 size={22} />
              </div>
              <div>
                <div style={{ fontWeight: 800, fontSize: 15, color: '#991b1b' }}>
                  Reminder: {activeAlarmMed.name} ({activeAlarmMed.dosageGuide.dose})
                </div>
                <div style={{ fontSize: 12.5, color: '#b91c1c' }}>
                  {activeAlarmMed.dosageGuide.timing} • {activeAlarmMed.cellId} LED active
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
              padding: '11px 16px',
              borderRadius: 14,
              background: '#15192c',
              color: '#fff',
              fontSize: 13,
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <span>✓ {toastMessage}</span>
            {snoozedUntil && <span className="badge badge-amber">Snoozed {snoozedUntil}</span>}
          </div>
        )}

        {/* TAB 1: HOME */}
        {activeTab === 'dashboard' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {/* Search & Quick Filter Row */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
              <div className="search-box" style={{ flex: 1, minWidth: 240 }}>
                <Search size={17} color="#7c859d" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search medicine, batch, or schedule..."
                />
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {[
                  { id: 'all', label: 'All Meds', icon: Sparkles },
                  { id: 'morning', label: 'Morning', icon: Sun },
                  { id: 'evening', label: 'Evening', icon: Moon },
                  { id: 'weekly', label: 'Weekly', icon: Clock },
                ].map((f) => {
                  const FIcon = f.icon;
                  const active = timeFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      onClick={() => setTimeFilter(f.id)}
                      className={`btn ${active ? 'btn-primary' : 'btn-outline'}`}
                      style={{ padding: '9px 14px', fontSize: 12.5 }}
                    >
                      <FIcon size={14} /> {f.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Hero Blue Gradient Card (Dribbble Featured Card) */}
            <div className="hero-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 14 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                    <span className="badge badge-glass">
                      <Star size={12} fill="#fbbf24" color="#fbbf24" /> {adherenceRate}% Adherence
                    </span>
                    <span className="badge badge-glass">
                      <Bluetooth size={12} /> {primaryMed.cellId} • {((primaryMed.remainingQty * primaryMed.tabletWeightMg) / 1000).toFixed(2)} g
                    </span>
                  </div>
                  <div style={{ fontSize: 13, opacity: 0.85, fontWeight: 600 }}>Next Scheduled Dose</div>
                  <h2 style={{ margin: '4px 0 6px', fontSize: 28, fontWeight: 800, letterSpacing: '-0.02em' }}>
                    {primaryMed.name}
                  </h2>
                  <div style={{ fontSize: 13.5, opacity: 0.92 }}>
                    {primaryMed.dosageGuide.timing} • <strong>{primaryMed.remainingQty}</strong> of {primaryMed.dispensedQty} tablets remaining
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'flex-end' }}>
                  <button className="btn btn-white" onClick={() => handleSimulateBoxRemoval(primaryMed.qrCodeId)}>
                    <Package size={15} /> Log Box Dose (-1)
                  </button>
                  <button
                    className="btn"
                    style={{ background: 'rgba(255,255,255,0.18)', color: '#fff' }}
                    onClick={() => handleTriggerAlarm(primaryMed.qrCodeId)}
                  >
                    <BellRing size={15} /> Trigger Alarm
                  </button>
                </div>
              </div>
            </div>

            {/* Medicines & Drug Monograph */}
            <div className="grid-2">
              <div className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                  <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>Active Prescriptions</h3>
                  <span style={{ fontSize: 12.5, color: 'var(--text-muted)', fontWeight: 600 }}>
                    {filteredMedicines.length} packs
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {filteredMedicines.map((med) => {
                    const isSelected = selectedMedId === med.qrCodeId;
                    return (
                      <div
                        key={med.qrCodeId}
                        onClick={() => setSelectedMedId(med.qrCodeId)}
                        style={{
                          padding: 14,
                          borderRadius: 18,
                          border: isSelected ? '1.5px solid var(--primary)' : '1px solid var(--border)',
                          background: isSelected ? 'var(--primary-soft)' : 'var(--surface-soft)',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                            <div
                              style={{
                                width: 40,
                                height: 40,
                                borderRadius: 12,
                                background: '#fff',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: 'var(--primary)',
                                boxShadow: '0 2px 8px rgba(21,25,44,0.05)',
                              }}
                            >
                              <Pill size={19} />
                            </div>
                            <div>
                              <div style={{ fontWeight: 700, fontSize: 14.5 }}>{med.name}</div>
                              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                                {med.dosageGuide.timing}
                              </div>
                            </div>
                          </div>
                          <span className="badge badge-blue">
                            {med.remainingQty}/{med.dispensedQty}
                          </span>
                        </div>

                        <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                          <button
                            className="btn btn-primary"
                            style={{ padding: '7px 14px', fontSize: 12 }}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleManualDoseAction(med.qrCodeId, 'TAKEN');
                            }}
                          >
                            <CheckCircle2 size={14} /> Take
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
                    );
                  })}
                </div>
              </div>

              {/* Drug Info Sheet */}
              <div className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <span className="badge badge-green">
                    <ShieldCheck size={13} /> Authentic Pack
                  </span>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>
                    Batch {selectedMed.batchNumber} • Exp {selectedMed.expiryDate}
                  </span>
                </div>

                <h3 style={{ margin: '0 0 3px', fontSize: 19, fontWeight: 800 }}>{selectedMed.name}</h3>
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 16 }}>
                  {selectedMed.composition} • {selectedMed.manufacturer}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13, lineHeight: 1.5 }}>
                  <div>
                    <div style={{ fontWeight: 700, marginBottom: 2 }}>Uses</div>
                    <div style={{ color: 'var(--text-muted)' }}>{selectedMed.uses}</div>
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, marginBottom: 2 }}>Dosage Guide</div>
                    <div style={{ color: 'var(--text-muted)' }}>
                      {selectedMed.dosageGuide.dose} • {selectedMed.dosageGuide.frequency} ({selectedMed.dosageGuide.timing})
                    </div>
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, color: 'var(--danger)', marginBottom: 2 }}>Side Effects &amp; Warnings</div>
                    <div style={{ color: 'var(--text-muted)' }}>
                      {selectedMed.sideEffects} {selectedMed.warnings}
                    </div>
                  </div>
                  <div style={{ padding: 12, borderRadius: 14, background: 'var(--surface-soft)', fontSize: 12.5 }}>
                    <Info size={14} style={{ verticalAlign: 'middle', marginRight: 6, color: 'var(--primary)' }} />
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

        {/* TAB 4: CAREGIVER & DOCTOR */}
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
                <div style={{ fontSize: 12.5, color: 'var(--primary)', fontWeight: 600 }}>{patient.caregiverPhone}</div>
              </div>
              <div className="card">
                <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Linked Physician</div>
                <div style={{ fontSize: 15, fontWeight: 800, marginTop: 4 }}>
                  <Stethoscope size={14} style={{ verticalAlign: 'middle', marginRight: 5, color: 'var(--primary)' }} />
                  {patient.linkedDoctor.name}
                </div>
                <div style={{ fontSize: 12, color: patient.linkedDoctor.consentGranted ? 'var(--success)' : 'var(--amber)', fontWeight: 600 }}>
                  {patient.linkedDoctor.consentGranted ? '✓ Live Sharing Active' : 'Sharing Paused'}
                </div>
              </div>
            </div>

            <div className="card">
              <h3 style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 800 }}>Adherence &amp; Box Sensor History</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {adherenceLog.map((log) => (
                  <div
                    key={log.id}
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                      padding: '12px 14px',
                      borderRadius: 14,
                      background: 'var(--surface-soft)',
                      fontSize: 13,
                    }}
                  >
                    <div>
                      <strong>{log.medicine}</strong>{' '}
                      <span style={{ color: 'var(--text-muted)' }}>• {log.cellId}</span>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                        {log.date} at {log.time} • {log.method}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ fontSize: 12, fontWeight: 700 }}>{log.remainingAfter} left</span>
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

      {/* Floating Capsule Navigation Bar (Dribbble Style) */}
      <div className="floating-nav-wrap">
        <nav className="floating-nav">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`floating-nav-btn ${active ? 'active' : ''}`}
              >
                <Icon size={18} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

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
