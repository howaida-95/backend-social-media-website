import type { Request } from 'express';
import type User from '../modules/users/user.model';

export type AuthenticatedRequest = Request & {
  user?: User;
};
