import { NextFunction, Request, Response } from "express";
import { ZodError, ZodSchema } from "zod";
import { AppError, ValidationErrorDetail } from "../utils/AppError";

interface ValidationSchemas {
  body?: ZodSchema;
  params?: ZodSchema;
  query?: ZodSchema;
}

const formatZodIssues = (error: ZodError): ValidationErrorDetail[] => {
  return error.issues.map((issue) => ({
    field: issue.path.length > 0 ? issue.path.join(".") : "body",
    message: issue.message,
  }));
};

export const validate = (schemas: ValidationSchemas) => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const errors: ValidationErrorDetail[] = [];

    if (schemas.params) {
      const result = schemas.params.safeParse(req.params);
      if (!result.success) {
        errors.push(...formatZodIssues(result.error));
      }
    }

    if (schemas.query) {
      const result = schemas.query.safeParse(req.query);
      if (!result.success) {
        errors.push(...formatZodIssues(result.error));
      }
    }

    if (schemas.body) {
      const result = schemas.body.safeParse(req.body ?? {});
      if (!result.success) {
        errors.push(...formatZodIssues(result.error));
      } else {
        req.body = result.data;
      }
    }

    if (errors.length > 0) {
      next(new AppError("Validation Error", 400, errors));
      return;
    }

    next();
  };
};
