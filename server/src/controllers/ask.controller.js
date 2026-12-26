import Ball from "../models/Ball.js";
import { resolveMatch } from "../utils/resolveMatch.js";
import { askMatchQuestion } from "../services/ai.service.js";

// POST /api/matches/:id/ask
export const askMatch = async (req, res) => {
  try {
    const { question } = req.body;

    if (typeof question !== "string" || !question.trim()) {
      return res.status(400).json({
        message: "Question is required"
      });
    }

    const { match, errorStatus, errorMessage } = await resolveMatch(req.params.id, {
      lean: true
    });

    if (errorStatus) {
      return res.status(errorStatus).json({ message: errorMessage });
    }

    const balls = await Ball.find({ matchId: match._id })
      .sort({ seq: 1 })
      .lean();

    const answer = await askMatchQuestion(match, balls, question.trim());

    return res.status(200).json({ answer });
  } catch (error) {
    console.error("Ask Match Error:", error);
    return res.status(500).json({
      message: "Unable to answer match question"
    });
  }
};
