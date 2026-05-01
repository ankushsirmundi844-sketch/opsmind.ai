/**
 * WEEK 2 VERIFICATION SCRIPT
 * Run this to test your retrieval pipeline:
 *   node utils/testQuery.js
 *
 * Make sure:
 * 1. Server is running (npm run dev)
 * 2. You've uploaded at least one PDF
 * 3. Its status is 'ready'
 */

const BASE_URL = 'http://localhost:5000';

const testQuestions = [
  'How do I process a refund?',
  'What is the leave policy?',
  'What happens if I am late to work?',
  'How do I raise a complaint?',
  // This should return low/no results if not in your SOPs:
  'What is the CEO salary?',
];

async function runTests() {
  console.log('\n═══════════════════════════════════════════════════');
  console.log('🧪 OPSMIND AI - WEEK 2 RETRIEVAL VERIFICATION TEST');
  console.log('═══════════════════════════════════════════════════\n');

  // First check knowledge base stats
  const statsRes = await fetch(`${BASE_URL}/api/documents/stats`);
  const stats = await statsRes.json();
  console.log('📊 Knowledge Base Status:');
  console.log(`   Documents: ${stats.stats?.totalDocuments}`);
  console.log(`   Chunks indexed: ${stats.stats?.totalChunks}`);
  console.log(`   Status breakdown:`, stats.stats?.statusBreakdown);
  console.log('');

  if (stats.stats?.totalChunks === 0) {
    console.log('⚠️  WARNING: No chunks found! Upload a PDF first.');
    console.log('   POST http://localhost:5000/api/documents/upload');
    return;
  }

  // Test each question
  for (const question of testQuestions) {
    console.log(`\n❓ Question: "${question}"`);
    console.log('─'.repeat(60));

    try {
      const res = await fetch(`${BASE_URL}/api/query/retrieve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, topK: 3 }),
      });

      const data = await res.json();

      if (!data.success) {
        console.log(`❌ Error: ${data.error}`);
        continue;
      }

      console.log(`🎯 Confidence: ${data.confidence?.label} (avg score: ${data.averageScore})`);
      console.log(`📦 Chunks found: ${data.sources?.length}`);
      console.log(`⏱️  Time: ${data.metrics?.totalTimeMs}ms`);

      if (data.sources?.length > 0) {
        data.sources.forEach((s, i) => {
          console.log(`\n  [${i + 1}] ${s.originalName} | Score: ${s.score}`);
          console.log(`      "${s.textPreview.substring(0, 100)}..."`);
        });
      } else {
        console.log(`  → No relevant chunks found (expected for out-of-scope questions)`);
      }
    } catch (err) {
      console.log(`❌ Request failed: ${err.message}`);
      console.log('   Is the server running? npm run dev');
    }
  }

  console.log('\n\n═══════════════════════════════════════════════════');
  console.log('✅ Test complete! Review scores above.');
  console.log('   Good scores: 0.75+ (relevant chunks)');
  console.log('   Bad scores: <0.60 (probably irrelevant)');
  console.log('═══════════════════════════════════════════════════\n');
}

runTests();
