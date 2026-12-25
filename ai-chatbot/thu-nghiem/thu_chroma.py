"""MB01-63: cùng bộ vector đó, tìm bằng ChromaDB để so với pgvector.
Chạy sau thu-vector.mjs:  pip install chromadb && python thu_chroma.py
"""
import json
import time

import chromadb

cache = json.load(open('.cache/vectors.json', encoding='utf-8'))
client = chromadb.EphemeralClient()
results = {}
for i_model, (model, data) in enumerate(cache['models'].items()):
    col = client.create_collection(f'cau-hinh-{i_model}', configuration={'hnsw': {'space': 'cosine'}})
    col.add(ids=cache['ids'], embeddings=data['docs'])
    hit1 = hit3 = same = 0
    start = time.perf_counter()
    for i, query in enumerate(cache['queries']):
        ids = col.query(query_embeddings=[data['queries'][i]], n_results=3)['ids'][0]
        hit1 += ids[0] in query['expect']
        hit3 += any(x in query['expect'] for x in ids)
        same += ids == data['top3'][i]
    n = len(cache['queries'])
    results[model] = {
        'đúng ở hạng 1': f'{hit1}/{n}',
        'đúng trong top 3': f'{hit3}/{n}',
        'top 3 giống hệt pgvector': f'{same}/{n}',
        'tìm ChromaDB (ms/câu)': round((time.perf_counter() - start) * 1000 / n, 1),
    }
print(chromadb.__version__, json.dumps(results, ensure_ascii=False, indent=1))
json.dump({'version': chromadb.__version__, 'results': results}, open('ket-qua-chroma.json', 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, indent=1)
