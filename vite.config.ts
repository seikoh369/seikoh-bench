import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
// `npm run build:single` makes one self-contained HTML file (used for the shareable link)
export default defineConfig(({ mode }) => ({ plugins: mode === 'single' ? [viteSingleFile()] : [], build: { outDir: mode === 'single' ? 'dist-single' : 'dist' } }));
