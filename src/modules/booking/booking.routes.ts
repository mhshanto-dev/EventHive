import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { validate } from "../../middleware/validate.middleware";
import * as bookingController from "./booking.controller";
import {
  bookingIdParamsSchema,
  createBookingSchema,
} from "./booking.validation";

const router = Router();

router.post(
  "/",
  authenticate,
  validate({ body: createBookingSchema }),
  bookingController.createBooking
);

router.get("/", authenticate, bookingController.getUserBookings);

router.patch(
  "/:id/cancel",
  authenticate,
  validate({ params: bookingIdParamsSchema }),
  bookingController.cancelBooking
);

export default router;
