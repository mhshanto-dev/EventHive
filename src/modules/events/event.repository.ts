import { pool, QueryExecutor } from "../../db";
import {
  CreateEventInput,
  EventRecord,
  EventUpdateFields,
  EventWithOrganizer,
} from "./event.types";

interface EventWithOrganizerRow extends EventRecord {
  org_id: number;
  org_name: string;
  org_email: string;
}

export const createEvent = async (
  input: CreateEventInput,
  organizerId: number
): Promise<EventRecord> => {
  const result = await pool.query<EventRecord>(
    `INSERT INTO events (
      title, description, category, date, location,
      total_seats, available_seats, price, organizer_id
    )
    VALUES ($1, $2, $3, $4, $5, $6, $6, $7, $8)
    RETURNING id, title, description, category, date, location,
              total_seats, available_seats, price, organizer_id,
              created_at, updated_at`,
    [
      input.title,
      input.description,
      input.category,
      new Date(input.date).toISOString(),
      input.location,
      input.total_seats,
      input.price,
      organizerId,
    ]
  );

  return result.rows[0];
};

export const findAllEvents = async (
  search?: string
): Promise<EventRecord[]> => {
  const trimmedSearch = search?.trim();

  if (trimmedSearch) {
    const result = await pool.query<EventRecord>(
      `SELECT id, title, description, category, date, location,
              total_seats, available_seats, price, organizer_id,
              created_at, updated_at
       FROM events
       WHERE title ILIKE $1 OR description ILIKE $1
       ORDER BY created_at DESC, id DESC`,
      [`%${trimmedSearch}%`]
    );
    return result.rows;
  }

  const result = await pool.query<EventRecord>(
    `SELECT id, title, description, category, date, location,
            total_seats, available_seats, price, organizer_id,
            created_at, updated_at
     FROM events
     ORDER BY created_at DESC, id DESC`
  );
  return result.rows;
};

export const findEventWithOrganizerById = async (
  eventId: number
): Promise<EventWithOrganizer | null> => {
  const result = await pool.query<EventWithOrganizerRow>(
    `SELECT e.id, e.title, e.description, e.category, e.date, e.location,
            e.total_seats, e.available_seats, e.price, e.organizer_id,
            e.created_at, e.updated_at,
            u.id AS org_id, u.name AS org_name, u.email AS org_email
     FROM events e
     INNER JOIN users u ON u.id = e.organizer_id
     WHERE e.id = $1
     LIMIT 1`,
    [eventId]
  );

  const row = result.rows[0];
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    date: row.date,
    location: row.location,
    total_seats: row.total_seats,
    available_seats: row.available_seats,
    price: row.price,
    organizer_id: row.organizer_id,
    organizer: {
      id: row.org_id,
      name: row.org_name,
      email: row.org_email,
    },
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
};

export const findEventById = async (
  eventId: number,
  executor: QueryExecutor = pool,
  forUpdate = false
): Promise<EventRecord | null> => {
  const lockClause = forUpdate ? " FOR UPDATE" : "";
  const result = await executor.query<EventRecord>(
    `SELECT id, title, description, category, date, location,
            total_seats, available_seats, price, organizer_id,
            created_at, updated_at
     FROM events
     WHERE id = $1${lockClause}`,
    [eventId]
  );

  return result.rows[0] ?? null;
};

export const countConfirmedTicketsSold = async (
  eventId: number,
  executor: QueryExecutor = pool
): Promise<number> => {
  const result = await executor.query<{ sold: number }>(
    `SELECT COALESCE(SUM(tickets_booked), 0)::int AS sold
     FROM bookings
     WHERE event_id = $1 AND status = 'confirmed'`,
    [eventId]
  );

  return result.rows[0]?.sold ?? 0;
};

export const hasConfirmedBookings = async (
  eventId: number,
  executor: QueryExecutor = pool
): Promise<boolean> => {
  const result = await executor.query<{ has_confirmed: boolean }>(
    `SELECT EXISTS(
       SELECT 1 FROM bookings WHERE event_id = $1 AND status = 'confirmed'
     ) AS has_confirmed`,
    [eventId]
  );

  return Boolean(result.rows[0]?.has_confirmed);
};

export const updateEventById = async (
  eventId: number,
  fields: EventUpdateFields,
  executor: QueryExecutor = pool
): Promise<EventRecord> => {
  const allowedColumns = [
    "title",
    "description",
    "category",
    "date",
    "location",
    "total_seats",
    "available_seats",
    "price",
  ] as const;

  const setClauses: string[] = [];
  const values: unknown[] = [];

  for (const column of allowedColumns) {
    if (fields[column] !== undefined) {
      values.push(fields[column]);
      setClauses.push(`${column} = $${values.length}`);
    }
  }

  setClauses.push("updated_at = NOW()");
  values.push(eventId);

  const result = await executor.query<EventRecord>(
    `UPDATE events
     SET ${setClauses.join(", ")}
     WHERE id = $${values.length}
     RETURNING id, title, description, category, date, location,
               total_seats, available_seats, price, organizer_id,
               created_at, updated_at`,
    values
  );

  return result.rows[0];
};

export const deleteEventById = async (
  eventId: number,
  executor: QueryExecutor = pool
): Promise<void> => {
  await executor.query(`DELETE FROM events WHERE id = $1`, [eventId]);
};
