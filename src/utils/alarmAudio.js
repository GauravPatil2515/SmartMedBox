// Loud, reliable Web Audio API + Speech Synthesis alarm engine for SmartMedBox
let audioCtx = null;
let alarmInterval = null;

function ensureAudioContext() {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      audioCtx = new AudioCtx();
    }
  }
  return audioCtx;
}

export async function unlockAlarmAudio() {
  const ctx = ensureAudioContext();
  if (ctx && ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      // ignore
    }
  }
  return ctx;
}

export async function playTone(freq = 880, duration = 0.22, type = 'triangle', volume = 0.5) {
  const ctx = await unlockAlarmAudio();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(0.01, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(volume, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration + 0.02);
  } catch {
    // ignore audio errors
  }
}

export function playSuccessChime() {
  playTone(587.33, 0.14, 'triangle', 0.42);
  setTimeout(() => playTone(880, 0.24, 'triangle', 0.48), 120);
}

export function speakReminder(medicineName = 'your medication', dose = '') {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const msg = new SpeechSynthesisUtterance(
      `Medication reminder. Please take ${medicineName} ${dose}`.trim()
    );
    msg.lang = 'en-US';
    msg.rate = 0.95;
    msg.volume = 1;
    window.speechSynthesis.speak(msg);
  } catch {
    // ignore
  }
}

export async function startMedicationAlarm(medicineName = '', dose = '', withVoice = true) {
  stopMedicationAlarm();
  await unlockAlarmAudio();

  const pulse = () => {
    playTone(987.77, 0.18, 'triangle', 0.55);
    setTimeout(() => playTone(1318.51, 0.18, 'triangle', 0.55), 200);
    setTimeout(() => playTone(1567.98, 0.26, 'triangle', 0.55), 400);
  };

  pulse();
  if (withVoice && medicineName) {
    setTimeout(() => speakReminder(medicineName, dose), 700);
  }
  alarmInterval = setInterval(pulse, 1800);
}

export function stopMedicationAlarm() {
  if (alarmInterval) {
    clearInterval(alarmInterval);
    alarmInterval = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}
