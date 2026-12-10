import json
import re
import sys
import time
import wave
import av
import numpy as np
from faster_whisper import WhisperModel

import utils.transport
import utils.session
# Load Whisper base (int8 CPU) once and keep warm for sub-second food & Hinglish STT
model = WhisperModel("base", device="cpu", compute_type="int8", cpu_threads=4)
sys.stdout.write(json.dumps({"ready": True}) + "\n")
sys.stdout.flush()

ORDER_PROMPT = (
    "Hinglish or English food order for Zestoo: "
    "ek, do, teen, char, aur, chahiye, order karo, "
    "Paneer Tikka Pizza, Paneer Pizza, Hyderabadi Dum Biryani, Crispy Smash Burger Combo, "
    "Crispy Masala Dosa, Tandoori Momos, Iced Caramel Cold Coffee, "
    "Smoky Paneer Kulcha Thali, Idli Vada, Mango, Milk and Bread, Chips, Cola, "
    "Samosa, Chowmein, Pasta, Pizza Hut, Dominos, Haldiram, "
    "hello, namaste, menu mein kya hai, mera order kahan hai."
)

CONFIRM_PROMPT = (
    "Short Hinglish or English confirmation reply: "
    "Haan, Han, Yes, Confirm, Ok, Kar do, Order karo, "
    "Nahi, Na, No, Cancel, Mat karo, Ruko."
)

SILENCE_HALLUCINATIONS = {
    "thank you",
    "thanks for watching",
    "thank you for watching",
    "you",
    "bye",
    "subtitles by",
}


def collapse_repeats(text: str) -> str:
    # Collapse pathological 3+ consecutive identical word/phrase repetitions if any ever occur
    cleaned = re.sub(r"\b(\w+(?:[\s,]+\w+){0,2})(?:[\s,]+\1){2,}\b", r"\1", text, flags=re.IGNORECASE)
    return re.sub(r"\s+", " ", cleaned).strip(" ,")


def load_audio_16k_mono(file_path: str) -> np.ndarray:
    if file_path.lower().endswith(".wav"):
        try:
            with wave.open(file_path, "rb") as wf:
                if wf.getnchannels() == 1 and wf.getframerate() == 16000 and wf.getsampwidth() == 2:
                    raw = wf.readframes(wf.getnframes())
                    return np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
        except Exception:
            pass

    resampler = av.audio.resampler.AudioResampler(format="flt", layout="mono", rate=16000)
    chunks = []
    with av.open(file_path) as container:
        for frame in container.decode(audio=0):
            for out_frame in resampler.resample(frame):
                chunks.append(out_frame.to_ndarray().reshape(-1))
        for out_frame in resampler.resample(None):
            chunks.append(out_frame.to_ndarray().reshape(-1))
    if not chunks:
        return np.zeros(0, dtype=np.float32)
    return np.concatenate(chunks).astype(np.float32)


for raw_line in sys.stdin:
    line = raw_line.strip()
    if not line:
        continue
    req_id = ""
    try:
        req = json.loads(line)
        req_id = str(req.get("id", ""))
        wav_path = req.get("wavPath", "")
        mode = req.get("mode", "order")
        custom_prompt = req.get("prompt")

        started = time.time()
        audio_np = load_audio_16k_mono(wav_path)
        if audio_np.size < 800:
            sys.stdout.write(json.dumps({"id": req_id, "transcript": "", "ms": 0}) + "\n")
            sys.stdout.flush()
            continue

        prompt = custom_prompt or (CONFIRM_PROMPT if mode == "confirm" else ORDER_PROMPT)
        # Lock language='en' so Hinglish words never drift into 98 unrelated languages, with Silero VAD + repeat guard
        segments, info = model.transcribe(
            audio_np,
            language="en",
            beam_size=2,
            best_of=1,
            temperature=0.0,
            initial_prompt=prompt,
            vad_filter=True,
            vad_parameters=dict(min_silence_duration_ms=280, speech_pad_ms=220),
            repetition_penalty=1.25,
            no_repeat_ngram_size=3,
            condition_on_previous_text=False,
            no_speech_threshold=0.72,
            log_prob_threshold=-1.3,
        )

        texts = []
        for seg in segments:
            t = (seg.text or "").strip()
            if not t:
                continue
            low = t.lower().strip(".!? ")
            if seg.no_speech_prob > 0.65 and (low in SILENCE_HALLUCINATIONS or seg.avg_logprob < -1.1):
                continue
            texts.append(t)

        transcript = collapse_repeats(" ".join(texts).strip())
        elapsed_ms = int((time.time() - started) * 1000)
        sys.stdout.write(
            json.dumps(
                {
                    "id": req_id,
                    "transcript": transcript,
                    "language": getattr(info, "language", "en"),
                    "ms": elapsed_ms,
                }
            )
            + "\n"
        )
        sys.stdout.flush()
    except Exception as exc:
        sys.stdout.write(json.dumps({"id": req_id, "transcript": "", "error": str(exc)}) + "\n")
        sys.stdout.flush()
