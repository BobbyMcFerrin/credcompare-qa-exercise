import { createApp } from './app';

const apiPort = Number(process.env.API_PORT ?? 3001);
const webPort = Number(process.env.WEB_PORT ?? 5173);
const { app } = await createApp();

app.listen(apiPort, () => {
  console.log(`API server:  http://localhost:${apiPort}/api`);
  console.log(`Web app:     http://localhost:${webPort}`);
});
