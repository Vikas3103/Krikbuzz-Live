import ChatMessage from "../models/ChatMessage.js";
import { resolveMatch } from "../utils/resolveMatch.js";
import { moderateChatMessage } from "../services/ai.service.js";
import { broadcastMatchEvent } from "../sockets/matchSocket.js";

// In-memory sliding window rate limiter: 5 messages per 10 seconds per user
const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_MS = 10_000;
const userMessageTimestamps = new Map();

const checkChatRateLimit = (userId) => {
  const now = Date.now();
  const timestamps = userMessageTimestamps.get(userId) || [];
  const recent = timestamps.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);

  if (recent.length >= RATE_LIMIT_MAX) {
    userMessageTimestamps.set(userId, recent);
    const oldest = recent[0];
    const retryAfterSec = Math.ceil((RATE_LIMIT_WINDOW_MS - (now - oldest)) / 1000);
    return { allowed: false, retryAfterSec };
  }

  recent.push(now);
  userMessageTimestamps.set(userId, recent);
  return { allowed: true };
};

// GET /api/matches/:id/chat
export const getChatMessages = async (req, res) => {
  try {
    const { match, errorStatus, errorMessage } = await resolveMatch(req.params.id, {
      lean: true
    });

    if (errorStatus) {
      return res.status(errorStatus).json({ message: errorMessage });
    }

    const messages = await ChatMessage.find({ matchId: match._id })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    return res.status(200).json({
      messages: messages.reverse()
    });
  } catch (error) {
    console.error("Get Chat Messages Error:", error);
    return res.status(500).json({ message: "Unable to fetch chat messages" });
  }
};

// POST /api/matches/:id/chat
export const postChatMessage = async (req, res) => {
  try {
    const { text } = req.body;

    if (typeof text !== "string" || !text.trim()) {
      return res.status(400).json({
        message: "Chat message text is required"
      });
    }

    const trimmed = text.trim();
    if (trimmed.length > 500) {
      return res.status(400).json({
        message: "Chat message must be 500 characters or less"
      });
    }

    const { match, errorStatus, errorMessage } = await resolveMatch(req.params.id, {
      lean: true
    });

    if (errorStatus) {
      return res.status(errorStatus).json({ message: errorMessage });
    }

    // M5: Rate limit (5 messages per 10 seconds)
    const rate = checkChatRateLimit(req.user.id);
    if (!rate.allowed) {
      return res.status(429).json({
        message: `Rate limit exceeded. Maximum 5 messages per 10 seconds. Try again in ${rate.retryAfterSec}s.`
      });
    }

    // M5: AI moderation (blocks abuse with HTTP 422)
    const moderation = await moderateChatMessage(trimmed);
    if (!moderation.allowed) {
      return res.status(422).json({
        message: moderation.reason || "Message blocked by moderation"
      });
    }

    const saved = await ChatMessage.create({
      matchId: match._id,
      userId: req.user.id,
      userName: req.user.name,
      text: trimmed
    });

    const chatPayload = {
      _id: saved._id,
      matchId: saved.matchId,
      userId: saved.userId,
      userName: saved.userName,
      text: saved.text,
      createdAt: saved.createdAt
    };

    broadcastMatchEvent(match._id.toString(), {
      type: "chat",
      message: chatPayload
    });

    return res.status(201).json({
      message: chatPayload
    });
  } catch (error) {
    console.error("Post Chat Message Error:", error);
    return res.status(500).json({ message: "Unable to send chat message" });
  }
};
