import { Router } from "express";
import { auth } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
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
  auth("organizer"),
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
  auth(),
  validate({ params: eventIdParamsSchema, body: updateEventSchema }),
  eventController.updateEvent
);

router.delete(
  "/:id",
  auth(),
  validate({ params: eventIdParamsSchema }),
  eventController.deleteEvent
);

export default router;
