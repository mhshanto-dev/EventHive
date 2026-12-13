import dotenv from "dotenv";
import path from "path";

dotenv.config({
  path: path.join(process.cwd(), ".env"),
});

const databaseUrl = process.env.DATABASE_URL?.trim();
const jwtSecret = process.env.JWT_SECRET?.trim();

if (!databaseUrl) {
  throw new Error("Missing required environment variable: DATABASE_URL");
}

if (!jwtSecret) {
  throw new Error("Missing required environment variable: JWT_SECRET");
}

const portNumber = Number(process.env.PORT);
const port = Number.isInteger(portNumber) && portNumber > 0 ? portNumber : 5000;

export const env = {
  PORT: port,
  NODE_ENV: process.env.NODE_ENV || "development",
  DATABASE_URL: databaseUrl,
  JWT_SECRET: jwtSecret,
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || "7d",
};

export default env;
