import express from "express";

import {
  getMatches,
  getMatchById,
  getMatchBalls,
  createDemoMatch,
  simulateMatch
} from "../controllers/match.controller.js";

import {
  createPrediction,
  getMyPredictions,
  getLeaderboard
} from "../controllers/prediction.controller.js";

import {
  getChatMessages,
  postChatMessage
} from "../controllers/chat.controller.js";

import { askMatch } from "../controllers/ask.controller.js";

import {
  protect,
  authorize
} from "../middleware/auth.middleware.js";

const router = express.Router();

// Admin-only demo match creation
router.post(
  "/demo",
  protect,
  authorize("admin"),
  createDemoMatch
);

// Match list
router.get("/", getMatches);

// Admin-only ball simulation
router.post(
  "/:id/simulate",
  protect,
  authorize("admin"),
  simulateMatch
);

// Match deliveries
router.get("/:id/balls", getMatchBalls);

// Prediction APIs
router.post(
  "/:id/predictions",
  protect,
  authorize("fan"),
  createPrediction
);

router.get(
  "/:id/predictions",
  protect,
  authorize("fan"),
  getMyPredictions
);

// Match leaderboard
router.get("/:id/leaderboard", getLeaderboard);

// Fan chat APIs
router.get("/:id/chat", getChatMessages);
router.post("/:id/chat", protect, postChatMessage);

// Ask the match AI API
router.post("/:id/ask", askMatch);

// Single match
router.get("/:id", getMatchById);

export default router;
