import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.js';
import { adminAuthMiddleware } from '../middleware/adminAuth.js';
import { requirePermission } from '../authz/permissions.js';
import {
  getUserTickets,
  createTicket,
  getTicketById,
  replyToTicket,
  resolveUserTicket,
  getAdminTickets,
  replyAdminTicket,
  updateAdminTicketStatus,
  getSupportStats
} from '../controllers/support.controller.js';

const router = Router();
const staff = [adminAuthMiddleware, requirePermission('tickets.manage')];

// ── User Help Center Routes (Authenticated Users) ─────────────
router.get('/my-tickets', authMiddleware, getUserTickets);
router.post('/tickets', authMiddleware, createTicket);
router.get('/tickets/:id', authMiddleware, getTicketById);
router.post('/tickets/:id/reply', authMiddleware, replyToTicket);
router.patch('/tickets/:id/close', authMiddleware, resolveUserTicket);

// ── Admin Support Center Routes (Designated Admins Only) ───────
router.get('/admin/tickets', staff, getAdminTickets);
router.get('/admin/stats', staff, getSupportStats);
router.post('/admin/tickets/:id/reply', staff, replyAdminTicket);
router.patch('/admin/tickets/:id/status', staff, updateAdminTicketStatus);

export default router;

