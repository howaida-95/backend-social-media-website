import { Request, Response } from "express";
import type { AuthenticatedRequest } from "../../types/authenticated-request";
import { AppError } from "@utils/AppError";
import messageService from "@modules/messages/message.service";
import { decodeCursor, encodeCursor, parseLimit } from "@utils/pagination";
import {
  publishMessageRead,
  publishNewMessage,
} from "@modules/messages/message-socket";

const DEFAULT_LIMIT = 30; // Default limit for messages per page
const MAX_LIMIT = 100; // Maximum limit for messages per page
const DEFAULT_CONVERSATION_LIMIT = 20; // Default limit for conversations per page
const MAX_CONVERSATION_LIMIT = 50; // Maximum limit for conversations per page

const getCurrentUserId = (req: AuthenticatedRequest): number => {
  if (!req.user) {
    throw new AppError(401, "Unauthorized");
  }
  return req.user.id;
};

const parseId = (value: unknown, name: string): number => {
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) {
    throw new AppError(400, `Invalid ${name}`);
  }
  const id = Number(value);
  if (!Number.isSafeInteger(id)) {
    throw new AppError(400, `Invalid ${name}`);
  }
  return id;
};

const messageController = {
  // Conversation-related endpoints
  getConversations: async (req: Request, res: Response) => {
    // Get the current user ID from the request
    const userId = getCurrentUserId(req);
    // Parse the limit from the query parameters
    const limit = parseLimit(
      req.query.limit,
      DEFAULT_CONVERSATION_LIMIT,
      MAX_CONVERSATION_LIMIT,
      `Limit must be between 1 and ${MAX_CONVERSATION_LIMIT}`,
    );
    // Decode the cursor if provided (from query parameters)
    const cursor = decodeCursor(req.query.cursor);
    // Fetch conversations using the message service
    const conversations = await messageService.getConversations(
      userId,
      limit,
      cursor,
    );
    // Determine if there are more conversations beyond the current page
    const hasMore = conversations.length > limit;
    // Slice the conversations to the limit if there are more
    const data = hasMore ? conversations.slice(0, limit) : conversations;
    // Get the last conversation in the current page for pagination
    const lastConversation = data[data.length - 1];

    // Return the response with conversations and pagination info
    return res.json({
      success: true,
      data,
      pagination: {
        nextCursor:
          hasMore && lastConversation
            ? encodeCursor({
                createdAt: lastConversation.createdAt,
                id: lastConversation.latestMessage.id,
              })
            : null,
        hasMore,
      },
    });
  },

  // Message-related endpoints
  getMessages: async (req: Request, res: Response) => {
    const userId = getCurrentUserId(req);
    const peerId = parseId(req.params.userId, "user ID");
    const limit = parseLimit(
      req.query.limit,
      DEFAULT_LIMIT,
      MAX_LIMIT,
      `Limit must be between 1 and ${MAX_LIMIT}`,
    );
    const cursor = decodeCursor(req.query.cursor);
    const messages = await messageService.getMessages(
      userId,
      peerId,
      limit,
      cursor,
    );
    const hasMore = messages.length > limit;
    const descendingPage = hasMore ? messages.slice(0, limit) : messages;
    const data = descendingPage.reverse();
    const oldestMessage = data[0];

    return res.json({
      success: true,
      data: data.map((message) => {
        return {
          id: message.id,
          senderId: message.senderId,
          receiverId: message.receiverId,
          text: message.text,
          uploadId: message.uploadId,
          isRead: message.isRead,
          createdAt: message.createdAt,
          sender: message.sender
            ? {
                id: message.sender.id,
                firstName: message.sender.firstName,
                lastName: message.sender.lastName,
                username: message.sender.username,
                avatar: message.sender.avatar,
              }
            : null,
        };
      }),
      pagination: {
        nextCursor:
          hasMore && oldestMessage
            ? encodeCursor({
                createdAt: oldestMessage.createdAt,
                id: oldestMessage.id,
              })
            : null,
        hasMore,
      },
    });
  },

  // Send a new message
  sendMessage: async (req: Request, res: Response) => {
    const senderId = getCurrentUserId(req);
    const receiverId = parseId(req.params.userId, "user ID");
    const message = await messageService.sendMessage(
      senderId,
      receiverId,
      req.body,
    );
    const data = {
      id: message.id,
      senderId: message.senderId,
      receiverId: message.receiverId,
      text: message.text,
      uploadId: message.uploadId,
      isRead: message.isRead,
      createdAt: message.createdAt,
      sender: message.sender
        ? {
            id: message.sender.id,
            firstName: message.sender.firstName,
            lastName: message.sender.lastName,
            username: message.sender.username,
            avatar: message.sender.avatar,
          }
        : null,
    };
    publishNewMessage(senderId, receiverId, data);
    return res.status(201).json({
      success: true,
      data,
    });
  },

  // Mark a conversation as read
  markConversationRead: async (req: Request, res: Response) => {
    const userId = getCurrentUserId(req);
    const peerId = parseId(req.params.userId, "user ID");
    const result = await messageService.markConversationRead(userId, peerId);
    if (result.readThroughMessageId !== null) {
      publishMessageRead(userId, peerId, result.readThroughMessageId);
    }

    return res.json({
      success: true,
      data: { peerId, ...result },
    });
  },
};

export default messageController;
