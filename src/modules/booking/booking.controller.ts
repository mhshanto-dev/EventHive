import { Request, Response } from "express";
import { requireAuthenticatedUser } from "../../middleware/auth.middleware";
import { sendSuccess } from "../../utils/apiResponse";
import * as bookingService from "./booking.service";
import { CreateBookingInput } from "./booking.types";

export const createBooking = async (
  req: Request,
  res: Response
): Promise<void> => {
  const user = requireAuthenticatedUser(req);
  const booking = await bookingService.createBooking(
    req.body as CreateBookingInput,
    user
  );
  sendSuccess(res, 201, "Tickets booked successfully", booking);
};

export const getUserBookings = async (
  req: Request,
  res: Response
): Promise<void> => {
  const user = requireAuthenticatedUser(req);
  const bookings = await bookingService.getUserBookings(user);
  sendSuccess(res, 200, "Bookings retrieved successfully", bookings);
};

export const cancelBooking = async (
  req: Request,
  res: Response
): Promise<void> => {
  const user = requireAuthenticatedUser(req);
  const bookingId = Number(req.params.id);
  const cancelled = await bookingService.cancelBooking(bookingId, user);
  sendSuccess(res, 200, "Booking cancelled successfully", cancelled);
};
