import eslint from '@eslint/js';
import eslintConfigPrettier from 'eslint-config-prettier';
import sonarjs from 'eslint-plugin-sonarjs';
import unicorn from 'eslint-plugin-unicorn';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    // Container infrastructure (Dockerfile, udev rules, MCP configs, and the
    // connect-deck.mjs hardware-test script) is not app code: the ruleset
    // below is tuned for the browser TypeScript in src/ and fights Node
    // tooling scripts (no Node globals declared, unicorn/sonarjs style rules).
    // The script is verified by running it end to end instead — see
    // .devcontainer/README.md "Repeatable connection test".
    ignores: ['dist/', 'node_modules/', '.devcontainer/'],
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
