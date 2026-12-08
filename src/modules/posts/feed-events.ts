/*
There are only two main responsibilities:
  subscribeToFeed() = Register a browser connection and keep it alive.
  publishFeedEvent() = Send an event to registered browser connections.

And the data structure connecting them is:
Map<number, Set<FeedClient>>
*/

/*
randomUUID() generates a unique identifier.
Every SSE event needs a unique ID so the client can identify individual events.
*/
import { randomUUID } from "crypto";
/*
Imports the Response type from Express.
The type keyword means we only need this for TypeScript type checking.
*/
import type { Response } from "express";
import type { FeedClient, FeedEvent, FeedEventPayload } from "./post.types";

/* We create a Map that stores connected clients grouped by user ID.
clientsByUser = new Map([
  [1, new Set([clientA, clientB])],
  [2, new Set([clientC])],
  [3, new Set([clientD, clientE])]
]);

using set => Because one user might have multiple browser tabs or devices connected simultaneously.
*/
const clientsByUser = new Map<number, Set<FeedClient>>();
/*
This defines the heartbeat interval.
25_000 means 25,000 milliseconds = 25 seconds
Why do we need a heartbeat?
An SSE connection is a long-lived HTTP connection.
If no data is sent for a long time, some proxies or network infrastructure might close the connection.
A heartbeat periodically sends a small message to keep the connection active.
*/
const HEARTBEAT_INTERVAL_MS = 25_000;

/* Formats a feed event as a Server-Sent Events frame and writes it to the response. */
const writeEvent = (response: Response, event: FeedEvent): boolean =>
  response.write(
    `id: ${event.id}\nevent: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`,
  );

/* Registers a client connection and sends the initial feed.ready event. */
export const subscribeToFeed = (
  userId: number,
  response: Response,
): (
  () => void // A cleanup function that disconnects the client and clears its heartbeat timer.
) => {
  // Configure the SSE response
  response.status(200);
  // These headers tell the browser that this is an SSE connection.
  response.set({
    "Content-Type": "text/event-stream; charset=utf-8", // Identifies the response as an SSE stream.
    "Cache-Control": "no-cache, no-transform", //Prevents caching and transformations.
    Connection: "keep-alive", // Requests a persistent connection.
    "X-Accel-Buffering": "no", // Disables response buffering in Nginx.
  });
/*
Sends the HTTP headers immediately instead of waiting for the server to finish the response.
Normally, HTTP responses are sent after processing is complete.
With SSE, the connection stays open so the server can continuously send events.
*/  
  response.flushHeaders();

  //  Get or create the user's client collection
  const clients = clientsByUser.get(userId) ?? new Set<FeedClient>();
  // Create a client and heartbeat
  const client: FeedClient = {
    response,
    // Heartbeats keep the connection active.
    heartbeat: setInterval(() => {
      // Check whether the connection is still writable
      if (response.destroyed || !response.writable) {
        unsubscribe();
        return;
      }

      try {
        if (!response.write(": heartbeat\n\n")) {
          unsubscribe();
          response.destroy();
        }
      } catch (error) {
        unsubscribe();
        console.error(
          "Failed to send feed heartbeat; closing SSE client",
          error,
        );
        response.destroy();
      }
    }, HEARTBEAT_INTERVAL_MS),
  };
  // Register the client => User 1 → [Client A] --> After another browser tab connects -> User 1 → [Client A, Client B]
  clients.add(client);
  
  clientsByUser.set(userId, clients);

  /* Create the unsubscribe function => This is the cleanup function: Removes the client and clears its heartbeat timer. */
  const unsubscribe = () => {
    clearInterval(client.heartbeat); // Stops the heartbeat timer.
    clients.delete(client); // Removes the client from the Set.
    if (clients.size === 0) {
      clientsByUser.delete(userId); // Removes the user from the Map if no connections remain.
    }
  };
  // Listen for disconnection
  response.on("close", unsubscribe);
  response.on("error", unsubscribe);

  // Send the initial feed.ready event to the client
  const isReadyFrameWritable = writeEvent(response, {
    id: randomUUID(),
    occurredAt: new Date().toISOString(),
    type: "feed.ready",
    data: {},
  });
  if (!isReadyFrameWritable) {
    unsubscribe();
    response.destroy();
  }

  return unsubscribe;
};

/* 
Publishes a post or comment event to every connected feed client.
=> how the server sends events to connected users.
*/
export const publishFeedEvent = (
  /*
  It means:
  Accept any event type defined in FeedEventPayload, except feed.ready.
  Why?
  Because feed.ready is a special event sent automatically when a client subscribes.
  */
  payload: Exclude<FeedEventPayload, { type: "feed.ready" }>,
): void => {
  // Create the event
  const event: FeedEvent = {
    ...payload,
    id: randomUUID(),
    occurredAt: new Date().toISOString(),
  };

  // Iterate over all connected users
  for (const clients of clientsByUser.values()) {
    // every connection belonging to that user.
    for (const client of clients) {
      /*
      If the connection is no longer usable:
        Clear its heartbeat.
        Remove the client.
        Skip to the next client.
      */
      if (client.response.destroyed || !client.response.writable) {
        clearInterval(client.heartbeat);
        clients.delete(client);
        continue;
      }

      // Send the event
      try {
        if (!writeEvent(client.response, event)) {
          clearInterval(client.heartbeat);
          clients.delete(client);
          client.response.destroy();
        }
      } catch (error) {
        clearInterval(client.heartbeat);
        clients.delete(client);
        console.error(
          "Failed to publish feed event; closing SSE client",
          error,
        );
        client.response.destroy();
      }
    }
  }

  // Remove empty user collections
  for (const [userId, clients] of clientsByUser) {
    if (clients.size === 0) {
      clientsByUser.delete(userId);
    }
  }
};
