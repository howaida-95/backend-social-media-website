import { z } from 'zod';

export const connectionListTypeSchema = z.enum([
  'followers',
  'following',
  'pending',
  'connections',
]);