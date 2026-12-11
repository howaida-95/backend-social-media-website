/*
Defines the database representation.
For example:
  User
  Post
  Comment
  Message
  Story
*/

import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model,
  NonAttribute,
} from 'sequelize';

import { sequelize } from '@config/database';
import type Upload from '@modules/uploads/uploads.model';

class User extends Model<InferAttributes<User>, InferCreationAttributes<User>> {
  declare id: CreationOptional<number>;

  declare firstName: string;
  declare lastName: string;

  declare username: string;
  declare email: string;
  declare emailVerified: boolean;
  declare password: string | null;
  declare resetPasswordToken: string | null;
  declare resetPasswordExpires: Date | null;
  declare provider: 'google' | 'local';
  declare googleId: string | null;
  declare avatar: string | null;
  declare avatarUploadId: number | null;
  declare coverUploadId: number | null;
  declare avatarUpload?: NonAttribute<Upload | null>;
  declare coverUpload?: NonAttribute<Upload | null>;
  declare bio: string | null;
  declare location: CreationOptional<string | null>;
  declare isPrivate: CreationOptional<boolean>;

  declare role: CreationOptional<'user' | 'admin'>;

  declare isActive: CreationOptional<boolean>;

  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

User.init(
  {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      autoIncrement: true,
      primaryKey: true,
    },

    firstName: {
      type: DataTypes.STRING(100),
      allowNull: false,
      field: 'first_name',
      validate: {
        len: [1, 100],
        notEmpty: true,
      },
    },

    lastName: {
      type: DataTypes.STRING(100),
      allowNull: false,
      field: 'last_name',
      validate: {
        len: [0, 100],
      },
    },

    username: {
      type: DataTypes.STRING(50),
      allowNull: false,
      unique: true,
      validate: {
        len: [3, 50],
        is: /^[a-zA-Z0-9_]+$/,
      },
    },

    email: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: true,
      validate: {
        isEmail: true,
      },
    },
    emailVerified: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      field: 'email_verified',
    },
    password: {
      type: DataTypes.STRING(255),
      allowNull: true,
      // Note: Always hash passwords before storing (bcrypt, argon2, etc.)
      // Never store plain text passwords
    },
    resetPasswordToken:{
      type: DataTypes.STRING(255),
      allowNull: true,
      unique: true,
    },
    resetPasswordExpires:{
      type: DataTypes.DATE,
      allowNull: true,
    },
    provider: {
      type: DataTypes.ENUM('google', 'local'),
      allowNull: true,
      defaultValue: 'local',
    },
    googleId: {
      type: DataTypes.STRING(255),
      allowNull: true,
      unique: true,
    },
    avatar: {
      type: DataTypes.STRING(500),
      allowNull: true,
      validate: {
        isHttpUrl(value: string) {
          let parsedUrl: URL;
          try {
            parsedUrl = new URL(value);
          } catch {
            throw new Error('Avatar must be a valid HTTP or HTTPS URL');
          }
          if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
            throw new Error('Avatar must be a valid HTTP or HTTPS URL');
          }
        },
      },
    },

    avatarUploadId: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
      references: {
        model: 'uploads',
        key: 'id',
      },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL',
      field: 'avatar_upload_id',
    },

    coverUploadId: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
      references: {
        model: 'uploads',
        key: 'id',
      },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL',
      field: 'cover_upload_id',
    },

    bio: {
      type: DataTypes.TEXT,
      allowNull: true,
      validate: {
        len: [0, 500],
      },
    },
    location: {
      type: DataTypes.STRING(120),
      allowNull: true,
      validate: {
        len: [0, 120],
      },
    },
    isPrivate: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      field: 'is_private',
    },

    role: {
      type: DataTypes.ENUM('user', 'admin'),
      allowNull: false,
      defaultValue: 'user',
    },

    isActive: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      field: 'is_active',
    },

    createdAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: 'created_at',
    },

    updatedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: 'updated_at',
    },

    deletedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'deleted_at',
    },
  },
  {
    sequelize,
    tableName: 'users',
    modelName: 'User',
    timestamps: true,
    underscored: true,
    paranoid: true,
    /*
    index is a database optimization that makes searching/filtering data faster.
    Think of it like the index at the back of a book.
    Without an index:

    Find user where email = "test@gmail.com"

    MySQL:
    User 1 → check
    User 2 → check
    User 3 → check
    ...
    User 1,000,000 → check

    Potentially scan many rows

    With an index on email:

    email index
         ↓
    "test@gmail.com"
         ↓
    User #58291

    MySQL can find the row much more efficiently.
    */
    indexes: [
      {
        unique: true,
        fields: ['email'],
      },
      {
        unique: true,
        fields: ['username'],
      },
      {
        fields: ['is_active'],
      },
      {
        fields: ['role'],
      },
      {
        fields: ['created_at'],
      },
      {
        unique: true,
        fields: ['avatar_upload_id'],
      },
      {
        unique: true,
        fields: ['cover_upload_id'],
      },
      {
        fields: ['email_verified'],
      },
      {
        unique: true,
        fields: ['reset_password_token'],
      },
      {
        unique: true,
        fields: ['google_id'],
      },
    ],
  }
);

export default User;