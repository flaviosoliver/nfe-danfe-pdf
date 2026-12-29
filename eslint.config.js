const tsPlugin = require('@typescript-eslint/eslint-plugin');
const prettierRecomendado = require('eslint-plugin-prettier/recommended');

// @eslint/js é dependência do próprio eslint, não deste projeto
const js = require(require.resolve('@eslint/js', { paths: [require.resolve('eslint/package.json')] }));

module.exports = [
  { ignores: ['dist/**', 'lib/**', 'node_modules/**', '**/*.js'] },
  js.configs.recommended,
  ...tsPlugin.configs['flat/recommended'],
  prettierRecomendado,
  {
    files: ['**/*.ts'],
    rules: {
      camelcase: 'off',
      'prettier/prettier': ['warn', { endOfLine: 'auto' }],
      '@typescript-eslint/no-namespace': 'off',
      '@typescript-eslint/explicit-module-boundary-types': 'off',
      '@typescript-eslint/ban-ts-comment': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
      'no-irregular-whitespace': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      '@typescript-eslint/no-non-null-assertion': 'off',
      'no-inner-declarations': 'off'
    }
  }
];
