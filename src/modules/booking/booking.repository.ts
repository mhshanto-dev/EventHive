import { pool, QueryExecutor } from "../../config/db";
import { BookingRecord, UserBookingItem } from "./booking.types";

interface UserBookingRow {
  id: number;
  tickets_booked: number;
  total_price: string;
  status: "confirmed" | "cancelled";
  created_at: Date;
  event_id: number;
  event_title: string;
  event_date: Date;
  event_location: string;
}

export const createBooking = async (
  data: {
    eventId: number;
    attendeeId: number;
    ticketsBooked: number;
    unitPrice: string;
  },
  executor: QueryExecutor = pool
): Promise<BookingRecord> => {
  const result = await executor.query<BookingRecord>(
    `INSERT INTO bookings (event_id, attendee_id, tickets_booked, total_price, status)
     VALUES ($1, $2, $3, ($4::numeric * $3::integer)::numeric(10, 2), 'confirmed')
     RETURNING id, event_id, attendee_id, tickets_booked, total_price, status,
               created_at, updated_at`,
    [data.eventId, data.attendeeId, data.ticketsBooked, data.unitPrice]
  );

  return result.rows[0];
};

export const decrementEventSeats = async (
  eventId: number,
  ticketsBooked: number,
  executor: QueryExecutor = pool
): Promise<boolean> => {
  const result = await executor.query<{ id: number }>(
    `UPDATE events
     SET available_seats = available_seats - $1::integer,
         updated_at = NOW()
     WHERE id = $2::integer AND available_seats >= $1::integer
     RETURNING id`,
    [ticketsBooked, eventId]
  );

  return (result.rowCount ?? result.rows.length) > 0;
};

export const incrementEventSeats = async (
  eventId: number,
  ticketsBooked: number,
  executor: QueryExecutor = pool
): Promise<void> => {
  await executor.query(
    `UPDATE events
     SET available_seats = available_seats + $1::integer,
         updated_at = NOW()
     WHERE id = $2::integer`,
    [ticketsBooked, eventId]
  );
};

export const findBookingsByAttendeeId = async (
  attendeeId: number
): Promise<UserBookingItem[]> => {
  const result = await pool.query<UserBookingRow>(
    `SELECT b.id, b.tickets_booked, b.total_price, b.status, b.created_at,
            e.id AS event_id, e.title AS event_title, e.date AS event_date,
            e.location AS event_location
     FROM bookings b
     INNER JOIN events e ON e.id = b.event_id
     WHERE b.attendee_id = $1
     ORDER BY b.created_at DESC, b.id DESC`,
    [attendeeId]
  );

  return result.rows.map((row) => ({
    id: row.id,
    event: {
      id: row.event_id,
      title: row.event_title,
      date: row.event_date,
      location: row.event_location,
    },
    tickets_booked: row.tickets_booked,
    total_price: row.total_price,
    status: row.status,
    created_at: row.created_at,
  }));
};

export const findBookingById = async (
  bookingId: number,
  executor: QueryExecutor = pool,
  forUpdate = false
): Promise<BookingRecord | null> => {
  const lockClause = forUpdate ? " FOR UPDATE" : "";
  const result = await executor.query<BookingRecord>(
    `SELECT id, event_id, attendee_id, tickets_booked, total_price, status,
            created_at, updated_at
     FROM bookings
     WHERE id = $1${lockClause}`,
    [bookingId]
  );

  return result.rows[0] ?? null;
};

export const cancelBookingById = async (
  bookingId: number,
  executor: QueryExecutor = pool
): Promise<BookingRecord> => {
  const result = await executor.query<BookingRecord>(
    `UPDATE bookings
     SET status = 'cancelled',
         updated_at = NOW()
     WHERE id = $1
     RETURNING id, event_id, attendee_id, tickets_booked, total_price, status,
               created_at, updated_at`,
    [bookingId]
  );

  return result.rows[0];
};
