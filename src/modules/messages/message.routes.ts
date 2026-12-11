// Routes → Controllers → Services → Repositories → Database
import { Router } from "express";
import { authenticate } from "@middlewares/auth.middleware";
import { validateBody } from "@middlewares/validate.middleware";
import messageController from "@modules/messages/message.controller";
import { createMessageSchema } from "@modules/messages/message.validation";

// create the router for message routes
const messageRoutes = Router();

// apply authentication middleware to all message routes
messageRoutes.use(authenticate);

// define the message routes 

//1. Get conversations for the current user
messageRoutes.get(
  "/messages/conversations",
  messageController.getConversations,
);
//2. Get messages between the current user and a specific peer
messageRoutes.get("/messages/:userId", messageController.getMessages);

// 3. Send a new message to a specific peer
messageRoutes.post(
  "/messages/:userId",
  validateBody(createMessageSchema),
  messageController.sendMessage,
);
// 4. Mark all messages in a conversation as read
messageRoutes.post(
  "/messages/:userId/read",
  messageController.markConversationRead,
);

export default messageRoutes;
