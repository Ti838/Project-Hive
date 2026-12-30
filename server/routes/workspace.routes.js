// Mounted at /api/projects/:projectId/workspace. Every route requires project membership.
import express from 'express';
import * as ws from '../controllers/workspace.controller.js';
import { loadProject } from '../authz/projects.js';
import { authMiddleware } from '../middleware/auth.js';
import { uploadLimiter } from '../middleware/rateLimiter.js';
import { uuidParam, validate } from '../utils/http.js';
import * as schema from '../validation/projects.js';

const router = express.Router({ mergeParams: true });
for (const name of ['taskId', 'commentId', 'dependsOnId', 'milestoneId', 'eventId', 'fileId', 'docId']) router.param(name, uuidParam);
router.use(authMiddleware);
const need = loadProject;

router.get('/', need('read'), ws.getOverview);
router.get('/activity', need('read'), ws.listActivity);
router.get('/analytics', need('read'), ws.getAnalytics);

router.get('/tasks', need('read'), ws.listTasks);
router.post('/tasks', need('contribute'), validate(schema.createTaskSchema), ws.createTask);
router.get('/tasks/:taskId', need('read'), ws.getTaskDetail);
router.patch('/tasks/:taskId', need('contribute'), validate(schema.updateTaskSchema), ws.updateTask);
router.delete('/tasks/:taskId', need('contribute'), ws.deleteTask);
router.post('/tasks/:taskId/restore', need('contribute'), ws.restoreTask);
router.post('/tasks/:taskId/comments', need('comment'), validate(schema.commentSchema), ws.addComment);
router.delete('/tasks/:taskId/comments/:commentId', need('comment'), ws.deleteComment);
router.post('/tasks/:taskId/dependencies', need('contribute'), validate(schema.dependencySchema), ws.addDependency);
router.delete('/tasks/:taskId/dependencies/:dependsOnId', need('contribute'), ws.removeDependency);

router.get('/milestones', need('read'), ws.listMilestones);
router.post('/milestones', need('lead'), validate(schema.createMilestoneSchema), ws.createMilestone);
router.patch('/milestones/:milestoneId', need('lead'), validate(schema.updateMilestoneSchema), ws.updateMilestone);
router.delete('/milestones/:milestoneId', need('lead'), ws.deleteMilestone);
router.post('/plan', need('lead'), validate(schema.planSchema), ws.applyPlan);

router.get('/calendar', need('read'), ws.getCalendar);
router.post('/events', need('contribute'), validate(schema.eventSchema), ws.createEvent);
router.delete('/events/:eventId', need('contribute'), ws.deleteEvent);

router.get('/files', need('read'), ws.listFiles);
router.post('/files', need('contribute'), uploadLimiter, validate(schema.fileSchema), ws.uploadFile);
router.get('/files/:fileId/link', need('read'), ws.getFileLink);
router.delete('/files/:fileId', need('contribute'), ws.deleteFile);

router.get('/docs', need('read'), ws.listDocs);
router.post('/docs', need('contribute'), validate(schema.docSchema), ws.createDoc);
router.patch('/docs/:docId', need('contribute'), validate(schema.updateDocSchema), ws.updateDoc);
router.delete('/docs/:docId', need('lead'), ws.deleteDoc);

router.get('/feedback', need('read'), ws.listFeedback);
router.post('/feedback', need('mentor'), validate(schema.feedbackSchema), ws.createFeedback);

export default router;
