import { createApp } from './app.js';
import { ENV } from './config/env.js';
import { initDb } from './utils/dbStore.js';

async function bootstrap() {
  await initDb();
  const app = createApp();
  app.listen(ENV.PORT, () => {
    console.log(
      `Zestoo backend running at http://localhost:${ENV.PORT} (CORS: ${ENV.FRONTEND_ORIGIN})`
    );
  });
}

bootstrap();
