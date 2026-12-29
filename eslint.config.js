import eslint from '@eslint/js';
import eslintConfigPrettier from 'eslint-config-prettier';
import sonarjs from 'eslint-plugin-sonarjs';
import unicorn from 'eslint-plugin-unicorn';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['dist/', 'node_modules/'],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  unicorn.configs.recommended,
  sonarjs.configs.recommended,
  {
    files: ['**/*.ts'],
    rules: {
      // Tailwind class names and DOM event names repeat across files by nature;
      // extracting constants for them hurts readability more than it helps.
      'sonarjs/no-duplicate-string': 'off',
    },
  },
  // Must stay last: disables ESLint rules that conflict with Prettier.
  eslintConfigPrettier,
);
