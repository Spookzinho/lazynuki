import 'dotenv/config';
import { APP_NAME } from '@lazynuki/shared';
import { createAppServer } from './app.js';

const PORT = Number(process.env.PORT ?? 3000);
const HOST = process.env.HOST ?? '0.0.0.0';

async function main(): Promise<void> {
  const { app, cleanup } = await createAppServer();

  const shutdown = async () => {
    cleanup();
    await app.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  await app.listen({ port: PORT, host: HOST });
  console.log(`[${APP_NAME}] Signaling & App Server listening on http://${HOST}:${PORT}`);
}

main().catch((error) => {
  console.error('Fatal server error:', error);
  process.exit(1);
});
