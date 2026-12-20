import express from "express";
import app from "./app";
import { env } from "./config";
import { initializeDatabase, pool } from "./db";

const serverlessApp = express();

let dbInitialized: Promise<void> | undefined;

serverlessApp.use(async (req, res, next) => {
  try {
    if (!dbInitialized) {
      dbInitialized = initializeDatabase();
    }

    await dbInitialized;
    next();
  } catch (error) {
    dbInitialized = undefined;
    next(error);
  }
});

serverlessApp.use(app);

const startServer = async (): Promise<void> => {
  try {
    await initializeDatabase();

    const server = app.listen(env.PORT, () => {
      console.log(`EventHive server running on port ${env.PORT}`);
    });

    const shutdown = () => {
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

if (!process.env.VERCEL) {
  void startServer();
}

export default serverlessApp;
