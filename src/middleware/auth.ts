import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import env from "../config";
import { AuthenticatedUser, UserRole } from "../types";
import { AppError } from "../utils/AppError";

export const auth = (...roles: UserRole[]) => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      const authHeader = req.headers.authorization?.trim();
      if (!authHeader) {
        throw new AppError("Unauthorized: Missing authentication token", 401);
      }

      const parts = authHeader.split(/\s+/);
      const token =
        parts.length === 2 && parts[0].toLowerCase() === "bearer"
          ? parts[1]
          : parts.length === 1 && parts[0].toLowerCase() !== "bearer"
            ? parts[0]
            : "";

      if (!token) {
        throw new AppError(
          "Unauthorized: Invalid authorization header format",
          401
        );
      }

      const decoded: unknown = jwt.verify(token, env.JWT_SECRET);

      if (
        typeof decoded !== "object" ||
        decoded === null ||
        !("id" in decoded) ||
        !("role" in decoded) ||
        typeof decoded.id !== "number" ||
        !Number.isInteger(decoded.id) ||
        decoded.id <= 0 ||
        (decoded.role !== "attendee" && decoded.role !== "organizer")
      ) {
        throw new AppError("Unauthorized: Invalid token payload", 401);
      }

      req.user = {
        id: decoded.id,
        role: decoded.role,
      };

      if (roles.length > 0 && !roles.includes(decoded.role)) {
        throw new AppError("Forbidden: Insufficient permissions", 403);
      }

      next();
    } catch (error) {
      if (error instanceof AppError) {
        next(error);
        return;
      }
      next(new AppError("Unauthorized: Invalid or expired token", 401));
    }
  };
};

export const requireAuthenticatedUser = (req: Request): AuthenticatedUser => {
  if (!req.user) {
    throw new AppError("Unauthorized: Authentication required", 401);
  }
  return req.user;
};
