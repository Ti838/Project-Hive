'use client';

import { useEffect, useRef, useState } from 'react';
import { Languages, Mic, Square } from 'lucide-react';
import { api } from '@/lib/api';

type Direction = 'bn-en' | 'en-bn';

export function LiveCaptionBar() {
  const [active, setActive] = useState(false);
  const [direction, setDirection] = useState<Direction>('bn-en');
  const [transcript, setTranscript] = useState('');
  const [translated, setTranslated] = useState('');
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<any>(null);

  useEffect(() => {
    return () => {
      try { recRef.current?.stop(); } catch { /* ignore */ }
    };
  }, []);

  const stop = () => {
    try { recRef.current?.stop(); } catch { /* ignore */ }
    recRef.current = null;
    setActive(false);
  };

  const start = () => {
    setError(null);
    const w = typeof window !== 'undefined' ? (window as any) : null;
    const SR = w?.SpeechRecognition || w?.webkitSpeechRecognition;
    if (!SR) {
      setError('Live captions require Chrome, Edge, or Android Chrome.');
      return;
    }
    const rec = new SR();
    rec.lang = direction === 'bn-en' ? 'bn-BD' : 'en-US';
    rec.continuous = true;
    rec.interimResults = true;

    rec.onresult = async (ev: any) => {
      const last = ev.results[ev.results.length - 1];
      if (!last?.[0]?.transcript) return;
      const text = String(last[0].transcript).trim();
      setTranscript(text);
      if (last.isFinal && text.length >= 2) {
        const res = await api.platform.aiTranslate({
          text,
          sourceLanguage: direction === 'bn-en' ? 'bn' : 'en',
          targetLanguage: direction === 'bn-en' ? 'en' : 'bn',
        });
        if (res.ok && res.translatedText) setTranslated(res.translatedText);
      }
    };
    rec.onerror = () => setError('Microphone speech recognition stopped.');
    rec.onend = () => setActive(false);

    try {
      rec.start();
      recRef.current = rec;
      setActive(true);
    } catch {
      setError('Could not start speech captions.');
    }
  };

  return (
    <div className="fixed bottom-24 sm:bottom-24 inset-x-0 mx-auto w-[calc(100%-2rem)] max-w-lg z-40 flex flex-col items-center gap-2 pointer-events-none">
      {(transcript || translated || error) && (
        <div className="pointer-events-auto w-full rounded-2xl bg-black/75 backdrop-blur-xl border border-white/15 px-4 py-2.5 text-center shadow-2xl">
          {transcript && <p className="text-[11px] text-white/70 truncate">{transcript}</p>}
          {translated && <p className="text-sm font-medium text-white mt-0.5">{translated}</p>}
          {error && <p className="text-[11px] text-rose-300 mt-0.5">{error}</p>}
        </div>
      )}
      <div className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-black/70 backdrop-blur-xl border border-white/15 px-2 py-1 text-[11px] text-white shadow-lg">
        <Languages className="w-3.5 h-3.5 text-white/70 ml-1" />
        <button
          type="button"
          onClick={() => {
            if (active) stop();
            setDirection((d) => (d === 'bn-en' ? 'en-bn' : 'bn-en'));
            setTranscript(''); setTranslated('');
          }}
          className="px-2 py-0.5 rounded-full hover:bg-white/10 font-medium cursor-pointer"
          title="Switch translation direction"
        >
          {direction === 'bn-en' ? 'বাংলা → EN' : 'EN → বাংলা'}
        </button>
        <button
          type="button"
          onClick={active ? stop : start}
          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-semibold cursor-pointer transition-colors ${
            active ? 'bg-rose-500 text-white' : 'bg-white text-black hover:bg-white/90'
          }`}
        >
          {active ? <><Square className="w-2.5 h-2.5" /> Stop</> : <><Mic className="w-3 h-3" /> Captions</>}
        </button>
      </div>
    </div>
  );
}
