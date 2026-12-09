import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Info,
  Mic,
  MicOff,
  Send,
  ShoppingBag,
  Sparkles,
  Store,
  Volume2,
  X,
  XCircle,
  AlertCircle,
  MapPin,
  Wallet,
} from 'lucide-react';
import { VOICE_EXAMPLE_PROMPTS } from '../constants/uiConstants';
import { CartEntry, OrderRecord, PaymentMethod, SavedAddress } from '../../../types';
import {
  ENV_CONFIG,
  parseVoiceOrderViaApi,
  transcribeVoiceAudioViaApi,
} from '../../../services/api';
import { playOrderChime, speakAnnouncement, stopSpeaking } from '../../../services/speechAndSound';
import { startWavRecorder, WavRecordingSession } from '../../../services/wavRecorder';
import { interpretVoiceConfirmation } from '../utils/voiceParser';

interface VoiceAutoOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedAddress: SavedAddress;
  paymentMethod: PaymentMethod;
  initialPreviewItems?: CartEntry[] | null;
  initialTranscript?: string;
  autoRunCommand?: string;
  onAddItemsToCart: (items: CartEntry[]) => void;
  onClearCart: () => void;
  onPlaceAutoOrder: (
    items: CartEntry[],
    orderedVia: 'voice' | 'manual',
    transcript?: string
  ) => Promise<OrderRecord> | OrderRecord;
  onViewOrder: (orderId: string) => void;
}

type ModalStage =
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
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

export const VoiceAutoOrderModal: React.FC<VoiceAutoOrderModalProps> = ({
  isOpen,
  onClose,
  selectedAddress,
  paymentMethod,
  initialPreviewItems,
  initialTranscript,
  autoRunCommand,
  onAddItemsToCart,
  onClearCart,
  onPlaceAutoOrder,
  onViewOrder,
}) => {
  const [stage, setStage] = useState<ModalStage>('idle');
  const [language, setLanguage] = useState<'en-IN' | 'hi-IN'>(ENV_CONFIG.defaultVoiceLang);
  const [transcript, setTranscript] = useState('');
  const [confirmTranscript, setConfirmTranscript] = useState('');
  const [manualText, setManualText] = useState('');
  const [previewItems, setPreviewItems] = useState<CartEntry[]>([]);
  const [etaMinutes, setEtaMinutes] = useState<number>(20);
  const [storeNames, setStoreNames] = useState<string[]>([]);
  const [announcementText, setAnnouncementText] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [infoNotice, setInfoNotice] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);
  const [audioVolume, setAudioVolume] = useState(0);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const wavSessionRef = useRef<WavRecordingSession | null>(null);
  const processingRef = useRef(false);
  const latestTranscriptRef = useRef('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const flowIdRef = useRef(0);
  const captureModeRef = useRef<'order' | 'confirm'>('order');
  const previewItemsRef = useRef<CartEntry[]>([]);
  const orderTranscriptRef = useRef('');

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

  const clearTimersAndSpeech = () => {
    flowIdRef.current += 1;
    stopRecordingHardware();
    stopSpeaking();
  };

  useEffect(() => {
    if (!isOpen) {
      clearTimersAndSpeech();
      return;
    }

    if (initialPreviewItems && initialPreviewItems.length > 0) {
      flowIdRef.current += 1;
      const currentFlow = flowIdRef.current;
      const calcSubtotal = initialPreviewItems.reduce(
        (sum, entry) => sum + entry.item.price * entry.quantity,
        0
      );
      const calcFee = calcSubtotal >= 199 || calcSubtotal === 0 ? 0 : 25;
      const calcTotal = calcSubtotal + calcFee;
      const calcEta = initialPreviewItems.reduce((mx, e) => {
        const m = String(e.item.eta || '').match(/\d+/);
        return Math.max(mx, m ? Number(m[0]) : 20);
      }, 15);
      const stores = Array.from(new Set(initialPreviewItems.map((e) => e.item.storeName)));
      const summaryNames = initialPreviewItems
        .map((e) => `${e.quantity} ${e.item.name} (₹${e.item.price * e.quantity})`)
        .join(', ');
      const spoken = `Aapka order: ${summaryNames}, ${stores.join(', ')} se. Total price ₹${calcTotal} hai. Ye lagbhag ${calcEta} minute mein aayega. Kya aap order confirm kar rahe hain? Haan ya Nahi bolein.`;

      const tr = initialTranscript || summaryNames;
      setTranscript(tr);
      orderTranscriptRef.current = tr;
      setPreviewItems(initialPreviewItems);
      previewItemsRef.current = initialPreviewItems;
      setEtaMinutes(calcEta);
      setStoreNames(stores);
      setAnnouncementText(spoken);
      setConfirmedOrder(null);
      setErrorMessage('');
      setInfoNotice('');
      setConfirmTranscript('');
      setStage('awaiting_confirm');
      speakAnnouncement(spoken, () => {
        if (flowIdRef.current === currentFlow && previewItemsRef.current.length > 0) {
          void startVoiceListening('confirm');
        }
      });
    } else if (autoRunCommand && autoRunCommand.trim()) {
      setConfirmedOrder(null);
      setErrorMessage('');
      setInfoNotice('');
      void processSpokenCommand(autoRunCommand);
    } else {
      setStage('idle');
      setTranscript('');
      setConfirmTranscript('');
      setManualText('');
      setPreviewItems([]);
      previewItemsRef.current = [];
      setAnnouncementText('');
      setErrorMessage('');
      setInfoNotice('');
      setConfirmedOrder(null);
      const bootTimer = window.setTimeout(() => {
        void startVoiceListening('order');
      }, 120);
      return () => {
        window.clearTimeout(bootTimer);
        clearTimersAndSpeech();
      };
    }

    return () => {
      clearTimersAndSpeech();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialPreviewItems, autoRunCommand]);

  const confirmAndPlaceOrder = async () => {
    if (previewItemsRef.current.length === 0) return;
    clearTimersAndSpeech();
    const placed = await onPlaceAutoOrder(
      previewItemsRef.current,
      'voice',
      orderTranscriptRef.current
    );
    const dishNames = placed.items.map((e) => `${e.quantity} ${e.item.name}`).join(' aur ');
    setConfirmedOrder(placed);
    setPreviewItems([]);
    previewItemsRef.current = [];
    setStage('confirmed');
    playOrderChime();
    speakAnnouncement(
      `Dhanyawad! Aapka ${dishNames} ka order confirm ho gaya hai! ${placed.etaMinutes} minute mein food pahunchega.`
    );
  };

  const cancelPendingOrder = (
    spokenReply = 'Theek hai, aapka order cancel kar diya gaya hai. Koi aur khana chahiye toh bolein.',
    reopenAfter = false
  ) => {
    clearTimersAndSpeech();
    const currentFlow = flowIdRef.current;
    setPreviewItems([]);
    previewItemsRef.current = [];
    setConfirmTranscript('');
    setInfoNotice(spokenReply);
    setStage('idle');
    speakAnnouncement(spokenReply, () => {
      if (reopenAfter && flowIdRef.current === currentFlow) {
        void startVoiceListening('order');
      }
    });
  };

  const handleConfirmReply = async (replyText: string) => {
    const cleaned = replyText.trim();
    setConfirmTranscript(cleaned);
    const decision = interpretVoiceConfirmation(cleaned);

    if (decision === 'yes') {
      await confirmAndPlaceOrder();
      return;
    }

    if (decision === 'no') {
      cancelPendingOrder(
        'Theek hai, aapka order cancel kar diya gaya hai. Koi aur dish chahiye toh bolein.',
        true
      );
      return;
    }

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
          void startVoiceListening('confirm');
        }
      });
      return;
    }

    if (parsed.intent === 'order' && parsed.matchedItems.length > 0) {
      await processSpokenCommand(cleaned);
      return;
    }

    setInfoNotice(
      `"${cleaned}" clear nahi tha — Haan, Nahi bolein ya koi sawal (restaurant, price, time) puchein.`
    );
    setStage('awaiting_confirm');
    speakAnnouncement(
      'Order confirm karne ke liye Haan bolein, cancel ke liye Nahi, ya koi bhi jankari puchein.',
      () => {
        if (flowIdRef.current === currentFlow && previewItemsRef.current.length > 0) {
          void startVoiceListening('confirm');
        }
      }
    );
  };

  const processSpokenCommand = async (spokenText: string) => {
    const trimmed = spokenText.trim();
    if (!trimmed) return;
    flowIdRef.current += 1;
    const currentFlow = flowIdRef.current;

    setTranscript(trimmed);
    orderTranscriptRef.current = trimmed;
    setManualText(trimmed);
    setConfirmTranscript('');
    setErrorMessage('');
    setInfoNotice('');

    const parsed = await parseVoiceOrderViaApi(trimmed, true, {
      pendingItems: previewItemsRef.current,
      selectedAddress,
      paymentMethod,
    });
    if (flowIdRef.current !== currentFlow) return;

    const reopenAfterSpeak = () => {
      if (flowIdRef.current === currentFlow) {
        void startVoiceListening('order');
      }
    };

    if (parsed.intent === 'stop') {
      setPreviewItems([]);
      previewItemsRef.current = [];
      setInfoNotice(parsed.spokenSummary);
      speakAnnouncement(parsed.spokenSummary);
      setStage('idle');
      return;
    }

    if (parsed.intent === 'clear_cart') {
      onClearCart();
      setPreviewItems([]);
      previewItemsRef.current = [];
      setAnnouncementText(parsed.spokenSummary);
      speakAnnouncement(parsed.spokenSummary, reopenAfterSpeak);
      setStage('idle');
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
      setInfoNotice(parsed.spokenSummary);
      speakAnnouncement(parsed.spokenSummary, reopenAfterSpeak);
      setStage('idle');
      return;
    }

    if (
      parsed.intent === 'unknown' ||
      parsed.intent === 'unavailable' ||
      parsed.matchedItems.length === 0
    ) {
      setPreviewItems([]);
      previewItemsRef.current = [];
      setErrorMessage(parsed.spokenSummary);
      speakAnnouncement(parsed.spokenSummary, reopenAfterSpeak);
      setStage('error');
      return;
    }

    if (parsed.intent === 'add_only') {
      onAddItemsToCart(parsed.matchedItems);
      setPreviewItems([]);
      previewItemsRef.current = [];
      setInfoNotice(parsed.spokenSummary);
      speakAnnouncement(parsed.spokenSummary);
      setStage('idle');
      return;
    }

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
    setEtaMinutes(calcEta);
    setStoreNames(stores);
    setAnnouncementText(parsed.spokenSummary);
    setStage('awaiting_confirm');

    speakAnnouncement(parsed.spokenSummary, () => {
      if (flowIdRef.current === currentFlow && previewItemsRef.current.length > 0) {
        void startVoiceListening('confirm');
      }
    });
  };

  const stopVoiceListening = async () => {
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
          await processSpokenCommand(liveText);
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
        const msg =
          peakLevel < 0.0012
            ? mode === 'confirm'
              ? 'Mic se awaaz nahi aayi — Haan ya Nahi button dabayein ya mic unmute karein.'
              : 'Mic se bilkul awaaz nahi aa rahi hai — kripya laptop ya browser ka mic unmute karein.'
            : !hadSpeech
            ? mode === 'confirm'
              ? 'Koi jawaab nahi mila — Haan ya Nahi bolein ya button dabayein.'
              : 'Koi awaaz nahi mili — jab bolna ho tab mic tap karein.'
            : mode === 'confirm'
            ? 'Haan ya Nahi sunai nahi diya — dubara bolein ya button click karein.'
            : 'Awaaz bahut chhoti thi — mic tap karke apna food order bolein.';
        setInfoNotice(msg);
        setStage(mode === 'confirm' ? 'awaiting_confirm' : 'idle');
        speakAnnouncement(msg);
        return;
      }

      const transcribed = await transcribeVoiceAudioViaApi(base64Wav, 'audio/wav', mode);
      if (flowIdRef.current !== currentFlow) return;

      if (transcribed.transcript) {
        if (mode === 'confirm') {
          await handleConfirmReply(transcribed.transcript);
        } else {
          await processSpokenCommand(transcribed.transcript);
        }
      } else if (mode === 'confirm') {
        const retryMsg =
          'Awaaz clear nahi sunai di. Order confirm karne ke liye Haan bolein, cancel karne ke liye Nahi bolein.';
        setInfoNotice(retryMsg);
        setStage('awaiting_confirm');
        speakAnnouncement(retryMsg, () => {
          if (flowIdRef.current === currentFlow && previewItemsRef.current.length > 0) {
            void startVoiceListening('confirm');
          }
        });
      } else {
        const unclearMsg =
          'Maaf kijiye, aapki awaaz clear samajh nahi aayi. Kripya dubara saaf bolein.';
        setInfoNotice(unclearMsg);
        setStage('idle');
        speakAnnouncement(unclearMsg);
        inputRef.current?.focus();
      }
    } finally {
      processingRef.current = false;
    }
  };

  const startVoiceListening = async (mode: 'order' | 'confirm' = 'order') => {
    stopRecordingHardware();
    stopSpeaking();
    flowIdRef.current += 1;
    processingRef.current = false;
    captureModeRef.current = mode;
    latestTranscriptRef.current = '';

    if (mode === 'order') {
      setErrorMessage('');
      setInfoNotice('');
      setPreviewItems([]);
      previewItemsRef.current = [];
      setTranscript('');
      setConfirmTranscript('');
    } else {
      setErrorMessage('');
      setConfirmTranscript('');
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setInfoNotice(
        mode === 'confirm'
          ? 'Mic hardware available nahi hai — neeche Haan ya Nahi button dabayein.'
          : 'Browser mein microphone device available nahi hai — neeche type karein ya 1-tap chips use karein!'
      );
      if (mode === 'order') inputRef.current?.focus();
      return;
    }

    try {
      const wavSession = await startWavRecorder({
        onVolume: (lvl) => setAudioVolume(lvl),
        onAutoSilenceAfterSpeech: () => {
          void stopVoiceListening();
        },
        silenceMs: mode === 'confirm' ? 850 : 1150,
        idleTimeoutMs: 7000,
      });
      wavSessionRef.current = wavSession;
      setStage(mode === 'confirm' ? 'listening_confirm' : 'listening');
    } catch {
      if (mode === 'confirm') {
        setInfoNotice('Mic blocked hai — neeche "Haan, Order Karein" ya "Nahi" button dabayein.');
        setStage('awaiting_confirm');
      } else {
        setInfoNotice(
          'Mic permission allow nahi hai. Browser ke address bar se Mic allow karein ya neeche type karein!'
        );
        setStage('idle');
        inputRef.current?.focus();
      }
      return;
    }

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

        recognition.onresult = (event: SpeechRecognitionEventLike) => {
          const resultText = Array.from(event.results)
            .map((res) => res[0]?.transcript || '')
            .join(' ')
            .trim();
          if (resultText) {
            latestTranscriptRef.current = resultText;
            if (captureModeRef.current === 'confirm') {
              setConfirmTranscript(resultText);
            } else {
              setTranscript(resultText);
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

  if (!isOpen) return null;

  const subtotal = previewItems.reduce((sum, e) => sum + e.item.price * e.quantity, 0);
  const deliveryFee = subtotal >= 199 || subtotal === 0 ? 0 : 25;
  const total = subtotal + deliveryFee;

  const isMicActive = stage === 'listening';
  const isConfirmMicActive = stage === 'listening_confirm';
  const isConfirmView =
    stage === 'awaiting_confirm' ||
    stage === 'listening_confirm' ||
    stage === 'checking_confirm';

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/70 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="animate-float-up relative flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        {/* Top Zestoo Voice Header */}
        <div className="flex items-center justify-between bg-slate-950 px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-yellow-400 text-slate-950">
              <Mic className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-extrabold tracking-tight">
                Zestoo Bol • Smart Voice Order
              </h2>
              <p className="text-[11px] text-slate-300">
                Pehle check + price &amp; time batayega, phir aapke &quot;Haan&quot; par order!
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              clearTimersAndSpeech();
              onClose();
            }}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-800 text-slate-300 transition hover:bg-slate-700 hover:text-white"
            aria-label="Close voice order modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-5">
          {/* Language & Mode Bar */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-500">Voice Lang:</span>
              <button
                type="button"
                onClick={() => setLanguage('en-IN')}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                  language === 'en-IN'
                    ? 'bg-slate-950 text-yellow-400'
                    : 'bg-white text-slate-600 hover:bg-slate-200'
                }`}
              >
                Hinglish / EN
              </button>
              <button
                type="button"
                onClick={() => setLanguage('hi-IN')}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                  language === 'hi-IN'
                    ? 'bg-slate-950 text-yellow-400'
                    : 'bg-white text-slate-600 hover:bg-slate-200'
                }`}
              >
                हिंदी
              </button>
            </div>

            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800">
              Haan / Nahi Confirm
            </span>
          </div>

          {/* Stage: Idle / Listening / Transcribing / Error */}
          {(stage === 'idle' ||
            stage === 'listening' ||
            stage === 'transcribing' ||
            stage === 'error') && (
            <div className="flex flex-col items-center text-center">
              <div className="relative my-3 flex items-center justify-center">
                {isMicActive && (
                  <>
                    <span className="animate-pulse-ring absolute h-24 w-24 rounded-full bg-yellow-400/50" />
                    <span className="animate-pulse-ring absolute h-28 w-28 rounded-full bg-amber-300/30 [animation-delay:0.4s]" />
                  </>
                )}
                <button
                  type="button"
                  disabled={stage === 'transcribing'}
                  onClick={
                    isMicActive
                      ? () => void stopVoiceListening()
                      : () => void startVoiceListening('order')
                  }
                  className={`relative z-10 flex h-20 w-20 items-center justify-center rounded-full shadow-xl transition-transform active:scale-95 disabled:opacity-60 ${
                    isMicActive
                      ? 'bg-red-500 text-white'
                      : 'bg-yellow-400 text-slate-950 hover:bg-yellow-300'
                  }`}
                >
                  {isMicActive ? <MicOff className="h-8 w-8" /> : <Mic className="h-8 w-8" />}
                </button>
              </div>

              {isMicActive && (
                <div className="mt-1 flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                  <span>Awaaz level: {audioVolume}%</span>
                </div>
              )}

              <p className="mt-2 font-display text-base font-bold text-slate-900">
                {stage === 'listening'
                  ? 'Sun raha hu... Dish ya restaurant ka naam bolein'
                  : stage === 'transcribing'
                  ? 'Awaaz check kar raha hu...'
                  : 'Mic dabakar bolein — jaise "2 Pizza aur 1 Cold Coffee"'}
              </p>

              {isMicActive && (
                <button
                  type="button"
                  onClick={() => void stopVoiceListening()}
                  className="mt-2 rounded-full bg-rose-100 px-3.5 py-1 text-xs font-bold text-rose-700"
                >
                  ■ Stop &amp; Check Availability
                </button>
              )}

              {transcript && (
                <div className="mt-3 w-full rounded-2xl border border-yellow-300 bg-yellow-50 px-4 py-2.5 text-sm font-semibold text-slate-900">
                  “{transcript}”
                </div>
              )}

              {infoNotice && (
                <div className="mt-3 flex w-full items-start gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-left text-xs font-medium text-amber-950">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <span>{infoNotice}</span>
                </div>
              )}

              {stage === 'error' && errorMessage && (
                <div className="mt-3 flex w-full items-start gap-2 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-left text-xs font-medium text-red-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-extrabold text-red-800">Available Nahi Hai</p>
                    <p>{errorMessage}</p>
                  </div>
                </div>
              )}

              {/* Direct Command Input */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void processSpokenCommand(manualText);
                }}
                className="mt-4 flex w-full items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-1.5 focus-within:border-[#E23744] focus-within:bg-white"
              >
                <input
                  ref={inputRef}
                  type="text"
                  value={manualText}
                  onChange={(e) => setManualText(e.target.value)}
                  placeholder='Type: "2 Pizza aur 1 Cold Coffee" ya "Samosa"'
                  className="flex-1 bg-transparent px-3 py-2 text-sm text-slate-900 outline-none placeholder:text-slate-400"
                />
                <button
                  type="submit"
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-slate-950 px-3.5 py-2 text-xs font-bold text-yellow-400 transition hover:bg-slate-800"
                >
                  <Send className="h-3.5 w-3.5" />
                  Check
                </button>
              </form>

              {/* Sample Quick Spoken Commands */}
              <div className="mt-4 w-full text-left">
                <p className="mb-2 flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                  Tap to try spoken commands
                </p>
                <div className="flex flex-wrap gap-2">
                  {VOICE_EXAMPLE_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void processSpokenCommand(prompt)}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-[#E23744] hover:bg-rose-50"
                    >
                      “{prompt}”
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Stage: Price + Time Told, Waiting for User's "Haan" or "Nahi" */}
          {isConfirmView && (
            <div className="space-y-4">
              <div className="rounded-2xl border-2 border-yellow-400 bg-yellow-50/90 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2 text-amber-900">
                    <Volume2 className="h-5 w-5 animate-pulse text-amber-600" />
                    <span className="font-display text-sm font-extrabold uppercase tracking-wide">
                      Kya Aap Order Confirm Kar Rahe Hain?
                    </span>
                  </div>
                  <span className="rounded-full bg-slate-950 px-2.5 py-0.5 text-xs font-extrabold text-yellow-400">
                    {etaMinutes} mins
                  </span>
                </div>

                <p className="mt-2 text-sm font-semibold leading-relaxed text-slate-900">
                  {announcementText}
                </p>

                <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[11px]">
                  <div className="rounded-xl bg-white p-2 shadow-sm">
                    <Store className="mx-auto h-3.5 w-3.5 text-[#E11D48]" />
                    <p className="mt-0.5 truncate font-bold text-slate-900">
                      {storeNames.join(', ') || 'Zestoo Kitchen'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white p-2 shadow-sm">
                    <Wallet className="mx-auto h-3.5 w-3.5 text-emerald-600" />
                    <p className="mt-0.5 font-extrabold text-slate-900">₹{total}</p>
                  </div>
                  <div className="rounded-xl bg-white p-2 shadow-sm">
                    <Clock className="mx-auto h-3.5 w-3.5 text-sky-600" />
                    <p className="mt-0.5 font-extrabold text-slate-900">{etaMinutes} mins</p>
                  </div>
                </div>
              </div>

              {isConfirmMicActive ? (
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs">
                  <span className="font-bold text-emerald-800">
                    🎙️ Sun raha hu... &quot;Haan&quot; ya &quot;Nahi&quot; bolein! ({audioVolume}%)
                  </span>
                  <button
                    type="button"
                    onClick={() => void stopVoiceListening()}
                    className="rounded-lg bg-emerald-600 px-2.5 py-1 font-bold text-white"
                  >
                    Process
                  </button>
                </div>
              ) : stage === 'checking_confirm' ? (
                <div className="rounded-2xl bg-slate-100 p-3 text-center text-xs font-bold text-slate-700">
                  Aapka jawaab (&quot;Haan / Nahi&quot;) check ho raha hai...
                </div>
              ) : (
                <div className="flex items-center justify-between rounded-2xl bg-slate-100 px-3.5 py-2 text-xs">
                  <span className="font-medium text-slate-700">Bolkar jawaab dein:</span>
                  <button
                    type="button"
                    onClick={() => void startVoiceListening('confirm')}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-950 px-3 py-1 font-bold text-yellow-400"
                  >
                    <Mic className="h-3.5 w-3.5" />
                    Haan / Nahi Bolein
                  </button>
                </div>
              )}

              {confirmTranscript && (
                <p className="text-center text-xs font-semibold text-slate-700">
                  Jawaab suna: “{confirmTranscript}”
                </p>
              )}

              {infoNotice && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-xs font-medium text-amber-950">
                  {infoNotice}
                </div>
              )}

              <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
                {previewItems.map(({ item, quantity }) => (
                  <div key={item.id} className="flex items-center gap-3 p-3">
                    <img
                      src={item.image}
                      alt={item.name}
                      className="h-14 w-14 rounded-xl bg-slate-100 object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-display text-sm font-bold text-slate-900">
                        {quantity} × {item.name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {item.storeName} • ₹{item.price} each • {item.eta}
                      </p>
                    </div>
                    <span className="font-display text-sm font-extrabold text-slate-950">
                      ₹{item.price * quantity}
                    </span>
                  </div>
                ))}
              </div>

              <div className="space-y-1.5 rounded-2xl bg-slate-50 p-3.5 text-xs text-slate-600">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-medium">
                    <MapPin className="h-3.5 w-3.5 text-[#E23744]" />
                    {selectedAddress.label}
                  </span>
                  <span className="max-w-[210px] truncate font-semibold text-slate-800">
                    {selectedAddress.detail}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-medium">
                    <Wallet className="h-3.5 w-3.5 text-emerald-600" />
                    Payment
                  </span>
                  <span className="font-semibold text-slate-800">{paymentMethod}</span>
                </div>
                <div className="flex items-center justify-between border-t border-slate-200 pt-2 text-sm font-extrabold text-slate-950">
                  <span>Grand Total {deliveryFee === 0 ? '(Free Delivery)' : '(+₹25 Delivery)'}</span>
                  <span>₹{total}</span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => cancelPendingOrder()}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl border border-slate-300 bg-white px-4 py-3 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
                >
                  <XCircle className="h-4 w-4 text-rose-500" />
                  Nahi, Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onAddItemsToCart(previewItems);
                    clearTimersAndSpeech();
                    onClose();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-100 px-3.5 py-3 text-xs font-bold text-slate-800 transition hover:bg-slate-200"
                >
                  <ShoppingBag className="h-4 w-4" />
                  Sirf Cart
                </button>
                <button
                  type="button"
                  onClick={() => void confirmAndPlaceOrder()}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 px-4 py-3 text-xs font-extrabold text-white shadow-md transition hover:bg-emerald-700"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Haan, Order Karein
                </button>
              </div>
            </div>
          )}

          {/* Stage: Automatically Confirmed! */}
          {stage === 'confirmed' && confirmedOrder && (
            <div className="flex flex-col items-center py-3 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                <CheckCircle2 className="h-10 w-10" />
              </div>
              <span className="mt-3 rounded-full bg-yellow-100 px-3 py-1 text-xs font-extrabold text-amber-900">
                VOICE ORDER CONFIRMED
              </span>
              <h3 className="mt-2 font-display text-xl font-extrabold text-slate-950">
                {confirmedOrder.items.map((i) => `${i.quantity}× ${i.item.name}`).join(', ')}
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                <strong className="text-slate-950">₹{confirmedOrder.total}</strong> • Ref #{confirmedOrder.id}
              </p>
              <p className="mt-1 text-xs font-medium text-emerald-700">
                Captain {confirmedOrder.captainName} assigned • ETA {confirmedOrder.etaMinutes} mins
              </p>

              <div className="mt-5 flex w-full gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    clearTimersAndSpeech();
                    setStage('idle');
                  }}
                  className="flex-1 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
                >
                  Ek Aur Order Bolein
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearTimersAndSpeech();
                    onViewOrder(confirmedOrder.id);
                    onClose();
                  }}
                  className="flex-1 rounded-2xl bg-slate-950 px-4 py-3 text-xs font-extrabold text-yellow-400 shadow-md transition hover:bg-slate-800"
                >
                  Live Track Order →
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
