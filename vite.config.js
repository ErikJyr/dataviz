import { defineConfig, loadEnv } from 'vite';
import { sendData } from './server/api.js';

export default defineConfig(({ mode }) => {
  // Read the workbook settings on the server. The browser only requests /api/data.
  const { SHEET_ID, TAB_GIDS } = loadEnv(mode, process.cwd(), ['SHEET_ID', 'TAB_GIDS']);
  const env = { SHEET_ID, TAB_GIDS };

  return {
    server: {
      host: '127.0.0.1',
    },
    plugins: [
      {
        name: 'class-data-api',
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            if (req.url?.split('?')[0] !== '/api/data') {
              return next();
            }

            return sendData(env, res);
          });
        },
      },
    ],
  };
});
