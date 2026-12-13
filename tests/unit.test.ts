import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Request, Response } from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";

process.env.DATABASE_URL =
  process.env.DATABASE_URL ||
  "postgresql://postgres:postgres@localhost:5432/eventhive_test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "unit_test_secret_key";
process.env.JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "7d";

describe("Unit Tests: Utils & Middleware", () => {
  it("AppError should preserve statusCode, message, and optional errors", async () => {
    const { AppError } = await import("../src/utils/AppError");
    const err = new AppError("Validation Error", 400, [
      { field: "tickets_booked", message: "Must be at least 1" },
    ]);

    assert.equal(err instanceof Error, true);
    assert.equal(err.statusCode, 400);
    assert.equal(err.message, "Validation Error");
    assert.equal(err.isOperational, true);
    assert.deepEqual(err.errors, [
      { field: "tickets_booked", message: "Must be at least 1" },
    ]);
  });

  it("authenticate should accept both Bearer and raw tokens and reject invalid ones", async () => {
    const { authenticate } = await import("../src/middleware/auth");
    const { AppError } = await import("../src/utils/AppError");

    const validToken = jwt.sign(
      { id: 7, role: "organizer" },
      process.env.JWT_SECRET!
    );

    const runAuth = (authorization?: string): { req: Request; err: unknown } => {
      const req = {
        headers: authorization !== undefined ? { authorization } : {},
      } as unknown as Request;
      let capturedErr: unknown = null;
      authenticate(req, {} as Response, (err?: unknown) => {
        capturedErr = err ?? null;
      });
      return { req, err: capturedErr };
    };

    const bearerRes = runAuth(`Bearer ${validToken}`);
    assert.equal(bearerRes.err, null);
    assert.deepEqual(bearerRes.req.user, { id: 7, role: "organizer" });

    const rawRes = runAuth(validToken);
    assert.equal(rawRes.err, null);
    assert.deepEqual(rawRes.req.user, { id: 7, role: "organizer" });

    const missingRes = runAuth(undefined);
    assert.equal(missingRes.err instanceof AppError, true);
    assert.equal((missingRes.err as InstanceType<typeof AppError>).statusCode, 401);

    const badPayloadToken = jwt.sign(
      { id: 7, role: "admin" },
      process.env.JWT_SECRET!
    );
    const badRoleRes = runAuth(`Bearer ${badPayloadToken}`);
    assert.equal(badRoleRes.err instanceof AppError, true);
    assert.equal((badRoleRes.err as InstanceType<typeof AppError>).statusCode, 401);
  });

  it("authorize and requireAuthenticatedUser should enforce role and auth presence", async () => {
    const { authorize, requireAuthenticatedUser } = await import(
      "../src/middleware/auth"
    );
    const { AppError } = await import("../src/utils/AppError");

    const guard = authorize("organizer");

    let nextErr: unknown = null;
    guard(
      { user: { id: 1, role: "attendee" } } as unknown as Request,
      {} as Response,
      (err?: unknown) => {
        nextErr = err ?? null;
      }
    );
    assert.equal((nextErr as InstanceType<typeof AppError>).statusCode, 403);

    nextErr = null;
    guard(
      { user: { id: 1, role: "organizer" } } as unknown as Request,
      {} as Response,
      (err?: unknown) => {
        nextErr = err ?? null;
      }
    );
    assert.equal(nextErr, null);

    assert.throws(
      () => requireAuthenticatedUser({} as Request),
      (err: unknown) =>
        err instanceof AppError && err.statusCode === 401
    );
  });

  it("validate middleware should format Zod issues and coerce body defaults", async () => {
    const { validate } = await import("../src/middleware/validate");
    const { AppError } = await import("../src/utils/AppError");

    const middleware = validate({
      body: z.object({
        tickets_booked: z.number().int().min(1, "Must be at least 1"),
        role: z.enum(["attendee", "organizer"]).optional().default("attendee"),
      }),
    });

    const invalidReq = {
      body: { tickets_booked: 0 },
      params: {},
      query: {},
    } as unknown as Request;

    let capturedErr: unknown = null;
    middleware(invalidReq, {} as Response, (err?: unknown) => {
      capturedErr = err ?? null;
    });

    assert.equal(capturedErr instanceof AppError, true);
    const appErr = capturedErr as InstanceType<typeof AppError>;
    assert.equal(appErr.statusCode, 400);
    assert.equal(appErr.message, "Validation Error");
    assert.deepEqual(appErr.errors, [
      { field: "tickets_booked", message: "Must be at least 1" },
    ]);

    const validReq = {
      body: { tickets_booked: 2 },
      params: {},
      query: {},
    } as unknown as Request;

    capturedErr = null;
    middleware(validReq, {} as Response, (err?: unknown) => {
      capturedErr = err ?? null;
    });
    assert.equal(capturedErr, null);
    assert.deepEqual(validReq.body, { tickets_booked: 2, role: "attendee" });
  });

  it("formatRequestLog should produce clean non-sensitive request log lines", async () => {
    const { formatRequestLog } = await import("../src/middleware/logger");
    const line = formatRequestLog("GET", "/api/v1/events", 200, 12);

    assert.match(line, /^\[.+\] GET \/api\/v1\/events 200 12ms\n$/);
  });
});
