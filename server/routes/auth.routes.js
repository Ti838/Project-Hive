import express from 'express';
import * as authController from '../controllers/auth.controller.js';
import { authMiddleware } from '../middleware/auth.js';
import { authLimiter, emailLimiter } from '../middleware/rateLimiter.js';

const router = express.Router();

router.post('/register', authLimiter, emailLimiter, authController.register);
router.post('/login', authLimiter, authController.login);
router.post('/refresh', authLimiter, authController.refresh);
router.post('/forgot-password', emailLimiter, authController.forgotPassword);
router.post('/reset-password', authLimiter, authController.resetPassword);

router.get('/verify-email', authLimiter, authController.verifyEmail);
router.post('/resend-verification', emailLimiter, authController.resendVerification);

// OAuth through Supabase Auth
router.get('/providers', authController.listProviders);
router.get('/oauth/:provider', authController.oauthInitiate);
router.post('/oauth/callback', authLimiter, authController.oauthCallback);
router.post('/oauth/code', authLimiter, authController.oauthCodeExchange);
// Original Google-only paths, kept for already-deployed clients
router.get('/google', authController.googleInitiate);
router.post('/google/callback', authLimiter, authController.googleCallback);
router.post('/google/code', authLimiter, authController.googleCodeExchange);

router.post('/logout', authMiddleware, authController.logout);
router.get('/me', authMiddleware, authController.getMe);

export default router;
