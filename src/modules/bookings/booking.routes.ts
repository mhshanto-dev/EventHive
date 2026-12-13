import { Router } from "express";
import { auth } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import * as bookingController from "./booking.controller";
import {
  bookingIdParamsSchema,
  createBookingSchema,
} from "./booking.validation";

const router = Router();

router.post(
  "/",
  auth(),
  validate({ body: createBookingSchema }),
  bookingController.createBooking
);

router.get("/", auth(), bookingController.getUserBookings);

router.patch(
  "/:id/cancel",
  auth(),
  validate({ params: bookingIdParamsSchema }),
  bookingController.cancelBooking
);

export default router;
