import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { ZodError } from "zod";
import { AppError } from "../utils/AppError";

interface PostgresErrorLike {
  code?: string;
}

const isPostgresError = (err: unknown): err is PostgresErrorLike => {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    typeof (err as PostgresErrorLike).code === "string"
  );
};

export const notFoundHandler = (
  _req: Request,
  _res: Response,
  next: NextFunction
): void => {
  next(new AppError("Route not found", 404));
};

export const errorHandler = (
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void => {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
      ...(err.errors ? { errors: err.errors } : {}),
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      message: "Validation Error",
      errors: err.issues.map((issue) => ({
        field: issue.path.length > 0 ? issue.path.join(".") : "body",
        message: issue.message,
      })),
    });
    return;
  }

  if (
    err instanceof SyntaxError &&
    "status" in err &&
    (err as { status?: number }).status === 400 &&
    "body" in err
  ) {
    res.status(400).json({
      success: false,
      message: "Invalid JSON payload",
    });
    return;
  }

  if (
    err instanceof jwt.JsonWebTokenError ||
    err instanceof jwt.TokenExpiredError
  ) {
    res.status(401).json({
      success: false,
      message: "Unauthorized: Invalid or expired token",
    });
    return;
  }

  if (isPostgresError(err)) {
    if (err.code === "23505") {
      res.status(409).json({
        success: false,
        message: "Conflict: Resource already exists",
      });
      return;
    }
    if (err.code === "23503") {
      res.status(400).json({
        success: false,
        message: "Invalid resource reference",
      });
      return;
    }
    if (err.code === "23514" || err.code === "22P02") {
      res.status(400).json({
        success: false,
        message: "Invalid data constraint",
      });
      return;
    }
  }

  console.error("Unexpected error:", err);

  res.status(500).json({
    success: false,
    message: "Internal Server Error",
  });
};
