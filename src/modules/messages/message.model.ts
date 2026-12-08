import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model,
  NonAttribute,
} from "sequelize";

import { sequelize } from "@config/database";
import type User from "@modules/users/user.model";
import type Upload from "@modules/uploads/uploads.model";

class Message extends Model<
  InferAttributes<Message>,
  InferCreationAttributes<Message>
> {
  declare id: CreationOptional<number>;

  declare senderId: number;
  declare receiverId: number;

  declare text: string | null;
  declare uploadId: number | null;

  declare isRead: CreationOptional<boolean>;

  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare sender?: NonAttribute<User>;
  declare upload?: NonAttribute<Upload | null>;
  declare latestCreatedAt?: NonAttribute<Date>;
  declare unreadCount?: NonAttribute<number | string>;
}

Message.init(
  {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      autoIncrement: true,
      primaryKey: true,
    },

    senderId: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      field: "sender_id",
      references: {
        model: "users",
        key: "id",
      },
      onDelete: "CASCADE",
      onUpdate: "CASCADE",
    },

    receiverId: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      field: "receiver_id",
      references: {
        model: "users",
        key: "id",
      },
      onDelete: "CASCADE",
      onUpdate: "CASCADE",
    },

    text: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    /*
uploadId is a foreign key to the uploads table, pointing at a file you stored and manage 
(with metadata like size, mime type, owner, storage path).
*/
    uploadId: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
      references: {
        model: "uploads",
        key: "id",
      },
      onUpdate: "CASCADE",
      onDelete: "SET NULL",
      field: "upload_id",
    },

    isRead: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      field: "is_read",
    },

    createdAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: "created_at",
    },

    updatedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: "updated_at",
    },
  },
  {
    sequelize,
    tableName: "messages",
    modelName: "Message",

    underscored: true,
    timestamps: true,

    validate: {
      hasContent() {
        if (!this.text && !this.uploadId) {
          throw new Error("Message must contain text or an image.");
        }
      },
    },

    indexes: [
      {
        fields: ["sender_id", "receiver_id"],
        name: "messages_sender_receiver_idx",
      },
      {
        fields: ["receiver_id", "is_read"],
        name: "messages_receiver_read_idx",
      },
      {
        unique: true,
        fields: ["upload_id"],
        name: "messages_upload_id_unique",
      },
    ],
  },
);

export default Message;
