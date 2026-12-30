import express from 'express';
import * as uni from '../controllers/universities.controller.js';
import { requirePermission } from '../authz/permissions.js';
import { authMiddleware, optionalAuthMiddleware } from '../middleware/auth.js';
import { authLimiter, emailLimiter } from '../middleware/rateLimiter.js';
import { validate } from '../utils/http.js';

const router = express.Router();
const manage = [authMiddleware, requirePermission('universities.manage')];
const institution = [authMiddleware, uni.requireInstitutionAdmin];

router.get('/', uni.listUniversities);
router.get('/countries', uni.listCountries);
router.post('/', authMiddleware, validate(uni.submitSchema), uni.submitUniversity);

// The signed-in student's own affiliation
router.get('/me', authMiddleware, uni.getMyAffiliation);
router.put('/me', authMiddleware, uni.setMyUniversity);
router.post('/me/verification', authMiddleware, emailLimiter, uni.requestVerification);
router.post('/me/verification/confirm', authLimiter, uni.confirmVerification);

// Platform administration
router.get('/admin/list', manage, uni.adminListUniversities);
router.post('/admin', manage, validate(uni.universitySchema), uni.adminCreateUniversity);
router.get('/admin/imports', manage, uni.listImports);
router.post('/admin/imports', manage, validate(uni.importSchema), uni.importUniversities);
router.post('/admin/imports/:importId/rollback', manage, uni.rollbackImport);
router.post('/admin/:id/status', manage, uni.adminSetStatus);
router.post('/admin/:id/admins', manage, uni.setInstitutionAdmin);

// Institution administration
router.get('/:id/dashboard', institution, uni.getInstitutionDashboard);
router.patch('/:id', institution, validate(uni.universitySchema), uni.updateUniversity);
router.post('/:id/departments', institution, validate(uni.departmentSchema), uni.createDepartment);
router.delete('/:id/departments/:departmentId', institution, uni.deleteDepartment);
router.post('/:id/departments/:departmentId/programs', institution, validate(uni.programSchema), uni.createProgram);
router.post('/:id/verifications/:verificationId/:decision', institution, uni.reviewVerification);

router.get('/:id', optionalAuthMiddleware, uni.getUniversity);

export default router;
