# Zestoo / Eqosy — API Documentation & API Cost Guide

Backend Base URL: `http://localhost:4000/api` (configured via `PORT` in `Backend/.env` and `VITE_API_BASE_URL` in `Frontend/.env`)

---

## 1. API Cost Breakdown

The backend is designed to run at **\$0 cost** out of the box using local fallbacks, with optional cloud upgrades via environment variables in `Backend/.env`.

| Service / Feature | Code Location | Free / Local Mode | Paid Cloud Mode (Estimated) | Notes |
| --- | --- | --- | --- | --- |
| **Voice Transcription (STT)** | `Backend/src/modules/food/orders/voiceTranscribe.service.js` + `whisperWorker.py` | **\$0** — Local `faster-whisper` (`base`, CPU `int8`) + Windows `System.Speech` SAPI fallback | **Gemini 2.5 Flash** (`GEMINI_API_KEY` set): Audio input **\$1.00 / 1M tokens**, Text output **\$2.50 / 1M tokens** (Free tier available in Google AI Studio) | `maxOutputTokens: 80` per mic clip (~150–300 audio tokens for a 5–10s clip ≈ **\$0.0002–\$0.0004 / clip** on paid tier) |
| **AI Order Notifications** | `Backend/src/services/aiNotificationService.js` | **\$0** — Built-in `zestoo-ai` Hinglish template generator | **Gemini 2.5 Flash** (`GEMINI_API_KEY` set): Text input **\$0.30 / 1M tokens**, Output **\$2.50 / 1M tokens** (Free tier available) | `maxOutputTokens: 100` (~120 input + ~40 output tokens per event ≈ **\$0.00014 / notification**; ~4–5 events/order ≈ **\$0.0006–\$0.0007 / order**) |
| **Voice Order NLU Parser** | `Backend/src/modules/food/orders/voiceParser.service.js` | **\$0** — Deterministic local Hinglish/English parser | **\$0** | Runs 100% locally against catalog & restaurants |
| **Indian Voice TTS** | `Backend/src/modules/food/orders/voiceTts.service.js` | **\$0** — `translate.google.com/translate_tts` MP3 proxy + browser `speechSynthesis` fallback | **\$0** | Splits text into <=175-char chunks; no API key required |
| **Database** | `Backend/src/utils/dbStore.js` | **\$0** — Local JSON (`Backend/data/db.json`) or MongoDB Atlas **M0 Free** (512 MB) | MongoDB Atlas Shared/Dedicated (e.g., M2/M10 if scaled beyond 512 MB) | Falls back automatically to `db.json` if `MONGODB_URI` is unset or unreachable |
| **Realtime Order Updates** | `Backend/src/services/realtimeBus.js` | **\$0** — Server-Sent Events (`GET /api/events`) | **\$0** | Native HTTP SSE; no third-party WebSocket broker |

### Estimated Cost per 1,000 Orders

- **Local / Free Tier Mode (`GEMINI_API_KEY` empty or Google AI Studio Free Tier + MongoDB M0 / Local JSON):** **\$0.00**
- **Gemini 2.5 Flash Paid Tier Mode (assuming 1 voice order clip + 4 status notifications per order):**
  - Voice STT (`1,000` clips): ~**\$0.25 – \$0.40**
  - Order Notifications (`4,000` calls): ~**\$0.55**
  - **Total Estimated Paid AI Cost:** ~**\$0.80 – \$0.95 per 1,000 orders**

---

## 2. API Reference

### Health & Realtime Stream

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Service status, `port`, `freeDeliveryMinAmount`, `deliveryFee`, `geminiConfigured`, `mongoConnected`, `database`, and collection counts (`catalog`, `restaurants`, `accounts`, `orders`, `addresses`). |
| `GET` | `/api/events` | Server-Sent Events (SSE) stream emitting `order_update`, `menu_update`, `restaurant_status`, and `delivery_status` events. |

### Authentication (`/api/auth`)

| Method | Endpoint | Body | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | `{ role, name, phone, password, email?, storeName?, cuisine?, address?, vehicleType?, vehicleNumber?, city? }` | Registers a `user`, `restaurant`, or `delivery` account and returns `{ account, token }`. |
| `POST` | `/api/auth/login` | `{ role, phone, password }` | Authenticates an existing account and returns `{ account, token }`. |

### User App (`/api/food/user` & `/api` alias)

| Method | Endpoint | Query / Body | Description |
| --- | --- | --- | --- |
| `GET` | `/api/food/user/catalog` | `?category=&search=&bestseller=true&veg=true&includeUnavailable=true` | Lists food/grocery catalog items. Also mounted at `/api/catalog`. |
| `GET` | `/api/food/user/catalog/:id` | — | Fetches a single catalog item by ID. |
| `GET` | `/api/food/user/addresses` | — | Lists saved delivery addresses. |
| `POST` | `/api/food/user/addresses` | `{ label, detail, landmark? }` | Adds a new delivery address. |
| `DELETE` | `/api/food/user/addresses/:id` | — | Deletes a saved address (keeps at least one). |
| `GET` | `/api/food/user/wallet` | — | Returns `{ balance, transactions }`. |
| `POST` | `/api/food/user/wallet/topup` | `{ amount }` | Credits wallet (`1` to `50000`). |
| `GET` | `/api/food/user/notifications` | — | Lists AI-generated order notifications. |
| `POST` | `/api/food/user/notifications/read` | — | Marks all notifications as read. |
| `POST` | `/api/food/user/notifications/:id/read` | — | Marks a single notification as read. |

### Orders & Voice AI (`/api/food/orders` & `/api/orders` alias)

| Method | Endpoint | Query / Body | Description |
| --- | --- | --- | --- |
| `GET` | `/api/food/orders` | `?status=` | Lists orders, optionally filtered by `stage`. |
| `GET` | `/api/food/orders/:id` | — | Fetches a single order by ID. |
| `POST` | `/api/food/orders` | `{ items, address?, paymentMethod?, orderedVia?, voiceTranscript?, customerName?, customerPhone?, note?, sendCutlery? }` | Creates an order, deducts wallet balance if wallet payment, generates an AI notification, and broadcasts via SSE. |
| `POST` | `/api/food/orders/:id/cancel` | `{ reason? }` | Cancels an order (if not already `delivered`, `cancelled`, or `out_for_delivery`/`arriving`) and refunds wallet payments. |
| `PATCH` | `/api/food/orders/:id/action` | `{ action, ... }` | Dispatches `restaurant_*` actions to Restaurant Partner handler and `captain_*` actions to Delivery Captain handler. |
| `POST` | `/api/food/orders/voice-parse` | `{ transcript, autoOrderMode?, context? }` | Parses Hinglish/English voice text into matched items, totals, or Q&A replies. Also mounted at `POST /api/voice-parse`. |
| `POST` | `/api/food/orders/voice-transcribe` | `{ audioBase64, mimeType?, mode? }` | Transcribes audio (`order` or `confirm` mode) via Gemini (if configured), local Faster-Whisper, or Windows SAPI. Also mounted at `POST /api/voice-transcribe`. |
| `GET` | `/api/food/orders/voice-tts` | `?text=...&lang=hi\|en-IN` | Returns `audio/mpeg` Indian voice TTS audio. |

### Restaurant Partner (`/api/food/restaurant`)

| Method | Endpoint | Body | Description |
| --- | --- | --- | --- |
| `GET` | `/api/food/restaurant/list` | — | Lists registered partner restaurants. |
| `GET` | `/api/food/restaurant/orders` | — | Lists restaurant order queue. |
| `PATCH` | `/api/food/restaurant/orders/:id/action` | `{ action, prepTime?, reason?, extraMinutes? }` | Handles `restaurant_accept`, `restaurant_ready`, `restaurant_more_time`, or `restaurant_reject` (with wallet refund). |
| `GET` | `/api/food/restaurant/status` | — | Gets restaurant operational settings (`isOnline`, `codEnabled`, `defaultPrepTime`, hours, commission). |
| `PATCH` | `/api/food/restaurant/status` | Partial settings object | Updates restaurant online/COD/prep-time/hours settings and broadcasts `restaurant_status`. |
| `GET` | `/api/food/restaurant/menu` | — | Lists all menu items (including unavailable). |
| `POST` | `/api/food/restaurant/menu` | `{ name, price, category?, storeName?, cuisineTag?, description?, veg?, eta?, image? }` | Adds a new menu item and broadcasts `menu_update`. |
| `PATCH` | `/api/food/restaurant/menu/:id` | `{ isAvailable?, bestseller?, price?, name? }` | Updates an existing menu item and broadcasts `menu_update`. |
| `GET` | `/api/food/restaurant/finance` | — | Returns gross earnings, commission (`commissionPercent`), net earnings, withdrawals, and per-order payouts. |
| `POST` | `/api/food/restaurant/withdraw` | `{ amount }` | Submits a partner bank payout withdrawal within available balance. |

### Delivery Captain (`/api/food/delivery`)

| Method | Endpoint | Body | Description |
| --- | --- | --- | --- |
| `GET` | `/api/food/delivery/orders` | — | Lists active/completed delivery orders (`accepted`, `ready`, or `delivered`). |
| `PATCH` | `/api/food/delivery/orders/:id/action` | `{ action, captainName?, captainVehicle? }` | Handles `captain_pickup`, `captain_arriving`, and `captain_delivered` (credits rider earning and updates COD `cashInHand`). |
| `GET` | `/api/food/delivery/status` | — | Gets delivery partner online status and wallet/target settings. |
| `PATCH` | `/api/food/delivery/status` | `{ isOnline }` | Updates captain online/offline status and broadcasts `delivery_status`. |
| `GET` | `/api/food/delivery/wallet` | — | Returns captain pocket balance, COD `cashInHand`, `availableCashLimit`, `weeklyEarnings`, and transactions. |
| `POST` | `/api/food/delivery/deposit` | `{ amount }` | Settles collected COD cash against `cashInHand`. |
| `POST` | `/api/food/delivery/withdraw` | `{ amount }` | Withdraws from captain `pocketBalance`. |
