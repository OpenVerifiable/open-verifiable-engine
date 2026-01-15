import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';
import { fileURLToPath } from 'node:url';

const tsconfigRootDir = fileURLToPath(new URL('.', import.meta.url));

export default [
  {
    ignores: ['**/dist/**', '**/coverage/**', '**/node_modules/**', '**/generated/**']
  },
  js.configs.recommended,
  ...tseslint.configs.recommended.map(config => ({
    ...config,
    rules: {
      ...config.rules,
      // Override no-unused-vars from base configs to allow underscore-prefixed
      '@typescript-eslint/no-unused-vars': 'off'
    }
  })),
  {
    files: ['packages/**/*.{ts,tsx}', 'apps/**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: globals.node,
      parserOptions: {
        projectService: true,
        tsconfigRootDir
      }
    },
    rules: {
      // Disable TypeScript rules that have pre-existing violations
      '@typescript-eslint/explicit-module-boundary-types': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
      // Allow underscore-prefixed unused variables (intentional placeholders)
      '@typescript-eslint/no-unused-vars': ['warn', { 
        argsIgnorePattern: '^_',
        varsIgnorePattern: '^_',
        caughtErrorsIgnorePattern: '^_',
        ignoreRestSiblings: true
      }],
      // Also disable the base no-unused-vars rule to avoid conflicts
      'no-unused-vars': 'off',
      // Boundary enforcement: OVE must not import OriginVault code
      'no-restricted-imports': ['error', {
        patterns: [
          {
            group: ['*originvault*', '*OriginVault*'],
            message: 'OVE packages must not import OriginVault code. See ADR-087.'
          }
        ]
      }],
      // Boundary enforcement: Product concepts should not appear in OVE infrastructure
      'no-restricted-syntax': ['error', {
        selector: "Literal[value=/originvault|newsroom|contributor|editor/i]",
        message: 'Product concepts should not appear in OVE infrastructure. Use generic Entity terminology. See ADR-087.'
      }]
    }
  },
  {
    files: ['apps/**/*.{ts,tsx}'],
    languageOptions: {
      globals: { ...globals.browser, ...globals.node }
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true }
      ]
    }
  }
];
