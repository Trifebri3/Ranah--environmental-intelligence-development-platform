/**
 * Indonesian Voice-to-Text (Web Speech Recognition API) & speech text cleaner.
 */

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
}

export function stripMarkdownForSpeech(md: string, maxChars = 360): string {
  const clean = md
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[.*?\]\(.*?\)/g, '')
    .replace(/\[([^\]]+)\]\([^\)]+\)/g, '$1')
    .replace(/[#*_>~-]+/g, ' ')
    .replace(/---[\s\S]*$/m, '') // skip citation footer for natural spoken summary
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length <= maxChars) return clean;
  const cut = clean.slice(0, maxChars);
  const lastDot = Math.max(cut.lastIndexOf('.'), cut.lastIndexOf('!'), cut.lastIndexOf('?'));
  return lastDot > 120 ? cut.slice(0, lastDot + 1) : cut + '.';
}

export interface ListeningSession {
  stop: () => void;
}

export function startIndonesianListening(opts: {
  onInterim?: (text: string) => void;
  onFinal: (text: string) => void;
  onEnd?: () => void;
  onError?: (msg: string) => void;
}): ListeningSession | null {
  if (!isSpeechRecognitionSupported()) {
    opts.onError?.('Browser ini belum mendukung fitur mikrofon suara. Gunakan Chrome atau Edge.');
    return null;
  }

  const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  const recognition = new SR();
  recognition.lang = 'id-ID';
  recognition.interimResults = true;
  recognition.continuous = false;
  recognition.maxAlternatives = 1;

  let finalTranscript = '';

  recognition.onresult = (event: any) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const piece = event.results[i][0].transcript;
      if (event.results[i].isFinal) {
        finalTranscript += piece;
      } else {
        interim += piece;
      }
    }
    if (interim) opts.onInterim?.((finalTranscript + ' ' + interim).trim());
    if (finalTranscript.trim()) {
      opts.onInterim?.(finalTranscript.trim());
    }
  };

  recognition.onerror = (event: any) => {
    const code = event?.error || 'unknown';
    if (code === 'not-allowed') {
      opts.onError?.('Izin mikrofon ditolak. Aktifkan izin mikrofon di browser Anda.');
    } else if (code !== 'no-speech' && code !== 'aborted') {
      opts.onError?.(`Kendala mikrofon: ${code}`);
    }
    opts.onEnd?.();
  };

  recognition.onend = () => {
    if (finalTranscript.trim()) {
      opts.onFinal(finalTranscript.trim());
    }
    opts.onEnd?.();
  };

  try {
    recognition.start();
  } catch {
    opts.onEnd?.();
    return null;
  }

  return {
    stop: () => {
      try {
        recognition.stop();
      } catch {}
    },
  };
}
