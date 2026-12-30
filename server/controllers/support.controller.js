// Student helpline & safety report controller: support tickets, replies, and content reports.

import { supabaseAdmin } from '../config/supabase.js';
import { ADMIN_ROOM, getIo } from '../services/socket.service.js';
import { can } from '../authz/permissions.js';
import { notify } from '../services/notification.service.js';
import { sanitizeSearch } from './admin.shared.js';

/** Internal staff notes live in the same thread, so strip them from anything sent to the ticket owner. */
const withoutNotes = (ticket) => ({ ...ticket, messages: (Array.isArray(ticket.messages) ? ticket.messages : []).filter((m) => !m.is_internal) });

/** Measured from the threads themselves; null until staff have answered at least one ticket. */
function averageFirstResponseHours(tickets) {
  const times = tickets.map((t) => {
    const reply = (Array.isArray(t.messages) ? t.messages : []).find((m) => m.sender_role === 'admin' && !m.is_internal);
    return reply ? (new Date(reply.created_at) - new Date(t.created_at)) / 3_600_000 : null;
  }).filter((h) => h !== null && h >= 0);
  return times.length ? Math.round((times.reduce((a, b) => a + b, 0) / times.length) * 10) / 10 : null;
}

/**
 * ── Helper to format Ticket Reference (e.g. PH-2026-004128) ───────────────
 */
function generateTicketNumber() {
  const year = new Date().getFullYear();
  const rand = Math.floor(100000 + Math.random() * 900000);
  return `PH-${year}-${rand}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// USER CONTROLLERS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * GET /api/support/my-tickets
 */
export async function getUserTickets(req, res) {
  try {
    const userId = req.user.id;
    const { data: tickets, error } = await supabaseAdmin
      .from('support_tickets')
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false });

    if (error) {
      throw error;
    }

    res.json({ tickets: tickets.map(withoutNotes) });
  } catch (err) {
    console.error('[Support]', err.message);
    res.status(500).json({ error: 'Support is temporarily unavailable. Please try again.' });
  }
}

/**
 * POST /api/support/tickets
 */
export async function createTicket(req, res) {
  try {
    const userId = req.user.id;
    const { subject, category = 'General', description, relatedTeamId, relatedProjectId } = req.body;
    const priority = ['low', 'normal', 'medium', 'high', 'urgent'].includes(req.body.priority) ? req.body.priority : 'normal';

    if (!subject || !description) {
      return res.status(400).json({ error: 'Subject and description are required' });
    }

    const ticketNumber = generateTicketNumber();
    const initialMessage = {
      id: 'msg_' + Date.now(),
      sender_id: userId,
      sender_role: 'user',
      content: description,
      created_at: new Date().toISOString(),
      is_internal: false
    };

    const newTicket = {
      ticket_number: ticketNumber,
      user_id: userId,
      subject,
      category,
      priority,
      status: 'Open',
      description: String(description).slice(0, 10_000),
      messages: [initialMessage],
      related_team_id: relatedTeamId || null,
      related_project_id: relatedProjectId || null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    const { data, error } = await supabaseAdmin
      .from('support_tickets')
      .insert(newTicket)
      .select()
      .single();

    if (error) {
      console.error('[Support] Ticket could not be saved:', error.message);
      return res.status(503).json({ error: 'Your ticket could not be saved. Please try again.' });
    }

    // Emit realtime socket event for both admin and client
    const io = getIo();
    if (io) {
      io.to(ADMIN_ROOM).emit('support:new_ticket', data);
      io.to(ADMIN_ROOM).emit('admin:reload', { section: 'support' });
      io.to(ADMIN_ROOM).emit('admin:notification', {
        type: 'support',
        title: 'New Support Ticket',
        message: `Ticket #${data.ticket_number || ticketNumber}: ${data.subject}`,
        ticketId: data.id,
      });
    }

    res.status(201).json({ ticket: data });
  } catch (err) {
    console.error('[Support]', err.message);
    res.status(500).json({ error: 'Support is temporarily unavailable. Please try again.' });
  }
}

/**
 * GET /api/support/tickets/:id
 */
export async function getTicketById(req, res) {
  try {
    const userId = req.user.id;
    const staff = can(req.user, 'tickets.manage');
    const { id } = req.params;

    let query = supabaseAdmin.from('support_tickets').select('*').eq('id', id);

    // Normal users can ONLY view their own tickets
    if (!staff) {
      query = query.eq('user_id', userId);
    }

    const { data: ticket, error } = await query.maybeSingle();

    if (error || !ticket) {
      return res.status(404).json({ error: 'Ticket not found or access denied' });
    }

    // Filter out internal notes for non-admin users
    if (!staff && Array.isArray(ticket.messages)) {
      ticket.messages = ticket.messages.filter(m => !m.is_internal);
    }

    res.json({ ticket });
  } catch (err) {
    console.error('[Support]', err.message);
    res.status(500).json({ error: 'Support is temporarily unavailable. Please try again.' });
  }
}

/**
 * POST /api/support/tickets/:id/reply
 */
export async function replyToTicket(req, res) {
  try {
    const userId = req.user.id;
    const { id } = req.params;
    const { content, attachments = [] } = req.body;

    if (!content || !content.trim()) {
      return res.status(400).json({ error: 'Reply content cannot be empty' });
    }

    const { data: ticket, error: fetchErr } = await supabaseAdmin
      .from('support_tickets')
      .select('*')
      .eq('id', id)
      .eq('user_id', userId)
      .single();

    if (fetchErr || !ticket) {
      return res.status(404).json({ error: 'Ticket not found or access denied' });
    }

    const newMessage = {
      id: 'msg_' + Date.now(),
      sender_id: userId,
      sender_role: 'user',
      content: content.trim(),
      attachments,
      created_at: new Date().toISOString(),
      is_internal: false
    };

    const currentMessages = Array.isArray(ticket.messages) ? ticket.messages : [];
    const updatedMessages = [...currentMessages, newMessage];

    const { data: updated, error: updateErr } = await supabaseAdmin
      .from('support_tickets')
      .update({
        messages: updatedMessages,
        status: 'Waiting for Admin',
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();

    if (updateErr) {
      return res.status(500).json({ error: updateErr.message });
    }

    const io = getIo();
    if (io) {
      io.to(ADMIN_ROOM).emit(`support:ticket:${id}`, newMessage);
      io.to(ADMIN_ROOM).emit('support:admin_update', { ticketId: id, status: 'Waiting for Admin' });
      io.to(ADMIN_ROOM).emit('admin:notification', {
        type: 'support_reply',
        title: 'New Support Ticket Reply',
        message: `User replied on Ticket #${ticket.ticket_number || id}`,
        ticketId: id,
      });
    }

    res.json({ ticket: withoutNotes(updated), message: newMessage });
  } catch (err) {
    console.error('[Support]', err.message);
    res.status(500).json({ error: 'Support is temporarily unavailable. Please try again.' });
  }
}

/**
 * PATCH /api/support/tickets/:id/close
 */
export async function resolveUserTicket(req, res) {
  try {
    const userId = req.user.id;
    const { id } = req.params;

    const { data, error } = await supabaseAdmin
      .from('support_tickets')
      .update({
        status: 'Closed',
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .eq('user_id', userId)
      .select()
      .single();

    if (error) {
      return res.status(500).json({ error: error.message });
    }

    res.json({ message: 'Ticket closed successfully', ticket: data });
  } catch (err) {
    console.error('[Support]', err.message);
    res.status(500).json({ error: 'Support is temporarily unavailable. Please try again.' });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// ADMIN CONTROLLERS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * GET /api/support/admin/tickets
 */
export async function getAdminTickets(req, res) {
  try {
    const { status, category, priority, search } = req.query;

    let query = supabaseAdmin
      .from('support_tickets')
      .select(`
        *,
        users:user_id (id, first_name, last_name, email, avatar, avatar_color, university, department)
      `)
      .order('updated_at', { ascending: false });

    if (status && status !== 'All') {
      query = query.eq('status', status);
    }
    if (category && category !== 'All') {
      query = query.eq('category', category);
    }
    if (priority && priority !== 'All') {
      query = query.eq('priority', priority);
    }
    if (search) {
      const s = sanitizeSearch(search);
      if (s) query = query.or(`subject.ilike.%${s}%,ticket_number.ilike.%${s}%`);
    }

    const { data: tickets, error } = await query;

    if (error) {
      throw error;
    }

    res.json({ tickets: tickets || [] });
  } catch (err) {
    console.error('[Support]', err.message);
    res.status(500).json({ error: 'Support is temporarily unavailable. Please try again.' });
  }
}

/**
 * GET /api/support/admin/stats
 */
export async function getSupportStats(req, res) {
  try {
    const { data: tickets, error } = await supabaseAdmin
      .from('support_tickets')
      .select('id, status, priority, created_at, updated_at, messages');

    if (error) throw error;

    const total = tickets.length;
    const open = tickets.filter(t => t.status === 'Open' || t.status === 'In Progress').length;
    const waitingAdmin = tickets.filter(t => t.status === 'Waiting for Admin').length;
    const resolved = tickets.filter(t => t.status === 'Resolved' || t.status === 'Closed').length;

    res.json({
      total,
      open,
      waitingAdmin,
      resolved,
      avgResponseHours: averageFirstResponseHours(tickets),
    });
  } catch (err) {
    console.error('[Support]', err.message);
    res.status(500).json({ error: 'Support is temporarily unavailable. Please try again.' });
  }
}

/**
 * POST /api/support/admin/tickets/:id/reply
 */
export async function replyAdminTicket(req, res) {
  try {
    const adminId = req.user.id;
    const { id } = req.params;
    const { content, isInternal = false, newStatus = 'Waiting for User' } = req.body;

    if (!content || !content.trim()) {
      return res.status(400).json({ error: 'Reply content cannot be empty' });
    }

    const { data: ticket, error: fetchErr } = await supabaseAdmin
      .from('support_tickets')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchErr || !ticket) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    const newMessage = {
      id: 'msg_' + Date.now(),
      sender_id: adminId,
      sender_role: 'admin',
      content: content.trim(),
      created_at: new Date().toISOString(),
      is_internal: Boolean(isInternal)
    };

    const currentMessages = Array.isArray(ticket.messages) ? ticket.messages : [];
    const updatedMessages = [...currentMessages, newMessage];

    const statusToApply = isInternal ? ticket.status : newStatus;

    const { data: updated, error: updateErr } = await supabaseAdmin
      .from('support_tickets')
      .update({
        messages: updatedMessages,
        status: statusToApply,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();

    if (updateErr) {
      return res.status(500).json({ error: updateErr.message });
    }

    // Broadcast real-time ticket messages and user notifications
    const io = getIo();
    if (io) {
      io.to(ADMIN_ROOM).emit(`support:ticket:${id}`, newMessage);
      if (!isInternal) io.to(`user_${ticket.user_id}`).emit(`support:ticket:${id}`, newMessage);
      io.to(ADMIN_ROOM).emit('support:admin_update', { ticketId: id, status: statusToApply });
    }

    // Persist real-time notification for the user
    if (!isInternal && ticket.user_id) {
      await notify({
        userId: ticket.user_id, type: 'system', title: 'Support ticket update',
        message: `Support replied to your ticket #${ticket.ticket_number || id}`, link: '/help', data: { ticketId: id, ticketNumber: ticket.ticket_number }, eventKey: `ticket:${newMessage.id}`,
      });
    }

    res.json({ ticket: updated, message: newMessage });
  } catch (err) {
    console.error('[Support]', err.message);
    res.status(500).json({ error: 'Support is temporarily unavailable. Please try again.' });
  }
}

/**
 * PATCH /api/support/admin/tickets/:id/status
 */
export async function updateAdminTicketStatus(req, res) {
  try {
    const { id } = req.params;
    const { status, priority, category } = req.body;

    const updates = { updated_at: new Date().toISOString() };
    if (status) updates.status = status;
    if (priority) updates.priority = priority;
    if (category) updates.category = category;

    const { data, error } = await supabaseAdmin
      .from('support_tickets')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      return res.status(500).json({ error: error.message });
    }

    const io = getIo();
    if (io) {
      io.to(ADMIN_ROOM).emit('support:admin_update', { ticketId: id, ...updates });
    }

    res.json({ message: 'Ticket updated successfully', ticket: data });
  } catch (err) {
    console.error('[Support]', err.message);
    res.status(500).json({ error: 'Support is temporarily unavailable. Please try again.' });
  }
}

