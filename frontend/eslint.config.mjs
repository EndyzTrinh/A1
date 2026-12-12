// MB01-64: ESLint (flat config) cho frontend Next.js. Chạy: npm run lint
import nextVitals from 'eslint-config-next/core-web-vitals';
import prettier from 'eslint-config-prettier/flat';

const config = [
  { ignores: ['.next/**', 'node_modules/**'] },
  ...nextVitals,
  {
    rules: {
      // Các trang hiện đọc sessionStorage trong useEffect rồi setState. Cách này chạy đúng nhưng bị báo;
      // để cảnh báo, sẽ dọn dần khi tách hook đọc phiên (việc riêng, không nằm trong MB01-64).
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
  prettier,
];

export default config;
