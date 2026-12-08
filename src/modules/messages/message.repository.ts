import { col, fn, Op, type WhereOptions } from "sequelize";
import { sequelize } from "@config/database";
import Message from "@modules/messages/message.model";
import Upload from "@modules/uploads/uploads.model";
import User from "@modules/users/user.model";
import type { Cursor } from "@utils/pagination";
import type { ConversationSummary } from "@modules/messages/message.types";

const USER_ATTRIBUTES = ["id", "firstName", "lastName", "username", "avatar"];
const buildCursorCondition = (cursor: Cursor): WhereOptions<Message> => ({
  [Op.or]: [
    { createdAt: { [Op.lt]: cursor.createdAt } },
    {
      createdAt: cursor.createdAt,
      id: { [Op.lt]: cursor.id },
    },
  ],
});

const messageRepository = {
  findActiveUser: (userId: number) =>
    User.findOne({
      where: { id: userId, isActive: true },
    }),

// used for getting conversations and messages
  getConversations: async (
    userId: number,
    limit: number,
    cursor: Cursor | null,
  ): Promise<ConversationSummary[]> => {
    //^ 1.Get all messages involving the logged-in user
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
        [fn("MAX", col("createdAt")), "latestCreatedAt"],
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
      group: ["senderId", "receiverId"], // combines rows that have the same sender and receiver.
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
        group: ["senderId"],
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
            },
            latestMessage: {
              id: message.id,
              senderId: message.senderId,
              receiverId: message.receiverId,
              text: message.text,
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

  getMessages: (
    userId: number,
    peerId: number,
    limit: number,
    cursor: Cursor | null,
  ): Promise<Message[]> => {
    const participantsCondition: WhereOptions<Message> = {
      [Op.or]: [
        { senderId: userId, receiverId: peerId },
        { senderId: peerId, receiverId: userId },
      ],
    };
    const where: WhereOptions<Message> = cursor
      ? {
          [Op.and]: [participantsCondition, buildCursorCondition(cursor)],
        }
      : participantsCondition;

    return Message.findAll({
      where,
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
      order: [
        ["createdAt", "DESC"],
        ["id", "DESC"],
      ],
      limit: limit + 1,
    });
  },

  findMessageUpload: (uploadId: number, userId: number) =>
    Upload.findOne({
      where: {
        id: uploadId,
        userId,
        purpose: "message",
      },
    }),

  messageUsesUpload: (uploadId: number) =>
    Message.findOne({
      where: { uploadId },
      attributes: ["id"],
    }),

  createMessage: async (attributes: {
    senderId: number;
    receiverId: number;
    text: string | null;
    uploadId: number | null;
  }): Promise<Message | null> => {
    const message = await sequelize.transaction((transaction) =>
      Message.create(
        {
          ...attributes,
          isRead: false,
        },
        { transaction },
      ),
    );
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

  markIncomingMessagesRead: async (
    userId: number,
    peerId: number,
  ): Promise<{ unreadCount: number; readThroughMessageId: number | null }> => {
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
    const unreadCount = await Message.count({
      where: {
        senderId: peerId,
        receiverId: userId,
        isRead: false,
      },
    });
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
      unreadCount,
      readThroughMessageId: lastReadMessage?.id ?? null,
    };
  },
};

export default messageRepository;
