import WebSocket from 'ws';
import { supabaseAdmin } from '../config/supabase.js';

export const LUNA_SOURCE_LANGUAGES = new Set([
  'de', 'en', 'es', 'fr', 'id', 'it', 'ja', 'ko', 'ms', 'pt', 'ru', 'th', 'yue', 'zh',
]);

export const LUNA_TARGET_LANGUAGES = new Set([
  ...LUNA_SOURCE_LANGUAGES,
  'ar', 'sw', 'tr', 'ur', 'vi',
]);

const DEFAULT_LUNA_WS_URL = 'wss://api.vuilabs.ai/v1/interpret/stream';
const MAX_FRAME_BYTES = 32000;
const MAX_VOICE_NOTE_BYTES = 1_440_000;
const MAX_CALL_STREAM_AUDIO_BYTES = 19_200_000;
const MAX_CALL_STREAM_MS = 10 * 60 * 1000;

function createError(message, status = 502) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function validateLanguagePair(sourceLanguage, targetLanguage) {
  if (!LUNA_SOURCE_LANGUAGES.has(sourceLanguage)) {
    throw createError('Choose a Luna-supported source language in Settings.', 400);
  }
  if (!LUNA_TARGET_LANGUAGES.has(targetLanguage)) {
    throw createError('Choose a Luna-supported target language in Settings.', 400);
  }
  if (sourceLanguage === targetLanguage) {
    throw createError('Source and target languages must be different.', 400);
  }
}

async function getEnabledTranslationSettings(userId) {
  const { data, error } = await supabaseAdmin
    .from('users')
    .select('settings')
    .eq('id', userId)
    .single();

  if (error) throw error;
  if (data?.settings?.translationEnabled !== true) {
    throw createError('Enable Luna translation in Settings before using it.', 403);
  }
  return {
    ...data.settings,
    translationSourceLanguage: data.settings.translationSourceLanguage || 'zh',
    translationTargetLanguage: data.settings.translationTargetLanguage || 'en',
  };
}

function assertSavedLanguagePair(settings, sourceLanguage, targetLanguage) {
  if (
    settings.translationSourceLanguage !== sourceLanguage ||
    settings.translationTargetLanguage !== targetLanguage
  ) {
    throw createError('Save the selected Luna languages in Settings and try again.', 403);
  }
}

export function createLunaSession({
  apiKey = process.env.LUNA_API_KEY,
  endpoint = process.env.LUNA_WS_URL || DEFAULT_LUNA_WS_URL,
  sourceLanguage,
  targetLanguage,
  onTranslation = () => {},
}) {
  if (!apiKey) throw createError('LUNA_API_KEY is not configured on the backend.', 503);
  validateLanguagePair(sourceLanguage, targetLanguage);

  const parsedEndpoint = new URL(endpoint);
  const isLoopback = ['localhost', '127.0.0.1', '::1'].includes(parsedEndpoint.hostname);
  if (
    !parsedEndpoint.host ||
    (parsedEndpoint.protocol !== 'wss:' && !(parsedEndpoint.protocol === 'ws:' && isLoopback))
  ) {
    throw createError('Luna WebSocket endpoint must use wss://.', 500);
  }

  const ws = new WebSocket(parsedEndpoint.toString(), {
    headers: { 'X-API-Key': apiKey },
    handshakeTimeout: 20000,
    maxPayload: 1 << 20,
  });

  let started = false;
  let completed = false;
  let finishRequested = false;
  let finishSent = false;
  let audioBytesSent = 0;
  let requestId = null;
  const sessionStartedAt = Date.now();
  let translation = '';
  let startTimer;
  let finishTimer;
  let keepAliveTimer;
  let resolveReady;
  let rejectReady;
  let resolveCompletion;
  let rejectCompletion;

  const ready = new Promise((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });
  const completion = new Promise((resolve, reject) => {
    resolveCompletion = resolve;
    rejectCompletion = reject;
  });
  void completion.catch(() => {});

  const clearTimers = () => {
    clearTimeout(startTimer);
    clearTimeout(finishTimer);
    clearInterval(keepAliveTimer);
  };

  const fail = (error) => {
    if (completed) return;
    completed = true;
    clearTimers();
    const failure = error instanceof Error ? error : createError('Luna connection failed.');
    if (!started) rejectReady(failure);
    rejectCompletion(failure);
    if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) ws.close();
  };

  const sendFinish = () => {
    if (finishSent || completed || ws.readyState !== WebSocket.OPEN) return;
    finishSent = true;
    finishTimer = setTimeout(
      () => fail(createError('Luna did not finish the translation in time.', 504)),
      20000
    );
    ws.send(JSON.stringify({ action: 'finish' }), (error) => {
      if (error) fail(createError('Could not finish the Luna translation session.'));
    });
  };

  startTimer = setTimeout(() => fail(createError('Luna session start timed out.', 504)), 60000);

  ws.on('open', () => {
    keepAliveTimer = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) ws.ping();
    }, 20000);
    ws.send(JSON.stringify({
      action: 'start',
      source_lang: sourceLanguage,
      target_lang: targetLanguage,
      enable_tts: false,
      enable_vad: false,
    }), (error) => {
      if (error) fail(createError('Could not start the Luna translation session.'));
    });
  });

  ws.on('message', (data, isBinary) => {
    if (isBinary) {
      fail(createError('Luna returned unexpected audio for a text-only translation session.'));
      return;
    }

    let event;
    try {
      event = JSON.parse(data.toString('utf8'));
    } catch {
      fail(createError('Luna returned an invalid response.'));
      return;
    }

    if (event.type === 'started') {
      if (started) return;
      started = true;
      clearTimeout(startTimer);
      resolveReady();
      if (finishRequested) sendFinish();
      return;
    }
    if (event.type === 'session_opened') {
      if (typeof event.request_id === 'string') requestId = event.request_id;
      return;
    }
    if (event.type === 'translation') {
      if (typeof event.text === 'string') {
        translation += event.text;
        onTranslation({ text: translation, isFinal: false });
      }
      return;
    }
    if (event.type === 'translation_complete') {
      if (typeof event.text === 'string') translation = event.text;
      onTranslation({ text: translation, isFinal: true });
      return;
    }
    if (event.type === 'error') {
      fail(createError(`Luna API error: ${String(event.code || 'unknown_error').slice(0, 100)}`));
      return;
    }
    if (event.type === 'completed') {
      if (!started || event.status === 'partial') {
        fail(createError('Luna translation did not complete successfully.'));
        return;
      }
      completed = true;
      clearTimers();
      resolveCompletion({ translation, requestId: event.request_id || requestId });
      ws.close();
    }
  });

  ws.on('error', () => {
    fail(createError('Could not connect to the Luna translation service.'));
  });

  ws.on('close', () => {
    clearTimers();
    if (!completed) fail(createError('Luna closed the translation session before completion.'));
  });

  return {
    ready,
    completion,
    sendAudio(frame) {
      if (!started || completed || ws.readyState !== WebSocket.OPEN) {
        throw createError('Luna audio session is not ready.', 409);
      }
      if (!Buffer.isBuffer(frame) || frame.length === 0 || frame.length > MAX_FRAME_BYTES || frame.length % 2 !== 0) {
        throw createError('Audio frames must be even-length PCM16 and no larger than one second.', 400);
      }
      if (
        Date.now() - sessionStartedAt > MAX_CALL_STREAM_MS ||
        audioBytesSent + frame.length > MAX_CALL_STREAM_AUDIO_BYTES
      ) {
        throw createError('Luna call translation reached its 10-minute session limit.', 429);
      }
      audioBytesSent += frame.length;
      ws.send(frame, { binary: true }, (error) => {
        if (error) fail(createError('Luna audio stream was interrupted.'));
      });
    },
    finish() {
      if (completed) return;
      if (!started) {
        finishRequested = true;
        return;
      }
      sendFinish();
    },
    close() {
      if (!completed) {
        completed = true;
        clearTimers();
        const error = createError('Luna translation session was closed.');
        if (!started) rejectReady(error);
        rejectCompletion(error);
      }
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) ws.close();
    },
  };
}

export async function translateVoicePcm({
  userId,
  pcmBase64,
  sourceLanguage,
  targetLanguage,
}) {
  const settings = await getEnabledTranslationSettings(userId);
  assertSavedLanguagePair(settings, sourceLanguage, targetLanguage);
  validateLanguagePair(sourceLanguage, targetLanguage);

  if (typeof pcmBase64 !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(pcmBase64)) {
    throw createError('Voice audio must be base64-encoded PCM16.', 400);
  }
  const pcm = Buffer.from(pcmBase64, 'base64');
  if (!pcm.length || pcm.length > MAX_VOICE_NOTE_BYTES || pcm.length % 2 !== 0) {
    throw createError('Voice notes must contain at most 45 seconds of 16 kHz PCM16 audio.', 413);
  }

  const session = createLunaSession({ sourceLanguage, targetLanguage });
  try {
    await session.ready;
    const frameBytes = 3200;
    for (let offset = 0; offset < pcm.length; offset += frameBytes) {
      const frame = pcm.subarray(offset, Math.min(offset + frameBytes, pcm.length));
      session.sendAudio(frame);
      await new Promise((resolve) => setTimeout(resolve, frame.length / 32));
    }
    session.finish();
    const result = await session.completion;
    if (!result.translation.trim()) {
      throw createError('Luna did not return a translation for this voice note.', 422);
    }
    return result;
  } finally {
    session.close();
  }
}

export async function startLunaCallStream(socket, data) {
  const streamId = data?.streamId;
  const sourceLanguage = data?.sourceLanguage;
  const targetLanguage = data?.targetLanguage;
  if (typeof streamId !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(streamId)) {
    socket.emit('luna:stream:error', { streamId: null, error: 'Invalid Luna stream ID.' });
    return;
  }

  try {
    const settings = await getEnabledTranslationSettings(socket.userId);
    assertSavedLanguagePair(settings, sourceLanguage, targetLanguage);
    validateLanguagePair(sourceLanguage, targetLanguage);
    const sessions = socket.data.lunaStreams || new Map();
    socket.data.lunaStreams = sessions;
    if (sessions.has(streamId)) {
      socket.emit('luna:stream:error', { streamId, error: 'This Luna stream is already active.' });
      return;
    }
    if (sessions.size >= 3) {
      socket.emit('luna:stream:error', { streamId, error: 'Too many active Luna audio streams.' });
      return;
    }
    const now = Date.now();
    const startWindow = socket.data.lunaStartWindow;
    if (!startWindow || now - startWindow.startedAt >= 60000) {
      socket.data.lunaStartWindow = { startedAt: now, count: 0 };
    }
    if (socket.data.lunaStartWindow.count >= 10) {
      socket.emit('luna:stream:error', { streamId, error: 'Luna stream start limit reached. Try again shortly.' });
      return;
    }
    socket.data.lunaStartWindow.count += 1;

    const session = createLunaSession({
      sourceLanguage,
      targetLanguage,
      onTranslation: (caption) => socket.emit('luna:stream:caption', { streamId, ...caption }),
    });
    sessions.set(streamId, session);

    session.ready.then(
      () => socket.emit('luna:stream:ready', { streamId }),
      (error) => socket.emit('luna:stream:error', { streamId, error: error.message })
    );
    session.completion.then(
      () => {
        socket.emit('luna:stream:ended', { streamId });
        sessions.delete(streamId);
      },
      (error) => {
        socket.emit('luna:stream:error', { streamId, error: error.message });
        sessions.delete(streamId);
      }
    );
  } catch (error) {
    socket.emit('luna:stream:error', {
      streamId,
      error: error.status ? error.message : 'Could not start Luna translation.',
    });
  }
}

export function sendLunaCallAudio(socket, data) {
  const streamId = data?.streamId;
  const session = socket.data.lunaStreams?.get(streamId);
  if (!session) {
    socket.emit('luna:stream:error', { streamId, error: 'Luna audio stream is not active.' });
    return;
  }

  let frame = null;
  if (Buffer.isBuffer(data.audio)) {
    frame = data.audio;
  } else if (data.audio instanceof ArrayBuffer) {
    frame = Buffer.from(data.audio);
  } else if (ArrayBuffer.isView(data.audio)) {
    frame = Buffer.from(data.audio.buffer, data.audio.byteOffset, data.audio.byteLength);
  }
  if (!frame) {
    socket.emit('luna:stream:error', { streamId, error: 'Luna audio must be a binary PCM16 frame.' });
    return;
  }

  try {
    session.sendAudio(frame);
  } catch (error) {
    socket.emit('luna:stream:error', { streamId, error: error.message });
  }
}

export function stopLunaCallStream(socket, data) {
  const sessions = socket.data.lunaStreams;
  const streamId = data?.streamId;
  if (!sessions) return;
  if (typeof streamId === 'string') {
    const session = sessions.get(streamId);
    if (session) session.finish();
    return;
  }
  sessions.forEach((session) => session.finish());
}

export function closeLunaCallStreams(socket) {
  const sessions = socket.data.lunaStreams;
  if (!sessions) return;
  sessions.forEach((session) => session.close());
  sessions.clear();
}
