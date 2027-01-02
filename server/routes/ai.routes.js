import express from 'express';
import * as aiController from '../controllers/ai.controller.js';
import { loadProject } from '../authz/projects.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();

// Public idea generator: limited per IP
router.post('/generate-ideas-public', aiController.generateProjectIdeasPublic);

router.use(authMiddleware);
router.get('/status', aiController.getStatus);
router.post('/execute', aiController.executeHiveAICapability);
router.post('/chat', aiController.chatWithAI);
router.post('/generate-ideas', aiController.generateProjectIdeas);
router.post('/discover', aiController.discoverProjects);
router.post('/translate-voice', aiController.translateVoiceMessage);
router.post('/translate', aiController.translateText);

// Drafts and reports only: applying a plan is a separate, explicit request to the workspace API
router.post('/projects/:projectId/plan', loadProject('lead'), aiController.draftPlan);
router.post('/projects/:projectId/report', loadProject('read'), aiController.progressReport);

router.get('/conversations', aiController.listConversations);
router.get('/conversations/:id', aiController.getConversation);
router.delete('/conversations/:id', aiController.deleteConversation);

export default router;
