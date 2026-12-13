import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { AuthenticatedUser, UserRole } from "../types/express";
import { AppError } from "../utils/AppError";

interface JwtPayloadShape {
  id?: unknown;
  role?: unknown;
}

const isValidRole = (role: unknown): role is UserRole => {
  return role === "attendee" || role === "organizer";
};

const extractToken = (authHeader: string | undefined): string => {
  if (!authHeader || !authHeader.trim()) {
    throw new AppError("Unauthorized: Missing authentication token", 401);
  }

  const trimmed = authHeader.trim();
  const parts = trimmed.split(/\s+/);

  if (parts.length === 2 && parts[0].toLowerCase() === "bearer" && parts[1]) {
    return parts[1];
  }

  if (parts.length === 1 && parts[0].toLowerCase() !== "bearer") {
    return parts[0];
  }

  throw new AppError("Unauthorized: Invalid authorization header format", 401);
};

export const authenticate = (
  req: Request,
  _res: Response,
  next: NextFunction
): void => {
  try {
    const token = extractToken(req.headers.authorization);
    const decoded = jwt.verify(token, env.JWT_SECRET) as JwtPayloadShape;

    if (
      typeof decoded !== "object" ||
      decoded === null ||
      typeof decoded.id !== "number" ||
      !Number.isInteger(decoded.id) ||
      decoded.id <= 0 ||
      !isValidRole(decoded.role)
    ) {
      throw new AppError("Unauthorized: Invalid token payload", 401);
    }

    req.user = {
      id: decoded.id,
      role: decoded.role,
    };

    next();
  } catch (error) {
    if (error instanceof AppError) {
      next(error);
      return;
    }
    next(new AppError("Unauthorized: Invalid or expired token", 401));
  }
};

export const authorize = (...roles: UserRole[]) => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError("Unauthorized: Authentication required", 401));
      return;
    }

    if (!roles.includes(req.user.role)) {
      next(new AppError("Forbidden: Insufficient permissions", 403));
      return;
    }

    next();
  };
};

export const requireAuthenticatedUser = (req: Request): AuthenticatedUser => {
  if (!req.user) {
    throw new AppError("Unauthorized: Authentication required", 401);
  }
  return req.user;
};
