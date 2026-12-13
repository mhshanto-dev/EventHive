import { withTransaction } from "../../config/db";
import { AuthenticatedUser } from "../../types/express";
import { AppError } from "../../utils/AppError";
import * as eventRepository from "../event/event.repository";
import * as bookingRepository from "./booking.repository";
import {
  BookingRecord,
  CreateBookingInput,
  UserBookingItem,
} from "./booking.types";

export const createBooking = async (
  input: CreateBookingInput,
  user: AuthenticatedUser
): Promise<BookingRecord> => {
  return withTransaction(async (client) => {
    const event = await eventRepository.findEventById(
      input.event_id,
      client,
      true
    );
    if (!event) {
      throw new AppError("Event not found", 404);
    }

    if (event.organizer_id === user.id) {
      throw new AppError(
        "Forbidden: Organizers cannot book tickets for their own events",
        403
      );
    }

    if (new Date(event.date).getTime() <= Date.now()) {
      throw new AppError(
        "Cannot book tickets for an event that has already passed",
        400
      );
    }

    if (event.available_seats < input.tickets_booked) {
      throw new AppError(
        "Insufficient available seats for this event",
        400
      );
    }

    const decremented = await bookingRepository.decrementEventSeats(
      event.id,
      input.tickets_booked,
      client
    );
    if (!decremented) {
      throw new AppError(
        "Insufficient available seats for this event",
        400
      );
    }

    return bookingRepository.createBooking(
      {
        eventId: event.id,
        attendeeId: user.id,
        ticketsBooked: input.tickets_booked,
        unitPrice: event.price,
      },
      client
    );
  });
};

export const getUserBookings = async (
  user: AuthenticatedUser
): Promise<UserBookingItem[]> => {
  return bookingRepository.findBookingsByAttendeeId(user.id);
};

export const cancelBooking = async (
  bookingId: number,
  user: AuthenticatedUser
): Promise<BookingRecord> => {
  return withTransaction(async (client) => {
    const booking = await bookingRepository.findBookingById(
      bookingId,
      client,
      true
    );
    if (!booking) {
      throw new AppError("Booking not found", 404);
    }

    if (booking.attendee_id !== user.id) {
      throw new AppError(
        "Forbidden: You can only cancel your own bookings",
        403
      );
    }

    if (booking.status === "cancelled") {
      throw new AppError("Booking is already cancelled", 409);
    }

    const event = await eventRepository.findEventById(
      booking.event_id,
      client,
      true
    );
    if (!event) {
      throw new AppError("Event not found", 404);
    }

    if (new Date(event.date).getTime() <= Date.now()) {
      throw new AppError(
        "Cannot cancel booking after the event has passed",
        400
      );
    }

    const cancelledBooking = await bookingRepository.cancelBookingById(
      booking.id,
      client
    );

    await bookingRepository.incrementEventSeats(
      event.id,
      booking.tickets_booked,
      client
    );

    return cancelledBooking;
  });
};
