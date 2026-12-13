import { z } from "zod";

const nonEmptyString = (label: string) =>
  z
    .string({ required_error: `${label} is required` })
    .trim()
    .min(1, `${label} is required`);

const validDateString = z
  .string({ required_error: "Date is required" })
  .trim()
  .min(1, "Date is required")
  .refine((value) => !Number.isNaN(Date.parse(value)), {
    message: "Date must be a valid ISO date string",
  });

export const eventIdParamsSchema = z.object({
  id: z.string().regex(/^[1-9]\d*$/, "Event ID must be a positive integer"),
});

export const listEventsQuerySchema = z.object({
  search: z.string().optional(),
});

export const createEventSchema = z.object({
  title: nonEmptyString("Title"),
  description: nonEmptyString("Description"),
  category: nonEmptyString("Category"),
  date: validDateString,
  location: nonEmptyString("Location"),
  total_seats: z
    .number({ required_error: "total_seats is required" })
    .int("total_seats must be an integer")
    .positive("total_seats must be greater than 0"),
  price: z
    .number({ required_error: "price is required" })
    .finite("price must be a finite number")
    .min(0, "price must be 0 or greater"),
});

export const updateEventSchema = z
  .object({
    title: z.string().trim().min(1, "Title cannot be empty").optional(),
    description: z
      .string()
      .trim()
      .min(1, "Description cannot be empty")
      .optional(),
    category: z.string().trim().min(1, "Category cannot be empty").optional(),
    date: z
      .string()
      .trim()
      .min(1, "Date cannot be empty")
      .refine((value) => !Number.isNaN(Date.parse(value)), {
        message: "Date must be a valid ISO date string",
      })
      .optional(),
    location: z.string().trim().min(1, "Location cannot be empty").optional(),
    total_seats: z
      .number()
      .int("total_seats must be an integer")
      .positive("total_seats must be greater than 0")
      .optional(),
    price: z
      .number()
      .finite("price must be a finite number")
      .min(0, "price must be 0 or greater")
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one updatable field is required",
  });
