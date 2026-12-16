// Camera-less single-file preview build (for hosting inside a sandboxed viewer).
// React comes from cdnjs (UMD globals), MediaPipe is stubbed out.
import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  mode: 'artifact',
  publicDir: false,
  resolve: {
    alias: [
      { find: '@mediapipe/tasks-vision', replacement: fileURLToPath(new URL('./src/pose/mediapipe-stub.ts', import.meta.url)) },
      { find: /^\.\/Avatar3D$/, replacement: fileURLToPath(new URL('./src/ui/reference/Avatar3D.stub.ts', import.meta.url)) },
    ],
  },
  oxc: { jsx: { runtime: 'classic', pragma: 'React.createElement', pragmaFrag: 'React.Fragment' } },
  build: {
    outDir: 'dist-artifact',
    target: 'es2020',
    assetsInlineLimit: 100000,
    cssCodeSplit: false,
    rollupOptions: {
      input: 'src/main.tsx',
      external: ['react', 'react-dom/client'],
      output: {
        format: 'iife',
        globals: { react: 'React', 'react-dom/client': 'ReactDOM' },
        entryFileNames: 'app.js',
        assetFileNames: '[name][extname]',
        inlineDynamicImports: true,
      },
    },
  },
} as never);
