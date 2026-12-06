// Browser MediaRecorder hook for recording, timing, and canceling voice notes.

import { useEffect, useRef, useState } from 'react';

interface UseVoiceNoteRecorderOptions {
  roomId: string | null;
  sendMessage: (
    roomId: string,
    content: string,
    extra?: Record<string, unknown>,
  ) => void;
}

export function useVoiceNoteRecorder({ roomId, sendMessage }: UseVoiceNoteRecorderOptions) {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const cancelVoiceRecording = () => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stream.getTracks().forEach((track) => track.stop());
      recorder.stop();
    }
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    setIsRecording(false);
    setRecordingSeconds(0);
  };

  const startVoiceRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data);
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);
      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds((previous) => previous + 1);
      }, 1000);
    } catch (error) {
      alert('Could not access microphone for voice note.');
      console.error(error);
    }
  };

  const finishVoiceRecording = () => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || !roomId) return;

    recorder.onstop = () => {
      const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result !== 'string') {
          console.error('Unable to encode recorded voice note.');
          return;
        }
        sendMessage(
          roomId,
          JSON.stringify({ type: 'voice', url: reader.result, duration: recordingSeconds }),
          { type: 'voice', voice_duration: recordingSeconds },
        );
      };
      reader.readAsDataURL(audioBlob);
      cancelVoiceRecording();
    };

    recorder.stream.getTracks().forEach((track) => track.stop());
    recorder.stop();
  };

  useEffect(() => () => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stream.getTracks().forEach((track) => track.stop());
      recorder.stop();
    }
    if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
  }, []);

  return {
    isRecording,
    recordingSeconds,
    startVoiceRecording,
    cancelVoiceRecording,
    finishVoiceRecording,
  };
}
