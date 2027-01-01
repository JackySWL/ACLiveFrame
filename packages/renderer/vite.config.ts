import { defineConfig } from 'vite';
import * as path from 'path';
import vue from '@vitejs/plugin-vue';
// https://vite.dev/config/
export default defineConfig({
  define: {
    'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV)
  },
  build: {
    minify: 'oxc',
    sourcemap: false,
    // 限制chunk大小警告
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      input: {index:path.resolve(process.cwd(),'index.html'),simulation:path.resolve(process.cwd(),'simulation.html')},
      external: ['electron', 'path'],
      output: {
        globals: {
          'electron': 'electron',
          'path': 'path'
        },
        manualChunks(id: string) {
          const name = id.replaceAll('\\', '/');
          if (/node_modules\/tdesign-(?:icons-)?vue-next\//.test(name)) return 'tdesign';
          if (name.includes('/node_modules/echarts/')) return 'echarts';
        }
      }
    }
  },
  plugins: [vue()],
    resolve: {
      alias: {
        '@': path.resolve(process.cwd(), 'src'),
      },
    },
})
