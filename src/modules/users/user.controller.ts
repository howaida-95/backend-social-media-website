/*
Controller
Responsible for:
Request
   ↓
Controller
   ↓
Service
   ↓
Response
It shouldn't contain complicated business logic.
*/
import type { Request, Response } from 'express';
import userService from '@modules/users/user.service';
import { getCurrentUserId, parseId } from '@utils/request.utils';

const userController = {
  getMyProfile: async (req: Request, res: Response) => {
    const data = await userService.getMyProfile(getCurrentUserId(req));
    return res.json({ success: true, data });
  },

  updateMyProfile: async (req: Request, res: Response) => {
    const data = await userService.updateMyProfile(
      getCurrentUserId(req),
      req.body,
    );
    return res.json({ success: true, data });
  },

  getPublicProfile: async (req: Request, res: Response) => {
    const userId = parseId(req.params.userId, 'user ID');
    const data = await userService.getPublicProfile(userId);
    return res.json({ success: true, data });
  },
};

export default userController;