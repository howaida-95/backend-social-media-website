export type ConnectionStatus = 'pending' | 'accepted';
export type ConnectionListType =
  | 'followers'
  | 'following'
  | 'pending'
  | 'connections';
export type FollowStatus = 'none' | ConnectionStatus;

export interface ConnectionPerson {
  id: number;
  firstName: string;
  lastName: string;
  username: string;
  avatar: string | null;
  bio: string | null;
  location: string | null;
  isPrivate: boolean;
  followerCount: number;
  followStatus: FollowStatus;
  followsYou: boolean;
  isConnected: boolean;
}

export interface ConnectionCounts {
  followers: number;
  following: number;
  pending: number;
  connections: number;
}