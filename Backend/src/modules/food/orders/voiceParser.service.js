const NUMBER_WORDS = {
  a: 1,
  an: 1,
  one: 1,
  ek: 1,
  single: 1,
  एक: 1,
  '१': 1,
  two: 2,
  do: 2,
  double: 2,
  दो: 2,
  '२': 2,
  three: 3,
  teen: 3,
  tin: 3,
  तीन: 3,
  '३': 3,
  four: 4,
  char: 4,
  chaar: 4,
  चार: 4,
  '४': 4,
  five: 5,
  paanch: 5,
  panch: 5,
  पांच: 5,
  पाँच: 5,
  '५': 5,
  six: 6,
  chhe: 6,
  che: 6,
  छह: 6,
  '६': 6,
  seven: 7,
  saat: 7,
  सात: 7,
  '७': 7,
  eight: 8,
  aath: 8,
  आठ: 8,
  '८': 8,
  nine: 9,
  nau: 9,
  नौ: 9,
  '९': 9,
  ten: 10,
  das: 10,
  दस: 10,
};

const DEVANAGARI_ALIAS_MAP = {
  पिज़्ज़ा: 'pizza',
  पिज्जा: 'pizza',
  पनीर: 'paneer',
  बिरयानी: 'biryani',
  बर्गर: 'burger',
  डोसा: 'dosa',
  मोमोज: 'momos',
  मोमो: 'momos',
  कॉफ़ी: 'coffee',
  कॉफी: 'coffee',
  कोल्ड: 'cold',
  आम: 'mango',
  सेब: 'apple',
  फल: 'fruit',
  दूध: 'milk',
  ब्रेड: 'bread',
  मक्खन: 'butter',
  चिप्स: 'chips',
  कोला: 'cola',
  कोक: 'cola',
  समोसा: 'samosa',
  पास्ता: 'pasta',
  चाउमीन: 'chowmein',
  नूडल्स: 'noodles',
  ऑर्डर: 'order',
  करो: 'karo',
  बुक: 'book',
  भेजो: 'bhejo',
  हटाओ: 'clear',
  खाली: 'clear',
  हाँ: 'haan',
  हां: 'haan',
  नहीं: 'nahi',
  ना: 'na',
  जी: 'ji',
  कैंसल: 'cancel',
  कन्फर्म: 'confirm',
  मेन्यू: 'menu',
  मेनू: 'menu',
  क्या: 'kya',
  है: 'hai',
  में: 'mein',
  मेरा: 'mera',
  कहाँ: 'kahan',
  कहां: 'kahan',
  पहुंचा: 'pahuncha',
  कितनी: 'kitni',
  देर: 'der',
  कब: 'kab',
  आएगा: 'aayega',
  टिक्का: 'tikka',
  मसाला: 'masala',
  कुलचा: 'kulcha',
  थाली: 'thali',
  इडली: 'idli',
  वड़ा: 'vada',
  वडा: 'vada',
  हैलो: 'hello',
  हेलो: 'hello',
  नमस्ते: 'namaste',
  चाहिए: 'chahiye',
  मंगाओ: 'order',
  बंद: 'band',
};

const EXTERNAL_RESTAURANT_BRANDS = [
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
  'oven story',
  'baskin robbins',
];

const FILLER_WORDS = new Set([
  'please', 'plz', 'order', 'karo', 'kardo', 'kar', 'do', 'de', 'dena',
  'bhejo', 'bhej', 'book', 'lagao', 'chahiye', 'mujhe', 'mera', 'mere',
  'mereko', 'ko', 'ka', 'ki', 'ke', 'mein', 'me', 'se', 'from', 'for',
  'want', 'i', 'need', 'get', 'send', 'add', 'pack', 'plate', 'plates',
  'piece', 'pieces', 'pcs', 'glass', 'cup', 'bottle', 'kg', 'eqosy',
  'zestoo', 'now', 'jaldi', 'abhi', 'restaurant', 'hotel', 'cafe',
  'hello', 'hlo', 'helo', 'halo', 'hi', 'hey', 'namaste', 'suno', 'sunno',
]);

const GREETING_ONLY_REGEX =
  /^(?:hello|hlo|helo|halo|hi|hey|namaste|namaskar|suno|sunno|test|testing|kya hai|good morning|good afternoon|good evening|help|menu)(?:\s+(?:zestoo|bhai|ji|ai|assistant|please))?$/i;

function normalizeTranscript(raw) {
  let text = String(raw || '').toLowerCase().trim().replace(/&/g, ' and ');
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

function parseEtaMinutesValue(etaStr, fallback = 20) {
  const m = String(etaStr || '').match(/\d+/);
  return m ? Math.max(5, Number(m[0])) : fallback;
}

function detectExternalOrOfflineRestaurant(normalized, restaurants = [], catalog = []) {
  const onlineList = restaurants.filter((r) => r.isOnline !== false);
  const offlineList = restaurants.filter((r) => r.isOnline === false);

  for (const rest of offlineList) {
    const rName = rest.name.toLowerCase();
    if (normalized.includes(rName)) {
      return { blocked: true, reason: `${rest.name} restaurant abhi offline/closed hai` };
    }
  }

  for (const brand of EXTERNAL_RESTAURANT_BRANDS) {
    const regex = new RegExp(`\\b${brand.replace(/\s+/g, '\\s+')}\\b`, 'i');
    if (regex.test(normalized)) {
      const label = brand.replace(/\b\w/g, (c) => c.toUpperCase());
      return { blocked: true, reason: `${label} restaurant abhi Zestoo par available nahi hai` };
    }
  }

  // Also check explicit "<name> se ..." or "from <name>" phrases against registered restaurants
  const seMatch = normalized.match(/\b([a-z0-9\s]{2,26})\s+(?:se|restaurant|hotel|dhaba)\b/i);
  const fromMatch = normalized.match(/\bfrom\s+([a-z0-9\s]{2,26})$/i);
  const candidate = (seMatch?.[1] || fromMatch?.[1] || '').trim();
  if (candidate && candidate.length >= 3) {
    const candidateClean = candidate
      .split(/\s+/)
      .filter((t) => !FILLER_WORDS.has(t) && !(t in NUMBER_WORDS) && !/^\d+$/.test(t))
      .join(' ');
    if (
      candidateClean &&
      !['mujhe', 'ghar', 'office', 'yahan', 'idhar'].includes(candidateClean)
    ) {
      const matchedRest = onlineList.find((r) => {
        const rn = r.name.toLowerCase();
        return rn.includes(candidateClean) || candidateClean.includes(rn);
      });
      if (!matchedRest && !catalog.some((item) => {
        const iname = item.name.toLowerCase();
        return iname.includes(candidateClean) || (item.aliases || []).some((a) => candidateClean.includes(a));
      })) {
        const pretty = candidateClean.replace(/\b\w/g, (c) => c.toUpperCase());
        return { blocked: true, reason: `"${pretty}" Zestoo par available nahi hai` };
      }
    }
  }

  return { blocked: false, reason: '' };
}

function stripKnownRestaurantNames(clause, restaurants = []) {
  let out = clause;
  for (const rest of restaurants) {
    const rn = rest.name.toLowerCase();
    if (out.includes(rn)) {
      out = out.split(rn).join(' ');
    }
  }
  return out.replace(/\s+/g, ' ').trim();
}

function findBestCatalogMatch(clause, catalog = [], restaurants = []) {
  const withoutRestaurant = stripKnownRestaurantNames(clause, restaurants);
  const cleanedTokens = (withoutRestaurant || clause)
    .split(/\s+/)
    .filter((t) => t && !FILLER_WORDS.has(t) && !(t in NUMBER_WORDS) && !/^\d+$/.test(t));

  if (cleanedTokens.length === 0) return { item: null, unavailableReason: '' };
  const cleanedPhrase = cleanedTokens.join(' ');

  let bestItem = null;
  let bestScore = 0;

  for (const item of catalog) {
    let score = 0;
    const itemNameLower = item.name.toLowerCase();
    const aliases = Array.isArray(item.aliases) ? item.aliases : [];

    if (cleanedPhrase === itemNameLower) {
      score = 220;
    } else if (aliases.some((alias) => cleanedPhrase === alias)) {
      score = 200;
    } else {
      for (const alias of aliases) {
        if (cleanedPhrase.includes(alias)) {
          score = Math.max(score, 70 + alias.length);
        } else if (alias.includes(cleanedPhrase) && cleanedPhrase.length >= 3) {
          score = Math.max(score, 60 + cleanedPhrase.length);
        }
      }
      for (const token of cleanedTokens) {
        if (token.length < 3) continue;
        if (itemNameLower.includes(token)) score += 22;
        if (aliases.some((alias) => alias.includes(token))) score += 18;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestItem = item;
    }
  }

  if (!bestItem || bestScore < 18) {
    return { item: null, unavailableReason: '' };
  }

  const storeObj = restaurants.find((r) => r.name === bestItem.storeName);
  if (bestItem.isAvailable === false) {
    return {
      item: null,
      unavailableReason: `${bestItem.name} abhi out of stock / available nahi hai`,
    };
  }
  if (storeObj && storeObj.isOnline === false) {
    return {
      item: null,
      unavailableReason: `${storeObj.name} restaurant abhi offline hai`,
    };
  }

  return { item: bestItem, unavailableReason: '' };
}

function extractQuantity(clause) {
  const tokens = clause.split(/\s+/);
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (/^\d+$/.test(token)) {
      const n = parseInt(token, 10);
      if (n >= 1 && n <= 20) return n;
    }
    if (token === 'do' && i > 0 && (tokens[i - 1] === 'kar' || tokens[i - 1] === 'bhej')) {
      continue;
    }
    if (token in NUMBER_WORDS) {
      return NUMBER_WORDS[token];
    }
  }
  return 1;
}

function splitConsecutiveItems(clause, catalog = []) {
  const phrasePairs = [];
  for (const item of catalog) {
    phrasePairs.push({ itemId: item.id, phrase: item.name.toLowerCase() });
    for (const a of item.aliases || []) {
      const p = String(a || '').toLowerCase().trim();
      if (p.length >= 4) phrasePairs.push({ itemId: item.id, phrase: p });
    }
  }
  phrasePairs.sort((a, b) => b.phrase.length - a.phrase.length);

  const taken = Array(clause.length).fill(false);
  const found = [];

  for (const { itemId, phrase } of phrasePairs) {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\b`, 'gi');
    let m;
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

  const subclauses = [];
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

function buildDetailedRestaurantAnswer(entries, restaurants) {
  const parts = [];
  for (const entry of entries) {
    const dishName = `${entry.quantity || 1} ${entry.item?.name || 'Dish'}`;
    const storeName = entry.item?.storeName || 'Zestoo Kitchen';
    const rest = restaurants.find((r) => r.name === storeName);
    const addr = rest?.address ? ` (${rest.address})` : '';
    const rating = rest?.rating ? `, Rating ${rest.rating}` : '';
    parts.push(`${dishName} ${storeName}${addr}${rating} se`);
  }
  return parts.join(', aur ');
}

function answerConversationalQuestion(
  normalized,
  {
    catalog,
    restaurants,
    orders,
    pendingItems = [],
    selectedAddress = null,
    paymentMethod = 'Zestoo Wallet',
    freeDeliveryMinAmount = 199,
    baseDeliveryFee = 25,
  }
) {
  const hasPending = Array.isArray(pendingItems) && pendingItems.length > 0;
  const confirmSuffix = hasPending
    ? ' Kya aap order confirm kar rahe hain? Haan ya Nahi bolein.'
    : '';
  const activeEntries = hasPending ? pendingItems : orders?.[0]?.items || [];

  const isExplicitOrderCommand =
    /\b(order karo|kar do|kardo|bhejo|book)\b/i.test(normalized) &&
    !/\b(kaun|kon|konse|kaunse|konsa|kis|kahan|kitne|kitna|kya hai|price|rate|address|payment|time|kab|status)\b/i.test(
      normalized
    );
  if (isExplicitOrderCommand) return null;

  // 1. Check if user is asking about a specific Zestoo restaurant's menu or details
  const matchedRestaurant = restaurants.find((r) => {
    const rn = r.name.toLowerCase();
    return normalized.includes(rn) || rn.split(' ').slice(0, 2).join(' ').length >= 5 && normalized.includes(rn.split(' ').slice(0, 2).join(' '));
  });
  if (
    matchedRestaurant &&
    /\b(menu|kya hai|kya kya|milega|kahan|address|time|eta|rating|batao|detail|info|restaurant)\b/i.test(
      normalized
    )
  ) {
    const restItems = catalog.filter(
      (c) => c.storeName === matchedRestaurant.name && c.isAvailable !== false
    );
    const menuLine = restItems.map((c) => `${c.name} ₹${c.price}`).join(', ');
    return {
      intent: 'qa',
      spokenSummary: `${matchedRestaurant.name} (${matchedRestaurant.address}, ETA ${matchedRestaurant.eta}, Rating ${matchedRestaurant.rating}) par abhi ${menuLine || 'items'} available hain.${confirmSuffix}`,
    };
  }

  // 2. Question about WHICH RESTAURANT ("kaun se restaurant se order ho raha hai / aa raha hai")
  const asksRestaurant =
    /\b(kaun|kon|konse|kaunse|konsa|kis|which|kahan|kiska|kiski)\b.*\b(restaurant|hotel|store|kitchen|shop|dhaba|cafe)\b/i.test(
      normalized
    ) ||
    /\b(restaurant|hotel|kitchen)\b.*\b(naam|name|kya|kaun|kon|hai|batao|se|aa raha|aa rha|aayega|order)\b/i.test(
      normalized
    );

  if (asksRestaurant) {
    // Did they ask about a specific dish ("Paneer Pizza kis restaurant se hai")?
    const dishProbe = findBestCatalogMatch(normalized, catalog, restaurants);
    if (
      dishProbe.item &&
      !hasPending &&
      !/\b(kaun kaun|sab|all|available restaurants)\b/i.test(normalized)
    ) {
      const rest = restaurants.find((r) => r.name === dishProbe.item.storeName);
      return {
        intent: 'qa',
        spokenSummary: `${dishProbe.item.name} (${dishProbe.item.price} rupaye) ${dishProbe.item.storeName}${
          rest?.address ? `, ${rest.address}` : ''
        } se aa raha hai. Delivery time lagbhag ${dishProbe.item.eta} hai. Kya aap ye order karna chahenge?`,
      };
    }

    if (activeEntries.length > 0 && !/\b(sab|all|kitne|kaun kaun se|list)\b/i.test(normalized)) {
      const prefix = hasPending ? 'Abhi jo order select hai: ' : 'Aapka latest order: ';
      return {
        intent: 'qa',
        spokenSummary: `${prefix}${buildDetailedRestaurantAnswer(
          activeEntries,
          restaurants
        )} aa raha hai.${confirmSuffix}`,
      };
    }

    const onlineRests = restaurants
      .filter((r) => r.isOnline !== false)
      .map((r) => `${r.name} (${r.eta})`)
      .join(', ');
    return {
      intent: 'qa',
      spokenSummary: `Zestoo par abhi ye restaurants open hain: ${onlineRests}. Boliye kis restaurant ya dish se order karna hai?`,
    };
  }

  // 3. Question about DELIVERY ADDRESS / LOCATION
  if (/\b(address|location|kahan deliver|kis address|drop|ghar|office|hostel)\b/i.test(normalized)) {
    const addr = selectedAddress || orders?.[0]?.address;
    if (addr) {
      return {
        intent: 'qa',
        spokenSummary: `Aapka order ${addr.label} (${addr.detail}${
          addr.landmark ? `, ${addr.landmark}` : ''
        }) par deliver hoga.${confirmSuffix}`,
      };
    }
  }

  // 4. Question about PAYMENT METHOD / WALLET / COD
  if (/\b(payment|pay|wallet|cash|cod|upi|paise kaise|kaise pay)\b/i.test(normalized)) {
    return {
      intent: 'qa',
      spokenSummary: `Abhi payment method ${paymentMethod} set hai. Aap Zestoo Wallet, UPI Instant ya Cash on Delivery se pay kar sakte hain.${confirmSuffix}`,
    };
  }

  // 5. Question about PRICE / COST / BILL / DELIVERY CHARGE
  if (
    /\b(price|rate|cost|bill|charge|delivery fee|kitne|kitna|paisa|paise|rupaye)\b/i.test(
      normalized
    )
  ) {
    const dishProbe = findBestCatalogMatch(normalized, catalog, restaurants);
    if (dishProbe.item && !hasPending) {
      return {
        intent: 'qa',
        spokenSummary: `${dishProbe.item.name} (${dishProbe.item.unit}, ${
          dishProbe.item.veg ? 'Pure Veg' : 'Non-Veg'
        }) ₹${dishProbe.item.price} ka hai, ${dishProbe.item.storeName} se. Delivery time ${
          dishProbe.item.eta
        } hai. Kya main iska order banaun?`,
      };
    }
    if (hasPending) {
      const subtotal = pendingItems.reduce((s, e) => s + e.item.price * e.quantity, 0);
      const fee = subtotal >= freeDeliveryMinAmount || subtotal === 0 ? 0 : baseDeliveryFee;
      const total = subtotal + fee;
      const breakdown = pendingItems
        .map((e) => `${e.quantity} ${e.item.name} ₹${e.item.price * e.quantity}`)
        .join(', ');
      return {
        intent: 'qa',
        spokenSummary: `Bill detail: ${breakdown}. ${
          fee === 0 ? 'Free delivery hai' : `Delivery fee ₹${fee} hai`
        }, isliye kul total ₹${total} hoga.${confirmSuffix}`,
      };
    }
    if (orders?.[0]) {
      const o = orders[0];
      const names = (o.items || []).map((e) => `${e.quantity} ${e.item?.name}`).join(' aur ');
      return {
        intent: 'qa',
        spokenSummary: `Aapke latest ${names} order ka total bill ₹${o.total} tha (${o.paymentMethod}). Note: ₹${freeDeliveryMinAmount}+ par Free delivery aur usse kam par ₹${baseDeliveryFee} delivery charge lagta hai.`,
      };
    }
    return {
      intent: 'qa',
      spokenSummary: `₹${freeDeliveryMinAmount} ya usse zyada ke order par Free delivery hai, aur usse kam par sirf ₹${baseDeliveryFee} delivery fee lagti hai.`,
    };
  }

  // 6. Question about DELIVERY BOY / CAPTAIN or LIVE ORDER STATUS / ETA
  if (
    /\b(status|kahan|pahuncha|kitni der|kab aayega|kab tak|track|latest order|mera order|delivery boy|captain|driver)\b/i.test(
      normalized
    )
  ) {
    if (hasPending) {
      const eta = pendingItems.reduce((mx, e) => Math.max(mx, parseEtaMinutesValue(e.item.eta, 20)), 12);
      const rests = Array.from(new Set(pendingItems.map((e) => e.item.storeName))).join(', ');
      return {
        intent: 'qa',
        spokenSummary: `Ye order (${rests} se) confirm hone ke baad lagbhag ${eta} minute mein pahunch jayega.${confirmSuffix}`,
      };
    }
    const latest = Array.isArray(orders) && orders.length > 0 ? orders[0] : null;
    if (!latest) {
      return {
        intent: 'status',
        spokenSummary:
          'Abhi aapka koi order chal nahi raha hai. Kya aap koi naya khana order karna chahenge?',
      };
    }
    const dishLabel = (latest.items || [])
      .map((e) => `${e.quantity} ${e.item?.name || 'Item'}`)
      .join(' aur ');
    const storeName = latest.items?.[0]?.item?.storeName || 'Restaurant';
    const stageMsg =
      latest.stage === 'delivered'
        ? `Aapka ${dishLabel} (${storeName} se) deliver ho chuka hai.`
        : latest.stage === 'cancelled'
        ? `Aapka ${dishLabel} ka order cancel ho gaya tha.`
        : latest.deliveryStatus === 'arriving'
        ? `Aapka ${dishLabel} lekar delivery boy ${latest.captainName || 'Captain'} (${
            latest.captainVehicle || ''
          }) gate par 2 minute mein pahunchne wala hai.`
        : latest.deliveryStatus === 'out_for_delivery'
        ? `Aapka ${dishLabel} lekar delivery boy ${latest.captainName || 'Captain'} (${
            latest.captainVehicle || ''
          }) nikal chuka hai, lagbhag ${latest.etaMinutes || 12} minute mein aayega.`
        : latest.restaurantStatus === 'accepted'
        ? `Aapka ${dishLabel} ka order ${storeName} ne accept kar liya hai aur taiyaar ho raha hai, lagbhag ${
            latest.etaMinutes || 18
          } minute mein aayega. Delivery boy ${latest.captainName || 'Captain'} assign hai.`
        : `Aapka ${dishLabel} ka order abhi ${storeName} ke accept hone ke wait mein hai.`;
    return {
      intent: 'status',
      spokenSummary: stageMsg,
    };
  }

  return null;
}

export function parseVoiceOrderBackend(
  rawTranscript,
  autoOrderMode = true,
  catalog = [],
  restaurants = [],
  pricingConfig = {},
  orders = [],
  context = {}
) {
  const normalized = normalizeTranscript(rawTranscript);
  const freeDeliveryMinAmount = Number(pricingConfig.freeDeliveryMinAmount ?? 199);
  const baseDeliveryFee = Number(pricingConfig.deliveryFee ?? 25);
  const restaurantOnline = pricingConfig.restaurantOnline !== false;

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

  const qaResult = answerConversationalQuestion(normalized, {
    catalog,
    restaurants,
    orders,
    pendingItems: context?.pendingItems || [],
    selectedAddress: context?.selectedAddress || null,
    paymentMethod: context?.paymentMethod || 'Zestoo Wallet',
    freeDeliveryMinAmount,
    baseDeliveryFee,
  });
  if (qaResult) {
    return {
      rawTranscript,
      intent: qaResult.intent,
      matchedItems: [],
      unmatchedTokens: [],
      unavailableReasons: [],
      spokenSummary: qaResult.spokenSummary,
    };
  }

  if (
    /\b(menu|kya kya|kya hai|kya milega|available|restaurants|list)\b/i.test(normalized) &&
    !findBestCatalogMatch(normalized, catalog, restaurants).item
  ) {
    const availItems = catalog
      .filter((c) => c.isAvailable !== false)
      .slice(0, 5)
      .map((c) => `${c.name} ₹${c.price}`)
      .join(', ');
    const availRests = restaurants
      .filter((r) => r.isOnline !== false)
      .slice(0, 4)
      .map((r) => r.name)
      .join(', ');
    return {
      rawTranscript,
      intent: 'menu',
      matchedItems: [],
      unmatchedTokens: [],
      unavailableReasons: [],
      spokenSummary: `Abhi ${availRests} se ${availItems} available hain. Boliye aap kya order karenge?`,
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

  if (!restaurantOnline) {
    return {
      rawTranscript,
      intent: 'unavailable',
      matchedItems: [],
      unmatchedTokens: [normalized],
      unavailableReasons: ['Zestoo partner kitchen abhi offline hai'],
      spokenSummary:
        'Maaf kijiye, Zestoo restaurant abhi offline hai. Thodi der baad dubara koshish karein.',
    };
  }

  const restaurantCheck = detectExternalOrOfflineRestaurant(normalized, restaurants, catalog);
  if (restaurantCheck.blocked) {
    return {
      rawTranscript,
      intent: 'unavailable',
      matchedItems: [],
      unmatchedTokens: [normalized],
      unavailableReasons: [restaurantCheck.reason],
      spokenSummary: `Maaf kijiye, ${restaurantCheck.reason}. Hamare paas Zestoo Oven Kitchen, Nizam Handi Express, Zestoo Grill House aur Zestoo Brew Bar available hain. Kripya inmein se koi dish bolein.`,
    };
  }

  const rawClauses = normalized
    .split(/\s*(?:,|\baur\b|\bor\b|\band\b|\bplus\b|\bwith\b|\bsaath\b|और)\s*/i)
    .map((c) => c.trim())
    .filter(Boolean);

  const clauses = rawClauses.flatMap((c) => splitConsecutiveItems(c, catalog));

  const mergedMap = new Map();
  const unmatchedTokens = [];
  const unavailableReasons = [];

  for (const clause of clauses) {
    const match = findBestCatalogMatch(clause, catalog, restaurants);
    if (match.item) {
      const qty = extractQuantity(clause);
      const existing = mergedMap.get(match.item.id);
      if (existing) {
        existing.quantity += qty;
      } else {
        mergedMap.set(match.item.id, { item: match.item, quantity: qty });
      }
    } else if (match.unavailableReason) {
      unavailableReasons.push(match.unavailableReason);
      unmatchedTokens.push(clause);
    } else {
      unmatchedTokens.push(clause);
    }
  }

  const matchedItems = Array.from(mergedMap.values());
  if (matchedItems.length === 0) {
    const missingLabel =
      unavailableReasons.length > 0
        ? unavailableReasons.join(', ')
        : `"${rawTranscript}" hamare menu aur restaurants mein available nahi hai`;
    const sampleAvailable = catalog
      .filter((c) => c.isAvailable !== false)
      .slice(0, 3)
      .map((c) => c.name)
      .join(', ');

    return {
      rawTranscript,
      intent: 'unavailable',
      matchedItems: [],
      unmatchedTokens,
      unavailableReasons: unavailableReasons.length > 0 ? unavailableReasons : [missingLabel],
      spokenSummary: `Maaf kijiye, ${missingLabel}. Kripya koi available food bolein, jaise ${sampleAvailable}.`,
    };
  }

  const explicitAddOnly =
    !autoOrderMode ||
    (/\b(sirf add|only add|cart mein daal|cart me daal|cart mein add)\b/.test(normalized) &&
      !/\b(order|bhejo|book|checkout|confirm)\b/.test(normalized));

  const subtotal = matchedItems.reduce((sum, entry) => sum + entry.item.price * entry.quantity, 0);
  const deliveryFee = subtotal >= freeDeliveryMinAmount || subtotal === 0 ? 0 : baseDeliveryFee;
  const totalPayable = subtotal + deliveryFee;
  const etaMinutes = matchedItems.reduce(
    (maxEta, entry) => Math.max(maxEta, parseEtaMinutesValue(entry.item.eta, 20)),
    12
  );
  const storeNames = Array.from(new Set(matchedItems.map((entry) => entry.item.storeName).filter(Boolean)));
  const storePhrase = storeNames.join(', ');

  const itemPhrase = matchedItems
    .map((entry) => `${entry.quantity} ${entry.item.name} (₹${entry.item.price * entry.quantity})`)
    .join(', ');
  const pricePhrase =
    deliveryFee === 0
      ? `Total price ₹${totalPayable} hai (Free delivery)`
      : `Item price ₹${subtotal} aur ₹${deliveryFee} delivery milakar total ₹${totalPayable} hai`;

  const missingPrefix =
    unavailableReasons.length > 0
      ? `Dhyan dein: ${unavailableReasons.join(', ')}. `
      : unmatchedTokens.length > 0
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
    unavailableReasons,
    subtotal,
    deliveryFee,
    totalPayable,
    etaMinutes,
    storeNames,
    spokenSummary,
  };
}
