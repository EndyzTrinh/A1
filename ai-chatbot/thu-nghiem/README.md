# MB01-63: thử LLM API và Vector DB

Kết quả và đề xuất: [`docs/ai/thu-nghiem-llm-vector-db.md`](../../docs/ai/thu-nghiem-llm-vector-db.md).

Cần `GEMINI_API_KEY` trong file `.env` ở gốc repo (file này không được commit).

```bash
cd ai-chatbot/thu-nghiem
npm ci
node --env-file=../../.env thu-vector.mjs   # embedding + pgvector (PGlite, không cần Docker)
pip install chromadb && python thu_chroma.py # cùng bộ vector, tìm bằng ChromaDB
node --env-file=../../.env thu-llm.mjs      # RAG, từ chối ngoài phạm vi, Function Calling
```

`du-lieu.json` là 25 đoạn lấy từ dữ liệu mẫu và chính sách của khách sạn, `cau-hoi.json` là 16 câu hỏi kèm đáp án.
