'use client';

// Message input bar with file upload, voice-note recording, and reply preview.

import { useRef, type ChangeEvent, type ClipboardEvent } from 'react';
import { Mic, Paperclip, Send, Trash2 } from 'lucide-react';

interface ImageAttachment {
  url: string;
  name?: string;
  size?: string;
}

interface MessageComposerProps {
  content: string;
  imageAttachment: ImageAttachment | null;
  isRecording: boolean;
  recordingSeconds: number;
  sending: boolean;
  onCancelRecording: () => void;
  onContentChange: (value: string) => void;
  onFinishRecording: () => void;
  onPaste: (event: ClipboardEvent<HTMLInputElement>) => void;
  onSelectImage: (event: ChangeEvent<HTMLInputElement>) => void;
  onSendMessage: () => void;
  onStartRecording: () => void;
}

function formatRecordingTime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.floor(seconds % 60);
  return `${minutes}:${remainder < 10 ? '0' : ''}${remainder}`;
}

export function MessageComposer({
  content,
  imageAttachment,
  isRecording,
  recordingSeconds,
  sending,
  onCancelRecording,
  onContentChange,
  onFinishRecording,
  onPaste,
  onSelectImage,
  onSendMessage,
  onStartRecording,
}: MessageComposerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="p-3 sm:p-4 shrink-0 bg-transparent pb-[max(0.75rem,env(safe-area-inset-bottom,12px))]">
      {isRecording ? (
        <div className="surface-floating border border-rose-500/40 rounded-2xl sm:rounded-3xl px-4 h-14 flex items-center justify-between shadow-2xl backdrop-blur-2xl">
          <div className="flex items-center gap-2 text-rose-500">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping" />
            <span className="text-xs font-bold font-mono">{formatRecordingTime(recordingSeconds)}</span>
            <span className="text-xs font-medium text-rose-400/80 hidden sm:inline">
              Recording Audio Note…
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancelRecording}
              className="p-2 hover:bg-rose-500/20 rounded-xl text-rose-400 text-xs font-semibold flex items-center gap-1 tap-press transition-colors cursor-pointer"
              title="Cancel recording"
            >
              <Trash2 className="w-4 h-4" />
              <span className="hidden sm:inline">Discard</span>
            </button>
            <button
              type="button"
              onClick={onFinishRecording}
              className="p-2.5 bg-rose-600 text-white rounded-xl shadow-lg shadow-rose-600/30 hover:bg-rose-500 tap-press transition-colors cursor-pointer"
              title="Send Voice Note"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        <div className="surface-floating border border-foreground/10 rounded-2xl sm:rounded-3xl shadow-2xl p-1.5 sm:p-2 flex items-center gap-1.5 sm:gap-2 backdrop-blur-2xl focus-within:border-primary/50 focus-within:ring-1 focus-within:ring-primary/20 transition-all">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-10 h-10 flex items-center justify-center rounded-xl text-muted-foreground hover:text-foreground hover:bg-foreground/10 tap-press transition-colors shrink-0 cursor-pointer"
            title="Attach photo or file (or paste with Ctrl+V)"
          >
            <Paperclip className="w-4 h-4" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={onSelectImage}
          />

          <input
            type="text"
            value={content}
            onChange={(event) => onContentChange(event.target.value)}
            onPaste={onPaste}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                onSendMessage();
              }
            }}
            placeholder={imageAttachment ? 'Add a caption to attachment…' : 'Type a message or paste screenshot (Ctrl+V)…'}
            autoCapitalize="sentences"
            autoComplete="off"
            className="flex-1 h-10 text-sm bg-transparent px-2 text-foreground placeholder:text-muted-foreground/70 focus:outline-none transition-colors"
          />

          <button
            type="button"
            onClick={onStartRecording}
            className="w-10 h-10 flex items-center justify-center rounded-xl text-muted-foreground hover:text-foreground hover:bg-foreground/10 tap-press transition-colors shrink-0 cursor-pointer"
            title="Record voice note"
          >
            <Mic className="w-4 h-4" />
          </button>

          <button
            onClick={onSendMessage}
            disabled={(!content.trim() && !imageAttachment) || sending}
            className="w-10 h-10 rounded-xl bg-primary text-primary-foreground flex items-center justify-center disabled:opacity-40 hover:bg-primary/90 transition-all glow-primary tap-press shadow-lg shadow-primary/30 shrink-0 cursor-pointer"
            aria-label="Send message"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
