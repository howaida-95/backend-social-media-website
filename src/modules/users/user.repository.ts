/*
Responsible for database operations.

Conceptually:
Service
   ↓
Repository
   ↓
Sequelize
   ↓
MySQL

This separation becomes particularly valuable as your application grows.
*/
import { Op } from 'sequelize';
import User from '@modules/users/user.model';
import Upload from '@modules/uploads/uploads.model';
import type { ProfileUpdate } from '@modules/users/user.types';

const profileUploadIncludes = () => [
  {
    model: Upload,
    as: 'avatarUpload',
    attributes: ['id', 'url'],
    required: false,
  },
  {
    model: Upload,
    as: 'coverUpload',
    attributes: ['id', 'url'],
    required: false,
  },
];

const PUBLIC_PROFILE_ATTRIBUTES = [
  'id',
  'firstName',
  'lastName',
  'username',
  'avatar',
  'emailVerified',
  'bio',
  'location',
  'isPrivate',
  'createdAt',
] as const;

const userRepository = {
  findActiveById: (userId: number) =>
    User.findOne({
      where: { id: userId, isActive: true },
      include: profileUploadIncludes(),
    }),

  findPublicById: (userId: number) =>
    User.findOne({
      where: { id: userId, isActive: true },
      attributes: [...PUBLIC_PROFILE_ATTRIBUTES],
      include: profileUploadIncludes(),
    }),

  usernameExists: async (username: string, exceptUserId: number) =>
    Boolean(
      await User.findOne({
        where: { username, id: { [Op.ne]: exceptUserId } },
        attributes: ['id'],
      }),
    ),

  updateProfile: async (
    userId: number,
    profile: ProfileUpdate & { avatar?: string | null },
  ) => {
    const user = await User.findOne({
      where: { id: userId, isActive: true },
    });
    if (!user) {
      return null;
    }

    await user.update(profile);
    return userRepository.findActiveById(userId);
  },
};

export default userRepository;