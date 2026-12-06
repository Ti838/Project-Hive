// AI provider cascade (Gemini/Groq/OpenRouter), PII scrubbing, output cleanup, and rate limits.

import {
  getGeminiKey,
  getGroqKey,
  getOpenRouterKey,
  isGeminiReady,
  isGroqReady,
  isOpenRouterReady,
} from '../config/gemini.js';
import {
  sanitizePromptPayload,
  desanitizeOutputPayload,
} from '../services/crypto/sanitizer.service.js';

const GROQ_MODELS_BY_TIER = {
  Turbo: ['openai/gpt-oss-20b', 'groq/compound-mini', 'openai/gpt-oss-120b'],
  Pro: ['openai/gpt-oss-20b', 'openai/gpt-oss-120b', 'groq/compound'],
  Ultra: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'groq/compound'],
};
const DEFAULT_GROQ_MODELS = ['openai/gpt-oss-20b', 'openai/gpt-oss-120b'];

const GEMINI_MODELS = ['gemini-2.0-flash', 'gemini-1.5-flash'];
const OPENROUTER_MODELS = ['openrouter/free'];
const OPENROUTER_VISION_MODELS = ['openrouter/free'];

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const GROQ_BASE = 'https://api.groq.com/openai/v1/chat/completions';
const OPENROUTER_BASE = 'https://openrouter.ai/api/v1/chat/completions';

const TIER_TIMEOUT_MS = 12000;

export function cleanAIOutput(text) {
  if (!text) return '';
  let cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  if (cleaned.includes('### Final Answer')) {
    cleaned = cleaned.split('### Final Answer').pop().trim();
  }
  return cleaned;
}

const rateLimitMap = new Map();

export function checkLimit(key, max, store = rateLimitMap) {
  const now = Date.now();
  const windowMs = 60 * 60 * 1000;
  let record = store.get(key);
  if (!record || (now - record.start) > windowMs) {
    record = { start: now, count: 0 };
  }
  if (record.count >= max) return false;
  record.count++;
  store.set(key, record);
  return true;
}

const rateLimitCleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [k, v] of rateLimitMap) {
    if (now - v.start > 3600000) rateLimitMap.delete(k);
  }
}, 30 * 60 * 1000);
if (rateLimitCleanupTimer.unref) rateLimitCleanupTimer.unref();

export async function fetchWithTimeout(url, options = {}, timeoutMs = TIER_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } catch (err) {
    if (err.name === 'AbortError') {
      const timeoutErr = new Error(`Request timed out after ${timeoutMs}ms`);
      timeoutErr.name = 'TimeoutError';
      timeoutErr.status = 504;
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function callGemini(prompt, imageBase64, mimeType) {
  const apiKey = getGeminiKey();
  if (!apiKey) throw new Error('GEMINI_NOT_CONFIGURED');

  const parts = [];
  if (imageBase64) {
    parts.push({ inlineData: { mimeType: mimeType || 'image/jpeg', data: imageBase64 } });
  }
  parts.push({ text: prompt });

  let lastError = null;

  for (const model of GEMINI_MODELS) {
    const url = `${GEMINI_BASE}/${model}:generateContent?key=${apiKey}`;

    try {
      const response = await fetchWithTimeout(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: { temperature: 0.8, topP: 0.9, maxOutputTokens: 3500 },
        }),
      }, TIER_TIMEOUT_MS);

      if (response.status === 401 || response.status === 403) {
        const e = new Error('GEMINI_AUTH_INVALID');
        e.status = response.status;
        throw e;
      }

      if (response.status === 429) {
        const e = new Error('GEMINI_RATE_LIMIT');
        e.status = 429;
        e.provider = 'gemini';
        throw e;
      }

      if (response.status === 503 || response.status === 502 || response.status === 504) {
        continue;
      }

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson?.error?.message || `Gemini error ${response.status}`);
      }

      const data = await response.json().catch(() => null);
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
      if (text) {
        return { text: cleanAIOutput(text), provider: 'gemini', model };
      }
    } catch (e) {
      lastError = e;
      if (e.status === 429 || e.status === 401 || e.status === 403) {
        throw e;
      }
      console.warn(`[AI] Gemini model ${model} failed (${e.message}) — trying next`);
    }
  }

  throw lastError || new Error('All Gemini models failed');
}

async function callGroq(prompt, tier = 'Pro') {
  const apiKey = getGroqKey();
  if (!apiKey) throw new Error('GROQ_NOT_CONFIGURED');

  const modelsToTry = GROQ_MODELS_BY_TIER[tier] || DEFAULT_GROQ_MODELS;
  let lastError = null;

  for (const model of modelsToTry) {
    try {
      const response = await fetchWithTimeout(GROQ_BASE, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.7,
          max_completion_tokens: 3500,
        }),
      }, TIER_TIMEOUT_MS);

      if (response.status === 404) continue;

      if (response.status === 429) {
        const e = new Error('GROQ_RATE_LIMIT');
        e.status = 429;
        e.provider = 'groq';
        throw e;
      }

      if (response.status === 503 || response.status === 502 || response.status === 504) {
        continue;
      }

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson?.error?.message || `Groq error ${response.status}`);
      }

      const data = await response.json().catch(() => null);
      const text = data?.choices?.[0]?.message?.content?.trim() || '';
      if (text) {
        return { text: cleanAIOutput(text), provider: 'groq', model };
      }
    } catch (e) {
      lastError = e;
      if (e.status === 429) throw e;
      console.warn(`[AI] Groq model ${model} failed (${e.message}) — trying next`);
    }
  }

  throw lastError || new Error('All Groq models failed');
}

async function callOpenRouter(prompt, imageBase64, mimeType) {
  const apiKey = getOpenRouterKey();
  if (!apiKey) throw new Error('OPENROUTER_NOT_CONFIGURED');

  const modelsToTry = imageBase64 ? OPENROUTER_VISION_MODELS : OPENROUTER_MODELS;
  let lastError = null;

  const messageContent = imageBase64
    ? [
        { type: 'text', text: prompt },
        { type: 'image_url', image_url: { url: `data:${mimeType || 'image/jpeg'};base64,${imageBase64}` } },
      ]
    : prompt;

  for (const model of modelsToTry) {
    try {
      const response = await fetchWithTimeout(OPENROUTER_BASE, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
          'HTTP-Referer': 'https://projecthive-bd.vercel.app',
          'X-Title': 'ProjectHive AI',
        },
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: messageContent }],
          temperature: 0.7,
          max_tokens: 3500,
        }),
      }, TIER_TIMEOUT_MS);

      if (response.status === 429 || response.status === 503 || response.status === 502 || response.status === 504) {
        continue;
      }

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        const errMsg = errJson?.error?.message || `OpenRouter error ${response.status}`;
        if (errMsg.includes('model output must contain') || errMsg.includes('model output error')) {
          continue;
        }
        throw new Error(errMsg);
      }

      const data = await response.json().catch(() => null);
      if (data?.error) {
        const inlineErr = data.error?.message || JSON.stringify(data.error);
        if (inlineErr.includes('model output must contain') || inlineErr.includes('model output error')) {
          continue;
        }
        throw new Error(inlineErr);
      }

      const text = data?.choices?.[0]?.message?.content?.trim() || '';
      if (text) {
        return { text: cleanAIOutput(text), provider: 'openrouter', model };
      }
    } catch (e) {
      lastError = e;
      console.warn(`[AI] OpenRouter model ${model} failed (${e.message}) — trying next`);
    }
  }

  throw lastError || new Error('All OpenRouter models failed');
}

export async function callAI(prompt, imageBase64, mimeType, tier = 'Pro') {
  const { sanitizedPrompt, redactionMap, redactionCount } = sanitizePromptPayload(prompt);

  const geminiAvailable = isGeminiReady();
  const groqAvailable = isGroqReady();
  const openRouterAvailable = isOpenRouterReady();

  let rawResult = null;

  if (imageBase64) {
    if (geminiAvailable) {
      try {
        rawResult = await callGemini(sanitizedPrompt, imageBase64, mimeType);
      } catch (geminiError) {
        console.warn(`[AI] Gemini Vision failed (${geminiError.message}) — cascading to OpenRouter Vision`);
      }
    }

    if (!rawResult && openRouterAvailable) {
      try {
        rawResult = await callOpenRouter(sanitizedPrompt, imageBase64, mimeType);
      } catch (orError) {
        console.error(`[AI] OpenRouter Vision also failed: ${orError.message}`);
      }
    }

    if (!rawResult) {
      throw new Error('Image analysis temporarily unavailable across all vision providers. Please try again or submit a text query.');
    }
  } else {
    if (groqAvailable) {
      try {
        rawResult = await callGroq(sanitizedPrompt, tier);
      } catch (groqError) {
        console.warn(`[AI] Tier 1 (Groq) failed (${groqError.message}) — cascading to Tier 2 (Gemini)`);
      }
    }

    if (!rawResult && geminiAvailable) {
      try {
        rawResult = await callGemini(sanitizedPrompt);
      } catch (geminiError) {
        console.warn(`[AI] Tier 2 (Gemini) failed (${geminiError.message}) — cascading to Tier 3 (OpenRouter)`);
      }
    }

    if (!rawResult && openRouterAvailable) {
      try {
        rawResult = await callOpenRouter(sanitizedPrompt);
      } catch (orError) {
        console.error(`[AI] Tier 3 (OpenRouter) failed: ${orError.message}`);
      }
    }

    if (!rawResult) {
      throw new Error('ProjectHive AI is temporarily experiencing heavy load. Please retry in a moment.');
    }
  }

  const restoredText = desanitizeOutputPayload(rawResult.text, redactionMap);

  return {
    ...rawResult,
    text: restoredText,
    security: {
      confidentialScrubbed: true,
      redactionsCount: redactionCount,
    },
  };
}
