// MB01-64: xuất collection Postman từ src/docs/openapi.yaml, nên API đổi thì chạy lại: npm run docs:postman
// Kết quả: docs/postman/moc-lam.postman_collection.json và moc-lam.local.postman_environment.json
// Cách dùng: Postman → Import cả hai file → chọn environment "Mộc Lam – local".
// Biến: baseUrl (mặc định http://localhost:4000), accessToken (dán token từ /api/auth/login hoặc npm run dev:token).
const fs = require('fs');
const path = require('path');
const Converter = require('openapi-to-postmanv2');

const OUT = path.resolve(__dirname, '../../docs/postman');
const spec = fs.readFileSync(path.resolve(__dirname, '../src/docs/openapi.yaml'), 'utf8');

Converter.convert({ type: 'string', data: spec }, { folderStrategy: 'Tags', requestParametersResolution: 'Example', exampleParametersResolution: 'Example' }, (err, result) => {
  if (err || !result.result) {
    console.error('Không chuyển được OpenAPI sang Postman:', err?.message || result.reason);
    process.exit(1);
  }
  const collection = result.output[0].data;
  collection.info.name = 'Mộc Lam Boutique API';
  collection.variable = [{ key: 'baseUrl', value: 'http://localhost:4000' }];
  // Tham số tùy chọn có giá trị mẫu vô nghĩa (vd bathtub=string) thì tắt sẵn; chỉ bật các tham số cốt lõi
  const ON = new Set(['checkin', 'checkout', 'adults', 'children', 'page', 'pageSize', 'year']);
  const tune = (items) => items.forEach((it) => {
    if (it.item) return tune(it.item);
    (it.request?.url?.query || []).forEach((q) => { q.disabled = !ON.has(q.key); });
    return undefined;
  });
  tune(collection.item);
  collection.auth = { type: 'bearer', bearer: [{ key: 'token', value: '{{accessToken}}', type: 'string' }] };

  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'moc-lam.postman_collection.json'), `${JSON.stringify(collection, null, 2)}\n`);
  const env = {
    name: 'Mộc Lam – local',
    values: [
      { key: 'baseUrl', value: 'http://localhost:4000', enabled: true },
      { key: 'accessToken', value: '', enabled: true },
    ],
    _postman_variable_scope: 'environment',
  };
  fs.writeFileSync(path.join(OUT, 'moc-lam.local.postman_environment.json'), `${JSON.stringify(env, null, 2)}\n`);
  console.log(`✓ Đã xuất ${collection.item.length} nhóm API vào docs/postman/`);
});
