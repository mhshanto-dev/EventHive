import { withTransaction } from "../../config/db";
import { AuthenticatedUser } from "../../types/express";
import { AppError } from "../../utils/AppError";
import * as eventRepository from "./event.repository";
import {
  CreateEventInput,
  EventRecord,
  EventWithOrganizer,
  UpdateEventInput,
} from "./event.types";

export const createEvent = async (
  input: CreateEventInput,
  user: AuthenticatedUser
): Promise<EventRecord> => {
  return eventRepository.createEvent(input, user.id);
};

export const getAllEvents = async (
  search?: string
): Promise<EventRecord[]> => {
  return eventRepository.findAllEvents(search);
};

export const getEventById = async (
  eventId: number
): Promise<EventWithOrganizer> => {
  const event = await eventRepository.findEventWithOrganizerById(eventId);
  if (!event) {
    throw new AppError("Event not found", 404);
  }
  return event;
};

export const updateEvent = async (
  eventId: number,
  input: UpdateEventInput,
  user: AuthenticatedUser
): Promise<EventRecord> => {
  return withTransaction(async (client) => {
    const existing = await eventRepository.findEventById(eventId, client, true);
    if (!existing) {
      throw new AppError("Event not found", 404);
    }

    if (user.role !== "organizer" || existing.organizer_id !== user.id) {
      throw new AppError(
        "Forbidden: Only the event organizer can update this event",
        403
      );
    }

    const fieldsToUpdate: Record<string, unknown> = {};

    if (input.title !== undefined) fieldsToUpdate.title = input.title;
    if (input.description !== undefined)
      fieldsToUpdate.description = input.description;
    if (input.category !== undefined) fieldsToUpdate.category = input.category;
    if (input.date !== undefined)
      fieldsToUpdate.date = new Date(input.date).toISOString();
    if (input.location !== undefined) fieldsToUpdate.location = input.location;
    if (input.price !== undefined) fieldsToUpdate.price = input.price;

    if (input.total_seats !== undefined) {
      const soldTickets = await eventRepository.countConfirmedTicketsSold(
        eventId,
        client
      );
      const newAvailableSeats = input.total_seats - soldTickets;

      if (newAvailableSeats < 0) {
        throw new AppError(
          "Total seats cannot be less than confirmed tickets already sold",
          400
        );
      }

      fieldsToUpdate.total_seats = input.total_seats;
      fieldsToUpdate.available_seats = newAvailableSeats;
    }

    return eventRepository.updateEventById(eventId, fieldsToUpdate, client);
  });
};

export const deleteEvent = async (
  eventId: number,
  user: AuthenticatedUser
): Promise<void> => {
  return withTransaction(async (client) => {
    const existing = await eventRepository.findEventById(eventId, client, true);
    if (!existing) {
      throw new AppError("Event not found", 404);
    }

    if (user.role !== "organizer" || existing.organizer_id !== user.id) {
      throw new AppError(
        "Forbidden: Only the event organizer can delete this event",
        403
      );
    }

    const hasConfirmed = await eventRepository.hasConfirmedBookings(
      eventId,
      client
    );
    if (hasConfirmed) {
      throw new AppError(
        "Cannot delete event with confirmed bookings",
        400
      );
    }

    await eventRepository.deleteEventById(eventId, client);
  });
};
