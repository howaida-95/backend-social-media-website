import { z } from "zod";

/*
  This schema is used to validate the request body when creating a new message.
  It ensures that the message contains either text or an image upload ID, 
  and that the text does not exceed 5000 characters.
  The schema uses the Zod library for validation, 
  which provides a simple and expressive way to define validation rules.
  The schema is defined as an object with two optional properties:
  - text: a string that is trimmed and has a maximum length of 5000 characters.
  - uploadId: a positive integer representing the ID of an image upload.

  The schema also includes a refinement that checks if at least one of the properties 
  (text or uploadId) is provided.
  If neither property is provided, the validation will fail with the message 
  "A message must contain text or an image".
*/
export const createMessageSchema = z
  .object({
    text: z.string().trim().max(5000).optional(),
    uploadId: z.number().int().positive().optional(),
  })
  .refine(
    (message) => Boolean(message.text) || message.uploadId !== undefined,
    {
      message: "A message must contain text or an image",
    },
  );
