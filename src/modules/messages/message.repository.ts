import { col, fn, Op, type WhereOptions } from "sequelize";
import { sequelize } from "@config/database";
import Message from "@modules/messages/message.model";
import Upload from "@modules/uploads/uploads.model";
import User from "@modules/users/user.model";
import type { Cursor } from "@utils/pagination";
import type { ConversationSummary } from "@modules/messages/message.types";
import { buildMessageCursorCondition } from "@modules/messages/message.utils";

const USER_ATTRIBUTES = [
  "id",
  "firstName",
  "lastName",
  "username",
  "avatar",
  "bio",
];
const messageRepository = {
  findActiveUser: (userId: number) =>
    User.findOne({
      where: { id: userId, isActive: true },
    }),

// used for getting conversations and messages
/*
For every person the logged-in user has exchanged messages with, it returns:
- Find everyone user 1 has chatted with.
- Find the latest message with each person.
- Get their user information.
- Count unread messages.
- Return the conversations in the correct order.
- Support pagination (loading older conversations).
=> We display the latest message, regardless of who sent it.
*/
  getConversations: async (
    userId: number,
    limit: number,
    cursor: Cursor | null,
  ): Promise<ConversationSummary[]> => {
    //^ 1.Get all messages involving the logged-in user
    // Get all messages sent or received by user 1, but exclude messages where user 1 is talking to themselves.
    const conversationDirections = await Message.findAll({
      where: {
        // Get all messages where the user is either the sender or receiver, but not both
        [Op.or]: [ // Op.or means OR(We have two possibilities:)
          {
            senderId: userId,
            receiverId: { [Op.ne]: userId }, // Op.ne means NOT EQUAL.
          },
          {
            receiverId: userId,
            senderId: { [Op.ne]: userId }, // Op.ne means NOT EQUAL.
          },
        ],
      },
    //^ 2.Group messages by sender and receiver
      attributes: [
        "senderId",
        "receiverId",
        // gets the latest date from each group.
        [fn("MAX", col("created_at")), "latestCreatedAt"],
      ],
      /*
      Imagine these messages:
        senderId	receiverId	createdAt
        1	        2	          10:00
        2	        1	          10:01
        1	        2	          10:03
        2	        1	          10:05
        1	        3	          10:02

      We group them by senderId and receiverId.

      The result becomes:
        senderId	receiverId	latestCreatedAt
        1	        2	          10:03
        2	        1	          10:05
        1	        3	          10:02
      */
      group: ["sender_id", "receiver_id"], // combines rows that have the same sender and receiver.
      raw: true,
    });

    // If there are no conversation directions, return an empty array
    if (conversationDirections.length === 0) {
      return [];
    }

    //^ 3.Get the actual latest messages
    /**
     ex:
      conversationDirections: [
        { senderId: 1, receiverId: 2, latestCreatedAt: 10:03 },
        { senderId: 2, receiverId: 1, latestCreatedAt: 10:05 },
        { senderId: 1, receiverId: 3, latestCreatedAt: 10:02 },
      ]

      We want to get the actual latest messages for each conversation direction.
      We will use the latestCreatedAt from each conversation direction to find the actual latest message.

      latestMessageConditions will be:
      [
        { senderId: 1, receiverId: 2, createdAt: 10:03 },
        { senderId: 2, receiverId: 1, createdAt: 10:05 },
        { senderId: 1, receiverId: 3, createdAt: 10:02 },
      ]
     */
    const latestMessageConditions = conversationDirections.map((direction) => ({
      senderId: direction.senderId,
      receiverId: direction.receiverId,
      createdAt: direction.latestCreatedAt,
    }));

    /*
    Why do we need this query?
        Because the previous query returned only:
        - senderId
        - receiverId
        - latestCreatedAt
        It didn't return the actual message text, ID, upload ID, etc.

        We need the actual message to display in the conversations list.
    */
    const latestMessageCandidates = await Message.findAll({
      where: { [Op.or]: latestMessageConditions },
      include: [
        {
          model: Upload,
          as: "upload",
          attributes: ["id", "url"],
          required: false,
        },
      ],
      /*
      This means:
        1. Newest messages first.
        2. If two messages have the same date, the message with the bigger ID comes first.
      */
      order: [
        ["createdAt", "DESC"],
        ["id", "DESC"],
      ],
    });

    //^ Step 4: Keep only one latest message per person
    // Peer means the other person in the conversation.
    /* 
    https://prnt.sc/6WT18nbYpOJC
    remove duplication and take only latest message for each peer.
    */
    const latestMessageByPeer = new Map<number, Message>();
    for (const message of latestMessageCandidates) {
      const peerId =
        message.senderId === userId ? message.receiverId : message.senderId;
      if (!latestMessageByPeer.has(peerId)) {
        latestMessageByPeer.set(peerId, message);
      }
    }

    //^ Step 5: Get peer users and unread counts
    // It extracts all keys from the Map and converts them into an array.
    const peerIds = [...latestMessageByPeer.keys()];
    // Get the peer users and their unread message counts
    const [peers, unreadCountRows] = await Promise.all([
      /*
      Now we need two things:
        1. User information (name, avatar, username).
        2. Number of unread messages from each person.
        We execute both queries at the same time:
      */
      // Get the peer users who are active and whose IDs are in the peerIds array
      User.findAll({
        where: {
          id: { [Op.in]: peerIds },
          isActive: true,
        },
        attributes: USER_ATTRIBUTES,
      }),

      // Get the unread message counts for each peer
      Message.findAll({
        where: {
          receiverId: userId,
          senderId: { [Op.in]: peerIds },
          isRead: false,
        },
        attributes: ["senderId", [fn("COUNT", col("id")), "unreadCount"]],
        group: ["sender_id"],
        raw: true,
      }),
    ]);

    //^ Step 6: Create Maps for faster access
    // Create maps for quick access to peers and unread counts
    const peerById = new Map(peers.map((peer) => [peer.id, peer]));
    const unreadCountByPeer = new Map(
      unreadCountRows.map((row) => [
        row.senderId,
        Number(row.unreadCount ?? 0),
      ]),
    );

    //^ Step 7: Build the final response
    /*
    Latest message per person.
    User information.
    Unread message count.
    */
    // Filter, sort, and limit the conversations based on the cursor and limit
    return [...latestMessageByPeer.entries()]
      .flatMap(([peerId, message]) => {
        const peer = peerById.get(peerId);
        if (!peer) {
          return [];
        }
        return [
          {
            id: peer.id,
            peer: {
              id: peer.id,
              firstName: peer.firstName,
              lastName: peer.lastName,
              username: peer.username,
              avatar: peer.avatar,
              bio: peer.bio,
            },
            latestMessage: {
              id: message.id,
              senderId: message.senderId,
              receiverId: message.receiverId,
              text: message.text,
              imageUrl: message.upload?.url ?? null,
              uploadId: message.uploadId,
              isRead: message.isRead,
              createdAt: message.createdAt,
            },
            unreadCount: unreadCountByPeer.get(peer.id) ?? 0,
            createdAt: message.createdAt,
          },
        ];
      })
      .filter(
        (conversation) =>
          !cursor ||
          conversation.createdAt < cursor.createdAt ||
          (conversation.createdAt.getTime() === cursor.createdAt.getTime() &&
            conversation.latestMessage.id < cursor.id),
      )
      .sort(
        (a, b) =>
          b.createdAt.getTime() - a.createdAt.getTime() ||
          b.latestMessage.id - a.latestMessage.id,
      )
      .slice(0, limit + 1);
  },

/**
This function retrieves messages between two users from the database using Sequelize ORM, 
with support for pagination (cursor-based pagination).
*/
  getMessages: (
    userId: number,
    peerId: number,
    limit: number,
    cursor: Cursor | null,
  ): Promise<Message[]> => {
    // 1.We need to retrieve messages in both directions.
    const participantsCondition: WhereOptions<Message> = {
      // Op.or means that at least one of these conditions must be true.
      // So we retrieve the entire conversation, regardless of who sent each message.
      [Op.or]: [
        { senderId: userId, receiverId: peerId },
        { senderId: peerId, receiverId: userId },
      ],
    };
    // Build the where condition using the cursor
    const where: WhereOptions<Message> = cursor?
      /* 
      What does Op.and:
      - Both conditions must be true:
      - The message must belong to this conversation.
      - The message must satisfy the cursor condition.
      */     
      {
        [Op.and]: [participantsCondition, buildMessageCursorCondition(cursor)],
      }
      /* 
      cursor is null
      Retrieve all messages exchanged between these two users.
      Since we have no cursor, we start from the newest messages.
      */        
      : participantsCondition;

    return Message.findAll({
      where,
/*
This is Sequelize's way of retrieving associated data.
Instead of retrieving only the message, we also retrieve information related to it.
*/      
      include: [
        /*
        This retrieves the user who sent the message.
        */
        {
          model: User, //  Join the User model.
          as: "sender", // Use the sender association.
          attributes: USER_ATTRIBUTES, // Retrieve only the specified user fields.
        },
        /*
        This retrieves an uploaded file associated with the message, if one exists.
        */
        {
          model: Upload,
          as: "upload",
          attributes: ["id", "url"],
          required: false,
        },
      ],
      /*
      Sort by creation date, newest first.
      If two messages have the same createdAt, sort them by ID, highest first.
      */
      order: [
        ["createdAt", "DESC"],
        ["id", "DESC"],
      ],
      limit: limit + 1,
    });
  },

/*
It checks whether an uploaded file exists and belongs to the current user, 
and whether it was uploaded for messaging.
*/  
  findMessageUpload: (uploadId: number, userId: number) =>
    Upload.findOne({
      where: {
        id: uploadId,
        userId,
        purpose: "message",
      },
    }),
/*
It checks whether an upload is already referenced by any message.
*/
  messageUsesUpload: (uploadId: number) =>
    Message.findOne({
      where: { uploadId },
      attributes: ["id"], // We only need to know if it exists, so we don't need to retrieve all fields.
    }),
// It creates a new message in the database.
  createMessage: async (attributes: {
    senderId: number;
    receiverId: number;
    text: string | null;
    uploadId: number | null;
  }): Promise<Message | null> => {
    // sequelize.transaction() is used to execute multiple database operations as one single unit of work.
    const message = await sequelize.transaction((transaction) =>
      // This inserts a new message into the Messages table.
      Message.create(
        {
          ...attributes,
          isRead: false,
        },
        { transaction },
      ),
    );
    // Retrieve the saved message with its associations
    const savedMessage = await Message.findByPk(message.id, {
      include: [
        {
          model: User,
          as: "sender",
          attributes: USER_ATTRIBUTES,
        },
        {
          model: Upload,
          as: "upload",
          attributes: ["id", "url"],
          required: false,
        },
      ],
    });

    return savedMessage;
  },

// This function marks incoming messages as read when a user opens a conversation with another user.
// We only mark incoming messages as read, not outgoing messages.
  markIncomingMessagesRead: async (
    userId: number,
    peerId: number,
  ): Promise<{ unreadCount: number; readThroughMessageId: number | null }> => {
    /*Update unread messages
    Sequelize's Model.update() returns an array.
    The first element represents the number of affected rows. 
    ex: [3] -> 3 messages updated to read.
    */
    const [updatedCount] = await Message.update(
      { isRead: true },
      {
        where: {
          senderId: peerId,
          receiverId: userId,
          isRead: false,
        },
      },
    );
/*
Calculate the remaining unread messages
*/
    const unreadCount = await Message.count({
      where: {
        senderId: peerId,
        receiverId: userId,
        isRead: false,
      },
    });
// Find the last message that was read  
/*
This is a ternary operator.
It means:
If at least one message was updated, find the last read message.
If no messages were updated, return null.
Because if no unread messages were changed, there is no new read update to announce.
*/  
    const lastReadMessage = updatedCount
      ? await Message.findOne({
          where: {
            senderId: peerId,
            receiverId: userId,
            isRead: true,
          },
          attributes: ["id"],
          order: [["id", "DESC"]],
        })
      : null;

    return {
      unreadCount, // The number of unread incoming messages remaining.
      readThroughMessageId: lastReadMessage?.id ?? null,
    };
  },
};

export default messageRepository;

