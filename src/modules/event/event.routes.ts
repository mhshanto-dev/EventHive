import { Router } from "express";
import { authenticate, authorize } from "../../middleware/auth.middleware";
import { validate } from "../../middleware/validate.middleware";
import * as eventController from "./event.controller";
import {
  createEventSchema,
  eventIdParamsSchema,
  listEventsQuerySchema,
  updateEventSchema,
} from "./event.validation";

const router = Router();

router.post(
  "/",
  authenticate,
  authorize("organizer"),
  validate({ body: createEventSchema }),
  eventController.createEvent
);

router.get(
  "/",
  validate({ query: listEventsQuerySchema }),
  eventController.getAllEvents
);

router.get(
  "/:id",
  validate({ params: eventIdParamsSchema }),
  eventController.getEventById
);

router.patch(
  "/:id",
  authenticate,
  validate({ params: eventIdParamsSchema, body: updateEventSchema }),
  eventController.updateEvent
);

router.delete(
  "/:id",
  authenticate,
  validate({ params: eventIdParamsSchema }),
  eventController.deleteEvent
);

export default router;
