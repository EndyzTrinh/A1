// Gọi Gemini REST API. Key lấy từ GEMINI_API_KEY (file .env ở gốc repo), gửi qua header, không bao giờ in ra.
const BASE = 'https://generativelanguage.googleapis.com/v1beta';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function gemini(model, method, body, { retries = 4 } = {}) {
  if (!process.env.GEMINI_API_KEY) throw new Error('Thiếu GEMINI_API_KEY. Chạy: node --env-file=../../.env <script>');
  for (let attempt = 0; ; attempt += 1) {
    const started = performance.now();
    const res = await fetch(`${BASE}/models/${model}:${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) return { json, ms: Math.round(performance.now() - started) };
    // 429 (hết lượt trong phút) và 5xx thì chờ rồi thử lại
    if ((res.status === 429 || res.status >= 500) && attempt < retries) {
      await sleep(15000 * (attempt + 1));
      continue;
    }
    const error = new Error(`${model}:${method} HTTP ${res.status}: ${(json.error?.message || '').split('\n')[0].slice(0, 200)}`);
    error.status = res.status;
    throw error;
  }
}
