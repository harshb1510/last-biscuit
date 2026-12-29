import { createGameServer } from "./app.ts";

// Hosting platforms inject PORT; 3001 is the local default.
const port = Number(process.env.PORT ?? 3001);

const { httpServer } = createGameServer();

httpServer.listen(port, () => {
  console.log(`Game server listening on http://localhost:${port}`);
});
