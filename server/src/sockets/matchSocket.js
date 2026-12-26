import { WebSocketServer, WebSocket } from "ws";
import mongoose from "mongoose";
import Match from "../models/Match.js";
import Ball from "../models/Ball.js";

const subscribers = new Map();

const sendMessage = (client, payload) => {
  if (client.ws.readyState === WebSocket.OPEN) {
    client.ws.send(JSON.stringify(payload));
  }
};

// Broadcast any match event (ball, commentary, chat, innings_summary)
export const broadcastMatchEvent = (matchId, payload) => {
  const key = matchId.toString();
  const clients = subscribers.get(key);
  if (!clients) return;

  for (const client of clients) {
    if (payload.type === "ball") {
      if (client.ready) {
        if (payload.seq > client.lastSeq) {
          sendMessage(client, payload);
          client.lastSeq = payload.seq;
        }
      } else {
        // Hold live balls until historical replay finishes
        client.pending.push(payload);
      }
    } else if (client.ready) {
      sendMessage(client, payload);
    }
  }
};

// Broadcast a newly saved ball to connected fans
export const broadcastBall = (matchId, ball) => {
  const payload = {
    type: "ball",
    seq: ball.seq,
    ball: typeof ball.toObject === "function" ? ball.toObject() : ball
  };

  broadcastMatchEvent(matchId, payload);
};

// Attach native WebSocket server to HTTP server
export const attachMatchWebSocket = (httpServer) => {
  const wss = new WebSocketServer({
    noServer: true
  });

  httpServer.on("upgrade", (request, socket, head) => {
    const url = new URL(
      request.url,
      `http://${request.headers.host}`
    );

    if (url.pathname !== "/ws") {
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit("connection", ws, request);
    });
  });

  wss.on("connection", async (ws, request) => {
    let client;

    try {
      const url = new URL(
        request.url,
        `http://${request.headers.host}`
      );

      const requestedMatchId = url.searchParams.get("matchId");
      const sinceValue = url.searchParams.get("since") || "0";

      if (
        !requestedMatchId ||
        !/^\d+$/.test(sinceValue) ||
        !Number.isSafeInteger(Number(sinceValue))
      ) {
        ws.close(1008, "Invalid matchId or sequence");
        return;
      }

      const since = Number(sinceValue);

      let match;

      if (requestedMatchId === "demo") {
        match = await Match.findOne({ isDemo: true });
      } else if (mongoose.isValidObjectId(requestedMatchId)) {
        match = await Match.findById(requestedMatchId);
      } else {
        ws.close(1008, "Invalid match ID");
        return;
      }

      if (!match) {
        ws.close(1008, "Match not found");
        return;
      }

      const matchKey = match._id.toString();

      client = {
        ws,
        ready: false,
        pending: [],
        lastSeq: since
      };

      if (!subscribers.has(matchKey)) {
        subscribers.set(matchKey, new Set());
      }

      // Subscribe before reading history to avoid missing live balls.
      subscribers.get(matchKey).add(client);

      console.log(
        `WebSocket connected to ${requestedMatchId}, since ${since}`
      );

      // Recover every previously missed delivery.
      const historicalBalls = await Ball.find({
        matchId: match._id,
        seq: { $gt: since }
      })
        .sort({ seq: 1 })
        .lean();

      const historicalMessages = historicalBalls.map((ball) => ({
        type: "ball",
        seq: ball.seq,
        ball
      }));

      // Merge historical and live messages, then deduplicate.
      const allMessages = [
        ...historicalMessages,
        ...client.pending
      ].sort((a, b) => a.seq - b.seq);

      for (const message of allMessages) {
        if (message.seq <= client.lastSeq) {
          continue;
        }

        sendMessage(client, message);
        client.lastSeq = message.seq;
      }

      // Future messages can now be delivered directly.
      client.ready = true;
      client.pending = [];

      console.log(
        `WebSocket replay completed. Last sequence: ${client.lastSeq}`
      );
    } catch (error) {
      console.error("WebSocket Error:", error);

      if (client) {
        client.ws.close(1011, "Unable to load match history");
      } else {
        ws.close(1011, "WebSocket connection error");
      }
    }

    ws.on("close", () => {
      if (!client) return;

      for (const [matchKey, clients] of subscribers.entries()) {
        clients.delete(client);

        if (clients.size === 0) {
          subscribers.delete(matchKey);
        }
      }

      console.log("WebSocket client disconnected.");
    });

    ws.on("error", (error) => {
      console.error("WebSocket client error:", error.message);
    });
  });

  console.log("Krikbuzz WebSocket server initialized.");

  return wss;
};
