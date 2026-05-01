# 🧠 OpsMind AI — Backend Setup Guide
## Week 1 + Week 2 Complete

---

## Prerequisites — Install These First

### 1. Node.js (v18+)
```bash
node --version   # Should show v18.x.x or higher
```

### 2. Ollama (for FREE local embeddings)
```bash
# Install from https://ollama.com
# Then pull the embedding model:
ollama pull nomic-embed-text

# Start Ollama server (keep this running in background):
ollama serve
```

### 3. MongoDB Atlas (free tier)
Create a free account at https://cloud.mongodb.com

---

## Step-by-Step Setup

### Step 1 — Clone and install
```bash
cd backend
npm install
```

### Step 2 — Configure environment
```bash
cp .env.example .env
# Now edit .env with your actual values (see below)
```

### Step 3 — Get your MongoDB Atlas connection string
1. Go to https://cloud.mongodb.com
2. Create a free cluster (M0 Sandbox — completely free)
3. Click **Connect** → **Drivers** → copy the connection string
4. It looks like: `mongodb+srv://username:password@cluster0.xxxxx.mongodb.net/`
5. Add database name: `mongodb+srv://username:password@cluster0.xxxxx.mongodb.net/opsmind`
6. Paste it as `MONGODB_URI` in your `.env` file

### Step 4 — Get your Groq API key (free)
1. Go to https://console.groq.com
2. Sign up → API Keys → Create API Key
3. Paste it as `GROQ_API_KEY` in your `.env` file

### Step 5 — Start the server
```bash
npm run dev
```
You should see:
```
✅ MongoDB Connected: cluster0.xxxxx.mongodb.net
🧠 OpsMind AI Backend is running!
🌐 Server: http://localhost:5000
```

---

## CRITICAL: Create MongoDB Atlas Vector Search Index

This is required for Week 2 retrieval to work. Do this AFTER running the server once.

### Steps:
1. Go to https://cloud.mongodb.com
2. Click your cluster → **Atlas Search** tab
3. Click **Create Search Index**
4. Choose **Atlas Vector Search** (NOT Atlas Search)
5. Select database: `opsmind`, collection: `chunks`
6. Use this JSON definition:

```json
{
  "fields": [
    {
      "type": "vector",
      "path": "embedding",
      "numDimensions": 768,
      "similarity": "cosine"
    },
    {
      "type": "filter",
      "path": "documentId"
    }
  ]
}
```

7. Name it: `sop_vector_index`
8. Click **Create Search Index**
9. Wait 2-3 minutes for it to build (status changes to "Active")

---

## API Reference

### Upload a PDF (Week 1)
```bash
curl -X POST http://localhost:5000/api/documents/upload \
  -F "pdf=@/path/to/your/SOP.pdf"
```

Response:
```json
{
  "success": true,
  "message": "File received. Ingestion pipeline started.",
  "document": {
    "id": "64abc...",
    "originalName": "Refund_Policy.pdf",
    "status": "uploading"
  }
}
```

### Check processing status
```bash
curl http://localhost:5000/api/documents/64abc.../status
```

Poll this every 2 seconds until `status` becomes `"ready"`.

### List all documents
```bash
curl http://localhost:5000/api/documents
```

### Query the knowledge base (Week 2)
```bash
curl -X POST http://localhost:5000/api/query/retrieve \
  -H "Content-Type: application/json" \
  -d '{"question": "How do I process a refund?", "topK": 5}'
```

Response:
```json
{
  "success": true,
  "question": "How do I process a refund?",
  "sources": [
    {
      "originalName": "Refund_Policy.pdf",
      "chunkIndex": 12,
      "score": 0.8923,
      "textPreview": "To process a refund, navigate to..."
    }
  ],
  "confidence": {
    "level": "high",
    "label": "High confidence",
    "color": "green"
  },
  "averageScore": 0.8412
}
```

### Delete a document
```bash
curl -X DELETE http://localhost:5000/api/documents/64abc...
```

---

## Week 2 Verification Test
```bash
# Make sure server is running, then:
node utils/testQuery.js
```

This tests 5 questions and shows retrieved chunks with confidence scores.
✅ Good: scores above 0.75
⚠️  Weak: scores below 0.65

---

## Folder Structure
```
backend/
├── config/
│   └── db.js                  # MongoDB connection
├── controllers/
│   ├── documentController.js  # Upload, list, delete, reindex
│   └── queryController.js     # Vector search retrieval
├── middleware/
│   └── upload.js              # Multer PDF upload config
├── models/
│   ├── Chunk.js               # PDF chunks + embeddings
│   ├── Document.js            # Uploaded PDF tracker
│   └── QueryLog.js            # Analytics log
├── routes/
│   ├── documentRoutes.js
│   └── queryRoutes.js
├── services/
│   ├── ingestionService.js    # PDF → chunks → embeddings pipeline
│   └── retrievalService.js    # Vector search + context building
├── utils/
│   └── testQuery.js           # Week 2 verification script
├── uploads/                   # PDF files stored here
├── .env.example
├── package.json
└── server.js                  # Express app entry point
```

---

## Troubleshooting

| Problem | Solution |
|---------|----------|
| `ECONNREFUSED` on query | Ollama not running. Run: `ollama serve` |
| `vectorSearchScore is null` | Atlas Vector Index not created yet |
| `PDF appears empty` | PDF is scanned/image-based, not text-based |
| `Embedding must be 768 dimensions` | Wrong Ollama model. Run: `ollama pull nomic-embed-text` |
| MongoDB connection fails | Check MONGODB_URI in .env, whitelist your IP in Atlas |

---

## What's Next — Week 3
- Integrate Groq + Llama 3 to generate answers from retrieved context
- Add SSE streaming for real-time token-by-token response
- Build the React chat UI with streaming support
- Implement hallucination guard system prompt
