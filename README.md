# EventHive – Event & Ticket Booking Platform API

A scalable, modular RESTful backend platform built with **Node.js**, **TypeScript**, **Express 5**, and **PostgreSQL** (`pg` Pool with parameterized raw SQL) for managing community events, ticket reservations with transactional seat-count inventory, and role-based access control.

---

## Live Deployment & Media

✅ Live Deployment (Public):  [https://eventhive-wheat.vercel.app/]
✅ GitHub Repo (Public):   [https://github.com/mhshanto-dev/EventHive]

✅ Interview Video (Public): [https://drive.google.com/drive/folders/1P1dwd1pRKpdEJVegjTjqXyUdjq082JBi?usp=sharing]

---

## Main Features

- **Role-Based Authentication & Authorization:** JWT-based stateless authentication supporting `attendee` and `organizer` roles, accepting both `Authorization: Bearer <token>` and `Authorization: <token>` headers.
- **Event Management (CRUD):** Organizers can create, update, and delete their own events. Public users can list all events, search by keyword (`ILIKE` on title/description), and view single event details with organizer info.
- **Dynamic Seat Recalculation:** Updating `total_seats` dynamically recalculates `available_seats = new_total_seats - confirmed_tickets_sold`, rejecting reductions below already-sold seats.
- **Transactional Ticket Booking & Concurrency Safety:** Bookings execute inside PostgreSQL transactions using `SELECT ... FOR UPDATE` row-level locks to prevent race conditions and overselling.
- **Booking History & Cancellation:** Users can view their own booking history (newest first) and cancel upcoming bookings, atomically restoring seats to the event.
- **Strict Database Integrity:** Enforced via PostgreSQL `PRIMARY KEY`, `FOREIGN KEY`, `UNIQUE`, `NOT NULL`, `CHECK` constraints, and `ON DELETE CASCADE` for cancelled bookings when an eligible event is deleted.
- **Validation & Centralized Error Handling:** Zod schema validation for request bodies, path params, and query params, paired with a custom `AppError` class and centralized error middleware.

---

## Technology Stack

- **Runtime:** Node.js (22.x / 24.x LTS)
- **Language:** TypeScript (strict mode enabled)
- **Framework:** Express 5.x
- **Database:** PostgreSQL with native `pg` (`Pool`) — no ORM, 100% parameterized raw SQL
- **Authentication:** `jsonwebtoken` + `bcrypt` (10 salt rounds)
- **Validation:** `zod`
- **Architecture:** Feature-based modular & layered architecture (`route → controller → service → repository`)

---

## Project Structure

```text
├── README.md
├── package.json
├── tsconfig.json
├── .env.example
├── .gitignore
├── sql/
│   └── schema.sql
├── tests/
│   ├── api.test.ts
│   └── unit.test.ts
└── src/
    ├── app.ts
    ├── server.ts
    ├── config/
    │   └── index.ts
    ├── db/
    │   └── index.ts
    ├── middleware/
    │   ├── auth.ts
    │   ├── globalErrorHandler.ts
    │   ├── index.d.ts
    │   ├── logger.ts
    │   └── validate.ts
    ├── types/
    │   └── index.ts
    ├── utils/
    │   ├── apiResponse.ts
    │   └── AppError.ts
    └── modules/
        ├── auth/
        │   ├── auth.controller.ts
        │   ├── auth.repository.ts
        │   ├── auth.routes.ts
        │   ├── auth.service.ts
        │   ├── auth.types.ts
        │   └── auth.validation.ts
        ├── events/
        │   ├── event.controller.ts
        │   ├── event.repository.ts
        │   ├── event.routes.ts
        │   ├── event.service.ts
        │   ├── event.types.ts
        │   └── event.validation.ts
        └── bookings/
            ├── booking.controller.ts
            ├── booking.repository.ts
            ├── booking.routes.ts
            ├── booking.service.ts
            ├── booking.types.ts
            └── booking.validation.ts
```

---

## Setup & Installation

### 1. Prerequisites

- Node.js 22.x or 24.x LTS
- PostgreSQL 14+

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Copy `.env.example` to `.env` and fill in your values:

```bash
cp .env.example .env
```

`.env.example`:

```env
PORT=5000
NODE_ENV=development
DATABASE_URL=postgresql://postgres:password@localhost:5432/eventhive
JWT_SECRET=your_super_secret_jwt_key_change_in_production
JWT_EXPIRES_IN=7d
```

### 4. Database Setup

Create the PostgreSQL database (e.g., `createdb eventhive`).

You can either execute [`sql/schema.sql`](sql/schema.sql) manually:

```bash
psql "$DATABASE_URL" -f sql/schema.sql
```

Or simply start the server — `initializeDatabase()` automatically runs `CREATE TABLE IF NOT EXISTS` statements with all constraints on startup.

### 5. Running the Server & Tests

```bash
# Development (with hot reload)
npm run dev

# Type check
npm run typecheck

# Production build
npm run build

# Start production build
npm start

# Run unit & API integration tests (uses pg-mem by default, or TEST_DATABASE_URL / DATABASE_URL for real PostgreSQL)
npm test
```

> **Database Note:** [`sql/schema.sql`](sql/schema.sql) and startup initialization create `users`, `events`, and `bookings` along with performance indexes on `events(organizer_id)`, `events(created_at DESC)`, `bookings(event_id)`, and `bookings(attendee_id)`.

---

## Response Formats & Status Codes

### Success Response

```json
{
  "success": true,
  "message": "Operation description",
  "data": {}
}
```

### Error Response

```json
{
  "success": false,
  "message": "Validation Error",
  "errors": [
    {
      "field": "tickets_booked",
      "message": "Must be at least 1"
    }
  ]
}
```

### HTTP Status Codes

- `200 OK` – Successful `GET`, `PATCH`, or `DELETE` request
- `201 Created` – Successful `POST` resource creation
- `400 Bad Request` – Validation failure, invalid ID, insufficient seats, past event booking/cancellation, `total_seats` below sold tickets, or deleting event with confirmed bookings
- `401 Unauthorized` – Missing, malformed, expired, or invalid JWT, or invalid login credentials
- `403 Forbidden` – Insufficient role permissions, organizer booking own event, or modifying another user's resource
- `404 Not Found` – Resource not found
- `409 Conflict` – Duplicate email on signup or cancelling an already-cancelled booking
- `500 Internal Server Error` – Unexpected server error

---

## Complete API Documentation (10 Endpoints)

### Authentication Module

#### 1. User Registration
- **Endpoint:** `POST /api/v1/auth/signup`
- **Access:** Public
- **Request Body:** (`role` is optional, defaults to `"attendee"`; accepts `"attendee"` or `"organizer"`)
```json
{
  "name": "Sarah Connor",
  "email": "sarah@eventhive.com",
  "password": "securePassword123",
  "role": "organizer"
}
```
- **Success Response (`201 Created`):**
```json
{
  "success": true,
  "message": "User registered successfully",
  "data": {
    "id": 1,
    "name": "Sarah Connor",
    "email": "sarah@eventhive.com",
    "role": "organizer",
    "created_at": "2026-11-15T09:00:00.000Z",
    "updated_at": "2026-11-15T09:00:00.000Z"
  }
}
```
- **Error Responses:** `400` Validation Error · `409` Email already registered

---

#### 2. User Login
- **Endpoint:** `POST /api/v1/auth/login`
- **Access:** Public
- **Request Body:**
```json
{
  "email": "sarah@eventhive.com",
  "password": "securePassword123"
}
```
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "user": {
      "id": 1,
      "name": "Sarah Connor",
      "email": "sarah@eventhive.com",
      "role": "organizer"
    }
  }
}
```
- **Error Responses:** `400` Validation Error · `401` Invalid email or password

---

### Events Module

#### 3. Create Event
- **Endpoint:** `POST /api/v1/events`
- **Access:** Protected (`organizer` role only)
- **Headers:** `Authorization: Bearer <JWT_TOKEN>` or `Authorization: <JWT_TOKEN>`
- **Request Body:**
```json
{
  "title": "TypeScript Advanced Architecture",
  "description": "Deep dive into enterprise TS patterns and modular design.",
  "category": "tech",
  "date": "2026-12-10T10:00:00.000Z",
  "location": "Dhaka Tech Hub",
  "total_seats": 50,
  "price": 1500.00
}
```
- **Success Response (`201 Created`):**
```json
{
  "success": true,
  "message": "Event created successfully",
  "data": {
    "id": 1,
    "title": "TypeScript Advanced Architecture",
    "description": "Deep dive into enterprise TS patterns and modular design.",
    "category": "tech",
    "date": "2026-12-10T10:00:00.000Z",
    "location": "Dhaka Tech Hub",
    "total_seats": 50,
    "available_seats": 50,
    "price": "1500.00",
    "organizer_id": 1,
    "created_at": "2026-11-15T10:30:00.000Z",
    "updated_at": "2026-11-15T10:30:00.000Z"
  }
}
```
- **Error Responses:** `400` Validation Error · `401` Unauthorized · `403` Forbidden

---

#### 4. Get All Events (With Optional Search)
- **Endpoint:** `GET /api/v1/events` or `GET /api/v1/events?search=TypeScript`
- **Access:** Public
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Events retrieved successfully",
  "data": [
    {
      "id": 1,
      "title": "TypeScript Advanced Architecture",
      "description": "Deep dive into enterprise TS patterns and modular design.",
      "category": "tech",
      "date": "2026-12-10T10:00:00.000Z",
      "location": "Dhaka Tech Hub",
      "total_seats": 50,
      "available_seats": 50,
      "price": "1500.00",
      "organizer_id": 1,
      "created_at": "2026-11-15T10:30:00.000Z",
      "updated_at": "2026-11-15T10:30:00.000Z"
    }
  ]
}
```

---

#### 5. Get Single Event by ID
- **Endpoint:** `GET /api/v1/events/:id`
- **Access:** Public
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Event retrieved successfully",
  "data": {
    "id": 1,
    "title": "TypeScript Advanced Architecture",
    "description": "Deep dive into enterprise TS patterns and modular design.",
    "category": "tech",
    "date": "2026-12-10T10:00:00.000Z",
    "location": "Dhaka Tech Hub",
    "total_seats": 50,
    "available_seats": 50,
    "price": "1500.00",
    "organizer_id": 1,
    "organizer": {
      "id": 1,
      "name": "Sarah Connor",
      "email": "sarah@eventhive.com"
    },
    "created_at": "2026-11-15T10:30:00.000Z",
    "updated_at": "2026-11-15T10:30:00.000Z"
  }
}
```
- **Error Responses:** `400` Invalid event ID · `404` Event not found

---

#### 6. Update Event
- **Endpoint:** `PATCH /api/v1/events/:id`
- **Access:** Protected (owning `organizer` only)
- **Headers:** `Authorization: Bearer <JWT_TOKEN>` or `Authorization: <JWT_TOKEN>`
- **Request Body:** (at least one updatable field required)
```json
{
  "title": "TypeScript Masterclass",
  "total_seats": 60
}
```
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Event updated successfully",
  "data": {
    "id": 1,
    "title": "TypeScript Masterclass",
    "description": "Deep dive into enterprise TS patterns and modular design.",
    "category": "tech",
    "date": "2026-12-10T10:00:00.000Z",
    "location": "Dhaka Tech Hub",
    "total_seats": 60,
    "available_seats": 60,
    "price": "1500.00",
    "organizer_id": 1,
    "created_at": "2026-11-15T10:30:00.000Z",
    "updated_at": "2026-11-15T11:00:00.000Z"
  }
}
```
- **Error Responses:** `400` Validation Error / empty body / `total_seats` below tickets sold · `401` Unauthorized · `403` Forbidden · `404` Event not found

---

#### 7. Delete Event
- **Endpoint:** `DELETE /api/v1/events/:id`
- **Access:** Protected (owning `organizer` only)
- **Headers:** `Authorization: Bearer <JWT_TOKEN>` or `Authorization: <JWT_TOKEN>`
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Event deleted successfully",
  "data": null
}
```
- **Error Responses:** `400` Event has confirmed bookings / invalid ID · `401` Unauthorized · `403` Forbidden · `404` Event not found

---

### Bookings Module

#### 8. Book Event Tickets
- **Endpoint:** `POST /api/v1/bookings`
- **Access:** Protected (`attendee` or `organizer`, cannot book own event)
- **Headers:** `Authorization: Bearer <JWT_TOKEN>` or `Authorization: <JWT_TOKEN>`
- **Request Body:**
```json
{
  "event_id": 1,
  "tickets_booked": 2
}
```
- **Success Response (`201 Created`):**
```json
{
  "success": true,
  "message": "Tickets booked successfully",
  "data": {
    "id": 1,
    "event_id": 1,
    "attendee_id": 2,
    "tickets_booked": 2,
    "total_price": "3000.00",
    "status": "confirmed",
    "created_at": "2026-11-15T11:15:00.000Z",
    "updated_at": "2026-11-15T11:15:00.000Z"
  }
}
```
- **Error Responses:** `400` Validation Error / insufficient seats / event already passed · `401` Unauthorized · `403` Organizer booking own event · `404` Event not found

---

#### 9. Get User Bookings
- **Endpoint:** `GET /api/v1/bookings`
- **Access:** Protected (returns only the authenticated user's bookings, newest first)
- **Headers:** `Authorization: Bearer <JWT_TOKEN>` or `Authorization: <JWT_TOKEN>`
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Bookings retrieved successfully",
  "data": [
    {
      "id": 1,
      "event": {
        "id": 1,
        "title": "TypeScript Masterclass",
        "date": "2026-12-10T10:00:00.000Z",
        "location": "Dhaka Tech Hub"
      },
      "tickets_booked": 2,
      "total_price": "3000.00",
      "status": "confirmed",
      "created_at": "2026-11-15T11:15:00.000Z"
    }
  ]
}
```
- **Error Responses:** `401` Unauthorized

---

#### 10. Cancel Booking
- **Endpoint:** `PATCH /api/v1/bookings/:id/cancel`
- **Access:** Protected (booking owner only)
- **Headers:** `Authorization: Bearer <JWT_TOKEN>` or `Authorization: <JWT_TOKEN>`
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Booking cancelled successfully",
  "data": {
    "id": 1,
    "event_id": 1,
    "attendee_id": 2,
    "tickets_booked": 2,
    "total_price": "3000.00",
    "status": "cancelled",
    "created_at": "2026-11-15T11:15:00.000Z",
    "updated_at": "2026-11-15T12:00:00.000Z"
  }
}
```
- **Error Responses:** `400` Invalid ID / event already passed · `401` Unauthorized · `403` Forbidden · `404` Booking not found · `409` Booking is already cancelled
# EventHive
