import { afterEach, describe, expect, it, vi } from 'vitest';
import { listen, looksLikeQuestion, speechErrorText, speechSupported, transcriptOf } from './voice';

/** A results list as the browser hands it over. */
const results = (...parts: [string, boolean][]) => {
  const list = parts.map(([t, isFinal]) => Object.assign([{ transcript: t }], { isFinal }));
  return list as unknown as Parameters<typeof transcriptOf>[0];
};

describe('voice', () => {
  afterEach(() => {
    delete (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
  });

  it('joins what was heard and knows when it is settled', () => {
    expect(transcriptOf(results(['burgundy ', true], [' under  seventy', false]))).toEqual({ text: 'burgundy under seventy', final: false });
    expect(transcriptOf(results(['pinot noir', true]))).toEqual({ text: 'pinot noir', final: true });
    expect(transcriptOf(results())).toEqual({ text: '', final: false });
  });

  it('sends questions to Ask and keeps searches as searches', () => {
    expect(looksLikeQuestion('what should I open tonight')).toBe(true);
    expect(looksLikeQuestion('Which Burgundy do I have under 70?')).toBe(true);
    expect(looksLikeQuestion('recommend a white for fish tacos')).toBe(true);
    expect(looksLikeQuestion('Chassagne')).toBe(false);
    expect(looksLikeQuestion('Domaine Paul Pillot')).toBe(false);
    expect(looksLikeQuestion('')).toBe(false);
  });

  it('says nothing when the person simply stopped, and explains real failures', () => {
    expect(speechErrorText('no-speech')).toBeNull();
    expect(speechErrorText('aborted')).toBeNull();
    expect(speechErrorText('not-allowed')).toMatch(/Settings/);
    expect(speechErrorText('weird')).toMatch(/keyboard/);
  });

  it('offers no mic where the browser has no speech recognition', () => {
    expect(speechSupported()).toBe(false);
    expect(listen(vi.fn(), vi.fn())).toBeNull();
  });

  it('shows words as they come in, then sends the settled text exactly once', () => {
    let rec: { onresult: (e: unknown) => void; onend: () => void; onerror: (e: { error: string }) => void } | null = null;
    class FakeRecognition {
      lang = '';
      interimResults = false;
      continuous = true;
      maxAlternatives = 0;
      onresult = null;
      onerror = null;
      onend = null;
      start() {
        rec = this as never;
      }
      stop() {}
      abort() {}
    }
    (window as unknown as Record<string, unknown>).webkitSpeechRecognition = FakeRecognition;
    expect(speechSupported()).toBe(true);

    const onText = vi.fn();
    const onEnd = vi.fn();
    expect(listen(onText, onEnd)).not.toBeNull();
    rec!.onresult({ results: results(['what is ready', false]) });
    rec!.onresult({ results: results(['what is ready to drink', true]) });
    rec!.onend();

    expect(onText.mock.calls).toEqual([
      ['what is ready', false],
      ['what is ready to drink', false],
      ['what is ready to drink', true],
    ]);
    expect(onEnd).toHaveBeenCalledWith(null);
  });

  it('reports a blocked microphone and sends nothing', () => {
    let rec: { onend: () => void; onerror: (e: { error: string }) => void; onresult: (e: unknown) => void } | null = null;
    (window as unknown as Record<string, unknown>).webkitSpeechRecognition = class {
      onresult = null;
      onerror = null;
      onend = null;
      start() {
        rec = this as never;
      }
      stop() {}
      abort() {}
    };
    const onText = vi.fn();
    const onEnd = vi.fn();
    listen(onText, onEnd);
    rec!.onresult({ results: results(['hello', false]) });
    rec!.onerror({ error: 'not-allowed' });
    rec!.onend();
    expect(onText).toHaveBeenCalledTimes(1);
    expect(onEnd.mock.calls[0][0]).toMatch(/Settings/);
  });
});
