export interface ConversationSummary {
  id: number;
  peer: {
    id: number;
    firstName: string;
    lastName: string;
    username: string;
    avatar: string | null;
    bio: string | null;
  };
  latestMessage: {
    id: number;
    senderId: number;
    receiverId: number;
    text: string | null;
    imageUrl: string | null;
    uploadId: number | null;
    isRead: boolean;
    createdAt: Date;
  };
  unreadCount: number;
  createdAt: Date;
}

export interface NewMessageEvent {
  id: number;
  senderId: number;
  receiverId: number;
  text: string | null;
  imageUrl: string | null;
  uploadId: number | null;
  isRead: boolean;
  createdAt: Date;
  sender: {
    id: number;
    firstName: string;
    lastName: string;
    username: string;
    avatar: string | null;
  } | null;
}