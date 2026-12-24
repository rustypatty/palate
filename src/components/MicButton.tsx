import { Mic } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { listen, speechSupported, type Listening } from '../lib/voice';
import { useToast } from './Toast';

/**
 * Tap to speak, tap again (or pause) to stop. Shown only where the browser can recognise speech;
 * elsewhere the keyboard's own mic still works.
 */
export function MicButton({ onText, className = '', disabled = false }: { onText: (text: string, final: boolean) => void; className?: string; disabled?: boolean }) {
  const toast = useToast();
  const [on, setOn] = useState(false);
  const session = useRef<Listening | null>(null);
  const latest = useRef(onText);
  latest.current = onText;

  useEffect(() => () => session.current?.stop(), []);
  if (!speechSupported()) return null;

  const toggle = () => {
    if (on) {
      session.current?.stop();
      return;
    }
    const s = listen(
      (text, final) => latest.current(text, final),
      (error) => {
        session.current = null;
        setOn(false);
        if (error) toast(error);
      },
    );
    if (s) {
      session.current = s;
      setOn(true);
    }
  };

  return (
    <button
      type="button"
      className={`mic-btn${on ? ' on' : ''} ${className}`.trim()}
      onClick={toggle}
      disabled={disabled}
      aria-pressed={on}
      aria-label={on ? 'Stop listening' : 'Speak'}
    >
      <Mic size={20} strokeWidth={1.9} />
    </button>
  );
}
