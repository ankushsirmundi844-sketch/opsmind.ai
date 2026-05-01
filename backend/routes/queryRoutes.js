import express from 'express';
import { queryKnowledgeBase, getQueryAnalytics } from '../controllers/queryController.js';

const router = express.Router();

router.post('/retrieve', queryKnowledgeBase);    // POST /api/query/retrieve
router.get('/analytics', getQueryAnalytics);     // GET  /api/query/analytics

export default router;
