'use client';
// ─── Hive AI Message Component (Obsidian Code Blocks & Refined Typography) ───────

import { useState } from 'react';
import { Copy, Check, Volume2, VolumeX, Sparkles, User as UserIcon } from 'lucide-react';
import { voiceEngine } from '@/lib/voiceEngine';
import { cn } from '@/lib/utils';
import type { HiveAIMessageItem } from '@/types';
import { HiveAIAvatar } from './HiveAIIcon';

interface HiveAIMessageProps {
  message: HiveAIMessageItem;
  className?: string;
}


function renderInline(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Matches **bold**, *italic*, `code`, or [label](https://url)
  const re = /\*\*([^*]+)\*\*|\*([^*\r\n]+)\*|`([^`\r\n]+)`|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let key = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) nodes.push(text.slice(last, m.index));
    if (m[1] !== undefined) {
      nodes.push(<strong key={key++} className="font-semibold text-foreground">{m[1]}</strong>);
    } else if (m[2] !== undefined) {
      nodes.push(<em key={key++} className="italic">{m[2]}</em>);
    } else if (m[3] !== undefined) {
      nodes.push(
        <code key={key++} className="px-1.5 py-0.5 rounded-md bg-muted border border-border/60 font-mono text-[12px] text-foreground">
          {m[3]}
        </code>
      );
    } else if (m[4] !== undefined && m[5] !== undefined) {
      nodes.push(
        <a key={key++} href={m[5]} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2 hover:opacity-80">
          {m[4]}
        </a>
      );
    }
    last = re.lastIndex;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

export function HiveAIMessage({ message, className }: HiveAIMessageProps) {
  const isAssistant = message.role === 'assistant';
  const [copiedCodeIndex, setCopiedCodeIndex] = useState<number | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const copySnippet = (code: string, index: number) => {
    navigator.clipboard.writeText(code);
    setCopiedCodeIndex(index);
    setTimeout(() => setCopiedCodeIndex(null), 2000);
  };

  const toggleSpeech = () => {
    if (isSpeaking) {
      voiceEngine.stopSpeaking();
      setIsSpeaking(false);
      return;
    }

    voiceEngine.speak(message.content, {
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
      onError: () => setIsSpeaking(false),
    });
  };

  // Split content by code fences ```lang ... ```
  const codeBlockRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  const parts = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let blockCount = 0;

  while ((match = codeBlockRegex.exec(message.content)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ type: 'text', content: message.content.substring(lastIndex, match.index) });
    }
    parts.push({
      type: 'code',
      lang: match[1] || 'text',
      content: match[2].trim(),
      index: blockCount++,
    });
    lastIndex = codeBlockRegex.lastIndex;
  }

  if (lastIndex < message.content.length) {
    parts.push({ type: 'text', content: message.content.substring(lastIndex) });
  }

  return (
    <div
      className={cn(
        'group flex gap-3.5 transition-all',
        isAssistant
          ? 'surface-glass p-5 rounded-3xl border border-foreground/10 shadow-sm leading-relaxed tracking-tight'
          : 'bg-primary/10 border border-primary/20 p-4 rounded-2xl ml-auto max-w-[85%] sm:max-w-[78%]',
        className
      )}
    >
      {/* Avatar Icon */}
      {isAssistant ? (
        <HiveAIAvatar size="sm" className="mt-0.5" />
      ) : (
        <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 bg-primary text-primary-foreground shadow-xs select-none mt-0.5">
          <UserIcon className="w-4 h-4" />
        </div>
      )}

      {/* Message Body */}
      <div className="flex-1 min-w-0 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-bold text-xs text-foreground tracking-tight">
              {isAssistant ? 'Hive AI' : 'You'}
            </span>
          </div>

          {/* Action Tools */}
          {isAssistant && (
            <div className="flex items-center gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
              <button
                type="button"
                onClick={toggleSpeech}
                title={isSpeaking ? 'Mute speech' : 'Read aloud'}
                className="p-1.5 rounded-lg hover:bg-foreground/10 text-muted-foreground hover:text-foreground tap-press transition-colors cursor-pointer"
              >
                {isSpeaking ? <VolumeX className="w-3.5 h-3.5 text-amber-500" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
            </div>
          )}
        </div>

        {/* Attachment Thumbnail if present */}
        {message.imageUrl && (
          <div className="rounded-2xl overflow-hidden border border-foreground/15 max-w-sm max-h-56 bg-zinc-950 my-1 shadow-lg">
            <img src={message.imageUrl} alt="Context Attachment" className="w-full h-full object-contain" />
          </div>
        )}

        {/* Formatted Content */}
        <div className="space-y-3 text-xs sm:text-sm leading-relaxed text-foreground/95 tracking-tight">
          {parts.map((part, idx) => {
            if (part.type === 'code') {
              const lineCount = part.content.split('\n').length;
              const approxTokens = Math.round(part.content.length / 4);

              return (
                <div
                  key={idx}
                  className="rounded-2xl overflow-hidden border border-zinc-800/80 bg-zinc-950 my-3.5 shadow-2xl"
                >
                  {/* Obsidian Code Header Bar */}
                  <div className="flex items-center justify-between px-3.5 py-2 bg-zinc-900/90 border-b border-zinc-800 text-[11px] font-mono text-zinc-400 select-none">
                    <div className="flex items-center gap-2">
                      <span className="uppercase font-bold tracking-wider text-[10px] text-primary">
                        {part.lang || 'code'}
                      </span>
                      <span className="text-zinc-600">·</span>
                      <span className="text-[10px] text-zinc-500 font-sans">
                        {lineCount} {lineCount === 1 ? 'line' : 'lines'} (~{approxTokens} tokens)
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => copySnippet(part.content, part.index ?? idx)}
                      className="flex items-center gap-1.5 hover:text-white transition-colors px-2 py-0.5 rounded-md hover:bg-zinc-800 text-zinc-400 tap-press cursor-pointer"
                    >
                      {copiedCodeIndex === part.index ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-[10px] text-emerald-400 font-medium">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span className="text-[10px] font-medium">Copy</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Code Preformatted Block */}
                  <pre className="p-4 text-xs font-mono text-zinc-200 overflow-x-auto whitespace-pre leading-relaxed scrollbar-thin">
                    <code>{part.content}</code>
                  </pre>
                </div>
              );
            }

            return (
              <div key={idx} className="break-words space-y-1 leading-relaxed">
                {part.content
                  .split('\n')
                  .map((rawLine, lIdx) => {
                    const line = rawLine.trimEnd();
                    const trimmed = line.trim();
                    if (!trimmed) return <div key={lIdx} className="h-1.5" />;
                    if (/^---+$/.test(trimmed)) return <hr key={lIdx} className="my-3 border-border" />;
                    if (trimmed.startsWith('#### ')) {
                      return <h5 key={lIdx} className="font-semibold text-xs uppercase tracking-wider text-muted-foreground mt-3 mb-1">{renderInline(trimmed.slice(5))}</h5>;
                    }
                    if (trimmed.startsWith('### ')) {
                      return <h4 key={lIdx} className="font-semibold text-sm text-foreground mt-3 mb-1">{renderInline(trimmed.slice(4))}</h4>;
                    }
                    if (trimmed.startsWith('## ')) {
                      return <h3 key={lIdx} className="font-bold text-base text-foreground mt-4 mb-1.5">{renderInline(trimmed.slice(3))}</h3>;
                    }
                    if (trimmed.startsWith('# ')) {
                      return <h2 key={lIdx} className="font-bold text-lg text-foreground mt-4 mb-2">{renderInline(trimmed.slice(2))}</h2>;
                    }
                    if (trimmed.startsWith('> ')) {
                      return (
                        <blockquote key={lIdx} className="border-l-2 border-border pl-3 my-1.5 text-muted-foreground italic">
                          {renderInline(trimmed.slice(2))}
                        </blockquote>
                      );
                    }
                    const numMatch = /^(\d+)\.\s+(.*)$/.exec(trimmed);
                    if (numMatch) {
                      return (
                        <div key={lIdx} className="flex items-start gap-2 ml-1 my-0.5">
                          <span className="text-muted-foreground font-mono text-xs shrink-0 mt-0.5 min-w-[1.25rem]">{numMatch[1]}.</span>
                          <span>{renderInline(numMatch[2])}</span>
                        </div>
                      );
                    }
                    if (/^[-*]\s+/.test(trimmed)) {
                      return (
                        <div key={lIdx} className="flex items-start gap-2 ml-1 my-0.5">
                          <span className="text-foreground/60 font-bold text-xs shrink-0 mt-0.5">•</span>
                          <span>{renderInline(trimmed.replace(/^[-*]\s+/, ''))}</span>
                        </div>
                      );
                    }
                    return <p key={lIdx} className="my-1">{renderInline(line)}</p>;
                  })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

