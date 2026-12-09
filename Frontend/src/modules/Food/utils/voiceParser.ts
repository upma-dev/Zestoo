import { CartEntry, CatalogItem, ParsedVoiceOrder } from '../../../types';

const NUMBER_WORDS: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  ek: 1,
  single: 1,
  'एक': 1,
  '१': 1,
  two: 2,
  do: 2,
  double: 2,
  'दो': 2,
  '२': 2,
  three: 3,
  teen: 3,
  tin: 3,
  'तीन': 3,
  '३': 3,
  four: 4,
  char: 4,
  chaar: 4,
  'चार': 4,
  '४': 4,
  five: 5,
  paanch: 5,
  panch: 5,
  'पांच': 5,
  'पाँच': 5,
  '५': 5,
  six: 6,
  chhe: 6,
  che: 6,
  'छह': 6,
  '६': 6,
  seven: 7,
  saat: 7,
  'सात': 7,
  '७': 7,
  eight: 8,
  aath: 8,
  'आठ': 8,
  '८': 8,
  nine: 9,
  nau: 9,
  'नौ': 9,
  '९': 9,
  ten: 10,
  das: 10,
  'दस': 10,
};

const DEVANAGARI_ALIAS_MAP: Record<string, string> = {
  'पिज़्ज़ा': 'pizza',
  'पिज्जा': 'pizza',
  'पनीर': 'paneer',
  'बिरयानी': 'biryani',
  'बर्गर': 'burger',
  'डोसा': 'dosa',
  'मोमोज': 'momos',
  'मोमो': 'momos',
  'कॉफ़ी': 'coffee',
  'कॉफी': 'coffee',
  'कोल्ड': 'cold',
  'आम': 'mango',
  'सेब': 'apple',
  'फल': 'fruit',
  'दूध': 'milk',
  'ब्रेड': 'bread',
  'मक्खन': 'butter',
  'चिप्स': 'chips',
  'कोला': 'cola',
  'कोक': 'cola',
  'कैब': 'cab',
  'टैक्सी': 'taxi',
  'राइड': 'ride',
  'बाइक': 'bike',
  'स्कूटर': 'scooter',
  'पार्सल': 'parcel',
  'कोरियर': 'courier',
  'ऑर्डर': 'order',
  'करो': 'karo',
  'बुक': 'book',
  'भेजो': 'bhejo',
  'हटाओ': 'clear',
  'खाली': 'clear',
  'हाँ': 'haan',
  'हां': 'haan',
  'नहीं': 'nahi',
  'ना': 'na',
  'जी': 'ji',
  'कैंसल': 'cancel',
  'कन्फर्म': 'confirm',
  'समोसा': 'samosa',
  'चाउमीन': 'chowmein',
  'नूडल्स': 'noodles',
  'पास्ता': 'pasta',
  'मेन्यू': 'menu',
  'मेनू': 'menu',
  'मेरा': 'mera',
  'कहाँ': 'kahan',
  'कहां': 'kahan',
  'टिक्का': 'tikka',
  'मसाला': 'masala',
  'कुलचा': 'kulcha',
  'थाली': 'thali',
  'इडली': 'idli',
  'वड़ा': 'vada',
  'वडा': 'vada',
  'हैलो': 'hello',
  'हेलो': 'hello',
  'नमस्ते': 'namaste',
  'चाहिए': 'chahiye',
};

const EXTERNAL_RESTAURANTS = [
  'dominos',
  'domino',
  'pizza hut',
  'pizzahut',
  'kfc',
  'mcdonald',
  'mcdonalds',
  'burger king',
  'subway',
  'haldiram',
  'haldirams',
  'bikanervala',
  'wow momo',
  'starbucks',
  'barista',
  'behrouz',
  'faasos',
];

const FILLER_WORDS = new Set([
  'please',
  'plz',
  'order',
  'karo',
  'kardo',
  'kar',
  'do',
  'de',
  'dena',
  'bhejo',
  'bhej',
  'book',
  'lagao',
  'chahiye',
  'mujhe',
  'mera',
  'mere',
  'mereko',
  'ko',
  'ka',
  'ki',
  'ke',
  'mein',
  'me',
  'for',
  'want',
  'i',
  'need',
  'get',
  'send',
  'add',
  'pack',
  'plate',
  'plates',
  'piece',
  'pieces',
  'pcs',
  'glass',
  'cup',
  'bottle',
  'kg',
  'eqosy',
  'zestoo',
  'now',
  'jaldi',
  'abhi',
  'hello',
  'hlo',
  'helo',
  'halo',
  'hi',
  'hey',
  'namaste',
  'suno',
  'sunno',
]);

const GREETING_ONLY_REGEX =
  /^(?:hello|hlo|helo|halo|hi|hey|namaste|namaskar|suno|sunno|test|testing|kya hai|good morning|good afternoon|good evening|help|menu)(?:\s+(?:zestoo|bhai|ji|ai|assistant|please))?$/i;

function normalizeTranscript(raw: string): string {
  let text = raw.toLowerCase().trim().replace(/&/g, ' and ');
  for (const [devWord, latinWord] of Object.entries(DEVANAGARI_ALIAS_MAP)) {
    text = text.split(devWord).join(` ${latinWord} `);
  }
  return text
    .replace(/\bdupaneer\b/g, 'do paneer')
    .replace(/\bchaayi\b/g, 'chahiye')
    .replace(/[^\p{L}\p{N}\s,]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function findBestCatalogMatch(clause: string, catalog: CatalogItem[] = []): CatalogItem | null {
  const cleanedTokens = clause
    .split(/\s+/)
    .filter((t) => t && !FILLER_WORDS.has(t) && !(t in NUMBER_WORDS) && !/^\d+$/.test(t));

  if (cleanedTokens.length === 0) return null;
  const cleanedPhrase = cleanedTokens.join(' ');

  let bestItem: CatalogItem | null = null;
  let bestScore = 0;

  for (const item of catalog) {
    let score = 0;
    const itemNameLower = item.name.toLowerCase();

    if (cleanedPhrase === itemNameLower) {
      score = 220;
    } else if (item.aliases.some((alias) => cleanedPhrase === alias)) {
      score = 200;
    } else {
      for (const alias of item.aliases) {
        if (cleanedPhrase.includes(alias)) {
          score = Math.max(score, 70 + alias.length);
        } else if (alias.includes(cleanedPhrase) && cleanedPhrase.length >= 3) {
          score = Math.max(score, 60 + cleanedPhrase.length);
        }
      }
      for (const token of cleanedTokens) {
        if (token.length < 3) continue;
        if (itemNameLower.includes(token)) {
          score += 22;
        }
        if (item.aliases.some((alias) => alias.includes(token))) {
          score += 18;
        }
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestItem = item;
    }
  }

  return bestScore >= 18 ? bestItem : null;
}

function extractQuantity(clause: string): number {
  const tokens = clause.split(/\s+/);
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (/^\d+$/.test(token)) {
      const n = parseInt(token, 10);
      if (n >= 1 && n <= 20) return n;
    }
    // Note: "do" can be Hindi for 2 OR part of "kar do" -> only treat "do" as 2 if NOT preceded by "kar"/"bhej"
    if (token === 'do' && i > 0 && (tokens[i - 1] === 'kar' || tokens[i - 1] === 'bhej')) {
      continue;
    }
    if (token in NUMBER_WORDS) {
      return NUMBER_WORDS[token];
    }
  }
  return 1;
}

export function interpretVoiceConfirmation(raw: string): 'yes' | 'no' | 'unclear' {
  const normalized = normalizeTranscript(raw);
  if (!normalized) return 'unclear';

  // Questions (e.g. "kaun se restaurant se order ho raha hai") must NEVER be treated as yes/no
  if (
    /\b(kaun|kon|konse|kaunse|konsa|kis|kahan|kitne|kitna|kitni|kya|kab|kaise|where|which|what|how|price|rate|address|payment|restaurant|hotel|time|eta|status|menu)\b/i.test(
      normalized
    )
  ) {
    return 'unclear';
  }

  // Check negative phrases first so "nahi karna" / "don't order" isn't treated as positive
  if (
    /\b(nahi|nahin|na|no|nope|dont|don t|mat|cancel|ruko|stop|rehne do|mat karo|cancel karo)\b/.test(
      normalized
    )
  ) {
    return 'no';
  }

  if (
    /\b(haan|han|ha|yes|yeah|yep|yup|ok|okay|theek|thik|sahi|confirm|kardo|kar do|book|order karo|order kardo|ji|bilkul|sure|place)\b/.test(
      normalized
    )
  ) {
    return 'yes';
  }

  return 'unclear';
}

function splitConsecutiveItems(clause: string, catalog: CatalogItem[] = []): string[] {
  const phrasePairs: { itemId: string; phrase: string }[] = [];
  for (const item of catalog) {
    phrasePairs.push({ itemId: item.id, phrase: item.name.toLowerCase() });
    for (const a of item.aliases || []) {
      const p = String(a || '').toLowerCase().trim();
      if (p.length >= 4) phrasePairs.push({ itemId: item.id, phrase: p });
    }
  }
  phrasePairs.sort((a, b) => b.phrase.length - a.phrase.length);

  const taken = Array(clause.length).fill(false);
  const found: { itemId: string; start: number; end: number }[] = [];

  for (const { itemId, phrase } of phrasePairs) {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\b`, 'gi');
    let m: RegExpExecArray | null;
    while ((m = regex.exec(clause)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      if (taken.slice(start, end).some(Boolean)) continue;
      for (let i = start; i < end; i++) taken[i] = true;
      found.push({ itemId, start, end });
    }
  }

  found.sort((a, b) => a.start - b.start);
  const distinctItems = new Set(found.map((f) => f.itemId));
  if (distinctItems.size < 2) return [clause];

  const subclauses: string[] = [];
  let cursor = 0;
  for (const span of found) {
    const part = clause.slice(cursor, span.end).trim();
    if (part) subclauses.push(part);
    cursor = span.end;
  }
  const trailing = clause.slice(cursor).trim();
  if (trailing && /\w{3,}/.test(trailing)) subclauses.push(trailing);
  return subclauses.length > 0 ? subclauses : [clause];
}

export function parseVoiceOrder(
  rawTranscript: string,
  autoOrderMode = true,
  catalog: CatalogItem[] = []
): ParsedVoiceOrder {
  const normalized = normalizeTranscript(rawTranscript);

  if (!normalized) {
    return {
      rawTranscript,
      intent: 'unknown',
      matchedItems: [],
      unmatchedTokens: [],
      unavailableReasons: [],
      spokenSummary: 'Kuch sunai nahi diya. Kripya apni pasand ka food ya restaurant bolein.',
    };
  }

  if (/\b(bye|goodbye|band karo|close|thank you|shukriya|dhanyawad|bas)\b/i.test(normalized)) {
    return {
      rawTranscript,
      intent: 'stop',
      matchedItems: [],
      unmatchedTokens: [],
      unavailableReasons: [],
      spokenSummary: 'Dhanyawad! Jab bhi khana mangwana ho mic tap karein.',
    };
  }

  if (GREETING_ONLY_REGEX.test(normalized)) {
    return {
      rawTranscript,
      intent: 'greeting',
      matchedItems: [],
      unmatchedTokens: [],
      unavailableReasons: [],
      spokenSummary:
        'Namaste! Main Zestoo AI Voice Assistant hoon. Boliye aapko kaun sa khana ya restaurant chahiye, jaise Paneer Tikka Pizza, Biryani ya Cold Coffee?',
    };
  }

  if (
    /\b(status|kahan|pahuncha|kitni der|kab aayega|track|latest order|mera order)\b/i.test(
      normalized
    ) &&
    !/\border\s+karo\b/i.test(normalized)
  ) {
    return {
      rawTranscript,
      intent: 'status',
      matchedItems: [],
      unmatchedTokens: [],
      unavailableReasons: [],
      spokenSummary:
        'Apna live order dekhne ke liye My Orders par jayein ya koi naya khana bolkar order karein.',
    };
  }

  if (
    /\b(menu|kya kya|kya hai|kya milega|available|restaurants|list)\b/i.test(normalized) &&
    !findBestCatalogMatch(normalized, catalog)
  ) {
    const availItems = catalog.slice(0, 5)
      .map((c) => `${c.name} ₹${c.price}`)
      .join(', ');
    return {
      rawTranscript,
      intent: 'menu',
      matchedItems: [],
      unmatchedTokens: [],
      unavailableReasons: [],
      spokenSummary: availItems
        ? `Abhi menu mein ${availItems} available hain. Boliye aap inmein se kya order karenge?`
        : 'Menu backend se load ho raha hai, kripya thodi der baad dubara bolein.',
    };
  }

  if (/\b(clear|empty|khali|reset)\b/.test(normalized) && /\b(cart|bag|order)\b/.test(normalized)) {
    return {
      rawTranscript,
      intent: 'clear_cart',
      matchedItems: [],
      unmatchedTokens: [],
      unavailableReasons: [],
      spokenSummary: 'Cart clear kar diya gaya hai.',
    };
  }

  for (const brand of EXTERNAL_RESTAURANTS) {
    const regex = new RegExp(`\\b${brand.replace(/\s+/g, '\\s+')}\\b`, 'i');
    if (regex.test(normalized)) {
      const pretty = brand.replace(/\b\w/g, (c) => c.toUpperCase());
      return {
        rawTranscript,
        intent: 'unavailable',
        matchedItems: [],
        unmatchedTokens: [normalized],
        unavailableReasons: [`${pretty} restaurant abhi Zestoo par available nahi hai`],
        spokenSummary: `Maaf kijiye, ${pretty} restaurant abhi Zestoo par available nahi hai. Kripya hamare available restaurants ya dishes bolein.`,
      };
    }
  }

  // Split by natural Hinglish/English conjunctions AND space-separated multiple dishes
  const rawClauses = normalized
    .split(/\s*(?:,|\baur\b|\bor\b|\band\b|\bplus\b|\bwith\b|\bsaath\b|और)\s*/i)
    .map((c) => c.trim())
    .filter(Boolean);
  const clauses = rawClauses.flatMap((c) => splitConsecutiveItems(c, catalog));

  const mergedMap = new Map<string, CartEntry>();
  const unmatchedTokens: string[] = [];

  for (const clause of clauses) {
    const item = findBestCatalogMatch(clause, catalog);
    if (item && item.isAvailable !== false) {
      const qty = extractQuantity(clause);
      const existing = mergedMap.get(item.id);
      if (existing) {
        existing.quantity += qty;
      } else {
        mergedMap.set(item.id, { item, quantity: qty });
      }
    } else {
      unmatchedTokens.push(clause);
    }
  }

  const matchedItems = Array.from(mergedMap.values());
  if (matchedItems.length === 0) {
    return {
      rawTranscript,
      intent: 'unavailable',
      matchedItems: [],
      unmatchedTokens,
      unavailableReasons: [`"${rawTranscript}" abhi hamare menu mein available nahi hai`],
      spokenSummary: `Maaf kijiye, "${rawTranscript}" hamare menu aur restaurants mein available nahi hai. Kripya koi available dish bolein jaise Paneer Tikka Pizza, Biryani ya Cold Coffee.`,
    };
  }

  const explicitAddOnly =
    !autoOrderMode ||
    (/\b(sirf add|only add|cart mein daal|cart me daal|cart mein add)\b/.test(normalized) &&
      !/\b(order|bhejo|book|checkout|confirm)\b/.test(normalized));

  const subtotal = matchedItems.reduce((sum, entry) => sum + entry.item.price * entry.quantity, 0);
  const deliveryFee = subtotal >= 199 || subtotal === 0 ? 0 : 25;
  const totalPayable = subtotal + deliveryFee;
  const etaMinutes = matchedItems.reduce((maxEta, entry) => {
    const m = String(entry.item.eta || '').match(/\d+/);
    const val = m ? Math.max(5, Number(m[0])) : 20;
    return Math.max(maxEta, val);
  }, 12);
  const storeNames = Array.from(new Set(matchedItems.map((e) => e.item.storeName).filter(Boolean)));
  const storePhrase = storeNames.join(', ');
  const itemPhrase = matchedItems
    .map((entry) => `${entry.quantity} ${entry.item.name} (₹${entry.item.price * entry.quantity})`)
    .join(', ');
  const pricePhrase =
    deliveryFee === 0
      ? `Total price ₹${totalPayable} hai (Free delivery)`
      : `Item price ₹${subtotal} aur ₹${deliveryFee} delivery milakar total ₹${totalPayable} hai`;

  const missingPrefix =
    unmatchedTokens.length > 0
      ? `Dhyan dein: "${unmatchedTokens.join(', ')}" available nahi hai. `
      : '';

  const spokenSummary = explicitAddOnly
    ? `${missingPrefix}Cart mein add ho gaya: ${itemPhrase}. ${pricePhrase}. Delivery time lagbhag ${etaMinutes} minute.`
    : `${missingPrefix}Aapka order: ${itemPhrase}${storePhrase ? `, ${storePhrase} se` : ''}. ${pricePhrase}. Ye lagbhag ${etaMinutes} minute mein aayega. Kya aap order confirm kar rahe hain? Haan ya Nahi bolein.`;

  return {
    rawTranscript,
    intent: explicitAddOnly ? 'add_only' : 'order',
    matchedItems,
    unmatchedTokens,
    subtotal,
    deliveryFee,
    totalPayable,
    etaMinutes,
    storeNames,
    spokenSummary,
  };
}
