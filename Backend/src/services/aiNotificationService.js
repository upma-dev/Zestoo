const FALLBACK_TITLES = {
  order_placed: 'Naya Order Aaya Hai!',
  restaurant_accepted: 'Restaurant Ne Order Accept Kar Liya!',
  food_ready: 'Khana Ready Hai • Pickup Pending',
  captain_out_for_delivery: 'Delivery Boy Nikal Chuka Hai!',
  captain_arriving: 'Delivery Boy Bas Aane Wala Hai!',
  delivered: 'Order Delivered Ho Gaya!',
  restaurant_rejected: 'Order Cancelled by Store',
};

function buildOrderDishSummary(order) {
  const items = Array.isArray(order?.items) ? order.items : [];
  if (items.length === 0) return 'food item';
  return items.map((e) => `${e.quantity} ${e.item?.name || 'Item'}`).join(' aur ');
}

function buildFallbackMessage(eventType, order) {
  const storeName = order.items?.[0]?.item?.storeName || 'Restaurant';
  const itemSummary = buildOrderDishSummary(order);
  const captain = order.captainName || 'Aapka Zestoo Captain';
  const vehicle = order.captainVehicle || 'Zestoo Bike';

  switch (eventType) {
    case 'order_placed':
      return `Aapka ${itemSummary} ka order ${storeName} par bhej diya gaya hai. Restaurant ke accept karne ka wait ho raha hai.`;
    case 'restaurant_accepted':
      return `Badhai ho! ${storeName} ne aapka ${itemSummary} ka order accept kar liya hai aur ab fresh taiyaar ho raha hai.`;
    case 'food_ready':
      return `${storeName} par aapka ${itemSummary} pack hokar ready ho gaya hai. ${captain} pickup karne ke liye pahunch rahe hain.`;
    case 'captain_out_for_delivery':
      return `Aapka ${itemSummary} lekar delivery boy ${captain} (${vehicle}) nikal chuka hai. Bas ${order.etaMinutes || 8} minute mein pahunchega!`;
    case 'captain_arriving':
      return `Alert! Delivery boy ${captain} aapka ${itemSummary} lekar location ke bilkul paas aa gaya hai, 2 minute mein gate par pahunchne wala hai.`;
    case 'delivered':
      return `Aapka ${itemSummary} ka order deliver ho gaya hai! Zestoo par order karne ke liye shukriya, enjoy your meal!`;
    case 'restaurant_rejected':
      return `Sorry, ${storeName} abhi aapka ${itemSummary} accept nahi kar paaya. Aapka ₹${order.total} refund kar diya gaya hai.`;
    default:
      return `${itemSummary} ka order update: ${eventType}.`;
  }
}

export async function generateAiOrderNotification({ eventType, order }) {
  const title = FALLBACK_TITLES[eventType] || 'Zestoo Order Update';
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  const model = (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();

  if (!apiKey) {
    return {
      title,
      spokenMessage: buildFallbackMessage(eventType, order),
      aiProvider: 'zestoo-ai',
    };
  }

  const storeName = order.items?.[0]?.item?.storeName || 'Zestoo Partner';
  const itemSummary = buildOrderDishSummary(order);

  const prompt = [
    'You are the friendly Zestoo food delivery voice assistant.',
    'Write a short, natural Hinglish spoken notification (1 to 2 sentences max, under 35 words, no emojis, no markdown) to inform the customer aloud.',
    'IMPORTANT: Always speak the actual food/dish names cleanly instead of saying any numeric Order ID code.',
    `Event: ${eventType}`,
    `Dishes Ordered: ${itemSummary}`,
    `Store/Restaurant: ${storeName}`,
    `Delivery Boy: ${order.captainName} (${order.captainVehicle})`,
    `ETA minutes: ${order.etaMinutes}`,
    `Address label: ${order.address?.label || 'Home'}`,
  ].join('\n');

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 4500);

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.6,
            maxOutputTokens: 100,
          },
        }),
      }
    );

    if (!response.ok) {
      throw new Error(`Gemini HTTP ${response.status}`);
    }

    const data = await response.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (text) {
      return {
        title,
        spokenMessage: text.replace(/[*_`#]/g, ''),
        aiProvider: 'gemini',
      };
    }
  } catch {
    // Fall back cleanly if Gemini key is invalid, offline, or slow
  } finally {
    clearTimeout(timeoutId);
  }

  return {
    title,
    spokenMessage: buildFallbackMessage(eventType, order),
    aiProvider: 'zestoo-ai',
  };
}
