/**
 * Speaking a search or a question, with the browser's own speech recognition (free, no key).
 * Safari has it as webkitSpeechRecognition; some browsers, and some home-screen apps, don't,
 * so callers show a mic only when speechSupported() says so.
 */

interface RecognitionAlternative {
  transcript: string;
}
interface RecognitionResult {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: RecognitionAlternative;
}
interface RecognitionResultList {
  readonly length: number;
  [index: number]: RecognitionResult;
}
interface RecognitionEvent {
  readonly results: RecognitionResultList;
}
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionCtor = new () => Recognition;

function ctor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function speechSupported(): boolean {
  return ctor() !== null;
}

/** Everything heard so far, and whether the last piece is settled. */
export function transcriptOf(results: RecognitionResultList): { text: string; final: boolean } {
  let text = '';
  let final = results.length > 0;
  for (let i = 0; i < results.length; i++) {
    const r = results[i];
    text += r[0]?.transcript ?? '';
    if (!r.isFinal) final = false;
  }
  return { text: text.replace(/\s+/g, ' ').trim(), final };
}

/** Spoken words that read as a question for Ask rather than a search: "what should I open tonight". */
export function looksLikeQuestion(text: string): boolean {
  const t = text.trim().toLowerCase();
  if (!t) return false;
  if (t.endsWith('?')) return true;
  if (/^(what|which|who|where|when|why|how|should|would|could|can|do|does|did|is|are|any|recommend|suggest|find|show|tell|give|pick|help)\b/.test(t)) return true;
  return t.split(/\s+/).length >= 7;
}

/** Plain words for a recognition error, or null when there is nothing to say (the person stopped). */
export function speechErrorText(error: string): string | null {
  switch (error) {
    case 'aborted':
    case 'no-speech':
      return null;
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Voice isn’t allowed here. Allow the microphone and speech recognition for Palate in Settings, or use the keyboard’s mic.';
    case 'audio-capture':
      return 'No microphone was found.';
    case 'network':
      return 'Voice needs a connection. Try again when you’re online.';
    default:
      return 'Voice didn’t work. Try again, or use the keyboard’s mic.';
  }
}

export interface Listening {
  stop(): void;
}

/**
 * Listen once. onText is called as words come in (final: false) and exactly once more, with the
 * settled text, when listening ends (final: true). onEnd always runs last, with an error message or null.
 */
export function listen(onText: (text: string, final: boolean) => void, onEnd: (error: string | null) => void): Listening | null {
  const C = ctor();
  if (!C) return null;
  const rec = new C();
  rec.lang = (typeof navigator !== 'undefined' && navigator.language) || 'en-US';
  rec.interimResults = true;
  rec.continuous = false;
  rec.maxAlternatives = 1;
  let error: string | null = null;
  let last = '';
  rec.onresult = (e) => {
    // Shown as it comes in; the settled text is sent once, when listening ends.
    last = transcriptOf(e.results).text;
    onText(last, false);
  };
  rec.onerror = (e) => {
    error = speechErrorText(e.error);
  };
  rec.onend = () => {
    if (last && !error) onText(last, true);
    onEnd(error);
  };
  try {
    rec.start();
  } catch {
    onEnd('Voice didn’t start. Try again.');
    return null;
  }
  return { stop: () => rec.stop() };
}
