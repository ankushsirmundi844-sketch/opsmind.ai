import Document from '../models/Document.js';
import Chunk from '../models/Chunk.js';
import { ingestDocument, deleteDocumentChunks } from '../services/ingestionService.js';
import { deleteFile, uploadsDir } from '../middleware/upload.js';
import path from 'path';

/**
 * POST /api/documents/upload
 * Admin uploads a PDF → triggers full ingestion pipeline
 */
export const uploadDocument = async (req, res) => {
  // Multer already validated and saved the file before this runs
  if (!req.file) {
    return res.status(400).json({ success: false, error: 'No file uploaded' });
  }

  const { file } = req;

  try {
    // 1. Create Document record in DB with 'uploading' status
    const documentRecord = await Document.create({
      filename: file.filename,
      originalName: file.originalname,
      fileSize: file.size,
      status: 'uploading',
    });

    // 2. Send immediate response to client (don't make them wait for ingestion)
    res.status(202).json({
      success: true,
      message: 'File received. Ingestion pipeline started.',
      document: {
        id: documentRecord._id,
        originalName: documentRecord.originalName,
        fileSize: documentRecord.fileSize,
        status: documentRecord.status,
      },
    });

    // 3. Run ingestion pipeline in background (async, after response sent)
    const filePath = path.join(uploadsDir, file.filename);
    ingestDocument(filePath, documentRecord)
      .then((result) => {
        console.log(`✅ Background ingestion done: ${file.originalname} → ${result.totalChunks} chunks`);
      })
      .catch((err) => {
        console.error(`❌ Background ingestion failed: ${err.message}`);
      });
  } catch (error) {
    // If DB save failed, clean up the uploaded file
    deleteFile(file.filename);
    res.status(500).json({ success: false, error: error.message });
  }
};

/**
 * GET /api/documents
 * List all documents with their processing status
 */
export const getAllDocuments = async (req, res) => {
  try {
    const documents = await Document.find({})
      .select('-__v')
      .sort({ createdAt: -1 }); // Newest first

    res.json({
      success: true,
      count: documents.length,
      documents,
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

/**
 * GET /api/documents/:id/status
 * Poll this endpoint to check ingestion progress
 * Frontend can call this every 2s after upload until status = 'ready'
 */
export const getDocumentStatus = async (req, res) => {
  try {
    const document = await Document.findById(req.params.id).select(
      'originalName status totalChunks totalCharacters errorMessage indexedAt createdAt'
    );

    if (!document) {
      return res.status(404).json({ success: false, error: 'Document not found' });
    }

    res.json({ success: true, document });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

/**
 * DELETE /api/documents/:id
 * Admin deletes a document → removes PDF file + all its chunks from MongoDB
 */
export const deleteDocument = async (req, res) => {
  try {
    const document = await Document.findById(req.params.id);

    if (!document) {
      return res.status(404).json({ success: false, error: 'Document not found' });
    }

    // Delete all chunks from MongoDB
    const deletedChunks = await deleteDocumentChunks(document._id);

    // Delete the PDF file from disk
    deleteFile(document.filename);

    // Delete the document record
    await Document.findByIdAndDelete(document._id);

    res.json({
      success: true,
      message: `Deleted "${document.originalName}" and ${deletedChunks} chunks`,
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

/**
 * POST /api/documents/:id/reindex
 * Re-run ingestion on an existing document (useful after model changes)
 */
export const reindexDocument = async (req, res) => {
  try {
    const document = await Document.findById(req.params.id);

    if (!document) {
      return res.status(404).json({ success: false, error: 'Document not found' });
    }

    if (document.status === 'processing') {
      return res.status(409).json({ success: false, error: 'Document is already being processed' });
    }

    // Reset status
    await Document.findByIdAndUpdate(document._id, { status: 'processing', errorMessage: null });

    res.json({
      success: true,
      message: `Re-indexing started for "${document.originalName}"`,
    });

    // Run in background
    const filePath = path.join(uploadsDir, document.filename);
    ingestDocument(filePath, document).catch((err) => {
      console.error(`❌ Re-index failed: ${err.message}`);
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

/**
 * GET /api/documents/stats
 * Returns knowledge base statistics for admin dashboard
 */
export const getKnowledgeBaseStats = async (req, res) => {
  try {
    const [totalDocs, totalChunks, statusCounts] = await Promise.all([
      Document.countDocuments({}),
      Chunk.countDocuments({}),
      Document.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } }
      ]),
    ]);

    const stats = {
      totalDocuments: totalDocs,
      totalChunks,
      statusBreakdown: statusCounts.reduce((acc, s) => {
        acc[s._id] = s.count;
        return acc;
      }, {}),
    };

    res.json({ success: true, stats });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};
