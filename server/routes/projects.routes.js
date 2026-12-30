import express from 'express';
import * as projects from '../controllers/projects.controller.js';
import * as team from '../controllers/projects.team.controller.js';
import { loadProject } from '../authz/projects.js';
import { authMiddleware, optionalAuthMiddleware } from '../middleware/auth.js';
import { uuidParam, validate } from '../utils/http.js';
import * as schema from '../validation/projects.js';

const router = express.Router();
router.param('userId', uuidParam);
router.param('applicationId', uuidParam);
router.param('invitationId', uuidParam);

// Collection routes come before /:id
router.get('/', optionalAuthMiddleware, projects.getProjects);
router.post('/', authMiddleware, validate(schema.createProjectSchema), projects.submitProject);
router.get('/options', projects.getOptions);
router.get('/saved', authMiddleware, projects.getSavedProjects);
router.get('/mine', authMiddleware, projects.getMyProjects);
router.get('/recommended', authMiddleware, projects.getRecommendedProjects);

router.get('/:id', optionalAuthMiddleware, loadProject(), projects.getProjectDetail);
router.put('/:id', authMiddleware, loadProject('manage'), validate(schema.updateProjectSchema), projects.updateProject);
router.patch('/:id/status', authMiddleware, loadProject('manage'), validate(schema.statusSchema), projects.changeStatus);
router.delete('/:id', authMiddleware, loadProject('manage'), projects.deleteProject);
router.post('/:id/restore', authMiddleware, loadProject('manage'), projects.restoreProject);
router.post('/:id/like', authMiddleware, loadProject(), projects.likeProject);
router.post('/:id/upvote', authMiddleware, loadProject(), projects.upvoteProject);
router.post('/:id/save', authMiddleware, loadProject(), projects.saveProject);

// Team formation
router.post('/:id/applications', authMiddleware, loadProject(), validate(schema.applicationSchema), team.applyToProject);
router.get('/:id/applications', authMiddleware, loadProject('lead'), team.listApplications);
router.delete('/:id/applications/mine', authMiddleware, loadProject(), team.withdrawApplication);
router.post('/:id/applications/:applicationId/:decision', authMiddleware, loadProject('lead'), team.reviewApplication);
router.post('/:id/invitations', authMiddleware, loadProject('lead'), validate(schema.invitationSchema), team.inviteMember);
router.get('/:id/invitations', authMiddleware, loadProject('lead'), team.listInvitations);
router.delete('/:id/invitations/:invitationId', authMiddleware, loadProject('lead'), team.cancelInvitation);
router.get('/:id/candidates', authMiddleware, loadProject('lead'), team.getCandidates);
router.patch('/:id/members/:userId', authMiddleware, loadProject('manage'), validate(schema.memberSchema), team.updateMember);
router.delete('/:id/members/:userId', authMiddleware, loadProject('read'), team.removeMember);
router.post('/:id/transfer-leadership', authMiddleware, loadProject('manage'), validate(schema.leadershipSchema), team.transferLeadership);

export default router;
