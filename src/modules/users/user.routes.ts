/*
Defines:
GET | POST | PATCH | DELETE
and connects them to controllers.
*/
import { Router } from 'express';
import { authenticate } from '@middlewares/auth.middleware';
import { validateBody } from '@middlewares/validate.middleware';
import userController from '@modules/users/user.controller';
import { updateProfileSchema } from '@modules/users/user.validation';

const userRoutes = Router();

userRoutes.use(authenticate);
userRoutes.get('/users/me', userController.getMyProfile);
userRoutes.patch(
  '/users/me',
  validateBody(updateProfileSchema),
  userController.updateMyProfile,
);
userRoutes.get('/users/:userId', userController.getPublicProfile);

export default userRoutes;