/*
Responsible for actually starting the server.

server.ts
│
├── Load environment
├── Connect Sequelize → MySQL
├── Start HTTP server
└── Handle startup errors
*/

import { createServer } from "http";
import { env } from "@config/env";
import { connectDatabase } from "@config/database";
import app from "@app";
import { initializeMessageSocket } from "@modules/messages/message-socket";

/* Load associations before the application starts
This ensures the models and associations are loaded before requests start hitting the application.
*/
import "@database/models";

const startServer = async () => {
  try {
    await connectDatabase();

    const httpServer = createServer(app);
    initializeMessageSocket(httpServer);
    httpServer.listen(env.port, () => {
      console.log(`Server running on port ${env.port}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
};

startServer();
