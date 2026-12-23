import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  MessageSquareText,
  Mic,
  MicOff,
  Send,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { api, extractApiError } from '../services/api';

interface ChatAction {
  label: string;
  to: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  actions?: ChatAction[];
  isError?: boolean;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionInstance) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function stripForSpeech(text: string): string {
  return text
    .replace(/\*\*/g, '')
    .replace(/[*_`#>]/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/₹/g, 'rupees ')
    .replace(/\s+/g, ' ')
    .trim();
}

const WELCOME_MSG: ChatMessage = {
  id: 'welcome',
  role: 'assistant',
  text: 'Hello! I am RailReserve AI, your railway travel assistant. Ask me to find trains between two stations, compare the cheapest or fastest route, check seat counts, look up a PNR, or guide you through booking and cancellations.',
};

const QUICK_PROMPTS = [
  'Cheapest train from Delhi to Mumbai?',
  'Fastest Bengaluru to Chennai train?',
  'How can I download my ticket?',
  'How do I cancel a booking?',
];

export const RailReserveAIChat: React.FC = () => {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MSG]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  // Voice states
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState('');
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const supportsSpeechInput = Boolean(getSpeechRecognitionCtor());
  const supportsSpeechOutput = typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending, open]);

  useEffect(() => {
    return () => {
      if (supportsSpeechOutput) window.speechSynthesis.cancel();
      recognitionRef.current?.stop();
    };
  }, [supportsSpeechOutput]);

  const stopSpeaking = () => {
    if (supportsSpeechOutput) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  };

  const speakText = (raw: string) => {
    if (!supportsSpeechOutput || !autoSpeak) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(stripForSpeech(raw));
      utterance.rate = 1.02;
      utterance.pitch = 1;
      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      window.speechSynthesis.speak(utterance);
    } catch {
      setIsSpeaking(false);
    }
  };

  const sendMessage = async (textToSend?: string) => {
    const content = (textToSend ?? input).trim();
    if (!content || sending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: content,
    };
    const nextHistory = [...messages.filter((m) => !m.isError && m.id !== 'welcome'), userMsg].slice(-6);

    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setInput('');
    setSending(true);
    setVoiceNote('');

    try {
      const res = await api.post<{ reply: string; actions?: ChatAction[] }>('/ai/chat', {
        message: content,
        history: nextHistory.slice(0, -1).map((m) => ({ role: m.role, text: m.text })),
      });
      const replyMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: res.data.reply,
        actions: res.data.actions || [],
      };
      setMessages((prev) => [...prev, replyMsg]);
      speakText(res.data.reply);
    } catch (err) {
      const errMsg = extractApiError(err, 'RailReserve AI is temporarily unavailable. Please try again.');
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: errMsg,
          isError: true,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const toggleListening = () => {
    if (!supportsSpeechInput) {
      setVoiceNote('Voice dictation is not supported in this browser. Type your question below.');
      return;
    }
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    stopSpeaking();
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setInput(transcript);
        sendMessage(transcript);
      }
    };
    rec.onerror = () => {
      setVoiceNote('Could not capture microphone audio. You can type your message instead.');
      setIsListening(false);
    };
    rec.onend = () => {
      setIsListening(false);
    };
    recognitionRef.current = rec;
    setVoiceNote('');
    setIsListening(true);
    try {
      rec.start();
    } catch {
      setIsListening(false);
      setVoiceNote('Microphone access was blocked. Please type your message.');
    }
  };

  const handleClear = () => {
    stopSpeaking();
    setMessages([WELCOME_MSG]);
    setVoiceNote('');
  };

  return (
    <>
      {/* Floating launcher button */}
      <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? 'Close RailReserve AI assistant' : 'Open RailReserve AI assistant'}
          className="inline-flex items-center gap-2.5 h-12 sm:h-13 px-4 sm:px-5 rounded-full bg-[#0B1F3A] dark:bg-[#1D4ED8] text-white shadow-[0_10px_30px_rgba(11,31,58,0.35)] hover:bg-[#1D4ED8] dark:hover:bg-blue-500 border border-white/15 transition-all cursor-pointer"
        >
          {open ? (
            <X className="w-5 h-5" />
          ) : (
            <>
              <MessageSquareText className="w-5 h-5 text-[#FDBA74]" />
              <span className="text-sm font-semibold whitespace-nowrap hidden sm:inline">RailReserve AI</span>
            </>
          )}
        </button>
      </div>

      {/* Chat panel */}
      <AnimatePresence>
        {open && (
          <motion.section
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            aria-label="RailReserve AI Assistant"
            className="fixed bottom-20 left-3 right-3 sm:left-auto sm:right-6 sm:bottom-22 z-50 sm:w-[390px] h-[72vh] max-h-[580px] flex flex-col bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-700 rounded-2xl shadow-[0_24px_60px_rgba(6,19,37,0.3)] overflow-hidden"
          >
            {/* Header */}
            <header className="px-4 py-3.5 bg-[#0B1F3A] dark:bg-[#061325] text-white border-b border-white/10 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-display text-sm font-bold leading-tight truncate">
                  RailReserve AI
                </h2>
                <p className="text-[11px] text-slate-300 truncate">
                  Your Railway Travel Assistant
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (autoSpeak) stopSpeaking();
                    setAutoSpeak((v) => !v);
                  }}
                  title={autoSpeak ? 'Mute auto-voice replies' : 'Enable auto-voice replies'}
                  aria-label={autoSpeak ? 'Mute auto-voice replies' : 'Enable auto-voice replies'}
                  className={`p-2 rounded-lg transition-colors cursor-pointer ${
                    autoSpeak ? 'bg-[#1D4ED8] text-white' : 'bg-white/10 text-slate-300 hover:bg-white/20'
                  }`}
                >
                  {autoSpeak ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={handleClear}
                  title="Clear conversation"
                  aria-label="Clear conversation"
                  className="p-2 rounded-lg bg-white/10 text-slate-300 hover:bg-white/20 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopSpeaking();
                    setOpen(false);
                  }}
                  aria-label="Close assistant"
                  className="p-2 rounded-lg bg-white/10 text-slate-300 hover:bg-white/20 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </header>

            {/* Voice status strip when speaking or listening */}
            {(isSpeaking || isListening) && (
              <div className="px-4 py-2 bg-[#1D4ED8]/10 dark:bg-blue-900/35 border-b border-blue-200 dark:border-blue-800/60 flex items-center justify-between text-xs">
                <span className="font-medium text-[#1D4ED8] dark:text-blue-300">
                  {isListening ? 'Listening for your voice question...' : 'Speaking reply aloud...'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (isListening) {
                      recognitionRef.current?.stop();
                      setIsListening(false);
                    } else {
                      stopSpeaking();
                    }
                  }}
                  className="font-semibold text-[#EA580C] hover:underline cursor-pointer"
                >
                  Stop
                </button>
              </div>
            )}

            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5 bg-[#F4F7FB] dark:bg-[#061325]/60">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                      m.role === 'user'
                        ? 'bg-[#1D4ED8] text-white'
                        : m.isError
                          ? 'bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
                          : 'bg-white dark:bg-[#102645] border border-slate-200 dark:border-slate-700 text-[#0B1F3A] dark:text-slate-100'
                    }`}
                  >
                    {m.text}
                  </div>
                  {m.actions && m.actions.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {m.actions.map((act) => (
                        <button
                          key={act.to}
                          type="button"
                          onClick={() => {
                            navigate(act.to);
                            setOpen(false);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#EA580C] bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-800/60 hover:bg-orange-100 dark:hover:bg-orange-900/50 rounded-md transition-colors cursor-pointer"
                        >
                          {act.label}
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              {sending && (
                <div className="flex items-start">
                  <div className="bg-white dark:bg-[#102645] border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-slate-500 dark:text-slate-300 inline-flex items-center gap-2">
                    <span className="inline-flex gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#1D4ED8] animate-bounce" />
                      <span className="w-1.5 h-1.5 rounded-full bg-[#EA580C] animate-bounce [animation-delay:120ms]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-[#1D4ED8] animate-bounce [animation-delay:240ms]" />
                    </span>
                    Checking RailReserve...
                  </div>
                </div>
              )}

              {messages.length === 1 && !sending && (
                <div className="pt-2 space-y-1.5">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Try asking:</p>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_PROMPTS.map((qp) => (
                      <button
                        key={qp}
                        type="button"
                        onClick={() => sendMessage(qp)}
                        className="text-left text-xs px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#102645] border border-slate-200 dark:border-slate-700 text-[#0B1F3A] dark:text-slate-200 hover:border-[#1D4ED8] transition-colors cursor-pointer"
                      >
                        {qp}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div ref={endRef} />
            </div>

            {voiceNote && (
              <div className="px-4 py-1.5 text-[11px] bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 border-t border-amber-200 dark:border-amber-800/50">
                {voiceNote}
              </div>
            )}

            {/* Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage();
              }}
              className="p-3 bg-white dark:bg-[#0B1F3A] border-t border-slate-200 dark:border-slate-700 flex items-center gap-2"
            >
              <button
                type="button"
                onClick={toggleListening}
                aria-label={isListening ? 'Stop microphone' : 'Start voice input'}
                title={supportsSpeechInput ? 'Speak your question' : 'Voice input unsupported'}
                className={`w-10 h-10 shrink-0 rounded-lg inline-flex items-center justify-center border transition-colors cursor-pointer ${
                  isListening
                    ? 'bg-red-600 border-red-600 text-white'
                    : 'bg-slate-50 dark:bg-[#061325] border-slate-200 dark:border-slate-700 text-[#0B1F3A] dark:text-slate-200 hover:border-[#1D4ED8]'
                }`}
              >
                {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>

              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about trains, fares, PNR..."
                className="flex-1 h-10 px-3 text-sm bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg focus:border-[#1D4ED8] focus:outline-none"
              />

              <button
                type="submit"
                disabled={sending || !input.trim()}
                aria-label="Send message"
                className="w-10 h-10 shrink-0 rounded-lg inline-flex items-center justify-center bg-[#EA580C] hover:bg-[#C2410C] disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </motion.section>
        )}
      </AnimatePresence>
    </>
  );
};
