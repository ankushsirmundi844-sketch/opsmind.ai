import mongoose from 'mongoose';

// This is the CORE model - every PDF chunk lives here with its vector embedding
const chunkSchema = new mongoose.Schema(
  {
    // The actual text content of this chunk (1000 chars approx)
    text: {
      type: String,
      required: true,
    },

    // 768-dimensional vector embedding from nomic-embed-text
    // This is what MongoDB Atlas Vector Search will index and search
    embedding: {
      type: [Number],
      required: true,
      validate: {
        validator: (v) => v.length === 768,
        message: 'Embedding must be 768 dimensions (nomic-embed-text output)',
      },
    },

    // Which PDF file this chunk came from
    sourceFile: {
      type: String,
      required: true,
      index: true, // Index for fast filtering by document
    },

    // Original filename shown to users in citations
    originalName: {
      type: String,
      required: true,
    },

    // Position of this chunk in the document (for ordering citations)
    chunkIndex: {
      type: Number,
      required: true,
    },

    // Total chunks from this document (for UI "Page X of Y" style info)
    totalChunks: {
      type: Number,
      default: 0,
    },

    // Reference to the parent Document record
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Document',
      required: true,
      index: true,
    },
  },
  {
    timestamps: true, // Adds createdAt, updatedAt automatically
  }
);

// Compound index for efficient lookups by document
chunkSchema.index({ documentId: 1, chunkIndex: 1 });

export default mongoose.model('Chunk', chunkSchema);
