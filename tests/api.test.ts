import assert from "node:assert/strict";
import http from "node:http";
import { after, before, describe, it } from "node:test";
import jwt from "jsonwebtoken";
import { newDb } from "pg-mem";

const useRealDb = Boolean(process.env.TEST_DATABASE_URL || process.env.DATABASE_URL);
if (!useRealDb) {
  process.env.DATABASE_URL = "postgresql://postgres:postgres@localhost:5432/eventhive_test";
} else if (process.env.TEST_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
}
process.env.JWT_SECRET = process.env.JWT_SECRET || "test_jwt_secret_12345";
process.env.JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "7d";
process.env.NODE_ENV = "test";

interface ApiResponse<T = unknown> {
  status: number;
  body: {
    success: boolean;
    message: string;
    data?: T;
    errors?: Array<{ field: string; message: string }>;
  };
}

let server: http.Server;
let baseUrl: string;
let cleanupDb: () => Promise<void>;

const requestJson = async <T = unknown>(
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {}
): Promise<ApiResponse<T>> => {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const parsed = (await res.json()) as ApiResponse<T>["body"];
  return { status: res.status, body: parsed };
};

describe("EventHive API End-to-End Tests", () => {
  let attendeeToken = "";
  let attendee2Token = "";
  let organizerToken = "";
  let organizer2Token = "";
  let attendeeId = 0;
  let organizerId = 0;

  let mainEventId = 0;
  let pastEventId = 0;
  let deletableEventId = 0;
  let booking1Id = 0;

  before(async () => {
    const dbModule = await import("../src/config/db");

    if (!useRealDb) {
      const mem = newDb({ autoCreateForeignKeyIndices: true });
      mem.public.registerFunction({
        name: "now",
        returns: mem.public.getType("timestamptz" as never),
        implementation: () => new Date(),
      });
      const pgAdapter = mem.adapters.createPg();
      const memPool = new pgAdapter.Pool();

      const targetPool = dbModule.pool as unknown as {
        query: typeof memPool.query;
        connect: typeof memPool.connect;
        end: typeof memPool.end;
      };
      targetPool.query = memPool.query.bind(memPool);
      targetPool.connect = memPool.connect.bind(memPool);
      targetPool.end = memPool.end.bind(memPool);
      cleanupDb = async () => {
        await memPool.end();
      };
    } else {
      cleanupDb = async () => {
        await dbModule.pool.end();
      };
    }

    await dbModule.initializeDatabase();

    if (useRealDb) {
      await dbModule.pool.query(
        "TRUNCATE TABLE bookings, events, users RESTART IDENTITY CASCADE"
      );
    }

    const { default: app } = await import("../src/app");
    server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    const addr = server.address();
    if (!addr || typeof addr === "string") {
      throw new Error("Failed to bind test server");
    }
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    await cleanupDb();
  });

  describe("General API & Edge Cases", () => {
    it("should return empty array when no events exist, 400 on malformed JSON, and 404 on unknown routes", async () => {
      const emptyEvents = await requestJson<unknown[]>("GET", "/api/v1/events");
      assert.equal(emptyEvents.status, 200);
      assert.equal(emptyEvents.body.success, true);
      assert.deepEqual(emptyEvents.body.data, []);

      const unknownRoute = await requestJson("GET", "/api/v1/does-not-exist");
      assert.equal(unknownRoute.status, 404);
      assert.equal(unknownRoute.body.success, false);

      const badJsonRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{invalidJson",
      });
      assert.equal(badJsonRes.status, 400);
      const badJsonBody = (await badJsonRes.json()) as { success: boolean };
      assert.equal(badJsonBody.success, false);
    });
  });

  describe("Authentication Module", () => {
    it("should register an attendee with default role and omit password", async () => {
      const res = await requestJson<{
        id: number;
        name: string;
        email: string;
        role: string;
        password?: string;
        created_at: string;
        updated_at: string;
      }>("POST", "/api/v1/auth/signup", {
        name: "Alice Attendee",
        email: "alice@eventhive.com",
        password: "password123",
      });

      assert.equal(res.status, 201);
      assert.equal(res.body.success, true);
      assert.equal(res.body.message, "User registered successfully");
      assert.equal(res.body.data?.role, "attendee");
      assert.equal(res.body.data?.email, "alice@eventhive.com");
      assert.equal(res.body.data?.password, undefined);
      assert.ok(res.body.data?.id);
      assert.ok(res.body.data?.created_at);
      assert.ok(res.body.data?.updated_at);
      attendeeId = res.body.data!.id;
    });

    it("should register a second attendee and two organizers", async () => {
      const a2 = await requestJson<{ id: number }>("POST", "/api/v1/auth/signup", {
        name: "Bob Attendee",
        email: "bob@eventhive.com",
        password: "password123",
        role: "attendee",
      });
      assert.equal(a2.status, 201);

      const o1 = await requestJson<{ id: number; role: string }>(
        "POST",
        "/api/v1/auth/signup",
        {
          name: "Sarah Connor",
          email: "sarah@eventhive.com",
          password: "securePassword123",
          role: "organizer",
        }
      );
      assert.equal(o1.status, 201);
      assert.equal(o1.body.data?.role, "organizer");
      organizerId = o1.body.data!.id;

      const o2 = await requestJson<{ id: number; role: string }>(
        "POST",
        "/api/v1/auth/signup",
        {
          name: "Other Organizer",
          email: "other@eventhive.com",
          password: "password123",
          role: "organizer",
        }
      );
      assert.equal(o2.status, 201);
      assert.equal(o2.body.data?.role, "organizer");
    });

    it("should reject duplicate email registration with 409", async () => {
      const res = await requestJson("POST", "/api/v1/auth/signup", {
        name: "Duplicate",
        email: "SARAH@eventhive.com",
        password: "password123",
      });
      assert.equal(res.status, 409);
      assert.equal(res.body.success, false);
    });

    it("should reject invalid signup payloads with 400", async () => {
      const res = await requestJson("POST", "/api/v1/auth/signup", {
        name: "",
        email: "not-an-email",
        password: "123",
        role: "admin",
      });
      assert.equal(res.status, 400);
      assert.equal(res.body.success, false);
      assert.ok(Array.isArray(res.body.errors) && res.body.errors.length > 0);
    });

    it("should login and return exact response shape", async () => {
      const res = await requestJson<{
        token: string;
        user: { id: number; name: string; email: string; role: string };
      }>("POST", "/api/v1/auth/login", {
        email: "sarah@eventhive.com",
        password: "securePassword123",
      });

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.equal(res.body.message, "Login successful");
      assert.ok(res.body.data?.token);
      assert.deepEqual(res.body.data?.user, {
        id: organizerId,
        name: "Sarah Connor",
        email: "sarah@eventhive.com",
        role: "organizer",
      });
      organizerToken = res.body.data!.token;

      const a1Login = await requestJson<{ token: string }>(
        "POST",
        "/api/v1/auth/login",
        { email: "alice@eventhive.com", password: "password123" }
      );
      attendeeToken = a1Login.body.data!.token;

      const a2Login = await requestJson<{ token: string }>(
        "POST",
        "/api/v1/auth/login",
        { email: "bob@eventhive.com", password: "password123" }
      );
      attendee2Token = a2Login.body.data!.token;

      const o2Login = await requestJson<{ token: string }>(
        "POST",
        "/api/v1/auth/login",
        { email: "other@eventhive.com", password: "password123" }
      );
      organizer2Token = o2Login.body.data!.token;
    });

    it("should return identical 401 message for wrong email and wrong password", async () => {
      const wrongEmail = await requestJson("POST", "/api/v1/auth/login", {
        email: "nobody@eventhive.com",
        password: "password123",
      });
      const wrongPass = await requestJson("POST", "/api/v1/auth/login", {
        email: "sarah@eventhive.com",
        password: "wrongPassword",
      });

      assert.equal(wrongEmail.status, 401);
      assert.equal(wrongPass.status, 401);
      assert.equal(wrongEmail.body.message, wrongPass.body.message);
    });

    it("should enforce JWT auth (missing, invalid, expired, Bearer and raw header)", async () => {
      const missing = await requestJson("GET", "/api/v1/bookings");
      assert.equal(missing.status, 401);

      const invalid = await requestJson("GET", "/api/v1/bookings", undefined, {
        Authorization: "Bearer invalid.jwt.token",
      });
      assert.equal(invalid.status, 401);

      const expiredJwt = jwt.sign(
        { id: attendeeId, role: "attendee" },
        process.env.JWT_SECRET!,
        { expiresIn: -10 }
      );
      const expired = await requestJson("GET", "/api/v1/bookings", undefined, {
        Authorization: `Bearer ${expiredJwt}`,
      });
      assert.equal(expired.status, 401);

      const rawHeader = await requestJson("GET", "/api/v1/bookings", undefined, {
        Authorization: attendeeToken,
      });
      assert.equal(rawHeader.status, 200);
    });
  });

  describe("Events Module", () => {
    it("should reject attendee creating an event with 403", async () => {
      const res = await requestJson(
        "POST",
        "/api/v1/events",
        {
          title: "Unauthorized Event",
          description: "Test",
          category: "tech",
          date: "2027-12-10T10:00:00.000Z",
          location: "Dhaka",
          total_seats: 10,
          price: 100,
        },
        { Authorization: `Bearer ${attendeeToken}` }
      );
      assert.equal(res.status, 403);
    });

    it("should allow organizer to create events and ignore body organizer_id", async () => {
      const res = await requestJson<{
        id: number;
        total_seats: number;
        available_seats: number;
        price: string;
        organizer_id: number;
      }>(
        "POST",
        "/api/v1/events",
        {
          title: "TypeScript Advanced Architecture",
          description: "Deep dive into enterprise TS patterns and modular design.",
          category: "tech",
          date: "2027-12-10T10:00:00.000Z",
          location: "Dhaka Tech Hub",
          total_seats: 50,
          price: 1500.0,
          organizer_id: 9999,
        },
        { Authorization: `Bearer ${organizerToken}` }
      );

      assert.equal(res.status, 201);
      assert.equal(res.body.success, true);
      assert.equal(res.body.message, "Event created successfully");
      assert.equal(res.body.data?.total_seats, 50);
      assert.equal(res.body.data?.available_seats, 50);
      assert.equal(Number(res.body.data?.price).toFixed(2), "1500.00");
      assert.equal(res.body.data?.organizer_id, organizerId);
      mainEventId = res.body.data!.id;

      const pastRes = await requestJson<{ id: number }>(
        "POST",
        "/api/v1/events",
        {
          title: "Past Tech Meetup",
          description: "Already happened",
          category: "tech",
          date: "2020-01-01T10:00:00.000Z",
          location: "Old Venue",
          total_seats: 20,
          price: 100,
        },
        { Authorization: organizerToken }
      );
      assert.equal(pastRes.status, 201);
      pastEventId = pastRes.body.data!.id;

      const delRes = await requestJson<{ id: number }>(
        "POST",
        "/api/v1/events",
        {
          title: "Deletable Event",
          description: "Will be deleted after booking cancellation",
          category: "workshop",
          date: "2027-11-01T10:00:00.000Z",
          location: "Room 101",
          total_seats: 5,
          price: 200,
        },
        { Authorization: `Bearer ${organizerToken}` }
      );
      assert.equal(delRes.status, 201);
      deletableEventId = delRes.body.data!.id;
    });

    it("should list all events newest first and support ILIKE search", async () => {
      const all = await requestJson<Array<{ id: number }>>(
        "GET",
        "/api/v1/events"
      );
      assert.equal(all.status, 200);
      assert.equal(all.body.message, "Events retrieved successfully");
      assert.equal(all.body.data?.length, 3);
      assert.equal(all.body.data?.[0].id, deletableEventId);

      const searchTitle = await requestJson<Array<{ id: number }>>(
        "GET",
        "/api/v1/events?search=typescript"
      );
      assert.equal(searchTitle.status, 200);
      assert.equal(searchTitle.body.data?.length, 1);
      assert.equal(searchTitle.body.data?.[0].id, mainEventId);

      const searchDesc = await requestJson<Array<{ id: number }>>(
        "GET",
        "/api/v1/events?search=modular"
      );
      assert.equal(searchDesc.status, 200);
      assert.equal(searchDesc.body.data?.length, 1);

      const emptySearch = await requestJson<Array<{ id: number }>>(
        "GET",
        "/api/v1/events?search=nonexistentxyz"
      );
      assert.equal(emptySearch.status, 200);
      assert.deepEqual(emptySearch.body.data, []);
    });

    it("should get single event with organizer details and handle invalid/missing IDs", async () => {
      const invalid = await requestJson("GET", "/api/v1/events/abc");
      assert.equal(invalid.status, 400);

      const missing = await requestJson("GET", "/api/v1/events/99999");
      assert.equal(missing.status, 404);

      const single = await requestJson<{
        id: number;
        organizer: { id: number; name: string; email: string };
      }>("GET", `/api/v1/events/${mainEventId}`);
      assert.equal(single.status, 200);
      assert.equal(single.body.message, "Event retrieved successfully");
      assert.deepEqual(single.body.data?.organizer, {
        id: organizerId,
        name: "Sarah Connor",
        email: "sarah@eventhive.com",
      });
    });

    it("should check 404 before 403 and restrict updates to owning organizer", async () => {
      const notFound = await requestJson(
        "PATCH",
        "/api/v1/events/99999",
        { title: "Ghost" },
        { Authorization: `Bearer ${attendeeToken}` }
      );
      assert.equal(notFound.status, 404);

      const otherOrg = await requestJson(
        "PATCH",
        `/api/v1/events/${mainEventId}`,
        { title: "Hijack" },
        { Authorization: `Bearer ${organizer2Token}` }
      );
      assert.equal(otherOrg.status, 403);

      const emptyBody = await requestJson(
        "PATCH",
        `/api/v1/events/${mainEventId}`,
        {},
        { Authorization: `Bearer ${organizerToken}` }
      );
      assert.equal(emptyBody.status, 400);
    });
  });

  describe("Bookings Module & Seat Integrity", () => {
    it("should prevent organizer from booking their own event (403)", async () => {
      const res = await requestJson(
        "POST",
        "/api/v1/bookings",
        { event_id: mainEventId, tickets_booked: 1 },
        { Authorization: `Bearer ${organizerToken}` }
      );
      assert.equal(res.status, 403);
    });

    it("should reject booking a past event (400) and missing event (404)", async () => {
      const past = await requestJson(
        "POST",
        "/api/v1/bookings",
        { event_id: pastEventId, tickets_booked: 1 },
        { Authorization: `Bearer ${attendeeToken}` }
      );
      assert.equal(past.status, 400);

      const missing = await requestJson(
        "POST",
        "/api/v1/bookings",
        { event_id: 99999, tickets_booked: 1 },
        { Authorization: `Bearer ${attendeeToken}` }
      );
      assert.equal(missing.status, 404);
    });

    it("should book tickets, decrement available_seats, and calculate total_price", async () => {
      const res = await requestJson<{
        id: number;
        event_id: number;
        attendee_id: number;
        tickets_booked: number;
        total_price: string;
        status: string;
      }>(
        "POST",
        "/api/v1/bookings",
        { event_id: mainEventId, tickets_booked: 2 },
        { Authorization: `Bearer ${attendeeToken}` }
      );

      assert.equal(res.status, 201);
      assert.equal(res.body.message, "Tickets booked successfully");
      assert.equal(res.body.data?.tickets_booked, 2);
      assert.equal(Number(res.body.data?.total_price).toFixed(2), "3000.00");
      assert.equal(res.body.data?.status, "confirmed");
      assert.equal(res.body.data?.attendee_id, attendeeId);
      booking1Id = res.body.data!.id;

      const eventAfter = await requestJson<{ available_seats: number }>(
        "GET",
        `/api/v1/events/${mainEventId}`
      );
      assert.equal(eventAfter.body.data?.available_seats, 48);
    });

    it("should recalculate available_seats on total_seats update and preserve old booking price", async () => {
      const tooLow = await requestJson(
        "PATCH",
        `/api/v1/events/${mainEventId}`,
        { total_seats: 1 },
        { Authorization: `Bearer ${organizerToken}` }
      );
      assert.equal(tooLow.status, 400);

      const updated = await requestJson<{
        title: string;
        total_seats: number;
        available_seats: number;
        price: string;
      }>(
        "PATCH",
        `/api/v1/events/${mainEventId}`,
        { title: "TypeScript Masterclass", total_seats: 60, price: 2000 },
        { Authorization: `Bearer ${organizerToken}` }
      );
      assert.equal(updated.status, 200);
      assert.equal(updated.body.data?.title, "TypeScript Masterclass");
      assert.equal(updated.body.data?.total_seats, 60);
      assert.equal(updated.body.data?.available_seats, 58);

      const bookings = await requestJson<
        Array<{
          id: number;
          total_price: string;
          event: { id: number; title: string; date: string; location: string };
        }>
      >("GET", "/api/v1/bookings", undefined, {
        Authorization: `Bearer ${attendeeToken}`,
      });
      assert.equal(bookings.status, 200);
      assert.equal(bookings.body.data?.length, 1);
      assert.equal(
        Number(bookings.body.data?.[0].total_price).toFixed(2),
        "3000.00"
      );
      assert.equal(bookings.body.data?.[0].event.title, "TypeScript Masterclass");

      const otherBookings = await requestJson<unknown[]>(
        "GET",
        "/api/v1/bookings",
        undefined,
        { Authorization: `Bearer ${attendee2Token}` }
      );
      assert.equal(otherBookings.status, 200);
      assert.deepEqual(otherBookings.body.data, []);
    });

    it("should reject event deletion with confirmed bookings (400)", async () => {
      const res = await requestJson(
        "DELETE",
        `/api/v1/events/${mainEventId}`,
        undefined,
        { Authorization: `Bearer ${organizerToken}` }
      );
      assert.equal(res.status, 400);
    });

    it("should enforce ownership, 404, 409, seat restoration, and cascade delete on cancel", async () => {
      const bookDel = await requestJson<{ id: number }>(
        "POST",
        "/api/v1/bookings",
        { event_id: deletableEventId, tickets_booked: 3 },
        { Authorization: `Bearer ${attendeeToken}` }
      );
      assert.equal(bookDel.status, 201);
      const delBookingId = bookDel.body.data!.id;

      const tooMany = await requestJson(
        "POST",
        "/api/v1/bookings",
        { event_id: deletableEventId, tickets_booked: 3 },
        { Authorization: `Bearer ${attendee2Token}` }
      );
      assert.equal(tooMany.status, 400);

      const otherCancel = await requestJson(
        "PATCH",
        `/api/v1/bookings/${delBookingId}/cancel`,
        undefined,
        { Authorization: `Bearer ${attendee2Token}` }
      );
      assert.equal(otherCancel.status, 403);

      const missingCancel = await requestJson(
        "PATCH",
        "/api/v1/bookings/99999/cancel",
        undefined,
        { Authorization: `Bearer ${attendeeToken}` }
      );
      assert.equal(missingCancel.status, 404);

      const cancelled = await requestJson<{ status: string }>(
        "PATCH",
        `/api/v1/bookings/${delBookingId}/cancel`,
        undefined,
        { Authorization: `Bearer ${attendeeToken}` }
      );
      assert.equal(cancelled.status, 200);
      assert.equal(cancelled.body.message, "Booking cancelled successfully");
      assert.equal(cancelled.body.data?.status, "cancelled");

      const doubleCancel = await requestJson(
        "PATCH",
        `/api/v1/bookings/${delBookingId}/cancel`,
        undefined,
        { Authorization: `Bearer ${attendeeToken}` }
      );
      assert.equal(doubleCancel.status, 409);

      const eventRestored = await requestJson<{ available_seats: number }>(
        "GET",
        `/api/v1/events/${deletableEventId}`
      );
      assert.equal(eventRestored.body.data?.available_seats, 5);

      const deletedEvent = await requestJson(
        "DELETE",
        `/api/v1/events/${deletableEventId}`,
        undefined,
        { Authorization: `Bearer ${organizerToken}` }
      );
      assert.equal(deletedEvent.status, 200);
      assert.equal(deletedEvent.body.message, "Event deleted successfully");
      assert.equal(deletedEvent.body.data, null);
    });

    it("should reject cancellation after event date has passed", async () => {
      // Update mainEventId temporarily? Better: create an event 1s in future, book, wait, cancel!
      const soonDate = new Date(Date.now() + 1200).toISOString();
      const ev = await requestJson<{ id: number }>(
        "POST",
        "/api/v1/events",
        {
          title: "Soon Starting Event",
          description: "Starts in 1.2s",
          category: "tech",
          date: soonDate,
          location: "Online",
          total_seats: 5,
          price: 50,
        },
        { Authorization: `Bearer ${organizerToken}` }
      );
      assert.equal(ev.status, 201);

      const bk = await requestJson<{ id: number }>(
        "POST",
        "/api/v1/bookings",
        { event_id: ev.body.data!.id, tickets_booked: 1 },
        { Authorization: `Bearer ${attendeeToken}` }
      );
      assert.equal(bk.status, 201);

      await new Promise((r) => setTimeout(r, 1500));

      const lateCancel = await requestJson(
        "PATCH",
        `/api/v1/bookings/${bk.body.data!.id}/cancel`,
        undefined,
        { Authorization: `Bearer ${attendeeToken}` }
      );
      assert.equal(lateCancel.status, 400);
    });

    it("should prevent overselling under concurrent booking attempts", async () => {
      const raceEvent = await requestJson<{ id: number }>(
        "POST",
        "/api/v1/events",
        {
          title: "Limited Seat Concert",
          description: "Only 3 seats",
          category: "music",
          date: "2027-12-20T18:00:00.000Z",
          location: "Arena",
          total_seats: 3,
          price: 100,
        },
        { Authorization: `Bearer ${organizerToken}` }
      );
      assert.equal(raceEvent.status, 201);
      const raceEventId = raceEvent.body.data!.id;

      const attempts = Array.from({ length: 5 }, (_, idx) =>
        requestJson(
          "POST",
          "/api/v1/bookings",
          { event_id: raceEventId, tickets_booked: 1 },
          { Authorization: `Bearer ${idx % 2 === 0 ? attendeeToken : attendee2Token}` }
        )
      );

      const results = await Promise.all(attempts);
      const successes = results.filter((r) => r.status === 201);
      const failures = results.filter((r) => r.status === 400);

      assert.equal(successes.length, 3);
      assert.equal(failures.length, 2);

      const finalEvent = await requestJson<{ available_seats: number }>(
        "GET",
        `/api/v1/events/${raceEventId}`
      );
      assert.equal(finalEvent.body.data?.available_seats, 0);
      assert.ok(booking1Id > 0);
    });

    it("should support free events, cross-organizer bookings, newest-first history, and invalid ID checks", async () => {
      const freeEvent = await requestJson<{ id: number; price: string }>(
        "POST",
        "/api/v1/events",
        {
          title: "Community Open Source Night",
          description: "Free community meetup",
          category: "tech",
          date: "2027-12-25T18:00:00.000Z",
          location: "Dhaka Hub",
          total_seats: 20,
          price: 0,
        },
        { Authorization: `Bearer ${organizerToken}` }
      );
      assert.equal(freeEvent.status, 201);
      assert.equal(Number(freeEvent.body.data?.price).toFixed(2), "0.00");

      const orgCrossBook = await requestJson<{ total_price: string }>(
        "POST",
        "/api/v1/bookings",
        { event_id: freeEvent.body.data!.id, tickets_booked: 2 },
        { Authorization: `Bearer ${organizer2Token}` }
      );
      assert.equal(orgCrossBook.status, 201);
      assert.equal(
        Number(orgCrossBook.body.data?.total_price).toFixed(2),
        "0.00"
      );

      const zeroTickets = await requestJson(
        "POST",
        "/api/v1/bookings",
        { event_id: freeEvent.body.data!.id, tickets_booked: 0 },
        { Authorization: `Bearer ${attendeeToken}` }
      );
      assert.equal(zeroTickets.status, 400);
      assert.equal(zeroTickets.body.message, "Validation Error");
      assert.deepEqual(zeroTickets.body.errors, [
        { field: "tickets_booked", message: "Must be at least 1" },
      ]);

      const attendeeBookings = await requestJson<Array<{ id: number }>>(
        "GET",
        "/api/v1/bookings",
        undefined,
        { Authorization: `Bearer ${attendeeToken}` }
      );
      assert.equal(attendeeBookings.status, 200);
      const ids = attendeeBookings.body.data!.map((b) => b.id);
      for (let i = 1; i < ids.length; i += 1) {
        assert.ok(ids[i - 1] > ids[i]);
      }

      const invalidDelete = await requestJson(
        "DELETE",
        "/api/v1/events/not-a-number",
        undefined,
        { Authorization: `Bearer ${organizerToken}` }
      );
      assert.equal(invalidDelete.status, 400);

      const invalidCancel = await requestJson(
        "PATCH",
        "/api/v1/bookings/abc/cancel",
        undefined,
        { Authorization: `Bearer ${attendeeToken}` }
      );
      assert.equal(invalidCancel.status, 400);
    });
  });
});
