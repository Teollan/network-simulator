import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import stylistic from '@stylistic/eslint-plugin'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.ts'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      tseslint.configs.stylistic,
    ],
    languageOptions: {
      parserOptions: {
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: {
      '@stylistic': stylistic,
    },
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
      "@stylistic/indent": ["error", 2, { SwitchCase: 1 }],
      "no-tabs": "error",
      "eol-last": ["error", "always"],
      "semi": ["error", "always"],
      "eqeqeq": ["error", "always"],
      "no-console": ["warn", { allow: ["warn", "error"] }],
      "comma-dangle": ["error", "always-multiline"],
      "quotes": ["error", "single", { avoidEscape: true }],
      "padding-line-between-statements": [
        "error",
        { blankLine: "always", prev: ["const", "let", "var"], next: "*" },
        { blankLine: "any", prev: ["const", "let", "var"], next: ["const", "let", "var"] },
        { blankLine: "always", prev: "*", next: "return" },
      ],
      "@stylistic/object-curly-newline": ["error", {
        ObjectExpression: { minProperties: 2, consistent: true },
        ObjectPattern: { consistent: true },
        ImportDeclaration: { consistent: true },
        ExportDeclaration: { consistent: true },
      }],
      "@stylistic/object-property-newline": ["error", { allowAllPropertiesOnSameLine: false }],
      "@stylistic/no-trailing-spaces": "error",
      "@stylistic/exp-list-style": ["error", {
        singleLine: { maxItems: 1 },
        overrides: {
          "()": "off",
          "[]": "off",
          "{}": "off",
          "<>": "off",
          ImportDeclaration: { singleLine: { spacing: "always", maxItems: 1 } },
        },
      }],
    },
    ignores: ["dist/**", "node_modules/**"],
  },
])
