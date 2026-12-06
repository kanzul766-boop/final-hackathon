import { createServer } from "node:http";
import app from "./src/app.js";
import connectDB from "./src/db/db.js";
import { PORT, validateEnvironment } from "./src/config/env.js";
import { initializeSocket } from "./src/socket.js";

try {
  validateEnvironment();
  await connectDB();
  const server = createServer(app);
  initializeSocket(server);
  server.listen(PORT, () => {
    console.info(`Sahulat API listening on port ${PORT}`);
  });
} catch (error) {
  console.error("Failed to start Sahulat API:", error.message);
  process.exitCode = 1;
}
