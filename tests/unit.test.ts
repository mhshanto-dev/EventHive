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

  it("auth middleware should accept Bearer and bare tokens, validate payload, and enforce roles", async () => {
    const { auth, requireAuthenticatedUser } = await import(
      "../src/middleware/auth"
    );
    const { AppError } = await import("../src/utils/AppError");

    const orgToken = jwt.sign(
      { id: 7, role: "organizer" },
      process.env.JWT_SECRET!
    );
    const attendeeToken = jwt.sign(
      { id: 1, role: "attendee" },
      process.env.JWT_SECRET!
    );

    const runAuth = (
      middleware: ReturnType<typeof auth>,
      authorization?: string
    ): { req: Request; err: unknown } => {
      const req = {
        headers: authorization !== undefined ? { authorization } : {},
      } as unknown as Request;
      let capturedErr: unknown = null;
      middleware(req, {} as Response, (err?: unknown) => {
        capturedErr = err ?? null;
      });
      return { req, err: capturedErr };
    };

    const anyAuth = auth();
    const bearerRes = runAuth(anyAuth, `Bearer ${orgToken}`);
    assert.equal(bearerRes.err, null);
    assert.deepEqual(bearerRes.req.user, { id: 7, role: "organizer" });

    const rawRes = runAuth(anyAuth, orgToken);
    assert.equal(rawRes.err, null);
    assert.deepEqual(rawRes.req.user, { id: 7, role: "organizer" });

    const missingRes = runAuth(anyAuth, undefined);
    assert.equal(missingRes.err instanceof AppError, true);
    assert.equal((missingRes.err as InstanceType<typeof AppError>).statusCode, 401);

    const malformedHeaderRes = runAuth(anyAuth, "Bearer");
    assert.equal(malformedHeaderRes.err instanceof AppError, true);
    assert.equal(
      (malformedHeaderRes.err as InstanceType<typeof AppError>).statusCode,
      401
    );

    const stringPayloadToken = jwt.sign("not-an-object", process.env.JWT_SECRET!);
    const stringPayloadRes = runAuth(anyAuth, `Bearer ${stringPayloadToken}`);
    assert.equal(stringPayloadRes.err instanceof AppError, true);
    assert.equal(
      (stringPayloadRes.err as InstanceType<typeof AppError>).statusCode,
      401
    );

    const badIdToken = jwt.sign({ id: -5, role: "attendee" }, process.env.JWT_SECRET!);
    const badIdRes = runAuth(anyAuth, `Bearer ${badIdToken}`);
    assert.equal(badIdRes.err instanceof AppError, true);
    assert.equal((badIdRes.err as InstanceType<typeof AppError>).statusCode, 401);

    const badRoleToken = jwt.sign({ id: 7, role: "admin" }, process.env.JWT_SECRET!);
    const badRoleRes = runAuth(anyAuth, `Bearer ${badRoleToken}`);
    assert.equal(badRoleRes.err instanceof AppError, true);
    assert.equal((badRoleRes.err as InstanceType<typeof AppError>).statusCode, 401);

    const organizerOnly = auth("organizer");
    const forbiddenRes = runAuth(organizerOnly, `Bearer ${attendeeToken}`);
    assert.equal(forbiddenRes.err instanceof AppError, true);
    assert.equal((forbiddenRes.err as InstanceType<typeof AppError>).statusCode, 403);

    const allowedRes = runAuth(organizerOnly, `Bearer ${orgToken}`);
    assert.equal(allowedRes.err, null);
    assert.deepEqual(allowedRes.req.user, { id: 7, role: "organizer" });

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
