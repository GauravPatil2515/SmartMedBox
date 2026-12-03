import React, { useState } from 'react';
import { BellRing, Clock, Volume2, CheckCircle2, X } from 'lucide-react';
import { playTone, speakReminder, unlockAlarmAudio } from '../utils/alarmAudio';

function toTimeInputValue(date) {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export default function AlarmSchedulerModal({
  medicines,
  initialMedId,
  onScheduleAlarm,
  onRingNow,
  onClose,
}) {
  const [medId, setMedId] = useState(initialMedId || medicines[0]?.qrCodeId || 'GLM-2026-412');
  const defaultFuture = new Date(Date.now() + 60000);
  const [timeStr, setTimeStr] = useState(toTimeInputValue(defaultFuture));
  const [withVoice, setWithVoice] = useState(true);

  const selectedMed = medicines.find((m) => m.qrCodeId === medId) || medicines[0];

  const handleQuickCountdown = async (seconds) => {
    await unlockAlarmAudio();
    const targetMs = Date.now() + seconds * 1000;
    onScheduleAlarm({
      medId,
      targetMs,
      withVoice,
      label: `in ${seconds}s`,
    });
    onClose();
  };

  const handleSaveTime = async (e) => {
    e.preventDefault();
    await unlockAlarmAudio();
    const [hh, mm] = timeStr.split(':').map(Number);
    const target = new Date();
    target.setHours(hh, mm, 0, 0);
    if (target.getTime() <= Date.now()) {
      target.setDate(target.getDate() + 1);
    }
    onScheduleAlarm({
      medId,
      targetMs: target.getTime(),
      withVoice,
      label: target.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    });
    onClose();
  };

  const handleTestSound = async () => {
    await unlockAlarmAudio();
    playTone(1046.5, 0.22, 'triangle', 0.55);
    setTimeout(() => playTone(1318.51, 0.28, 'triangle', 0.55), 220);
    if (withVoice && selectedMed) {
      setTimeout(() => speakReminder(selectedMed.name, selectedMed.dosageGuide.dose), 520);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.55)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        zIndex: 1000,
      }}
    >
      <div className="card animate-in" style={{ maxWidth: 460, width: '100%', padding: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <span className="badge badge-amber">
            <BellRing size={13} /> SCHEDULE MEDICATION ALARM
          </span>
          <button className="icon-circle" style={{ width: 32, height: 32 }} onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <h2 style={{ margin: '0 0 6px', fontSize: 20 }}>Set Reminder Alarm</h2>
        <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--text-muted)' }}>
          Pick a scheduled time or set a quick countdown so the alarm rings live with sound &amp; LED alert.
        </p>

        <form onSubmit={handleSaveTime} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)' }}>Medicine</label>
            <select
              value={medId}
              onChange={(e) => setMedId(e.target.value)}
              style={{ width: '100%', padding: '10px 12px', borderRadius: 12, border: '1px solid var(--border)', marginTop: 4, fontSize: 13.5 }}
            >
              {medicines.map((m) => (
                <option key={m.qrCodeId} value={m.qrCodeId}>
                  {m.name} ({m.cellId} • {m.dosageGuide.timing})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)' }}>Exact Alarm Time</label>
            <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
              <input
                type="time"
                value={timeStr}
                onChange={(e) => setTimeStr(e.target.value)}
                style={{ flex: 1, padding: '10px 12px', borderRadius: 12, border: '1px solid var(--border)', fontSize: 14 }}
              />
              <button type="submit" className="btn btn-primary">
                <CheckCircle2 size={15} /> Set Time
              </button>
            </div>
          </div>

          {/* Quick Countdown Triggers for Easy Live Demo */}
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 6 }}>
              Quick Trigger (Live Demo)
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-outline" onClick={() => handleQuickCountdown(5)}>
                <Clock size={14} /> Ring in 5s
              </button>
              <button type="button" className="btn btn-outline" onClick={() => handleQuickCountdown(15)}>
                <Clock size={14} /> Ring in 15s
              </button>
              <button
                type="button"
                className="btn btn-amber"
                onClick={() => {
                  onRingNow(medId, withVoice);
                  onClose();
                }}
              >
                <BellRing size={14} /> Ring Now
              </button>
            </div>
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={withVoice}
              onChange={(e) => setWithVoice(e.target.checked)}
            />
            <span>Speak medicine reminder aloud when alarm rings</span>
          </label>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border)', paddingTop: 12 }}>
            <button type="button" className="btn btn-outline" onClick={handleTestSound}>
              <Volume2 size={15} /> Test Speaker Sound
            </button>
            <button type="button" className="btn btn-outline" onClick={onClose}>
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
