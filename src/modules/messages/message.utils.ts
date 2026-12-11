import { Op, type WhereOptions } from "sequelize";
import type Message from "@modules/messages/message.model";
import type { Cursor } from "@utils/pagination";

/** Builds a keyset pagination condition for fetching messages older than a cursor. */
export const buildMessageCursorCondition = (
  cursor: Cursor,
): WhereOptions<Message> => ({
  [Op.or]: [
    { createdAt: { [Op.lt]: cursor.createdAt } },
    {
      createdAt: cursor.createdAt,
      id: { [Op.lt]: cursor.id },
    },
  ],
});
