import pdfParse from 'pdf-parse';
import fs from 'fs';
import { RecursiveCharacterTextSplitter } from 'langchain/text_splitter';
import { OllamaEmbeddings } from '@langchain/community/embeddings/ollama';
import Chunk from '../models/Chunk.js';
import Document from '../models/Document.js';

// Initialize the embedding model
// nomic-embed-text produces 768-dimensional vectors, runs 100% locally via Ollama
const embeddings = new OllamaEmbeddings({
  model: process.env.EMBEDDING_MODEL || 'nomic-embed-text',
  baseUrl: process.env.OLLAMA_BASE_URL || 'http://localhost:11434',
});

// Text splitter config:
// - chunkSize 1000: enough context per chunk, not too large for embeddings
// - chunkOverlap 100: prevents losing context at chunk boundaries
// - separators: tries paragraph breaks first, then line breaks, then spaces
const splitter = new RecursiveCharacterTextSplitter({
  chunkSize: 1000,
  chunkOverlap: 100,
  separators: ['\n\n', '\n', '. ', ' ', ''],
});

/**
 * MAIN INGESTION PIPELINE
 * Takes a file path and document record, runs the full pipeline:
 * PDF → text → chunks → embeddings → MongoDB
 */
export const ingestDocument = async (filePath, documentRecord) => {
  const startTime = Date.now();

  try {
    // ── STEP 1: Extract text from PDF ───────────────────────────────────────
    console.log(`📄 [Step 1/4] Parsing PDF: ${documentRecord.originalName}`);

    const fileBuffer = fs.readFileSync(filePath);
    const pdfData = await pdfParse(fileBuffer);
    const rawText = pdfData.text;

    if (!rawText || rawText.trim().length < 50) {
      throw new Error('PDF appears to be empty or is a scanned image (no extractable text). Please use text-based PDFs.');
    }

    console.log(`   ✅ Extracted ${rawText.length} characters from ${pdfData.numpages} pages`);

    // Update document with character count
    await Document.findByIdAndUpdate(documentRecord._id, {
      totalCharacters: rawText.length,
      status: 'processing',
    });

    // ── STEP 2: Split text into overlapping chunks ───────────────────────────
    console.log(`✂️  [Step 2/4] Splitting text into chunks...`);

    const textChunks = await splitter.splitText(rawText);
    const totalChunks = textChunks.length;

    console.log(`   ✅ Created ${totalChunks} chunks (avg ${Math.round(rawText.length / totalChunks)} chars each)`);

    // ── STEP 3: Generate embeddings in batches ───────────────────────────────
    // Batch size of 10 prevents memory issues with large documents
    console.log(`🧠 [Step 3/4] Generating embeddings (this takes ~${Math.round(totalChunks * 0.5)}s)...`);

    const BATCH_SIZE = 10;
    const allVectors = [];

    for (let i = 0; i < textChunks.length; i += BATCH_SIZE) {
      const batch = textChunks.slice(i, i + BATCH_SIZE);
      const batchVectors = await embeddings.embedDocuments(batch);
      allVectors.push(...batchVectors);

      // Progress log every batch
      const progress = Math.min(i + BATCH_SIZE, totalChunks);
      console.log(`   ⚡ Embedded ${progress}/${totalChunks} chunks...`);
    }

    console.log(`   ✅ Generated ${allVectors.length} embeddings (768-dim each)`);

    // ── STEP 4: Store all chunks in MongoDB ─────────────────────────────────
    console.log(`💾 [Step 4/4] Storing chunks in MongoDB...`);

    // Delete old chunks if this document was previously indexed (re-index case)
    await Chunk.deleteMany({ documentId: documentRecord._id });

    // Build bulk insert array
    const chunkDocs = textChunks.map((text, index) => ({
      text,
      embedding: allVectors[index],
      sourceFile: documentRecord.filename,
      originalName: documentRecord.originalName,
      chunkIndex: index,
      totalChunks,
      documentId: documentRecord._id,
    }));

    // insertMany is much faster than individual inserts
    await Chunk.insertMany(chunkDocs, { ordered: false });

    // Update document to 'ready' status
    const totalTime = ((Date.now() - startTime) / 1000).toFixed(1);
    await Document.findByIdAndUpdate(documentRecord._id, {
      status: 'ready',
      totalChunks,
      indexedAt: new Date(),
    });

    console.log(`\n🎉 Ingestion complete!`);
    console.log(`   📄 Document: ${documentRecord.originalName}`);
    console.log(`   📦 Chunks stored: ${totalChunks}`);
    console.log(`   ⏱️  Total time: ${totalTime}s`);

    return {
      success: true,
      totalChunks,
      totalCharacters: rawText.length,
      processingTimeSeconds: parseFloat(totalTime),
    };
  } catch (error) {
    // Mark document as failed with error message
    await Document.findByIdAndUpdate(documentRecord._id, {
      status: 'failed',
      errorMessage: error.message,
    });

    console.error(`❌ Ingestion failed: ${error.message}`);
    throw error;
  }
};

/**
 * DELETE all chunks for a document
 * Called when admin deletes a document
 */
export const deleteDocumentChunks = async (documentId) => {
  const result = await Chunk.deleteMany({ documentId });
  console.log(`🗑️  Deleted ${result.deletedCount} chunks for document ${documentId}`);
  return result.deletedCount;
};
