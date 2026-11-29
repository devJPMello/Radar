import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // O .env fica na raiz do monorepo. Só variáveis VITE_ chegam ao navegador.
  envDir: '../..',
  // Porta fixa: é a origem que a API autoriza em CORS e no cookie de sessão.
  server: { port: 5173, strictPort: true },
  build: {
    rolldownOptions: {
      output: {
        // A base muda pouco e fica em cache entre uma publicação e outra.
        codeSplitting: {
          groups: [
            {
              name: 'framework',
              test: /node_modules[\\/](react|react-dom|react-router|scheduler|@tanstack)[\\/]/,
            },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    env: { VITE_API_URL: 'http://api.test', VITE_DEMO_LOGIN: '' },
  },
});
