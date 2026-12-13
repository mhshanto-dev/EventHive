import cors from "cors";
import express, { Request, Response } from "express";
import {
  errorHandler,
  notFoundHandler,
} from "./middleware/globalErrorHandler";
import { requestLogger } from "./middleware/logger";
import authRoutes from "./modules/auth/auth.routes";
import bookingRoutes from "./modules/bookings/booking.routes";
import eventRoutes from "./modules/events/event.routes";
import { sendSuccess } from "./utils/apiResponse";

const app = express();

app.use(cors());
app.use(express.json());
app.use(requestLogger);

app.get("/", (_req: Request, res: Response) => {
  sendSuccess(res, 200, "EventHive API is running", null);
});

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/events", eventRoutes);
app.use("/api/v1/bookings", bookingRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
