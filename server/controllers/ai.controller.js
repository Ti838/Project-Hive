// AI controller HTTP handlers: idea generation, copilot chat, and Hive AI capabilities.

import { isAIReady } from '../config/gemini.js';
import { callAI, checkLimit } from './ai.providers.js';
import { buildCapabilityPrompt, buildChatPrompt, generateIdeas } from './ai.capabilities.js';
import { translateVoicePcm } from '../services/lunaTranslation.service.js';

export { callAI };

export async function translateVoiceMessage(req, res) {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ error: 'Authentication required.' });

    if (!checkLimit(`voice-translate-${userId}`, 30)) {
      return res.status(429).json({ error: 'Voice translation limit reached. Try again later.' });
    }

    const { pcmBase64, sourceLanguage, targetLanguage } = req.body || {};
    const result = await translateVoicePcm({
      userId,
      pcmBase64,
      sourceLanguage,
      targetLanguage,
    });
    return res.json({ ok: true, ...result, provider: 'luna' });
  } catch (error) {
    console.error('[Luna] Voice translation error:', error.message);
    return res.status(error.status || 500).json({
      error: error.status ? error.message : 'Luna voice translation failed. Please try again.',
    });
  }
}

export async function generateProjectIdeas(req, res) {
  try {
    if (!isAIReady()) {
      return res.status(503).json({ error: 'Hive AI service is currently unavailable.' });
    }

    const userId = req.user?.id || req.user?.userId || 'anon';
    if (!checkLimit(`user-${userId}`, 30)) {
      return res.status(429).json({ error: 'Rate limit: 30 AI requests per hour per user.' });
    }

    const { domain, skills, teamSize, timelineWeeks, constraints } = req.body || {};
    if (!domain?.trim()) return res.status(400).json({ error: 'Domain is required.' });

    const result = await generateIdeas({ domain, skills, teamSize, timelineWeeks, constraints });

    return res.json({
      ok: true,
      ideas: result.ideas,
      model: result.model,
      provider: result.provider,
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[AI] Generate ideas error:', error.message);
    if (error.status === 429) return res.status(429).json({ error: 'AI rate limit reached. Please wait a moment.' });
    return res.status(error.status || 500).json({ error: error.message || 'Failed to generate project ideas.' });
  }
}

export async function generateProjectIdeasPublic(req, res) {
  try {
    if (!isAIReady()) {
      return res.status(503).json({ error: 'AI service not configured.' });
    }

    const ip = req.ip || req.headers['x-forwarded-for'] || 'unknown';
    if (!checkLimit(`ip-${ip}`, 15)) {
      return res.status(429).json({ error: 'Rate limit: 15 free generations/hour.' });
    }

    const { domain, skills, teamSize, timelineWeeks, constraints } = req.body || {};
    if (!domain?.trim()) return res.status(400).json({ error: 'Domain is required.' });

    const result = await generateIdeas({
      domain,
      skills: skills || 'General programming',
      teamSize: teamSize || 3,
      timelineWeeks: timelineWeeks || 8,
      constraints,
    });

    return res.json({
      ok: true,
      ideas: result.ideas,
      model: 'Hive AI',
      provider: 'Hive AI',
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[AI] Public ideas generation error:', error.message);
    if (error.status === 429) return res.status(429).json({ error: 'AI rate limit. Try again shortly.' });
    return res.status(error.status || 500).json({ error: error.message || 'Failed to generate project ideas.' });
  }
}

export async function chatWithAI(req, res) {
  try {
    if (!isAIReady()) {
      return res.status(503).json({ error: 'Hive AI service is currently unavailable.' });
    }

    const userId = req.user?.id || req.user?.userId || 'anon';
    if (!checkLimit(`chat-${userId}`, 60)) {
      return res.status(429).json({ error: 'Rate limit: 60 AI requests per hour.' });
    }

    const { message, imageBase64, mimeType, context, tier = 'Pro' } = req.body || {};
    if (!message?.trim() && !imageBase64) {
      return res.status(400).json({ error: 'Message or image attachment is required.' });
    }

    const prompt = buildChatPrompt({ message, imageBase64, context });
    const result = await callAI(prompt, imageBase64, mimeType, tier);

    if (result.security?.confidentialScrubbed) {
      res.setHeader('x-confidential-scrubbed', 'true');
      res.setHeader('x-confidential-redactions', String(result.security.redactionsCount || 0));
    }

    return res.json({
      ok: true,
      reply: result.text,
      provider: 'Hive AI',
      model: 'Hive AI',
      security: result.security,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[HiveMind AI] Chat error:', error.message);
    if (error.status === 429) {
      return res.status(429).json({ error: 'AI rate limit reached. Please wait a moment.' });
    }
    return res.status(500).json({ error: error.message || 'Hive AI request failed. Please try again.' });
  }
}

export async function executeHiveAICapability(req, res) {
  try {
    if (!isAIReady()) {
      return res.status(503).json({ error: 'Hive AI service is currently unavailable.' });
    }

    const userId = req.user?.id || req.user?.userId || 'anon';
    if (!checkLimit(`hiveai-${userId}`, 60)) {
      return res.status(429).json({ error: 'Rate limit reached: 60 Hive AI operations per hour. Please wait a moment.' });
    }

    const {
      capability = 'copilot_chat',
      prompt: userPrompt = '',
      parameters = {},
      context = {},
      imageBase64,
      mimeType,
    } = req.body || {};

    if (!userPrompt?.trim() && !imageBase64 && !parameters.domain && !parameters.topic) {
      return res.status(400).json({ error: 'A prompt, topic, or file attachment is required.' });
    }

    const fullPrompt = buildCapabilityPrompt({ capability, prompt: userPrompt, parameters, context });
    const tier = parameters.tier || 'Pro';
    const result = await callAI(fullPrompt, imageBase64, mimeType, tier);

    if (result.security?.confidentialScrubbed) {
      res.setHeader('x-confidential-scrubbed', 'true');
      res.setHeader('x-confidential-redactions', String(result.security.redactionsCount || 0));
    }

    return res.json({
      ok: true,
      capability,
      output: result.text,
      provider: 'Hive AI',
      model: 'Hive AI',
      security: result.security,
      timestamp: new Date().toISOString(),
      metadata: {
        tokensEstimated: Math.round(result.text.length / 4),
        capability,
      },
    });
  } catch (error) {
    console.error('[Hive AI Execution] Error:', error.message);
    if (error.status === 429) {
      return res.status(429).json({ error: 'Hive AI rate limit reached. Please wait a moment.' });
    }
    return res.status(500).json({
      error: error.message?.includes('AI_NOT_CONFIGURED')
        ? 'Hive AI service is initializing. Please try again shortly.'
        : (error.message || 'Hive AI request failed. Please try again.'),
    });
  }
}
