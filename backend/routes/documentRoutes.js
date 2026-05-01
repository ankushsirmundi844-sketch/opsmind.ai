import express from 'express';
import { upload } from '../middleware/upload.js';
import {
  uploadDocument,
  getAllDocuments,
  getDocumentStatus,
  deleteDocument,
  reindexDocument,
  getKnowledgeBaseStats,
} from '../controllers/documentController.js';

const router = express.Router();

// Multer error handler middleware
const handleMulterError = (err, req, res, next) => {
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ success: false, error: 'File too large. Maximum size is 25MB.' });
  }
  if (err.message) {
    return res.status(400).json({ success: false, error: err.message });
  }
  next(err);
};

// Routes
router.get('/stats', getKnowledgeBaseStats);               // GET  /api/documents/stats
router.get('/', getAllDocuments);                           // GET  /api/documents
router.get('/:id/status', getDocumentStatus);              // GET  /api/documents/:id/status
router.post('/upload', upload.single('pdf'), handleMulterError, uploadDocument); // POST /api/documents/upload
router.delete('/:id', deleteDocument);                     // DELETE /api/documents/:id
router.post('/:id/reindex', reindexDocument);              // POST /api/documents/:id/reindex

export default router;
