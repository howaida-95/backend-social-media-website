/*
Imports the Express Response type for FeedClient.
The type keyword keeps this import out of the runtime JavaScript.
*/
import type { Response } from "express";

/*
FeedEventPayload describes what happened in the feed.
Each variant's type identifies the event, and data contains its event-specific details.
*/
export type FeedEventPayload =
  /* The server sends this when the client first connects to the feed. */
  | { type: "feed.ready"; data: Record<string, never> }
  /* Sent when someone creates a post. */
  | { type: "post.created"; data: { postId: number; userId: number } }
  /* Sent when someone updates a post. */
  | {
      type: "post.updated";
      data: {
        postId: number;
        userId: number;
        content: string | null;
        updatedAt: string;
      };
    }
  /* Sent when someone deletes a post. */
  | { type: "post.deleted"; data: { postId: number; userId: number } }
  /* Sent when someone likes a post. */
  | { type: "post.liked"; data: { postId: number; userId: number } }
  /* Sent when someone unlikes a post. */
  | { type: "post.unliked"; data: { postId: number; userId: number } }
  /* Sent when someone comments on a post. */
  | {
      type: "comment.created";
      data: {
        postId: number;
        comment: {
          id: number;
          userId: number;
          content: string;
          createdAt: string;
          updatedAt: string;
        };
      };
    }
  /* Sent when someone updates a comment. */
  | {
      type: "comment.updated";
      data: {
        postId: number;
        commentId: number;
        content: string;
        updatedAt: string;
      };
    }
  /* Sent when someone deletes a comment. */
  | {
      type: "comment.deleted";
      data: { postId: number; commentId: number };
    };

/*
FeedEvent combines the payload with metadata shared by every event.
*/
export type FeedEvent = FeedEventPayload & {
  id: string; // Unique event identifier used by the client.
  occurredAt: string; // Time when the event was created.
};

/* Tracks a connected client and its heartbeat timer. */
export interface FeedClient {
  response: Response; // This represents the Express HTTP response object.
  heartbeat: NodeJS.Timeout; // Timer that sends periodic heartbeat events to the client.
}

/* Cursor used to fetch the next page of posts. */
export interface FeedCursor {
  createdAt: Date;
  id: number;
}
