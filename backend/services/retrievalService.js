import { OllamaEmbeddings } from '@langchain/community/embeddings/ollama';
import Chunk from '../models/Chunk.js';
import QueryLog from '../models/QueryLog.js';

// Same embedding model as ingestion - MUST match for vector search to work
const embeddings = new OllamaEmbeddings({
  model: process.env.EMBEDDING_MODEL || 'nomic-embed-text',
  baseUrl: process.env.OLLAMA_BASE_URL || 'http://localhost:11434',
});

/**
 * CORE RETRIEVAL FUNCTION
 * Embeds the user's question, runs MongoDB Atlas Vector Search,
 * returns top-K most semantically relevant chunks with metadata
 *
 * @param {string} userQuery - The employee's question
 * @param {number} topK - Number of chunks to retrieve (default 5)
 * @param {string|null} filterDocumentId - Optional: restrict search to one document
 * @returns {{ chunks, context, sources, averageScore }}
 */
export const retrieveContext = async (userQuery, topK = 5, filterDocumentId = null) => {
  const startTime = Date.now();

  // ── STEP 1: Embed the user's query ────────────────────────────────────────
  // CRITICAL: Use the EXACT same model as during ingestion
  console.log(`🔍 Embedding query: "${userQuery.substring(0, 60)}..."`);
  const [queryVector] = await embeddings.embedDocuments([userQuery]);

  // ── STEP 2: Build MongoDB $vectorSearch aggregation pipeline ──────────────
  // numCandidates should be 10-20x topK for good recall
  const vectorSearchStage = {
    $vectorSearch: {
      index: process.env.VECTOR_INDEX_NAME || 'sop_vector_index',
      path: 'embedding',
      queryVector,
      numCandidates: topK * 15, // Cast wider net, then pick best K
      limit: topK,
      // Optional: filter by specific document
      ...(filterDocumentId && {
        filter: { documentId: { $eq: filterDocumentId } },
      }),
    },
  };

  const pipeline = [
    vectorSearchStage,
    {
      // Project only what we need - exclude the embedding array (huge, not needed)
      $project: {
        text: 1,
        sourceFile: 1,
        originalName: 1,
        chunkIndex: 1,
        totalChunks: 1,
        documentId: 1,
        // vectorSearchScore is the cosine similarity (0 to 1, higher = better)
        score: { $meta: 'vectorSearchScore' },
        _id: 1,
      },
    },
  ];

  const results = await Chunk.aggregate(pipeline);

  if (results.length === 0) {
    console.log('⚠️  No relevant chunks found for query');
    return {
      chunks: [],
      context: '',
      sources: [],
      averageScore: 0,
    };
  }

  // ── STEP 3: Calculate confidence score ───────────────────────────────────
  const averageScore = results.reduce((sum, r) => sum + r.score, 0) / results.length;
  const topScore = results[0].score;

  console.log(`✅ Retrieved ${results.length} chunks | Top score: ${topScore.toFixed(3)} | Avg: ${averageScore.toFixed(3)}`);

  // ── STEP 4: Build formatted context string for LLM ────────────────────────
  // Include source metadata so the LLM can generate accurate citations
  const context = results
    .map(
      (r, i) =>
        `[SOURCE ${i + 1}: "${r.originalName}", Chunk ${r.chunkIndex + 1}/${r.totalChunks}]\n${r.text}`
    )
    .join('\n\n---\n\n');

  // Sources array for the frontend citation UI
  const sources = results.map((r) => ({
    id: r._id,
    originalName: r.originalName,
    sourceFile: r.sourceFile,
    chunkIndex: r.chunkIndex,
    totalChunks: r.totalChunks,
    score: parseFloat(r.score.toFixed(4)),
    textPreview: r.text.substring(0, 200) + (r.text.length > 200 ? '...' : ''),
  }));

  const retrievalTimeMs = Date.now() - startTime;
  console.log(`⏱️  Retrieval time: ${retrievalTimeMs}ms`);

  return {
    chunks: results,
    context,
    sources,
    averageScore: parseFloat(averageScore.toFixed(4)),
    topScore: parseFloat(topScore.toFixed(4)),
    retrievalTimeMs,
  };
};

/**
 * CONFIDENCE LEVEL HELPER
 * Converts a raw score into human-readable confidence
 * Used by the frontend to show warning badges
 */
export const getConfidenceLevel = (averageScore) => {
  if (averageScore >= 0.80) return { level: 'high',   label: 'High confidence',   color: 'green'  };
  if (averageScore >= 0.65) return { level: 'medium', label: 'Medium confidence', color: 'yellow' };
  return                           { level: 'low',    label: 'Low confidence — verify with manager', color: 'red' };
};

/**
 * LOG QUERY to MongoDB for analytics
 * Call this after every retrieval (async, non-blocking)
 */
export const logQuery = async (question, sources, averageScore, wasAnswered, responseTimeMs) => {
  try {
    await QueryLog.create({
      question,
      retrievedChunks: sources.map((s) => ({
        chunkId: s.id,
        sourceFile: s.sourceFile,
        score: s.score,
        textPreview: s.textPreview,
      })),
      averageScore,
      wasAnswered,
      responseTimeMs,
    });
  } catch (err) {
    // Don't fail the main request if logging fails
    console.error('⚠️  Query logging failed (non-critical):', err.message);
  }
};

/**
 * TEST RETRIEVAL - Run this to verify Week 2 is working
 * Usage: import and call with a test question
 */
export const testRetrieval = async (question) => {
  console.log('\n═══════════════════════════════════════════');
  console.log('🧪 RETRIEVAL TEST');
  console.log(`❓ Question: ${question}`);
  console.log('═══════════════════════════════════════════\n');

  const result = await retrieveContext(question);
  const confidence = getConfidenceLevel(result.averageScore);

  console.log('\n📊 RESULTS:');
  console.log(`🎯 Confidence: ${confidence.label} (score: ${result.averageScore})`);
  console.log(`📦 Sources found: ${result.sources.length}`);

  result.sources.forEach((s, i) => {
    console.log(`\n[${i + 1}] ${s.originalName} | Chunk ${s.chunkIndex + 1} | Score: ${s.score}`);
    console.log(`    "${s.textPreview}"`);
  });

  return result;
};
