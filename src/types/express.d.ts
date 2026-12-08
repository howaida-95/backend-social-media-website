import type User from '@modules/users/user.model';

declare module 'express-serve-static-core' {
  interface Request {
    user?: User;
  }
}
