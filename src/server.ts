import app from "./app";
import { initializeDatabase, pool } from "./config/db";
import { env } from "./config/env";

const startServer = async (): Promise<void> => {
  try {
    await initializeDatabase();
    const server = app.listen(env.PORT, () => {
      console.log(`EventHive server running on port ${env.PORT}`);
    });

    const shutdown = async () => {
      server.close(async () => {
        await pool.end();
        process.exit(0);
      });
    };

    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
  } catch (error) {
    console.error("Failed to start EventHive server:", error);
    process.exit(1);
  }
};

void startServer();
