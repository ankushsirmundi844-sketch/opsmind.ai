import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import connectDB from './config/db.js';
import documentRoutes from './routes/documentRoutes.js';
import queryRoutes from './routes/queryRoutes.js';

const app = express();
const PORT = process.env.PORT || 5000;

// ── Middleware ────────────────────────────────────────────────────────────────
app.use(cors({
  origin: ['http://localhost:3000', 'http://localhost:5173'], // React dev servers
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Request logger (development only)
if (process.env.NODE_ENV === 'development') {
  app.use((req, _res, next) => {
    console.log(`${new Date().toISOString()} → ${req.method} ${req.path}`);
    next();
  });
}

// ── Routes ────────────────────────────────────────────────────────────────────
app.use('/api/documents', documentRoutes);
app.use('/api/query', queryRoutes);

// Health check endpoint (useful for Docker and deployment)
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'OpsMind AI Backend',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV,
  });
});

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    message: '🧠 OpsMind AI - Enterprise SOP Agent',
    docs: {
      upload: 'POST /api/documents/upload',
      listDocs: 'GET /api/documents',
      docStatus: 'GET /api/documents/:id/status',
      deleteDoc: 'DELETE /api/documents/:id',
      query: 'POST /api/query/retrieve',
      analytics: 'GET /api/query/analytics',
      health: 'GET /health',
    },
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ success: false, error: `Route ${req.method} ${req.path} not found` });
});

// Global error handler
app.use((err, req, res, _next) => {
  console.error('💥 Unhandled error:', err);
  res.status(500).json({ success: false, error: err.message || 'Internal server error' });
});

// ── Start Server ──────────────────────────────────────────────────────────────
const startServer = async () => {
  await connectDB(); // Connect to MongoDB first

  app.listen(PORT, () => {
    console.log('\n═══════════════════════════════════════════');
    console.log('🧠 OpsMind AI Backend is running!');
    console.log(`🌐 Server:   http://localhost:${PORT}`);
    console.log(`🏥 Health:   http://localhost:${PORT}/health`);
    console.log(`📚 Docs API: http://localhost:${PORT}/api/documents`);
    console.log(`🔍 Query:    http://localhost:${PORT}/api/query/retrieve`);
    console.log('═══════════════════════════════════════════\n');
  });
};

startServer();
