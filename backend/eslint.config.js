// MB01-64: ESLint (flat config) cho backend. Chạy: npm run lint
const js = require('@eslint/js');
const globals = require('globals');
const prettier = require('eslint-config-prettier/flat');

module.exports = [
  { ignores: ['node_modules/**', 'coverage/**', 'logs/**'] },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'commonjs', globals: { ...globals.node } },
    rules: {
      // req, res, next của Express thường có tham số không dùng; tiền tố _ cũng được bỏ qua
      'no-unused-vars': ['error', { args: 'after-used', argsIgnorePattern: '^_|^(req|res|next)$', caughtErrors: 'none', ignoreRestSiblings: true }],
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-var': 'error',
      'prefer-const': 'error',
    },
  },
  { files: ['tests/**/*.js'], languageOptions: { globals: { ...globals.jest } } },
  prettier,
];
