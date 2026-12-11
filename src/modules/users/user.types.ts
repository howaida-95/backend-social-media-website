import type User from '@modules/users/user.model';

export type ProfileUpdate = {
  firstName?: string;
  lastName?: string;
  username?: string;
  bio?: string | null;
  location?: string | null;
  isPrivate?: boolean;
  avatarUploadId?: number | null;
  coverUploadId?: number | null;
};

export type PublicProfile = Pick<
  User,
  | 'id'
  | 'firstName'
  | 'lastName'
  | 'username'
  | 'avatar'
  | 'emailVerified'
  | 'bio'
  | 'location'
  | 'isPrivate'
  | 'createdAt'
> & {
  coverPhoto: string | null;
  postCount: number;
  followerCount: number;
  followingCount: number;
};