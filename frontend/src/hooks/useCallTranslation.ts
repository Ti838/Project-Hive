'use client';

import { useEffect, useRef, useState } from 'react';
import { useSocket } from '@/hooks/useSocket';
import { useSocketStore } from '@/lib/store';
import type { ParticipantTrackItem } from '@/hooks/useLiveKitRoom';

export interface CallTranslationCaption {
  speaker: string;
  translation: string;
  id: string;
}

function downsampleToPcm16(input: Float32Array, sampleRate: number): Uint8Array {
  const ratio = sampleRate / 16000;
  const sampleCount = Math.floor(input.length / ratio);
  const bytes = new Uint8Array(sampleCount * 2);
  const view = new DataView(bytes.buffer);

  for (let index = 0; index < sampleCount; index += 1) {
    const position = index * ratio;
    const sourceIndex = Math.floor(position);
    const nextIndex = Math.min(sourceIndex + 1, input.length - 1);
    const fraction = position - sourceIndex;
    const sample = input[sourceIndex] * (1 - fraction) + input[nextIndex] * fraction;
    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(index * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }
  return bytes;
}

export function useCallTranslation({
  enabled,
  participants,
  sourceLanguage,
  targetLanguage,
}: {
  enabled: boolean;
  participants: ParticipantTrackItem[];
  sourceLanguage: string;
  targetLanguage: string;
}) {
  const [captions, setCaptions] = useState<CallTranslationCaption[]>([]);
  const [error, setError] = useState<string | null>(null);
  const participantsRef = useRef(participants);
  participantsRef.current = participants;
  const socketClient = useSocket();
  const isSocketConnected = useSocketStore((state) => state.isConnected);

  const audioSourcesKey = participants
    .filter((participant) => !participant.isLocal && participant.audioTrack && !participant.isAudioMuted)
    .map((participant) => `${participant.identity}:${participant.sid}:${participant.audioTrack?.track?.sid || ''}`)
    .join('|');

  useEffect(() => {
    if (!enabled) {
      setCaptions([]);
      setError(null);
      return;
    }

    const socket = socketClient.socket;
    if (!socket?.connected || !isSocketConnected) {
      setError('Realtime chat is disconnected; reconnect before starting Luna translation.');
      return;
    }

    const AudioContextConstructor = window.AudioContext;
    if (!AudioContextConstructor || typeof MediaStream === 'undefined') {
      setError('Live audio capture is not supported by this browser.');
      return;
    }

    let active = true;
    const audioContext = new AudioContextConstructor();
    void audioContext.resume();
    const streams = new Map<string, {
      participantName: string;
      ready: boolean;
      failed: boolean;
      pendingFrames: Uint8Array[];
    }>();
    const processors: ScriptProcessorNode[] = [];
    const sources = participantsRef.current.filter(
      (participant) =>
        !participant.isLocal &&
        participant.audioTrack &&
        !participant.isAudioMuted &&
        participant.audioTrack.track?.mediaStreamTrack?.readyState === 'live'
    );

    sources.forEach((participant) => {
      const mediaTrack = participant.audioTrack?.track?.mediaStreamTrack;
      if (!mediaTrack) return;

      try {
        const streamId = `${participant.sid.slice(0, 36)}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
          .replace(/[^A-Za-z0-9_-]/g, '_')
          .slice(0, 80);
        const source = audioContext.createMediaStreamSource(new MediaStream([mediaTrack]));
        const processor = audioContext.createScriptProcessor(4096, 1, 1);
        const streamState = {
          participantName: participant.name,
          ready: false,
          failed: false,
          pendingFrames: [] as Uint8Array[],
        };
        streams.set(streamId, streamState);

        processor.onaudioprocess = (event) => {
          if (!active || streamState.failed) return;
          const output = event.outputBuffer.getChannelData(0);
          output.fill(0);
          const frame = downsampleToPcm16(
            event.inputBuffer.getChannelData(0),
            audioContext.sampleRate
          );
          if (streamState.ready) {
            socket.emit('luna:stream:audio', { streamId, audio: frame });
          } else if (streamState.pendingFrames.length < 20) {
            streamState.pendingFrames.push(frame);
          }
        };

        source.connect(processor);
        processor.connect(audioContext.destination);
        processors.push(processor);
        socket.emit('luna:stream:start', {
          streamId,
          sourceLanguage,
          targetLanguage,
        });
      } catch (captureError) {
        setError(captureError instanceof Error ? captureError.message : 'Could not capture call audio.');
      }
    });

    const onReady = ({ streamId }: { streamId: string }) => {
      const stream = streams.get(streamId);
      if (!stream) return;
      if (stream.failed) return;
      stream.ready = true;
      stream.pendingFrames.forEach((audio) => socket.emit('luna:stream:audio', { streamId, audio }));
      stream.pendingFrames = [];
      setError(null);
    };
    const onCaption = ({
      streamId,
      text,
    }: {
      streamId: string;
      text: string;
    }) => {
      const stream = streams.get(streamId);
      if (!stream || !text.trim()) return;
      setCaptions((previous) => [
        ...previous.filter((caption) => caption.id !== streamId),
        { id: streamId, speaker: stream.participantName, translation: text },
      ].slice(-4));
    };
    const onStreamError = ({ streamId, error: message }: { streamId?: string; error: string }) => {
      if (streamId && !streams.has(streamId)) return;
      if (streamId) {
        const stream = streams.get(streamId);
        if (stream) {
          stream.failed = true;
          stream.pendingFrames = [];
        }
        socket.emit('luna:stream:stop', { streamId });
      }
      setError(message || 'Luna live translation failed.');
    };
    const onStreamEnded = ({ streamId }: { streamId: string }) => {
      const stream = streams.get(streamId);
      if (stream) stream.failed = true;
      streams.delete(streamId);
    };

    socket.on('luna:stream:ready', onReady);
    socket.on('luna:stream:caption', onCaption);
    socket.on('luna:stream:error', onStreamError);
    socket.on('luna:stream:ended', onStreamEnded);

    return () => {
      active = false;
      socket.off('luna:stream:ready', onReady);
      socket.off('luna:stream:caption', onCaption);
      socket.off('luna:stream:error', onStreamError);
      socket.off('luna:stream:ended', onStreamEnded);
      streams.forEach((_stream, streamId) => {
        socket.emit('luna:stream:stop', { streamId });
      });
      processors.forEach((processor) => {
        processor.disconnect();
        processor.onaudioprocess = null;
      });
      void audioContext.close();
    };
  }, [audioSourcesKey, enabled, isSocketConnected, socketClient, sourceLanguage, targetLanguage]);

  return { captions, error };
}
