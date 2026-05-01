import mongoose from 'mongoose';

// Tracks every PDF uploaded by admin
// One Document → many Chunks
const documentSchema = new mongoose.Schema(
  {
    // Stored filename on disk (uuid-based to avoid collisions)
    filename: {
      type: String,
      required: true,
      unique: true,
    },

    // Original name shown to users in the Admin UI
    originalName: {
      type: String,
      required: true,
    },

    // File size in bytes
    fileSize: {
      type: Number,
      required: true,
    },

    // Processing status - track the ingestion pipeline progress
    status: {
      type: String,
      enum: ['uploading', 'processing', 'ready', 'failed'],
      default: 'uploading',
    },

    // How many chunks were created from this PDF
    totalChunks: {
      type: Number,
      default: 0,
    },

    // Total characters extracted from the PDF
    totalCharacters: {
      type: Number,
      default: 0,
    },

    // Error message if ingestion failed
    errorMessage: {
      type: String,
      default: null,
    },

    // When was this document fully embedded and ready to query
    indexedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model('Document', documentSchema);
