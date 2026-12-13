import js from '@eslint/js'
import ts from 'typescript-eslint'
export default ts.config(
  { ignores: ['**/node_modules/**','work/**','outputs/**','.local/**','dist/**','public/**','**/generated/**'] },
  js.configs.recommended,
  ...ts.configs.recommended,
  { rules: {
    '@typescript-eslint/no-unused-vars': ['error', {argsIgnorePattern: '^_', varsIgnorePattern:'^_'}],
    'no-empty': ['error', {allowEmptyCatch: true}],
    'no-control-regex':'off'
  } }
)
