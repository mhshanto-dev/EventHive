import { Request, Response } from "express";
import { sendSuccess } from "../../utils/apiResponse";
import { AppError } from "../../utils/AppError";
import * as eventService from "./event.service";
import { CreateEventInput, UpdateEventInput } from "./event.types";

export const createEvent = async (
  req: Request,
  res: Response
): Promise<void> => {
  if (!req.user) {
    throw new AppError("Unauthorized", 401);
  }
  const event = await eventService.createEvent(
    req.body as CreateEventInput,
    req.user
  );
  sendSuccess(res, 201, "Event created successfully", event);
};

export const getAllEvents = async (
  req: Request,
  res: Response
): Promise<void> => {
  const search =
    typeof req.query.search === "string" ? req.query.search : undefined;
  const events = await eventService.getAllEvents(search);
  sendSuccess(res, 200, "Events retrieved successfully", events);
};

export const getEventById = async (
  req: Request,
  res: Response
): Promise<void> => {
  const eventId = Number(req.params.id);
  const event = await eventService.getEventById(eventId);
  sendSuccess(res, 200, "Event retrieved successfully", event);
};

export const updateEvent = async (
  req: Request,
  res: Response
): Promise<void> => {
  if (!req.user) {
    throw new AppError("Unauthorized", 401);
  }
  const eventId = Number(req.params.id);
  const updated = await eventService.updateEvent(
    eventId,
    req.body as UpdateEventInput,
    req.user
  );
  sendSuccess(res, 200, "Event updated successfully", updated);
};

export const deleteEvent = async (
  req: Request,
  res: Response
): Promise<void> => {
  if (!req.user) {
    throw new AppError("Unauthorized", 401);
  }
  const eventId = Number(req.params.id);
  await eventService.deleteEvent(eventId, req.user);
  sendSuccess(res, 200, "Event deleted successfully", null);
};
