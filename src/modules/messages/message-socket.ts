import type { Server as HttpServer } from "http";
import { Server } from "socket.io";
import { env } from "@config/env";
import User from "@modules/users/user.model";
import { ACCESS_COOKIE_NAME, verifyAccessToken } from "@utils/jwt";
import type { NewMessageEvent } from "@modules/messages/message.types";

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

/*
This code implements real-time messaging using Socket.IO.
Its responsibility is to:
=========================
1.Initialize a Socket.IO server.
2.Authenticate users before allowing them to connect.
3.Put each connected user into their own private room.
4.Notify both users when a new message is sent.

Notify both users when messages are read.
*/

// ^ 1. Initialize the Socket.IO server
/*
It receives:
httpServer: Your existing HTTP server.
            Because Socket.IO needs an HTTP server to establish WebSocket connections 
            and support its connection mechanisms.
Returns: A Socket.IO Server instance.

=> This means your Express application and Socket.IO share the same HTTP server.
*/
export const initializeMessageSocket = (httpServer: HttpServer): Server => {
  // 2. Create the Socket.IO server
  /** 
   * note: Important: The frontend Socket.IO client must also be configured to send credentials
   * Also, cookie settings such as SameSite and Secure must be compatible with your frontend/backend deployment.
  */
  messageIo = new Server(httpServer, {
    cors: {
      origin: env.frontendUrl,// This configures which frontend origin can connect to your Socket.IO server.
      /*
      It allows credentials to be included in cross-origin requests.
      This matters because your authentication uses cookies.
      */
      credentials: true,
    },
  });

  /*  
  => Authenticate every Socket.IO connection (This is called a Socket.IO middleware.)
    Think of it as a security checkpoint.
    Whenever a client tries to establish a connection, this middleware runs before the connection is accepted.
    The main purpose is to ensure that only authenticated users can connect.
    The callback receives:
    socket: Information about the connecting client.
    next: Function used to continue or reject the connection.
  */
  messageIo.use(async (socket, next) => {
    /*
      Extract the authentication cookie
      When a client connects, Socket.IO performs a handshake.
      During this handshake, the client sends information such as:
      Headers.
      Authentication information.
      Connection details.
    */
    const token = getCookieValue(
      socket.handshake.headers.cookie, // This contains the cookie header sent by the browser.
      ACCESS_COOKIE_NAME,
    );
    // Check whether the token exists
    if (!token) {
      return next(new Error("Unauthorized"));
    }

    try {
      // Verify the access token
      const { userId } = verifyAccessToken(token);
      // Validate the user ID => Because the token payload might contain an invalid user ID.
      //  checks that the value is a valid JavaScript safe integer.
      if (!Number.isSafeInteger(userId) || userId < 1) {
        return next(new Error("Unauthorized"));
      }
      /* Check whether the user exists and is active
      Even if the token is valid, the user might no longer be allowed to use your application.
        For example:
        The account was deleted.
        The account was deactivated.
        The account was suspended.
        So you retrieve the user from the database.
      */
      const user = await User.findByPk(userId);
      if (!user || !user.isActive) {
        return next(new Error("Unauthorized"));
      }

      // Store the authenticated user ID in the socket's data for later use
      socket.data.userId = user.id; // socket.data -> This is an object where you can store custom information associated with the connection.
      // Allow the connection
      return next();
    } catch {
      return next(new Error("Unauthorized"));
    }
  });
/* 2.Handle a successful connection

This event runs whenever an authenticated client successfully connects.
Socket.IO supports something called rooms.
A room is a group of connected sockets that can receive the same events.
Your application creates a private room for each user.
useful when user connected from multiple devices or browser tabs.
The .to() method specifies which rooms should receive the event.
In this case, both the sender and receiver's private rooms are specified.
*/
  messageIo.on("connection", (socket) => {
    const userId: number = socket.data.userId;
    void socket.join(userRoom(userId));
  });

  return messageIo;
};

//^ Publish a new message
// After a message is successfully saved in your database, this function notifies both participants in real time.

export const publishNewMessage = (
  senderId: number,
  receiverId: number,
  message: NewMessageEvent,
): void => {
  // Check whether Socket.IO is initialized
  if (!messageIo) {
    console.error(
      "Message Socket.IO is not initialized; event was not delivered",
    );
    return;
  }
  messageIo
  // Send the event to both users (You specify two rooms.)
    .to([userRoom(senderId), userRoom(receiverId)])
    // This publishes an event called: message:new
    .emit("message:new", message);
};

//^ Publish a message-read event
export const publishMessageRead = (
  readerId: number,
  peerId: number,
  readThroughMessageId: number,
): void => {
  // Check Socket.IO initialization
  if (!messageIo) {
    console.error(
      "Message Socket.IO is not initialized; event was not delivered",
    );
    return;
  }

  messageIo
  // Send the event to both users (You specify two rooms.)
  .to([userRoom(readerId), userRoom(peerId)])
  // Emit the read event
  .emit("message:read", {
    readerId,
    peerId,
    readThroughMessageId,
  });
};
