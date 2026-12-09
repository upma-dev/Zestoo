function formatTextForIndianSpeech(rawText) {
  return String(rawText || '')
    .replace(/₹\s*(\d+)/g, '$1 rupaye ')
    .replace(/×/g, ' ')
    .replace(/\bZestoo\b/gi, 'ज़ेस्टू')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitTtsChunks(text, maxLen = 175) {
  if (text.length <= maxLen) return [text];
  const chunks = [];
  const sentences = text.split(/(?<=[।.!?])\s+|\s*,\s*/);
  let current = '';

  for (const part of sentences) {
    if (!part) continue;
    const next = current ? `${current}, ${part}` : part;
    if (next.length <= maxLen) {
      current = next;
    } else {
      if (current) chunks.push(current);
      if (part.length <= maxLen) {
        current = part;
      } else {
        // Hard split very long single clauses safely on whitespace
        const words = part.split(/\s+/);
        let buf = '';
        for (const w of words) {
          const cand = buf ? `${buf} ${w}` : w;
          if (cand.length > maxLen && buf) {
            chunks.push(buf);
            buf = w;
          } else {
            buf = cand;
          }
        }
        current = buf;
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export async function synthesizeIndianTtsAudio(rawText, lang = 'hi') {
  const cleaned = formatTextForIndianSpeech(rawText);
  if (!cleaned) {
    throw new Error('Text is required');
  }

  const targetLang = lang === 'en-IN' ? 'en-IN' : 'hi';
  const chunks = splitTtsChunks(cleaned, 175);
  const buffers = [];

  for (const chunk of chunks) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 7000);
    try {
      const url = `https://translate.google.com/translate_tts?ie=UTF-8&tl=${encodeURIComponent(
        targetLang
      )}&client=tw-ob&q=${encodeURIComponent(chunk)}`;
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          Referer: 'https://translate.google.com/',
        },
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`TTS HTTP ${res.status}`);
      }
      const arrBuf = await res.arrayBuffer();
      buffers.push(Buffer.from(arrBuf));
    } finally {
      clearTimeout(timeoutId);
    }
  }

  return Buffer.concat(buffers);
}
