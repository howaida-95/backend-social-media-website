/*
Contains business logic.

For example:

Follow user
Create post
Like post
Accept connection
Update profile
*/
import { AppError } from '@utils/AppError';
import { sanitizeUser } from '@utils/sanitizeUser';
import { UniqueConstraintError } from 'sequelize';
import connectionRepository from '@modules/connections/connection.repository';
import uploadsRepository from '@modules/uploads/uploads.repository';
import userRepository from '@modules/users/user.repository';
import Post from '@modules/posts/post.model';
import type { ProfileUpdate, PublicProfile } from '@modules/users/user.types';

const userService = {
  getMyProfile: async (userId: number) => {
    const user = await userRepository.findActiveById(userId);
    if (!user) {
      throw new AppError(404, 'User not found');
    }
    return sanitizeUser(user);
  },

  updateMyProfile: async (userId: number, profile: ProfileUpdate) => {
    if (
      profile.username !== undefined &&
      (await userRepository.usernameExists(profile.username, userId))
    ) {
      throw new AppError(409, 'Username already in use');
    }

    const [avatarUpload, coverUpload] = await Promise.all([
      profile.avatarUploadId
        ? uploadsRepository.findOwnedProfileImage(
            profile.avatarUploadId,
            userId,
            'avatar',
          )
        : null,
      profile.coverUploadId
        ? uploadsRepository.findOwnedProfileImage(
            profile.coverUploadId,
            userId,
            'cover',
          )
        : null,
    ]);

    if (profile.avatarUploadId != null && !avatarUpload) {
      throw new AppError(400, 'Profile picture upload is invalid');
    }
    if (profile.coverUploadId != null && !coverUpload) {
      throw new AppError(400, 'Cover photo upload is invalid');
    }

    const normalizedProfile = {
      ...profile,
      ...(profile.firstName !== undefined
        ? { firstName: profile.firstName.trim() }
        : {}),
      ...(profile.lastName !== undefined
        ? { lastName: profile.lastName.trim() }
        : {}),
      ...(profile.username !== undefined
        ? { username: profile.username.trim() }
        : {}),
      ...(profile.bio !== undefined
        ? { bio: profile.bio?.trim() || null }
        : {}),
      ...(profile.location !== undefined
        ? { location: profile.location?.trim() || null }
        : {}),
      ...(profile.avatarUploadId !== undefined
        ? {
            avatarUploadId: profile.avatarUploadId,
            avatar: avatarUpload?.url ?? null,
          }
        : {}),
    };

    try {
      const user = await userRepository.updateProfile(
        userId,
        normalizedProfile,
      );
      if (!user) {
        throw new AppError(404, 'User not found');
      }
      if (profile.isPrivate === false) {
        await connectionRepository.acceptPendingRequests(userId);
      }
      return sanitizeUser(user);
    } catch (error) {
      if (error instanceof UniqueConstraintError && profile.username !== undefined) {
        throw new AppError(409, 'Username already in use');
      }
      throw error;
    }
  },

  getPublicProfile: async (userId: number): Promise<PublicProfile> => {
    const user = await userRepository.findPublicById(userId);
    if (!user) {
      throw new AppError(404, 'User not found');
    }
    const [connectionCounts, postCount] = await Promise.all([
      connectionRepository.getCounts(user.id),
      Post.count({ where: { userId: user.id } }),
    ]);
    return {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      username: user.username,
      avatar: user.avatarUpload?.url ?? user.avatar,
      coverPhoto: user.coverUpload?.url ?? null,
      emailVerified: user.emailVerified,
      bio: user.bio,
      location: user.location,
      isPrivate: user.isPrivate,
      createdAt: user.createdAt,
      postCount,
      followerCount: connectionCounts.followers,
      followingCount: connectionCounts.following,
    };
  },
};

export default userService;