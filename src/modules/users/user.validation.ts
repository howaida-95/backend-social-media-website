/*
Defines what incoming data should look like.

For example:
RegisterRequest
LoginRequest
CreatePostRequest
UpdateProfileRequest
*/
import { z } from 'zod';

export const updateProfileSchema = z
  .object({
    firstName: z.string().trim().min(1).max(100).optional(),
    lastName: z.string().trim().max(100).optional(),
    username: z
      .string()
      .trim()
      .min(3)
      .max(50)
      .regex(/^[a-zA-Z0-9_]+$/, 'Username may contain letters, numbers, and underscores')
      .optional(),
    bio: z.string().trim().max(500).nullable().optional(),
    location: z.string().trim().max(120).nullable().optional(),
    isPrivate: z.boolean().optional(),
    avatarUploadId: z.number().int().positive().nullable().optional(),
    coverUploadId: z.number().int().positive().nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one profile field is required',
  });