import { retrieveContext, getConfidenceLevel, logQuery } from '../services/retrievalService.js';

/**
 * POST /api/query/retrieve
 * Week 2 core endpoint: takes a question, returns relevant chunks + context
 * This is used to VERIFY Week 2 is working before connecting the LLM in Week 3
 *
 * Request body:
 * {
 *   question: "How do I process a refund?",
 *   topK: 5,                     // optional, default 5
 *   documentId: "ObjectId..."    // optional, filter to one document
 * }
 */
export const queryKnowledgeBase = async (req, res) => {
  const { question, topK = 5, documentId = null } = req.body;

  if (!question || question.trim().length < 3) {
    return res.status(400).json({
      success: false,
      error: 'Please provide a question with at least 3 characters',
    });
  }

  const startTime = Date.now();

  try {
    // Run vector search retrieval
    const { chunks, context, sources, averageScore, topScore, retrievalTimeMs } =
      await retrieveContext(question.trim(), topK, documentId);

    const totalTimeMs = Date.now() - startTime;

    // Get confidence level for frontend display
    const confidence = getConfidenceLevel(averageScore);

    // Log this query for analytics (non-blocking)
    logQuery(question, sources, averageScore, sources.length > 0, totalTimeMs);

    if (sources.length === 0) {
      return res.json({
        success: true,
        question,
        answer: null,
        sources: [],
        context: '',
        confidence: { level: 'none', label: 'No relevant documents found', color: 'red' },
        averageScore: 0,
        message: 'No relevant content found in the knowledge base for this question.',
      });
    }

    res.json({
      success: true,
      question,
      // In Week 2, we return raw context (LLM answer comes in Week 3)
      context,
      sources,
      confidence,
      averageScore,
      topScore,
      metrics: {
        chunksRetrieved: sources.length,
        retrievalTimeMs,
        totalTimeMs,
      },
    });
  } catch (error) {
    console.error('Query error:', error.message);

    // Specific error for when Ollama is not running
    if (error.message.includes('ECONNREFUSED') || error.message.includes('fetch')) {
      return res.status(503).json({
        success: false,
        error: 'Embedding service unavailable. Make sure Ollama is running: `ollama serve`',
        hint: 'Run: ollama pull nomic-embed-text && ollama serve',
      });
    }

    res.status(500).json({ success: false, error: error.message });
  }
};

/**
 * GET /api/query/analytics
 * Returns query analytics for admin dashboard (innovative feature)
 */
export const getQueryAnalytics = async (req, res) => {
  const { default: QueryLog } = await import('../models/QueryLog.js');

  try {
    const [totalQueries, unansweredCount, recentQueries, avgResponseTime] = await Promise.all([
      QueryLog.countDocuments({}),
      QueryLog.countDocuments({ wasAnswered: false }),
      QueryLog.find({}).sort({ createdAt: -1 }).limit(10).select('question averageScore wasAnswered createdAt'),
      QueryLog.aggregate([{ $group: { _id: null, avg: { $avg: '$responseTimeMs' } } }]),
    ]);

    res.json({
      success: true,
      analytics: {
        totalQueries,
        unansweredCount,
        answerRate: totalQueries > 0
          ? ((1 - unansweredCount / totalQueries) * 100).toFixed(1) + '%'
          : '0%',
        avgResponseTimeMs: avgResponseTime[0]?.avg?.toFixed(0) || 0,
        recentQueries,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};
