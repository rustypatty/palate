import { Keyboard, Mic } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { listen, type Listening } from '../lib/voice';
import { useToast } from './Toast';

/**
 * The full-screen listening view: a wine-red half moon rises from the bottom and glows while words
 * come in, with the words in large type above it. Tap anywhere to stop; it also stops on a pause.
 * onHeard gets the settled words once; onClose runs when it closes, heard or not.
 */
export function VoiceOverlay({ onHeard, onType, onClose }: { onHeard: (text: string) => void; onType: () => void; onClose: () => void }) {
  const toast = useToast();
  const [text, setText] = useState('');
  const [beat, setBeat] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const session = useRef<Listening | null>(null);
  const done = useRef(false);
  const cb = useRef({ onHeard, onClose, toast });
  cb.current = { onHeard, onClose, toast };

  useEffect(() => {
    // Each run owns its own session; a stopped one (StrictMode's first run) must not close the view.
    let alive = true;
    done.current = false;
    const finish = (after: () => void) => {
      if (!alive || done.current) return;
      done.current = true;
      setLeaving(true);
      // Let the arc sink before the page underneath takes over.
      window.setTimeout(after, 260);
    };
    const s = listen(
      (words, final) => {
        setText(words);
        setBeat((b) => b + 1);
        if (final) {
          finish(() => {
            cb.current.onClose();
            cb.current.onHeard(words);
          });
        }
      },
      (error) => {
        if (error) cb.current.toast(error);
        finish(() => cb.current.onClose());
      },
    );
    session.current = s;
    if (!s) finish(() => cb.current.onClose());
    return () => {
      alive = false;
      s?.stop();
    };
  }, []);

  const stop = () => session.current?.stop();

  return createPortal(
    <div className={`voice-layer${leaving ? ' leaving' : ''}`} role="dialog" aria-modal="true" aria-label="Listening" onClick={stop}>
      <div className="voice-words" aria-live="polite">
        {text ? <p className="said">{text}</p> : <p className="prompt">Ask about your wines, or say what you’re looking for</p>}
      </div>
      <div className="voice-moon">
        <span aria-hidden="true" key={beat} className={`voice-glow${beat ? ' beat' : ''}`} />
        <div className="voice-core">
          <span className="voice-mic" aria-hidden="true">
            <Mic size={30} strokeWidth={1.8} />
          </span>
          <span className="voice-hint">{text ? 'Tap to finish' : 'Listening…'}</span>
          <button
            type="button"
            className="voice-type"
            onClick={(e) => {
              e.stopPropagation();
              done.current = true;
              session.current?.stop();
              onClose();
              onType();
            }}
          >
            <Keyboard size={15} /> Type instead
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
