import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { ENV } from '../../../config/env.js';
import { readDb } from '../../../utils/dbStore.js';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WHISPER_WORKER_PATH = path.join(__dirname, 'whisperWorker.py');

let whisperProc = null;
let whisperReadyPromise = null;
const whisperPending = new Map();
let whisperReqSeq = 0;

function ensureWhisperWorker() {
  if (whisperProc && !whisperProc.killed && whisperReadyPromise) {
    return whisperReadyPromise;
  }
  if (!fs.existsSync(WHISPER_WORKER_PATH)) {
    return Promise.reject(new Error('whisperWorker.py missing'));
  }

  whisperReadyPromise = new Promise((resolveReady, rejectReady) => {
    const proc = spawn('python', ['-u', WHISPER_WORKER_PATH], {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });
    whisperProc = proc;
    let settledReady = false;

    const startupTimer = setTimeout(() => {
      if (!settledReady) {
        settledReady = true;
        rejectReady(new Error('Whisper startup timeout'));
      }
    }, 25000);

    const rl = readline.createInterface({ input: proc.stdout });
    rl.on('line', (line) => {
      const trimmed = String(line || '').trim();
      if (!trimmed) return;
      try {
        const msg = JSON.parse(trimmed);
        if (msg.ready) {
          if (!settledReady) {
            settledReady = true;
            clearTimeout(startupTimer);
            resolveReady(proc);
          }
          return;
        }
        if (msg.id && whisperPending.has(msg.id)) {
          const pending = whisperPending.get(msg.id);
          whisperPending.delete(msg.id);
          clearTimeout(pending.timer);
          pending.resolve(msg);
        }
      } catch {
        // Ignore non-JSON log lines
      }
    });

    const onWorkerStop = (reason) => {
      clearTimeout(startupTimer);
      if (whisperProc === proc) {
        whisperProc = null;
        whisperReadyPromise = null;
      }
      if (!settledReady) {
        settledReady = true;
        rejectReady(new Error(reason || 'Whisper worker exited'));
      }
      for (const [id, pending] of whisperPending.entries()) {
        clearTimeout(pending.timer);
        pending.reject(new Error(reason || 'Whisper worker stopped'));
        whisperPending.delete(id);
      }
    };

    proc.once('error', (err) => onWorkerStop(err?.message));
    proc.once('exit', (code) => onWorkerStop(`Whisper exited with code ${code}`));
  });

  return whisperReadyPromise;
}

// Warm up Whisper cleanly in background on server start
setTimeout(() => {
  ensureWhisperWorker().catch(() => {});
}, 400);

function buildWhisperPrompt(mode = 'order') {
  if (mode === 'confirm') {
    return 'Hinglish or English confirmation or question about order: Haan, Han, Yes, Confirm, Ok, Kar do, Nahi, Na, No, Cancel, kaun se restaurant se order ho raha hai, price kitna hai, kitni der mein aayega, address kya hai, payment kya hai.';
  }
  const db = readDb();
  const names = (db.catalog || [])
    .filter((c) => c.isAvailable !== false)
    .map((c) => c.name)
    .slice(0, 14)
    .join(', ');
  const rests = (db.restaurants || [])
    .map((r) => r.name)
    .slice(0, 7)
    .join(', ');
  return `Zestoo food order or question: ek, do, teen, char, 1, 2, aur, and, ${names}; restaurants ${rests}; also kaun se restaurant se aa raha hai, price kya hai, address kya hai, samosa, chowmein, pizza hut, dominos, hello, menu mein kya hai, mera order kahan hai, haan, nahi.`;
}

async function transcribeWithLocalWhisper(audioBase64, mimeType = 'audio/wav', mode = 'order') {
  const tempDir = os.tmpdir();
  const ext = mimeType.includes('webm')
    ? 'webm'
    : mimeType.includes('mpeg') || mimeType.includes('mp3')
    ? 'mp3'
    : 'wav';
  const wavPath = path.join(tempDir, `zestoo_wsp_${Date.now()}_${Math.floor(Math.random() * 1000)}.${ext}`);

  try {
    const rawBuf = Buffer.from(audioBase64, 'base64');
    if (rawBuf.length < 100) return { transcript: '', error: 'Audio too short' };
    const finalBuf = ext === 'wav' ? normalizeWavPcmBuffer(rawBuf) : rawBuf;
    fs.writeFileSync(wavPath, finalBuf);

    const proc = await ensureWhisperWorker();
    const id = `w-${++whisperReqSeq}-${Date.now()}`;
    const result = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        whisperPending.delete(id);
        reject(new Error('Whisper request timeout'));
      }, 18000);
      whisperPending.set(id, { resolve, reject, timer });
      proc.stdin.write(
        JSON.stringify({
          id,
          wavPath,
          mode,
          prompt: buildWhisperPrompt(mode),
        }) + '\n'
      );
    });

    if (result?.transcript) {
      return {
        transcript: String(result.transcript).trim(),
        needsApiKey: false,
        provider: `whisper-base(${result.language || 'auto'},${result.ms || 0}ms)`,
      };
    }
    return { transcript: '', needsApiKey: false, provider: 'whisper-base' };
  } catch (err) {
    return { transcript: '', error: err?.message || 'Whisper unavailable' };
  } finally {
    try {
      if (fs.existsSync(wavPath)) fs.unlinkSync(wavPath);
    } catch {
      // Ignore
    }
  }
}

function sanitizePhrase(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildFoodVocabulary() {
  const db = readDb();
  const phrases = new Set([
    'pizza',
    'paneer pizza',
    'paneer tikka pizza',
    'margherita pizza',
    'biryani',
    'hyderabadi biryani',
    'hyderabadi dum biryani',
    'burger',
    'crispy burger',
    'smash burger',
    'dosa',
    'masala dosa',
    'momos',
    'paneer momos',
    'cold coffee',
    'coffee',
    'paneer',
    'paneer kulcha thali',
    'kulcha thali',
    'idli vada',
    'idli',
    'vada',
    'mango',
    'mangoes',
    'milk',
    'bread',
    'milk and bread',
    'chips',
    'cola',
    // Common food & restaurant names so offline speech also hears unavailable requests clearly
    'samosa',
    'chowmein',
    'noodles',
    'pasta',
    'manchurian',
    'fried rice',
    'chole bhature',
    'pav bhaji',
    'paratha',
    'aloo paratha',
    'paneer paratha',
    'maggi',
    'chai',
    'tea',
    'lassi',
    'ice cream',
    'gulab jamun',
    'cake',
    'pastry',
    'sushi',
    'tacos',
    'butter chicken',
    'dal makhani',
    'shahi paneer',
    'kadai paneer',
    'roti',
    'naan',
    'dominos',
    'pizza hut',
    'kfc',
    'mcdonalds',
    'burger king',
    'haldiram',
    'haldirams',
    'bikanervala',
    'subway',
    'wow momo',
    'barista',
    'starbucks',
  ]);

  for (const r of db.restaurants || []) {
    const cleanRest = sanitizePhrase(r.name);
    if (cleanRest) phrases.add(cleanRest);
  }

  for (const item of db.catalog || []) {
    if (item.isAvailable === false) continue;
    const cleanName = sanitizePhrase(item.name);
    if (cleanName) phrases.add(cleanName);
    for (const alias of item.aliases || []) {
      const cleanAlias = sanitizePhrase(alias);
      if (cleanAlias && cleanAlias.length >= 3) phrases.add(cleanAlias);
    }
  }
  return Array.from(phrases);
}

function normalizeWavPcmBuffer(wavBuffer) {
  if (!Buffer.isBuffer(wavBuffer) || wavBuffer.length <= 48) return wavBuffer;
  const out = Buffer.from(wavBuffer);
  const dataMarker = out.indexOf(Buffer.from('data'));
  const pcmStart = dataMarker >= 12 ? dataMarker + 8 : 44;
  if (pcmStart + 2 >= out.length) return out;

  let peak = 0;
  for (let i = pcmStart; i + 1 < out.length; i += 2) {
    const abs = Math.abs(out.readInt16LE(i));
    if (abs > peak) peak = abs;
  }

  // Amplify quiet mic recordings up to ~27800 out of 32767
  if (peak >= 35 && peak < 24000) {
    const gain = Math.min(40, 27800 / peak);
    for (let i = pcmStart; i + 1 < out.length; i += 2) {
      const scaled = Math.round(out.readInt16LE(i) * gain);
      const clamped = Math.max(-32767, Math.min(32767, scaled));
      out.writeInt16LE(clamped, i);
    }
  }
  return out;
}

async function transcribeWavLocallyWindows(audioBase64, mode = 'order') {
  const tempDir = os.tmpdir();
  const id = `zestoo_voice_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const wavPath = path.join(tempDir, `${id}.wav`);
  const psPath = path.join(tempDir, `${id}.ps1`);

  try {
    const rawWav = Buffer.from(audioBase64, 'base64');
    if (rawWav.length < 100) {
      return { transcript: '', error: 'Audio too short' };
    }
    const wavBuffer = normalizeWavPcmBuffer(rawWav);
    fs.writeFileSync(wavPath, wavBuffer);

    let psScript = '';
    const safeWav = wavPath.replace(/'/g, "''");
    if (mode === 'confirm') {
      psScript = `
$ErrorActionPreference = 'SilentlyContinue'
Add-Type -AssemblyName System.Speech
$rec = New-Object System.Speech.Recognition.SpeechRecognitionEngine
$confirmWords = New-Object System.Speech.Recognition.Choices @('yes','yeah','yep','haan','han','ha','ok','okay','confirm','confirm karo','order karo','kar do','kardo','book','theek hai','sahi hai','ji','no','nope','nahi','nahin','na','cancel','cancel karo','mat karo','stop','ruko','rehne do')
$gbConfirm = New-Object System.Speech.Recognition.GrammarBuilder
$gbConfirm.Append($confirmWords)
$confirmGrammar = New-Object System.Speech.Recognition.Grammar($gbConfirm)
$confirmGrammar.Name = 'confirm'
$confirmGrammar.Priority = 20
$rec.LoadGrammar($confirmGrammar)
$rec.SetInputToWaveFile('${safeWav}')
$res = $rec.Recognize()
$rec.Dispose()
if ($null -ne $res -and $res.Text -and $res.Confidence -ge 0.25) {
  Write-Output $res.Text
}
`;
    } else {
      const vocab = buildFoodVocabulary();
      const vocabListPs = vocab.map((v) => `'${v.replace(/'/g, '')}'`).join(',');
      psScript = `
$ErrorActionPreference = 'SilentlyContinue'
Add-Type -AssemblyName System.Speech

# Pass 1: Compact single + dual clause (with optional conjunction) + high-threshold greetings
$rec = New-Object System.Speech.Recognition.SpeechRecognitionEngine
$greetWords = New-Object System.Speech.Recognition.Choices @('hello','hlo','hi','hey','namaste','suno','sunno','test','testing','menu','help','kya hai','menu mein kya hai','kya available hai','restaurants','order status','mera order kahan hai','kab aayega','bye','stop','band karo','thank you','shukriya')
$greetGrammar = New-Object System.Speech.Recognition.Grammar((New-Object System.Speech.Recognition.GrammarBuilder $greetWords))
$greetGrammar.Name = 'greet'
$greetGrammar.Priority = 12
$rec.LoadGrammar($greetGrammar)

$nums = New-Object System.Speech.Recognition.Choices @('1','2','3','4','5','6','one','two','three','four','five','six','ek','do','teen','char','a','an')
$items = New-Object System.Speech.Recognition.Choices @(${vocabListPs})
$clause = New-Object System.Speech.Recognition.GrammarBuilder
$clause.Append($nums, 0, 1)
$clause.Append($items)

$gSingle = New-Object System.Speech.Recognition.Grammar($clause)
$gSingle.Name = 'single'
$gSingle.Priority = 25
$rec.LoadGrammar($gSingle)

$conj = New-Object System.Speech.Recognition.Choices @('and','aur','plus','with','from','se')
$gbMulti = New-Object System.Speech.Recognition.GrammarBuilder
$gbMulti.Append($clause)
$gbMulti.Append($conj, 0, 1)
$gbMulti.Append($clause)
$gMulti = New-Object System.Speech.Recognition.Grammar($gbMulti)
$gMulti.Name = 'multi'
$gMulti.Priority = 22
$rec.LoadGrammar($gMulti)

$rec.EndSilenceTimeout = [TimeSpan]::FromMilliseconds(1100)
$rec.SetInputToWaveFile('${safeWav}')
$res = $rec.Recognize()
$rec.Dispose()

$accepted = $false
if ($null -ne $res -and $res.Text) {
  $gName = if ($res.Grammar -and $res.Grammar.Name) { $res.Grammar.Name } else { 'single' }
  $needConf = if ($gName -eq 'greet') { 0.72 } else { 0.30 }
  if ($res.Confidence -ge $needConf) {
    $accepted = $true
  }
}

if (-not $accepted) {
  # Pass 2: Focused core dishes (NEVER includes greetings like hello!)
  $rec2 = New-Object System.Speech.Recognition.SpeechRecognitionEngine
  $coreItems = New-Object System.Speech.Recognition.Choices @('pizza','paneer pizza','paneer tikka pizza','biryani','hyderabadi biryani','burger','smash burger','masala dosa','dosa','momos','cold coffee','kulcha thali','idli vada','mango','milk and bread','chips','cola','samosa','chowmein','pasta','pizza hut','dominos','haldiram')
  $coreNums = New-Object System.Speech.Recognition.Choices @('1','2','3','4','one','two','three','four','ek','do')
  $coreClause = New-Object System.Speech.Recognition.GrammarBuilder
  $coreClause.Append($coreNums, 0, 1)
  $coreClause.Append($coreItems)
  $coreGb2 = New-Object System.Speech.Recognition.GrammarBuilder
  $coreGb2.Append($coreClause)
  $coreGb2.Append($conj, 0, 1)
  $coreGb2.Append($coreClause)
  $rec2.LoadGrammar((New-Object System.Speech.Recognition.Grammar($coreClause)))
  $rec2.LoadGrammar((New-Object System.Speech.Recognition.Grammar($coreGb2)))
  $rec2.EndSilenceTimeout = [TimeSpan]::FromMilliseconds(1100)
  $rec2.SetInputToWaveFile('${safeWav}')
  $res2 = $rec2.Recognize()
  $rec2.Dispose()
  if ($null -ne $res2 -and $res2.Text -and $res2.Confidence -ge 0.34) {
    $res = $res2
    $accepted = $true
  }
}

if ($accepted -and $res -and $res.Text) {
  Write-Output $res.Text
}
`;
    }
    fs.writeFileSync(psPath, psScript, 'utf8');

    const { stdout } = await execFileAsync(
      'powershell',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', psPath],
      { timeout: 10000 }
    );
    const transcript = String(stdout || '').trim();
    return { transcript, needsApiKey: false, provider: 'windows-speech' };
  } catch (err) {
    return {
      transcript: '',
      needsApiKey: false,
      error: `Local speech error: ${err?.message || 'unknown'}`,
    };
  } finally {
    try {
      if (fs.existsSync(wavPath)) fs.unlinkSync(wavPath);
    } catch {
      // Ignore
    }
    try {
      if (fs.existsSync(psPath)) fs.unlinkSync(psPath);
    } catch {
      // Ignore
    }
  }
}

export async function transcribeAudioWithGemini(audioBase64, mimeType = 'audio/wav', mode = 'order') {
  if (ENV.GEMINI_API_KEY) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);
    const promptText =
      mode === 'confirm'
        ? 'The user is replying Yes or No (e.g. "haan", "yes", "confirm", "nahi", "no", "cancel") to confirm a food order. Transcribe ONLY the exact spoken words in plain Hinglish/English.'
        : 'Transcribe this spoken food order or restaurant request into plain Hinglish or English text (e.g. "2 Paneer Pizza aur 1 Cold Coffee order karo"). Output ONLY the exact spoken words, no punctuation clutter or explanation.';

    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          ENV.GEMINI_MODEL
        )}:generateContent?key=${encodeURIComponent(ENV.GEMINI_API_KEY)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: promptText,
                  },
                  {
                    inlineData: {
                      mimeType,
                      data: audioBase64,
                    },
                  },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.1,
              maxOutputTokens: 80,
            },
          }),
        }
      );

      if (res.ok) {
        const data = await res.json();
        const transcript = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
        if (transcript) {
          return { needsApiKey: false, transcript, provider: 'gemini' };
        }
      }
    } catch {
      // Fall through to Windows local recognizer
    } finally {
      clearTimeout(timeoutId);
    }
  }

  // Zero-API-Key Neural Speech Recognition (local OpenAI Whisper base via persistent Python worker)
  const whisperRes = await transcribeWithLocalWhisper(audioBase64, mimeType, mode);
  if (whisperRes.transcript) {
    return whisperRes;
  }

  // Secondary emergency fallback: Windows built-in SAPI for WAV audio
  if (process.platform === 'win32' && mimeType.includes('wav')) {
    const localRes = await transcribeWavLocallyWindows(audioBase64, mode);
    if (localRes.transcript) {
      return localRes;
    }
    return {
      needsApiKey: false,
      transcript: '',
      error:
        localRes.error ||
        (mode === 'confirm'
          ? 'Haan ya Nahi clear nahi sunai diya — dubara bolein ya button dabayein.'
          : 'Awaaz clear nahi samajh aayi. Saaf bolein jaise "2 Paneer Pizza and 1 Cold Coffee", ya neeche type karein.'),
    };
  }

  return {
    needsApiKey: true,
    transcript: '',
    error:
      'Add a free GEMINI_API_KEY from https://aistudio.google.com/apikey in Backend/.env for WebM transcription, or use Chrome Mic.',
  };
}
