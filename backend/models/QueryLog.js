import mongoose from 'mongoose';

// Logs every question asked - powers the analytics dashboard (Week 4)
// Also useful for debugging retrieval quality
const queryLogSchema = new mongoose.Schema(
  {
    // The user's original question
    question: {
      type: String,
      required: true,
    },

    // Which chunks were retrieved (for debugging retrieval quality)
    retrievedChunks: [
      {
        chunkId: mongoose.Schema.Types.ObjectId,
        sourceFile: String,
        score: Number,        // Vector similarity score (0-1)
        textPreview: String,  // First 150 chars of the chunk
      },
    ],

    // Average vector score across all retrieved chunks
    // Used for confidence scoring feature
    averageScore: {
      type: Number,
      default: 0,
    },

    // Did the LLM say "I don't know"? (hallucination guard tracking)
    wasAnswered: {
      type: Boolean,
      default: true,
    },

    // Response time in milliseconds (for performance monitoring)
    responseTimeMs: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

// Index for analytics queries
queryLogSchema.index({ createdAt: -1 });
queryLogSchema.index({ wasAnswered: 1 });

export default mongoose.model('QueryLog', queryLogSchema);
