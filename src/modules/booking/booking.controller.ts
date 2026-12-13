import { Request, Response } from "express";
import { sendSuccess } from "../../utils/apiResponse";
import { AppError } from "../../utils/AppError";
import * as bookingService from "./booking.service";
import { CreateBookingInput } from "./booking.types";

export const createBooking = async (
  req: Request,
  res: Response
): Promise<void> => {
  if (!req.user) {
    throw new AppError("Unauthorized", 401);
  }
  const booking = await bookingService.createBooking(
    req.body as CreateBookingInput,
    req.user
  );
  sendSuccess(res, 201, "Tickets booked successfully", booking);
};

export const getUserBookings = async (
  req: Request,
  res: Response
): Promise<void> => {
  if (!req.user) {
    throw new AppError("Unauthorized", 401);
  }
  const bookings = await bookingService.getUserBookings(req.user);
  sendSuccess(res, 200, "Bookings retrieved successfully", bookings);
};

export const cancelBooking = async (
  req: Request,
  res: Response
): Promise<void> => {
  if (!req.user) {
    throw new AppError("Unauthorized", 401);
  }
  const bookingId = Number(req.params.id);
  const cancelled = await bookingService.cancelBooking(bookingId, req.user);
  sendSuccess(res, 200, "Booking cancelled successfully", cancelled);
};
