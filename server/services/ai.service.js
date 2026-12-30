// AI gateway: availability, daily quota, provider call, usage records and conversation storage.
// Controllers never call a provider directly, so every request is counted and every failure is recorded.

import { supabaseAdmin } from '../config/supabase.js';
import { isAIReady } from '../config/gemini.js';
import { callAI } from '../controllers/ai.providers.js';
import { HttpError, isUuid, unwrap } from '../utils/http.js';

const DAY_MS = 86_400_000;
const HISTORY_MESSAGES = 10;
const HISTORY_CHARS = 12_000;
export const dailyQuota = () => Math.max(1, parseInt(process.env.AI_DAILY_QUOTA || '100', 10));

export async function usageToday(userId) {
  const { count, error } = await supabaseAdmin.from('ai_usage').select('id', { count: 'exact', head: true })
    .eq('user_id', userId).eq('status', 'success').gte('created_at', new Date(Date.now() - DAY_MS).toISOString());
  if (error) throw error;
  return count || 0;
}

/**
 * Runs one AI request for a user.
 * @returns {Promise<{text: string, provider: string, model: string, security: object}>}
 */
export async function runAI({ userId, feature, prompt, imageBase64, mimeType, tier }) {
  if (!isAIReady()) throw new HttpError(503, 'AI is not configured on this server yet.', 'AI_NOT_CONFIGURED');
  const known = isUuid(userId);
  if (known && await usageToday(userId) >= dailyQuota()) {
    throw new HttpError(429, `You have used all ${dailyQuota()} AI requests for the last 24 hours.`, 'AI_QUOTA_EXCEEDED');
  }
  const started = Date.now();
  const record = async (fields) => {
    const { error } = await supabaseAdmin.from('ai_usage').insert({ user_id: known ? userId : null, feature, latency_ms: Date.now() - started, ...fields });
    if (error) console.error('[AI] Usage record failed:', error.message);
  };
  try {
    const result = await callAI(prompt, imageBase64, mimeType, tier);
    await record({ status: 'success', provider: result.provider, model: result.model, input_tokens: result.usage?.input ?? null, output_tokens: result.usage?.output ?? null });
    return result;
  } catch (err) {
    await record({ status: 'error', error_code: String(err.code || err.status || err.message).slice(0, 100) });
    console.error(`[AI] ${feature} failed:`, err.message);
    throw new HttpError(err.status === 429 ? 429 : 424, err.status === 429
      ? 'The AI providers are busy right now. Please try again in a minute.'
      : 'The AI service could not answer this time. Please try again.', 'AI_PROVIDER_FAILED');
  }
}

/** Models sometimes wrap JSON in prose or code fences; accept that, but nothing that is not JSON. */
export function extractJson(text) {
  const body = String(text).replace(/^[\s\S]*?```(?:json)?\s*([\s\S]*?)```[\s\S]*$/i, '$1').trim();
  const starts = ['{', '['].map((c) => body.indexOf(c)).filter((i) => i >= 0);
  if (!starts.length) return null;
  const start = Math.min(...starts);
  const end = body.lastIndexOf(body[start] === '{' ? '}' : ']');
  try {
    return JSON.parse(body.slice(start, end + 1));
  } catch {
    return null;
  }
}

// ── Conversations ───────────────────────────────────────────────────────────

export async function ownConversation(userId, id) {
  const row = isUuid(id) && unwrap(await supabaseAdmin.from('ai_conversations').select('*').eq('id', id).eq('user_id', userId).maybeSingle());
  if (!row) throw new HttpError(404, 'Conversation not found');
  return row;
}

/** Recent turns of the caller's own conversation, trimmed to a bounded size. */
export async function conversationHistory(userId, conversationId) {
  if (!conversationId) return '';
  await ownConversation(userId, conversationId);
  const rows = unwrap(await supabaseAdmin.from('ai_messages').select('role, content').eq('conversation_id', conversationId).order('created_at', { ascending: false }).limit(HISTORY_MESSAGES));
  let total = 0;
  const kept = [];
  for (const m of rows) {
    total += m.content.length;
    if (total > HISTORY_CHARS) break;
    kept.unshift(`${m.role === 'user' ? 'Student' : 'Hive AI'}: ${m.content}`);
  }
  return kept.length ? `Conversation so far:\n${kept.join('\n\n')}\n\n` : '';
}

/** Stores a completed exchange, creating the conversation on its first turn. */
export async function saveExchange({ userId, conversationId, capability, projectId = null, question, answer }) {
  if (!isUuid(userId)) return null;
  try {
    let id = conversationId;
    if (id) unwrap(await supabaseAdmin.from('ai_conversations').update({ updated_at: new Date().toISOString() }).eq('id', id).eq('user_id', userId));
    else {
      const title = (question || 'Image analysis').replace(/\s+/g, ' ').trim().slice(0, 80);
      id = unwrap(await supabaseAdmin.from('ai_conversations').insert({ user_id: userId, capability, project_id: projectId, title }).select('id').single()).id;
    }
    // Separate inserts keep the turn order: each row takes its own clock_timestamp().
    unwrap(await supabaseAdmin.from('ai_messages').insert({ conversation_id: id, role: 'user', content: question || '[image]' }));
    unwrap(await supabaseAdmin.from('ai_messages').insert({ conversation_id: id, role: 'assistant', content: answer }));
    return id;
  } catch (err) {
    // The user already has the answer on screen; losing history must not turn it into an error.
    console.error('[AI] Could not store conversation:', err.message);
    return conversationId || null;
  }
}
