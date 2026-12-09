import { API_BASE_URL } from '../config/env';

let activeAudioEl: HTMLAudioElement | null = null;
let speechSessionId = 0;

function speakViaBrowserFallback(text: string, sessionId: number, onEnd?: () => void): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    if (sessionId === speechSessionId) onEnd?.();
    return;
  }

  let finished = false;
  let fallbackTimer: number | null = null;
  const finishOnce = () => {
    if (finished) return;
    finished = true;
    if (fallbackTimer !== null) {
      window.clearTimeout(fallbackTimer);
      fallbackTimer = null;
    }
    if (sessionId === speechSessionId) {
      onEnd?.();
    }
  };

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const voices = window.speechSynthesis.getVoices();
    const preferredVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith('hi-in')) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('en-in')) ||
      voices.find((v) => v.name.toLowerCase().includes('india')) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('en'));

    if (preferredVoice) {
      utterance.voice = preferredVoice;
      utterance.lang = preferredVoice.lang;
    } else {
      utterance.lang = 'en-IN';
    }

    utterance.rate = 1.02;
    utterance.pitch = 1.03;
    if (onEnd) {
      utterance.onend = () => finishOnce();
      utterance.onerror = () => finishOnce();
      const approxMs = Math.min(18000, Math.max(2200, text.length * 72));
      fallbackTimer = window.setTimeout(finishOnce, approxMs);
    }

    window.speechSynthesis.speak(utterance);
  } catch {
    finishOnce();
  }
}

export function speakAnnouncement(text: string, onEnd?: () => void): void {
  if (typeof window === 'undefined') {
    onEnd?.();
    return;
  }

  stopSpeaking();
  const currentSession = speechSessionId;
  const cleanedText = String(text || '').trim();
  if (!cleanedText) {
    onEnd?.();
    return;
  }

  // Try Natural Indian Hindi Neural/Google TTS via Backend first so Hindi & Hinglish sound crystal clear
  try {
    const ttsUrl = `${API_BASE_URL}/food/orders/voice-tts?text=${encodeURIComponent(
      cleanedText
    )}&lang=hi`;
    const audio = new Audio(ttsUrl);
    activeAudioEl = audio;

    let done = false;
    let safetyTimer: number | null = null;
    const clearAudioHandlers = () => {
      if (safetyTimer !== null) {
        window.clearTimeout(safetyTimer);
        safetyTimer = null;
      }
      audio.onended = null;
      audio.onerror = null;
    };

    audio.onended = () => {
      if (done) return;
      done = true;
      clearAudioHandlers();
      if (activeAudioEl === audio) activeAudioEl = null;
      if (currentSession === speechSessionId) {
        onEnd?.();
      }
    };

    audio.onerror = () => {
      if (done) return;
      done = true;
      clearAudioHandlers();
      if (activeAudioEl === audio) activeAudioEl = null;
      if (currentSession === speechSessionId) {
        speakViaBrowserFallback(cleanedText, currentSession, onEnd);
      }
    };

    const maxWaitMs = Math.min(24000, Math.max(4000, cleanedText.length * 85));
    safetyTimer = window.setTimeout(() => {
      if (done) return;
      done = true;
      clearAudioHandlers();
      if (activeAudioEl === audio) activeAudioEl = null;
      if (currentSession === speechSessionId) {
        onEnd?.();
      }
    }, maxWaitMs);

    void audio.play().catch(() => {
      if (done) return;
      done = true;
      clearAudioHandlers();
      if (activeAudioEl === audio) activeAudioEl = null;
      if (currentSession === speechSessionId) {
        speakViaBrowserFallback(cleanedText, currentSession, onEnd);
      }
    });
    return;
  } catch {
    speakViaBrowserFallback(cleanedText, currentSession, onEnd);
  }
}

export function stopSpeaking(): void {
  speechSessionId += 1;
  if (activeAudioEl) {
    try {
      activeAudioEl.onended = null;
      activeAudioEl.onerror = null;
      activeAudioEl.pause();
      activeAudioEl.src = '';
    } catch {
      // Ignore
    }
    activeAudioEl = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export function playOrderChime(): void {
  if (typeof window === 'undefined') return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.11, now + idx * 0.08 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.08 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.3);
    });
  } catch {
    // Ignore audio context block in headless or restricted environments
  }
}
