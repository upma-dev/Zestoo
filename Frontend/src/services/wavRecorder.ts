export interface WavRecordingSession {
  stop: () => Promise<{
    base64Wav: string;
    durationSec: number;
    hadSpeech: boolean;
    peakLevel: number;
  }>;
  cancel: () => void;
}

function downsampleBuffer(buffer: Float32Array, inputRate: number, outputRate: number): Float32Array {
  if (outputRate >= inputRate) return buffer;
  const ratio = inputRate / outputRate;
  const newLength = Math.round(buffer.length / ratio);
  const result = new Float32Array(newLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < buffer.length; i++) {
      accum += buffer[i];
      count++;
    }
    result[offsetResult] = count > 0 ? accum / count : 0;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
}

function normalizePcmSamples(samples: Float32Array): {
  normalized: Float32Array;
  peakLevel: number;
} {
  if (samples.length === 0) return { normalized: samples, peakLevel: 0 };

  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    sum += samples[i];
  }
  const mean = sum / samples.length;

  let peakAbs = 0;
  const centered = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const val = samples[i] - mean;
    centered[i] = val;
    const abs = Math.abs(val);
    if (abs > peakAbs) peakAbs = abs;
  }

  if (peakAbs >= 0.0012 && peakAbs < 0.8) {
    const gain = Math.min(35, 0.85 / peakAbs);
    for (let i = 0; i < centered.length; i++) {
      centered[i] = Math.max(-0.98, Math.min(0.98, centered[i] * gain));
    }
  }

  return { normalized: centered, peakLevel: peakAbs };
}

function encodeWavBase64(samples: Float32Array, sampleRate: number): string {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, samples.length * 2, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export async function startWavRecorder(options: {
  onVolume?: (level0to100: number) => void;
  onAutoSilenceAfterSpeech?: () => void;
  silenceMs?: number;
  idleTimeoutMs?: number;
}): Promise<WavRecordingSession> {
  const silenceMs = options.silenceMs ?? 1100;
  const idleTimeoutMs = options.idleTimeoutMs ?? 7000;
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  if (ctx.state === 'suspended') {
    await ctx.resume();
  }

  const source = ctx.createMediaStreamSource(stream);
  // 2048 frames (~42ms) for snappy visualizer + fast auto-stop on silence
  const processor = ctx.createScriptProcessor(2048, 1, 1);
  const silentGain = ctx.createGain();
  silentGain.gain.value = 0;

  const chunks: Float32Array[] = [];
  let hadSpeech = false;
  let speechFrames = 0;
  let lastSpeechAt = 0;
  let noiseFloor = 2.5;
  let frameCount = 0;
  let autoTriggered = false;
  let stopped = false;
  const startedAt = Date.now();

  processor.onaudioprocess = (ev) => {
    if (stopped) return;
    const input = ev.inputBuffer.getChannelData(0);
    chunks.push(new Float32Array(input));

    let sumSq = 0;
    for (let i = 0; i < input.length; i++) {
      sumSq += input[i] * input[i];
    }
    const rms = Math.sqrt(sumSq / input.length);
    const level = Math.min(100, Math.round(rms * 950));
    options.onVolume?.(level);

    frameCount += 1;
    const now = Date.now();

    // Adaptive ambient noise floor over initial frames and quiet gaps
    if (frameCount <= 5) {
      noiseFloor = frameCount === 1 ? level : noiseFloor * 0.65 + level * 0.35;
    } else if (!hadSpeech && level < noiseFloor + 6) {
      noiseFloor = noiseFloor * 0.85 + level * 0.15;
    }

    const speechThreshold = Math.max(6, Math.min(26, noiseFloor * 1.9 + 4));

    if (level >= speechThreshold) {
      speechFrames += 1;
      if (speechFrames >= 2) {
        hadSpeech = true;
        lastSpeechAt = now;
      }
    } else if (!hadSpeech) {
      speechFrames = Math.max(0, speechFrames - 1);
    }

    if (!autoTriggered) {
      if (hadSpeech && now - lastSpeechAt >= silenceMs && now - startedAt >= 850) {
        autoTriggered = true;
        options.onAutoSilenceAfterSpeech?.();
      } else if (!hadSpeech && now - startedAt >= idleTimeoutMs) {
        autoTriggered = true;
        options.onAutoSilenceAfterSpeech?.();
      }
    }
  };

  source.connect(processor);
  processor.connect(silentGain);
  silentGain.connect(ctx.destination);

  const cleanupAudio = () => {
    if (stopped) return;
    stopped = true;
    try {
      processor.disconnect();
      source.disconnect();
      silentGain.disconnect();
    } catch {
      // Ignore
    }
    stream.getTracks().forEach((t) => t.stop());
    void ctx.close().catch(() => {});
  };

  return {
    stop: async () => {
      const durationSec = (Date.now() - startedAt) / 1000;
      const inputRate = ctx.sampleRate;
      cleanupAudio();

      const totalLen = chunks.reduce((s, c) => s + c.length, 0);
      const merged = new Float32Array(totalLen);
      let offset = 0;
      for (const c of chunks) {
        merged.set(c, offset);
        offset += c.length;
      }
      const resampled = downsampleBuffer(merged, inputRate, 16000);
      const { normalized, peakLevel } = normalizePcmSamples(resampled);
      const base64Wav = encodeWavBase64(normalized, 16000);
      return { base64Wav, durationSec, hadSpeech, peakLevel };
    },
    cancel: () => {
      cleanupAudio();
    },
  };
}
