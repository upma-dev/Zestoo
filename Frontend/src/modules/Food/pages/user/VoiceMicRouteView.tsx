import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  MapPin,
  Mic,
  MicOff,
  Send,
  ShoppingBag,
  Sparkles,
  Store,
  Volume2,
  Wallet,
  XCircle,
} from 'lucide-react';
import { VOICE_EXAMPLE_PROMPTS } from '../../constants/uiConstants';
import { CartEntry, OrderRecord, PaymentMethod, SavedAddress } from '../../../../types';
import {
  checkBackendHealth,
  ENV_CONFIG,
  parseVoiceOrderViaApi,
  transcribeVoiceAudioViaApi,
} from '../../../../services/api';
import { playOrderChime, speakAnnouncement, stopSpeaking } from '../../../../services/speechAndSound';
import { startWavRecorder, WavRecordingSession } from '../../../../services/wavRecorder';
import { interpretVoiceConfirmation } from '../../utils/voiceParser';

interface VoiceMicRouteViewProps {
  selectedAddress: SavedAddress;
  paymentMethod: PaymentMethod;
  onAddItemsToCart: (items: CartEntry[]) => void;
  onClearCart: () => void;
  onPlaceAutoOrder: (
    items: CartEntry[],
    orderedVia: 'voice' | 'manual',
    transcript?: string
  ) => Promise<OrderRecord> | OrderRecord;
  onViewOrder: (orderId: string) => void;
  onBackHome: () => void;
}

type Stage =
  | 'idle'
  | 'listening'
  | 'transcribing'
  | 'awaiting_confirm'
  | 'listening_confirm'
  | 'checking_confirm'
  | 'confirmed'
  | 'error';

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const VoiceMicRouteView: React.FC<VoiceMicRouteViewProps> = ({
  selectedAddress,
  paymentMethod,
  onAddItemsToCart,
  onClearCart,
  onPlaceAutoOrder,
  onViewOrder,
  onBackHome,
}) => {
  const [stage, setStage] = useState<Stage>('idle');
  const [language, setLanguage] = useState<'en-IN' | 'hi-IN'>(ENV_CONFIG.defaultVoiceLang);
  const [transcript, setTranscript] = useState('');
  const [confirmTranscript, setConfirmTranscript] = useState('');
  const [manualText, setManualText] = useState('');
  const [previewItems, setPreviewItems] = useState<CartEntry[]>([]);
  const [etaMinutes, setEtaMinutes] = useState<number>(20);
  const [deliveryFee, setDeliveryFee] = useState<number>(0);
  const [storeNames, setStoreNames] = useState<string[]>([]);
  const [announcementText, setAnnouncementText] = useState('');
  const [assistantBubble, setAssistantBubble] = useState<{
    tone: 'info' | 'unavailable';
    text: string;
  } | null>(null);
  const [infoNotice, setInfoNotice] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);
  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(null);
  const [audioVolume, setAudioVolume] = useState(0);
  const [liveConversation, setLiveConversation] = useState(true);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const wavSessionRef = useRef<WavRecordingSession | null>(null);
  const processingRef = useRef(false);
  const latestTranscriptRef = useRef('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const flowIdRef = useRef(0);
  const captureModeRef = useRef<'order' | 'confirm'>('order');
  const previewItemsRef = useRef<CartEntry[]>([]);
  const orderTranscriptRef = useRef('');
  const liveConversationRef = useRef(true);
  const silentRetryCountRef = useRef(0);

  useEffect(() => {
    liveConversationRef.current = liveConversation;
  }, [liveConversation]);

  const stopRecordingHardware = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore
      }
      recognitionRef.current = null;
    }
    if (wavSessionRef.current) {
      wavSessionRef.current.cancel();
      wavSessionRef.current = null;
    }
    setAudioVolume(0);
  };

  const cleanup = () => {
    flowIdRef.current += 1;
    stopRecordingHardware();
    stopSpeaking();
  };

  useEffect(() => {
    checkBackendHealth().then((h) => setGeminiConfigured(h.geminiConfigured));
    // Auto-start listening immediately when entering /mic from any Mic button
    const bootTimer = window.setTimeout(() => {
      void startListening('order');
    }, 120);
    return () => {
      window.clearTimeout(bootTimer);
      cleanup();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const confirmOrderNow = async (itemsToOrder: CartEntry[], rawText: string) => {
    if (itemsToOrder.length === 0) return;
    flowIdRef.current += 1;
    stopRecordingHardware();
    stopSpeaking();
    silentRetryCountRef.current = 0;
    const created = await onPlaceAutoOrder(itemsToOrder, 'voice', rawText);
    const dishNames = created.items.map((e) => `${e.quantity} ${e.item.name}`).join(' aur ');
    setConfirmedOrder(created);
    setPreviewItems([]);
    previewItemsRef.current = [];
    setStage('confirmed');
    playOrderChime();
    speakAnnouncement(
      `Dhanyawad! Aapka ${dishNames} ka order confirm ho gaya hai. Lagbhag ${created.etaMinutes} minute mein food pahunchega.`
    );
  };

  const cancelPendingOrder = (
    spokenReply = 'Theek hai, aapka order cancel kar diya gaya hai. Koi aur khana chahiye toh bolein.',
    reopenMicAfter = false
  ) => {
    cleanup();
    const currentFlow = flowIdRef.current;
    setPreviewItems([]);
    previewItemsRef.current = [];
    setConfirmTranscript('');
    setAssistantBubble({ tone: 'info', text: spokenReply });
    setStage('idle');
    speakAnnouncement(spokenReply, () => {
      if (reopenMicAfter && liveConversationRef.current && flowIdRef.current === currentFlow) {
        void startListening('order', true);
      }
    });
  };

  const handleConfirmReply = async (replyText: string) => {
    const cleaned = replyText.trim();
    setConfirmTranscript(cleaned);
    const decision = interpretVoiceConfirmation(cleaned);

    if (decision === 'yes') {
      await confirmOrderNow(previewItemsRef.current, orderTranscriptRef.current);
      return;
    }

    if (decision === 'no') {
      cancelPendingOrder(
        'Theek hai, aapka order cancel kar diya gaya hai. Koi aur dish chahiye toh bolein.',
        true
      );
      return;
    }

    // Check if user asked a real-time question (restaurant, price, ETA, address, payment, menu) while confirming!
    const currentFlow = flowIdRef.current;
    const parsed = await parseVoiceOrderViaApi(cleaned, true, {
      pendingItems: previewItemsRef.current,
      selectedAddress,
      paymentMethod,
    });
    if (flowIdRef.current !== currentFlow) return;

    if (
      parsed.intent === 'qa' ||
      parsed.intent === 'status' ||
      parsed.intent === 'menu' ||
      parsed.intent === 'greeting'
    ) {
      setAnnouncementText(parsed.spokenSummary);
      setInfoNotice(parsed.spokenSummary);
      setStage('awaiting_confirm');
      speakAnnouncement(parsed.spokenSummary, () => {
        if (flowIdRef.current === currentFlow && previewItemsRef.current.length > 0) {
          void startListening('confirm', true);
        }
      });
      return;
    }

    if (parsed.intent === 'order' && parsed.matchedItems.length > 0) {
      await processCommand(cleaned);
      return;
    }

    // Fallback: re-prompt once cleanly
    setInfoNotice(
      `"${cleaned}" clear nahi tha — Haan, Nahi bolein ya koi sawal (restaurant, price, time) puchein.`
    );
    setStage('awaiting_confirm');
    speakAnnouncement(
      'Confirm karne ke liye Haan bolein, cancel ke liye Nahi, ya koi bhi jankari puchein.',
      () => {
        if (flowIdRef.current === currentFlow && previewItemsRef.current.length > 0) {
          void startListening('confirm', true);
        }
      }
    );
  };

  const processCommand = async (rawText: string) => {
    const cleaned = rawText.trim();
    if (!cleaned) return;
    flowIdRef.current += 1;
    const currentFlow = flowIdRef.current;
    silentRetryCountRef.current = 0;

    setTranscript(cleaned);
    orderTranscriptRef.current = cleaned;
    setManualText(cleaned);
    setConfirmTranscript('');
    setAssistantBubble(null);
    setInfoNotice('');

    const parsed = await parseVoiceOrderViaApi(cleaned, true, {
      pendingItems: previewItemsRef.current,
      selectedAddress,
      paymentMethod,
    });
    if (flowIdRef.current !== currentFlow) return;

    const reopenAfterSpeak = () => {
      if (liveConversationRef.current && flowIdRef.current === currentFlow) {
        void startListening('order', true);
      }
    };

    if (parsed.intent === 'stop') {
      setPreviewItems([]);
      previewItemsRef.current = [];
      setAssistantBubble({ tone: 'info', text: parsed.spokenSummary });
      setStage('idle');
      speakAnnouncement(parsed.spokenSummary);
      return;
    }

    if (parsed.intent === 'clear_cart') {
      onClearCart();
      setPreviewItems([]);
      previewItemsRef.current = [];
      setAnnouncementText(parsed.spokenSummary);
      setAssistantBubble({ tone: 'info', text: parsed.spokenSummary });
      setStage('idle');
      speakAnnouncement(parsed.spokenSummary, reopenAfterSpeak);
      return;
    }

    if (
      parsed.intent === 'greeting' ||
      parsed.intent === 'menu' ||
      parsed.intent === 'status' ||
      parsed.intent === 'qa'
    ) {
      setPreviewItems([]);
      previewItemsRef.current = [];
      setAssistantBubble({ tone: 'info', text: parsed.spokenSummary });
      setStage('idle');
      speakAnnouncement(parsed.spokenSummary, reopenAfterSpeak);
      return;
    }

    if (
      parsed.intent === 'unknown' ||
      parsed.intent === 'unavailable' ||
      parsed.matchedItems.length === 0
    ) {
      setPreviewItems([]);
      previewItemsRef.current = [];
      setAssistantBubble({ tone: 'unavailable', text: parsed.spokenSummary });
      setStage('idle');
      speakAnnouncement(parsed.spokenSummary, reopenAfterSpeak);
      return;
    }

    if (parsed.intent === 'add_only') {
      onAddItemsToCart(parsed.matchedItems);
      setPreviewItems([]);
      previewItemsRef.current = [];
      setInfoNotice(parsed.spokenSummary);
      setStage('idle');
      speakAnnouncement(parsed.spokenSummary);
      return;
    }

    const calcSubtotal =
      parsed.subtotal ??
      parsed.matchedItems.reduce((s, e) => s + e.item.price * e.quantity, 0);
    const calcFee =
      parsed.deliveryFee ?? (calcSubtotal >= 199 || calcSubtotal === 0 ? 0 : 25);
    const calcEta =
      parsed.etaMinutes ??
      parsed.matchedItems.reduce((mx, e) => {
        const m = String(e.item.eta || '').match(/\d+/);
        return Math.max(mx, m ? Number(m[0]) : 20);
      }, 15);
    const stores =
      parsed.storeNames && parsed.storeNames.length > 0
        ? parsed.storeNames
        : Array.from(new Set(parsed.matchedItems.map((e) => e.item.storeName)));

    setPreviewItems(parsed.matchedItems);
    previewItemsRef.current = parsed.matchedItems;
    setDeliveryFee(calcFee);
    setEtaMinutes(calcEta);
    setStoreNames(stores);
    setAnnouncementText(parsed.spokenSummary);
    setStage('awaiting_confirm');

    // Speak price + delivery time + confirmation question, THEN auto-open Haan/Nahi mic
    speakAnnouncement(parsed.spokenSummary, () => {
      if (flowIdRef.current === currentFlow && previewItemsRef.current.length > 0) {
        void startListening('confirm');
      }
    });
  };

  const finalizeAudioAndProcess = async () => {
    if (processingRef.current) return;
    processingRef.current = true;

    const mode = captureModeRef.current;
    const currentFlow = flowIdRef.current;
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      try {
        rec.stop();
      } catch {
        // Ignore
      }
      if (!latestTranscriptRef.current.trim()) {
        await new Promise((resolve) => window.setTimeout(resolve, 350));
      }
    }

    const liveText = latestTranscriptRef.current.trim();
    const wavSession = wavSessionRef.current;
    wavSessionRef.current = null;
    setAudioVolume(0);

    try {
      if (flowIdRef.current !== currentFlow) {
        if (wavSession) wavSession.cancel();
        return;
      }
      if (liveText) {
        if (wavSession) wavSession.cancel();
        if (mode === 'confirm') {
          await handleConfirmReply(liveText);
        } else {
          await processCommand(liveText);
        }
        return;
      }

      if (!wavSession) {
        setStage(mode === 'confirm' ? 'awaiting_confirm' : 'idle');
        return;
      }

      setStage(mode === 'confirm' ? 'checking_confirm' : 'transcribing');
      const { base64Wav, durationSec, hadSpeech, peakLevel } = await wavSession.stop();
      if (flowIdRef.current !== currentFlow) return;

      if (durationSec < 0.3 || peakLevel < 0.0012 || (!hadSpeech && durationSec >= 6.5)) {
        silentRetryCountRef.current += 1;
        const msg =
          peakLevel < 0.0012
            ? mode === 'confirm'
              ? 'Mic se awaaz nahi aayi — Haan ya Nahi button dabayein ya mic unmute karein.'
              : 'Mic se bilkul awaaz nahi aa rahi hai — kripya laptop ya browser ka mic unmute karein.'
            : !hadSpeech
            ? mode === 'confirm'
              ? 'Koi jawaaz nahi mila — Haan ya Nahi bolein ya button dabayein.'
              : 'Koi awaaz nahi mili — jab bolna ho tab mic tap karein.'
            : mode === 'confirm'
            ? 'Haan ya Nahi sunai nahi diya — dubara bolein ya button dabayein.'
            : 'Awaaz bahut chhoti thi — mic tap karke apna food order bolein.';
        speakAnnouncement(msg);
        if (mode === 'confirm') {
          setInfoNotice(msg);
          setStage('awaiting_confirm');
        } else {
          setAssistantBubble({ tone: 'info', text: msg });
          setStage('idle');
        }
        return;
      }

      const res = await transcribeVoiceAudioViaApi(base64Wav, 'audio/wav', mode);
      if (flowIdRef.current !== currentFlow) return;

      if (res.transcript && res.transcript.trim()) {
        silentRetryCountRef.current = 0;
        if (mode === 'confirm') {
          await handleConfirmReply(res.transcript);
        } else {
          await processCommand(res.transcript);
        }
      } else if (mode === 'confirm') {
        silentRetryCountRef.current += 1;
        const retryMsg =
          'Awaaz clear nahi sunai di. Order confirm karne ke liye Haan bolein, cancel karne ke liye Nahi bolein.';
        setInfoNotice(retryMsg);
        setStage('awaiting_confirm');
        speakAnnouncement(retryMsg, () => {
          if (
            flowIdRef.current === currentFlow &&
            previewItemsRef.current.length > 0 &&
            silentRetryCountRef.current < 2
          ) {
            void startListening('confirm', true);
          }
        });
      } else {
        silentRetryCountRef.current += 1;
        const unclearMsg =
          'Maaf kijiye, aapki awaaz clear samajh nahi aayi. Kripya dubara saaf bolein.';
        setAssistantBubble({ tone: 'info', text: unclearMsg });
        setStage('idle');
        speakAnnouncement(unclearMsg, () => {
          if (
            liveConversationRef.current &&
            flowIdRef.current === currentFlow &&
            silentRetryCountRef.current < 2
          ) {
            void startListening('order', true);
          }
        });
      }
    } finally {
      processingRef.current = false;
    }
  };

  const startListening = async (mode: 'order' | 'confirm' = 'order', preserveContext = false) => {
    stopRecordingHardware();
    stopSpeaking();
    flowIdRef.current += 1;
    processingRef.current = false;
    captureModeRef.current = mode;
    latestTranscriptRef.current = '';

    if (mode === 'order') {
      if (!preserveContext) {
        silentRetryCountRef.current = 0;
        setAssistantBubble(null);
        setInfoNotice('');
      }
      setConfirmedOrder(null);
      setPreviewItems([]);
      previewItemsRef.current = [];
      setTranscript('');
      setConfirmTranscript('');
    } else {
      setAssistantBubble(null);
      setConfirmTranscript('');
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      const noMicMsg =
        mode === 'confirm'
          ? 'Mic available nahi hai — neeche Haan ya Nahi button dabayein.'
          : 'Mic device nahi mila — neeche dish ka naam type karein.';
      speakAnnouncement(noMicMsg);
      if (mode === 'confirm') {
        setInfoNotice(noMicMsg);
      } else {
        setAssistantBubble({ tone: 'info', text: noMicMsg });
        inputRef.current?.focus();
      }
      return;
    }

    try {
      const wavSession = await startWavRecorder({
        onVolume: (lvl) => setAudioVolume(lvl),
        onAutoSilenceAfterSpeech: () => {
          void finalizeAudioAndProcess();
        },
        silenceMs: mode === 'confirm' ? 850 : 1150,
        idleTimeoutMs: 7000,
      });
      wavSessionRef.current = wavSession;
      setStage(mode === 'confirm' ? 'listening_confirm' : 'listening');
    } catch {
      const blockedMsg = 'Microphone permission allow karein, ya neeche type karke check karein.';
      speakAnnouncement(blockedMsg);
      if (mode === 'confirm') {
        setInfoNotice(blockedMsg);
        setStage('awaiting_confirm');
      } else {
        setAssistantBubble({ tone: 'info', text: blockedMsg });
        setStage('idle');
      }
      return;
    }

    // Run Web SpeechRecognition in parallel for instant live captions
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (SpeechRec) {
      try {
        const recognition = new SpeechRec();
        recognition.lang = language;
        recognition.interimResults = true;
        recognition.maxAlternatives = 1;
        recognition.continuous = true;

        recognition.onresult = (event) => {
          const text = Array.from(event.results)
            .map((res) => res[0]?.transcript || '')
            .join(' ')
            .trim();
          if (text) {
            latestTranscriptRef.current = text;
            if (captureModeRef.current === 'confirm') {
              setConfirmTranscript(text);
            } else {
              setTranscript(text);
            }
          }
        };
        recognition.onerror = () => {
          // WAV recorder + local/Gemini STT handles it smoothly
        };
        recognitionRef.current = recognition;
        recognition.start();
      } catch {
        // WAV recorder continues smoothly
      }
    }
  };

  const subtotal = previewItems.reduce((s, e) => s + e.item.price * e.quantity, 0);
  const totalPayable = subtotal + deliveryFee;
  const isOrderMicActive = stage === 'listening';
  const isConfirmMicActive = stage === 'listening_confirm';
  const showConfirmPanel =
    (stage === 'awaiting_confirm' ||
      stage === 'listening_confirm' ||
      stage === 'checking_confirm') &&
    previewItems.length > 0;

  return (
    <div className="mx-auto max-w-2xl space-y-3 sm:space-y-4">
      <div className="hidden items-center justify-between gap-2 sm:flex">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Menu
        </button>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-extrabold text-emerald-700 ring-1 ring-emerald-200">
          <Volume2 className="h-3.5 w-3.5" />
          Whisper Hindi/Hinglish AI {geminiConfigured ? '• Neural Active' : '• Local Neural'}
        </span>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-md sm:rounded-3xl sm:shadow-xl">
        <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-rose-950 px-3.5 py-3 text-white sm:px-6 sm:py-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-slate-950 shadow-md sm:h-10 sm:w-10 sm:rounded-2xl">
                <Sparkles className="h-4 w-4 sm:h-5 sm:w-5" />
              </div>
              <div>
                <h1 className="font-display text-sm font-black sm:text-lg">
                  Zestoo Bol • Voice Order
                </h1>
                <p className="text-[10px] text-slate-300 sm:text-[11px]">
                  Price &amp; time batakar aapke &quot;Haan&quot; par order karega
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 rounded-xl bg-white/10 p-1">
              {(['en-IN', 'hi-IN'] as const).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setLanguage(lang)}
                  className={`rounded-lg px-2 py-1 text-[10px] font-bold transition sm:text-[11px] ${
                    language === lang ? 'bg-amber-400 text-slate-950' : 'text-slate-200'
                  }`}
                >
                  {lang === 'en-IN' ? 'Hinglish' : 'हिन्दी'}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-3 p-3.5 sm:space-y-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs">
            <div className="flex min-w-0 items-center gap-1.5 text-slate-700">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#E11D48]" />
              <span className="truncate">
                <strong>{selectedAddress.label}</strong> • {selectedAddress.detail}
              </span>
            </div>
            <span className="inline-flex items-center gap-2">
              <button
                type="button"
                onClick={() => setLiveConversation((v) => !v)}
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold transition ${
                  liveConversation
                    ? 'bg-emerald-100 text-emerald-800 ring-1 ring-emerald-300'
                    : 'bg-slate-200 text-slate-600'
                }`}
              >
                {liveConversation ? '● Live Chat ON' : 'Live Chat OFF'}
              </button>
              <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-700 ring-1 ring-slate-200">
                <Wallet className="h-3 w-3 text-emerald-600" />
                {paymentMethod}
              </span>
            </span>
          </div>

          {/* Pulsing Mic + Real-Time Volume Level Meter */}
          <div className="flex flex-col items-center rounded-3xl bg-gradient-to-b from-slate-50/70 to-white py-5 text-center">
            <div className="relative">
              {isOrderMicActive && (
                <span className="animate-pulse-ring absolute inset-0 rounded-full bg-[#E11D48]" />
              )}
              <button
                type="button"
                disabled={stage === 'transcribing' || stage === 'checking_confirm'}
                onClick={
                  isOrderMicActive
                    ? () => void finalizeAudioAndProcess()
                    : () => void startListening('order')
                }
                className={`relative flex h-24 w-24 items-center justify-center rounded-full shadow-2xl transition active:scale-95 disabled:opacity-60 ${
                  isOrderMicActive
                    ? 'bg-[#E11D48] text-white'
                    : 'bg-slate-950 text-amber-300 hover:bg-slate-800'
                }`}
              >
                {isOrderMicActive ? <MicOff className="h-9 w-9" /> : <Mic className="h-9 w-9" />}
              </button>
            </div>

            {isOrderMicActive && (
              <div className="mt-4 flex flex-col items-center gap-1.5">
                <div className="flex h-7 items-end gap-1.5">
                  {[0.4, 0.75, 1, 0.75, 0.4].map((mult, idx) => {
                    const barHeight = Math.max(
                      6,
                      Math.min(28, Math.round(audioVolume * mult * 0.45))
                    );
                    return (
                      <span
                        key={idx}
                        style={{ height: `${barHeight}px` }}
                        className={`w-2 rounded-full transition-all duration-75 ${
                          audioVolume >= 8 ? 'bg-emerald-500' : 'bg-rose-300'
                        }`}
                      />
                    );
                  })}
                </div>
                <span className="text-[11px] font-bold text-emerald-700">
                  {audioVolume >= 8
                    ? `Awaaz sun raha hai (${audioVolume}%) — pause karne par check karega`
                    : 'Mic ON hai — ab dish ya restaurant bolein'}
                </span>
              </div>
            )}

            <p className="mt-3 font-display text-sm font-extrabold text-slate-900">
              {stage === 'listening'
                ? 'Sun raha hu... Stop tap karein ya 2 sec rukein'
                : stage === 'transcribing'
                ? 'Menu & restaurant check ho raha hai...'
                : 'Mic Tap Karein & Khana Order Karein'}
            </p>

            {isOrderMicActive && (
              <button
                type="button"
                onClick={() => void finalizeAudioAndProcess()}
                className="mt-2.5 rounded-full bg-rose-100 px-4 py-1.5 text-xs font-extrabold text-[#E11D48] hover:bg-rose-200"
              >
                ■ Stop &amp; Check Availability
              </button>
            )}

            {transcript && (
              <p className="mt-2.5 rounded-full border border-slate-200 bg-white px-3.5 py-1 text-xs font-semibold text-slate-700">
                Aapne kaha: “{transcript}”
              </p>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!manualText.trim()) return;
              void processCommand(manualText);
              setManualText('');
            }}
            className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-1.5 focus-within:border-[#E11D48] focus-within:bg-white"
          >
            <input
              ref={inputRef}
              type="text"
              value={manualText}
              onChange={(e) => setManualText(e.target.value)}
              placeholder='Likhein: "2 Paneer Pizza" ya restaurant'
              className="min-w-0 flex-1 bg-transparent px-3 py-1.5 text-sm text-slate-900 outline-none placeholder:text-slate-400"
            />
            <button
              type="submit"
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#E11D48] px-3.5 py-2 text-xs font-extrabold text-white hover:bg-rose-700"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Check</span>
            </button>
          </form>

          <div className="space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Quick Voice Examples
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {VOICE_EXAMPLE_PROMPTS.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => void processCommand(sample)}
                  className="truncate rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-xs font-semibold text-slate-700 transition hover:border-[#E11D48] hover:bg-rose-50/40 hover:text-[#E11D48]"
                  title={sample}
                >
                  🎙️ {sample}
                </button>
              ))}
            </div>
          </div>

          {infoNotice && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs font-medium text-amber-950">
              {infoNotice}
            </div>
          )}

          {assistantBubble && (
            <div
              className={`flex items-start justify-between gap-3 rounded-2xl border p-4 text-xs shadow-xs ${
                assistantBubble.tone === 'unavailable'
                  ? 'border-amber-200 bg-amber-50 text-amber-950'
                  : 'border-slate-200 bg-slate-50 text-slate-800'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900 text-amber-300">
                  <Volume2 className="h-3.5 w-3.5" />
                </div>
                <div className="space-y-0.5">
                  <p className="font-extrabold text-slate-950">Zestoo Voice Assistant</p>
                  <p className="font-medium leading-relaxed">{assistantBubble.text}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => speakAnnouncement(assistantBubble.text)}
                className="shrink-0 rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"
              >
                Sunein
              </button>
            </div>
          )}

          {showConfirmPanel && (
            <div className="rounded-3xl border-2 border-amber-400 bg-slate-950 p-5 text-white shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Volume2 className="h-5 w-5 animate-pulse text-amber-300" />
                  <span className="font-display text-sm font-black text-amber-300">
                    Kya Aap Order Confirm Kar Rahe Hain? (Haan / Nahi)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => speakAnnouncement(announcementText)}
                  className="rounded-lg bg-white/15 px-2.5 py-1 text-[11px] font-bold hover:bg-white/25"
                >
                  Dubara Sunein
                </button>
              </div>

              <p className="mt-2 rounded-xl bg-white/5 p-3 text-xs leading-relaxed text-slate-200">
                “{announcementText}”
              </p>

              {/* Price + Restaurant + ETA highlights */}
              <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-xl bg-white/10 p-2.5">
                  <Store className="mx-auto h-4 w-4 text-amber-300" />
                  <p className="mt-1 truncate font-bold text-white">
                    {storeNames.join(', ') || 'Zestoo Kitchen'}
                  </p>
                  <p className="text-[10px] text-slate-300">Restaurant</p>
                </div>
                <div className="rounded-xl bg-white/10 p-2.5">
                  <Wallet className="mx-auto h-4 w-4 text-emerald-400" />
                  <p className="mt-1 font-extrabold text-amber-300">₹{totalPayable}</p>
                  <p className="text-[10px] text-slate-300">
                    {deliveryFee === 0 ? 'Free Delivery' : `Incl. ₹${deliveryFee} fee`}
                  </p>
                </div>
                <div className="rounded-xl bg-white/10 p-2.5">
                  <Clock className="mx-auto h-4 w-4 text-sky-300" />
                  <p className="mt-1 font-extrabold text-white">{etaMinutes} mins</p>
                  <p className="text-[10px] text-slate-300">Delivery Time</p>
                </div>
              </div>

              <div className="mt-3 space-y-2">
                {previewItems.map(({ item, quantity }) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded-xl bg-white/10 px-3 py-2 text-xs"
                  >
                    <span className="font-bold">
                      {quantity} × {item.name}{' '}
                      <span className="font-normal text-slate-300">({item.eta})</span>
                    </span>
                    <span className="font-extrabold text-amber-300">
                      ₹{item.price * quantity}
                    </span>
                  </div>
                ))}
              </div>

              {/* Confirmation Voice Listening Indicator */}
              {isConfirmMicActive ? (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-400/50 bg-emerald-500/15 px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-2">
                    <Mic className="h-4 w-4 animate-pulse text-emerald-400" />
                    <span className="font-bold text-emerald-200">
                      Sun raha hu... &quot;Haan&quot; ya &quot;Nahi&quot; bolein! ({audioVolume}%)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void finalizeAudioAndProcess()}
                    className="rounded-lg bg-emerald-400 px-2.5 py-1 text-[11px] font-black text-slate-950"
                  >
                    Reply Process Karein
                  </button>
                </div>
              ) : stage === 'checking_confirm' ? (
                <div className="mt-4 rounded-2xl bg-white/10 px-3.5 py-2.5 text-center text-xs font-bold text-amber-300">
                  Aapka jawaab (&quot;Haan / Nahi&quot;) check ho raha hai...
                </div>
              ) : (
                <div className="mt-4 flex items-center justify-between gap-2 rounded-2xl bg-white/10 px-3.5 py-2 text-xs">
                  <span className="text-slate-200">
                    Bolkar confirm karne ke liye mic tap karein:
                  </span>
                  <button
                    type="button"
                    onClick={() => void startListening('confirm')}
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-3 py-1 text-[11px] font-black text-slate-950"
                  >
                    <Mic className="h-3.5 w-3.5" />
                    Haan / Nahi Bolein
                  </button>
                </div>
              )}

              {confirmTranscript && (
                <p className="mt-2 text-center text-[11px] font-semibold text-amber-200">
                  Jawaab suna: “{confirmTranscript}”
                </p>
              )}

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => cancelPendingOrder()}
                  className="inline-flex items-center gap-1 rounded-xl bg-rose-500/20 px-4 py-2.5 text-xs font-extrabold text-rose-200 hover:bg-rose-500/30"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Nahi, Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onAddItemsToCart(previewItems);
                    cancelPendingOrder('Items cart mein add kar diye gaye hain.');
                  }}
                  className="inline-flex items-center gap-1 rounded-xl bg-white px-4 py-2.5 text-xs font-extrabold text-slate-950"
                >
                  <ShoppingBag className="h-3.5 w-3.5" />
                  Sirf Cart
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void confirmOrderNow(previewItems, orderTranscriptRef.current)
                  }
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-400 px-4 py-2.5 text-xs font-black text-slate-950 hover:bg-emerald-300"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Haan, Order Karein • ₹{totalPayable}
                </button>
              </div>
            </div>
          )}

          {stage === 'confirmed' && confirmedOrder && (
            <div className="rounded-3xl border border-emerald-200 bg-emerald-50 p-5 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
              <h3 className="mt-2 font-display text-lg font-black text-slate-950">
                {confirmedOrder.items.map((e) => `${e.quantity}× ${e.item.name}`).join(', ')} Confirmed!
              </h3>
              <p className="mt-1 text-xs text-slate-600">
                Total ₹{confirmedOrder.total} ({confirmedOrder.paymentMethod}) • ETA{' '}
                {confirmedOrder.etaMinutes} mins • Ref #{confirmedOrder.id}
              </p>
              <button
                type="button"
                onClick={() => onViewOrder(confirmedOrder.id)}
                className="mt-4 rounded-2xl bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700"
              >
                Track Order Live →
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
