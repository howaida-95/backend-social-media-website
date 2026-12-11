import { AppError } from '@utils/AppError';
import connectionRepository from '@modules/connections/connection.repository';
import type { ConnectionListType } from '@modules/connections/connection.types';

const connectionService = {
  discover: (
    userId: number,
    search: string,
    limit: number,
    offset: number,
  ) => connectionRepository.searchPeople(userId, search, limit, offset),

  getCounts: (userId: number) => connectionRepository.getCounts(userId),

  listPeople: (
    userId: number,
    type: ConnectionListType,
    limit: number,
    offset: number,
  ) => connectionRepository.listPeople(userId, type, limit, offset),

  follow: async (followerId: number, followingId: number) => {
    if (followerId === followingId) {
      throw new AppError(400, 'You cannot follow yourself');
    }
    const status = await connectionRepository.follow(followerId, followingId);
    if (!status) {
      throw new AppError(404, 'User not found');
    }
    return { status };
  },

  unfollow: async (followerId: number, followingId: number) => {
    if (followerId === followingId) {
      throw new AppError(400, 'You cannot follow yourself');
    }
    await connectionRepository.unfollow(followerId, followingId);
  },

  acceptRequest: async (userId: number, followerId: number) => {
    const updatedCount = await connectionRepository.acceptRequest(
      userId,
      followerId,
    );
    if (!updatedCount) {
      throw new AppError(404, 'Pending follow request not found');
    }
  },

  rejectRequest: async (userId: number, followerId: number) => {
    const deletedCount = await connectionRepository.rejectRequest(
      userId,
      followerId,
    );
    if (!deletedCount) {
      throw new AppError(404, 'Pending follow request not found');
    }
  },
};

export default connectionService;