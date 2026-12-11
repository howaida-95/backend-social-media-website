import { Router } from 'express';
import { authenticate } from '@middlewares/auth.middleware';
import connectionController from '@modules/connections/connection.controller';

const connectionRoutes = Router();

connectionRoutes.use(authenticate);
connectionRoutes.get('/discover', connectionController.discover);
connectionRoutes.get('/connections/summary', connectionController.getCounts);
connectionRoutes.get('/connections', connectionController.listPeople);
connectionRoutes.post(
  '/connections/:userId/follow',
  connectionController.follow,
);
connectionRoutes.delete(
  '/connections/:userId/follow',
  connectionController.unfollow,
);
connectionRoutes.post(
  '/connections/requests/:userId/accept',
  connectionController.acceptRequest,
);
connectionRoutes.delete(
  '/connections/requests/:userId',
  connectionController.rejectRequest,
);

export default connectionRoutes;