export type MascotMood =
  | 'happy'
  | 'curious'
  | 'thinking'
  | 'excited'
  | 'wink'
  | 'sleepy'
  | 'surprised'
  | 'proud';

export interface MascotEventDetail {
  mood: MascotMood;
  message?: string;
  speak?: boolean;
}

export function emitMascotEvent(detail: MascotEventDetail) {
  window.dispatchEvent(new CustomEvent<MascotEventDetail>('ranah-mascot', { detail }));
}

let audioCtx: AudioContext | null = null;

function getAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as any).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/** Plays gentle, organic kalimba/chime sound effects matching mascot mood (100% offline Web Audio API). */
export function playMascotSound(mood: MascotMood) {
  const ctx = getAudioCtx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const playTone = (freq: number, start: number, dur: number, vol = 0.09, type: OscillatorType = 'sine') => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.exponentialRampToValueAtTime(vol, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  };

  switch (mood) {
    case 'happy':
    case 'wink':
      playTone(783.99, now, 0.12, 0.08);       // G5 (music-box bright)
      playTone(1046.5, now + 0.08, 0.16, 0.08); // C6
      break;
    case 'excited':
    case 'proud':
      playTone(783.99, now, 0.10, 0.08);
      playTone(987.77, now + 0.07, 0.10, 0.08);
      playTone(1174.66, now + 0.14, 0.12, 0.09);
      playTone(1567.98, now + 0.21, 0.22, 0.08);
      break;
    case 'curious':
      playTone(659.25, now, 0.10, 0.07, 'triangle');
      playTone(880.0, now + 0.09, 0.16, 0.07, 'triangle');
      break;
    case 'thinking':
      playTone(587.33, now, 0.13, 0.06);
      playTone(739.99, now + 0.12, 0.14, 0.06);
      break;
    case 'surprised':
      playTone(880.0, now, 0.07, 0.08);
      playTone(1318.51, now + 0.06, 0.14, 0.07);
      break;
    case 'sleepy':
      playTone(523.25, now, 0.22, 0.05);
      playTone(440.0, now + 0.18, 0.30, 0.05);
      break;
  }
}

/** Playful crunchy "nyam-nyam" chomp sound effect when Tunas playfully nibbles text! */
export function playChompSound() {
  const ctx = getAudioCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  [0, 0.22, 0.44].forEach((offset) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320, now + offset);
    osc.frequency.exponentialRampToValueAtTime(110, now + offset + 0.09);
    gain.gain.setValueAtTime(0.001, now + offset);
    gain.gain.exponentialRampToValueAtTime(0.14, now + offset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + offset);
    osc.stop(now + offset + 0.12);
  });
}

let cachedVoices: SpeechSynthesisVoice[] = [];
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  const loadVoices = () => {
    cachedVoices = window.speechSynthesis.getVoices();
  };
  loadVoices();
  window.speechSynthesis.onvoiceschanged = loadVoices;
}

let activeAudio: HTMLAudioElement | null = null;
let activeAudioUrl: string | null = null;

/**
 * Cute, expressive childlike Indonesian voice:
 * Primary: Neural TTS via /api/v1/tts (id-ID-GadisNeural with +52Hz childlike pitch + lively cadence).
 * Fallback: Browser Web Speech API if offline.
 */
export function speakIndonesian(
  text: string,
  callbacks?: { onStart?: () => void; onEnd?: () => void }
) {
  if (typeof window === 'undefined') {
    callbacks?.onEnd?.();
    return;
  }

  // Stop any currently playing voice cleanly
  if (activeAudio) {
    activeAudio.pause();
    activeAudio = null;
  }
  if (activeAudioUrl) {
    URL.revokeObjectURL(activeAudioUrl);
    activeAudioUrl = null;
  }
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }

  const fallbackBrowserTTS = () => {
    if (!('speechSynthesis' in window)) {
      callbacks?.onEnd?.();
      return;
    }
    try {
      const synth = window.speechSynthesis;
      synth.resume();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'id-ID';
      utter.rate = 1.15;
      utter.pitch = 1.8;
      utter.volume = 1.0;
      const voices = cachedVoices.length ? cachedVoices : synth.getVoices();
      const preferred =
        voices.find((v) => /gadis|damayanti|google.*indonesia/i.test(v.name)) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('id')) ||
        voices[0];
      if (preferred) utter.voice = preferred;
      utter.onstart = () => callbacks?.onStart?.();
      utter.onend = () => callbacks?.onEnd?.();
      utter.onerror = () => callbacks?.onEnd?.();
      synth.speak(utter);
    } catch {
      callbacks?.onEnd?.();
    }
  };

  fetch('/api/v1/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  })
    .then((res) => {
      if (!res.ok) throw new Error('TTS HTTP error');
      return res.blob();
    })
    .then((blob) => {
      const url = URL.createObjectURL(blob);
      activeAudioUrl = url;
      const audio = new Audio(url);
      // Slight cheerful playback speed with pitch preserved naturally
      audio.playbackRate = 1.04;
      activeAudio = audio;
      audio.onplay = () => callbacks?.onStart?.();
      audio.onended = () => {
        callbacks?.onEnd?.();
        if (activeAudioUrl === url) {
          URL.revokeObjectURL(url);
          activeAudioUrl = null;
        }
      };
      audio.onerror = () => fallbackBrowserTTS();
      audio.play().catch(() => fallbackBrowserTTS());
    })
    .catch(() => fallbackBrowserTTS());
}
