import { UniqueConstraintError } from "sequelize";
import { AppError } from "@utils/AppError";
import type { Cursor } from "@utils/pagination";
import messageRepository from "@modules/messages/message.repository";
import type { ConversationSummary } from "@modules/messages/message.types";

const getConversationPeer = async (
  currentUserId: number,
  peerId: number,
): Promise<void> => {
  if (currentUserId === peerId) {
    throw new AppError(400, "You cannot message yourself");
  }
  if (!(await messageRepository.findActiveUser(peerId))) {
    throw new AppError(404, "User not found");
  }
};

const messageService = {
  getConversations: (
    userId: number,
    limit: number,
    cursor: Cursor | null,
  ): Promise<ConversationSummary[]> =>
    messageRepository.getConversations(userId, limit, cursor),

  getMessages: async (
    userId: number,
    peerId: number,
    limit: number,
    cursor: Cursor | null,
  ) => {
    await getConversationPeer(userId, peerId);
    return messageRepository.getMessages(userId, peerId, limit, cursor);
  },

  sendMessage: async (
    senderId: number,
    receiverId: number,
    content: { text?: string; uploadId?: number },
  ) => {
    await getConversationPeer(senderId, receiverId);

    const upload = content.uploadId
      ? await messageRepository.findMessageUpload(content.uploadId, senderId)
      : null;
    if (content.uploadId && !upload) {
      throw new AppError(400, "Message image upload is invalid");
    }

    if (upload && (await messageRepository.messageUsesUpload(upload.id))) {
      throw new AppError(409, "Message image has already been used");
    }

    try {
      const message = await messageRepository.createMessage({
        senderId,
        receiverId,
        text: content.text || null,
        uploadId: upload?.id ?? null,
      });
      if (!message) {
        throw new AppError(500, "Message could not be loaded after sending");
      }
      return message;
    } catch (error) {
      if (error instanceof UniqueConstraintError && upload) {
        throw new AppError(409, "Message image has already been used");
      }
      throw error;
    }
  },

  markConversationRead: async (userId: number, peerId: number) => {
    await getConversationPeer(userId, peerId);
    return messageRepository.markIncomingMessagesRead(userId, peerId);
  },
};

export default messageService;
