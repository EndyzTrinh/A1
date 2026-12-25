// MB01-63: so sánh model embedding và tìm kiếm bằng pgvector (chạy trong PGlite, không cần Docker).
// Chạy: node --env-file=../../.env thu-vector.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { vector } from '@electric-sql/pglite-pgvector';
import { gemini } from './gemini.mjs';

const DIMS = 768;
// embedding-001 phân biệt tài liệu / câu hỏi bằng tham số taskType; embedding-2 bỏ tham số này và
// (theo tài liệu Google) nhận chỉ dẫn viết thẳng trong văn bản, nên thử cả có và không có chỉ dẫn.
const CONFIGS = [
  { name: 'gemini-embedding-001', model: 'gemini-embedding-001' },
  { name: 'gemini-embedding-2', model: 'gemini-embedding-2' },
  {
    name: 'gemini-embedding-2 (có chỉ dẫn)',
    model: 'gemini-embedding-2',
    doc: (t) => `title: none | text: ${t}`,
    query: (t) => `task: search result | query: ${t}`,
  },
];
const docs = JSON.parse(readFileSync('du-lieu.json', 'utf8'));
const queries = JSON.parse(readFileSync('cau-hoi.json', 'utf8'));

async function embed(model, texts, taskType) {
  // embedding-001 nhận taskType; embedding-2 không dùng tham số này
  const requests = texts.map((text) => ({
    model: `models/${model}`,
    content: { parts: [{ text }] },
    outputDimensionality: DIMS,
    ...(model === 'gemini-embedding-001' && { taskType }),
  }));
  const { json, ms } = await gemini(model, 'batchEmbedContents', { requests });
  return { vectors: json.embeddings.map((e) => e.values), ms };
}

const results = {};
const cache = { dims: DIMS, ids: docs.map((d) => d.id), queries, models: {} };
for (const { name, model, doc = (t) => t, query = (t) => t } of CONFIGS) {
  const d = await embed(model, docs.map((x) => doc(x.text)), 'RETRIEVAL_DOCUMENT');
  const q = await embed(model, queries.map((x) => query(x.q)), 'RETRIEVAL_QUERY');
  cache.models[name] = { docs: d.vectors, queries: q.vectors };

  const db = new PGlite({ extensions: { vector } });
  await db.exec(`CREATE EXTENSION vector; CREATE TABLE chunks (id text PRIMARY KEY, content text, embedding vector(${DIMS}));`);
  for (const [i, doc] of docs.entries()) {
    await db.query('INSERT INTO chunks VALUES ($1, $2, $3)', [doc.id, doc.text, JSON.stringify(d.vectors[i])]);
  }
  await db.exec('CREATE INDEX ON chunks USING hnsw (embedding vector_cosine_ops)');

  let hit1 = 0;
  let hit3 = 0;
  let mrr = 0;
  const misses = [];
  const top = [];
  const started = performance.now();
  for (const [i, query] of queries.entries()) {
    const { rows } = await db.query('SELECT id FROM chunks ORDER BY embedding <=> $1 LIMIT 5', [JSON.stringify(q.vectors[i])]);
    const ids = rows.map((r) => r.id);
    top.push(ids.slice(0, 3));
    const rank = ids.findIndex((id) => query.expect.includes(id)) + 1;
    if (rank === 1) hit1 += 1;
    if (rank >= 1 && rank <= 3) hit3 += 1;
    else misses.push({ q: query.q, top3: ids.slice(0, 3) });
    if (rank) mrr += 1 / rank;
  }
  const n = queries.length;
  results[name] = {
    'đúng ở hạng 1': `${hit1}/${n}`,
    'đúng trong top 3': `${hit3}/${n}`,
    MRR: (mrr / n).toFixed(3),
    'embed 25 đoạn (ms)': d.ms,
    'embed 16 câu (ms)': q.ms,
    'tìm pgvector (ms/câu)': ((performance.now() - started) / n).toFixed(1),
    misses,
  };
  cache.models[name].top3 = top;
  await db.close();
}
mkdirSync('.cache', { recursive: true });
writeFileSync('.cache/vectors.json', JSON.stringify(cache));
writeFileSync('ket-qua-vector.json', `${JSON.stringify(results, null, 1)}\n`);
console.log(JSON.stringify(results, null, 1));
