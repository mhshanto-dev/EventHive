import { NextFunction, Request, Response } from "express";
import fs from "node:fs";
import path from "node:path";
import { env } from "../config";

const DEFAULT_LOG_FILE = path.resolve(process.cwd(), "logs", "requests.log");

export const formatRequestLog = (
  method: string,
  url: string,
  statusCode: number,
  durationMs: number
): string => {
  return `[${new Date().toISOString()}] ${method} ${url} ${statusCode} ${durationMs}ms\n`;
};

export const createRequestLogger = (logFilePath = DEFAULT_LOG_FILE) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    const startTime = Date.now();

    res.on("finish", () => {
      if (env.NODE_ENV === "test") {
        return;
      }

      const durationMs = Date.now() - startTime;
      const line = formatRequestLog(
        req.method,
        req.originalUrl,
        res.statusCode,
        durationMs
      );

      void fs.promises
        .mkdir(path.dirname(logFilePath), { recursive: true })
        .then(() => fs.promises.appendFile(logFilePath, line, "utf8"))
        .catch(() => {
          // Non-fatal: logging failures must never affect API requests
        });
    });

    next();
  };
};

export const requestLogger = createRequestLogger();
