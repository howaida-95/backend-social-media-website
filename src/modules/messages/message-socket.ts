import type { Server as HttpServer } from "http";
import { Server } from "socket.io";
import { env } from "@config/env";
import User from "@modules/users/user.model";
import { ACCESS_COOKIE_NAME, verifyAccessToken } from "@utils/jwt";

export interface NewMessageEvent {
  id: number;
  senderId: number;
  receiverId: number;
  text: string | null;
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

const userRoom = (userId: number): string => `user:${userId}`;

const getCookieValue = (
  cookieHeader: string | undefined,
  cookieName: string,
): string | null => {
  if (!cookieHeader) {
    return null;
  }

  const cookie = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${cookieName}=`));

  if (!cookie) {
    return null;
  }

  try {
    return decodeURIComponent(cookie.slice(cookieName.length + 1));
  } catch {
    return null;
  }
};

let messageIo: Server | null = null;

export const initializeMessageSocket = (httpServer: HttpServer): Server => {
  messageIo = new Server(httpServer, {
    cors: {
      origin: env.frontendUrl,
      credentials: true,
    },
  });

  messageIo.use(async (socket, next) => {
    const token = getCookieValue(
      socket.handshake.headers.cookie,
      ACCESS_COOKIE_NAME,
    );
    if (!token) {
      return next(new Error("Unauthorized"));
    }

    try {
      const { userId } = verifyAccessToken(token);
      if (!Number.isSafeInteger(userId) || userId < 1) {
        return next(new Error("Unauthorized"));
      }

      const user = await User.findByPk(userId);
      if (!user || !user.isActive) {
        return next(new Error("Unauthorized"));
      }

      socket.data.userId = user.id;
      return next();
    } catch {
      return next(new Error("Unauthorized"));
    }
  });

  messageIo.on("connection", (socket) => {
    const userId: number = socket.data.userId;
    void socket.join(userRoom(userId));
  });

  return messageIo;
};

export const publishNewMessage = (
  senderId: number,
  receiverId: number,
  message: NewMessageEvent,
): void => {
  if (!messageIo) {
    console.error(
      "Message Socket.IO is not initialized; event was not delivered",
    );
    return;
  }

  messageIo
    .to([userRoom(senderId), userRoom(receiverId)])
    .emit("message:new", message);
};

export const publishMessageRead = (
  readerId: number,
  peerId: number,
  readThroughMessageId: number,
): void => {
  if (!messageIo) {
    console.error(
      "Message Socket.IO is not initialized; event was not delivered",
    );
    return;
  }

  messageIo.to([userRoom(readerId), userRoom(peerId)]).emit("message:read", {
    readerId,
    peerId,
    readThroughMessageId,
  });
};
