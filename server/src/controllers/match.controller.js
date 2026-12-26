
import mongoose from "mongoose";
import Match from "../models/Match.js";
import Ball from "../models/Ball.js";
import { resolveMatch } from "../utils/resolveMatch.js";
import {
  ensureDemoMatch,
  simulateBallForMatch
} from "../services/matchSimulator.js";

// GET ALL MATCHES
export const getMatches = async (req, res) => {
  try {
    const matches = await Match.find()
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      count: matches.length,
      matches
    });

  } catch (error) {
    console.error("Get Matches Error:", error);

    return res.status(500).json({
      message: "Unable to fetch matches"
    });
  }
};

// GET SINGLE MATCH
// export const getMatchById = async (req, res) => {
//   try {
//     const { id } = req.params;

//     if (!mongoose.isValidObjectId(id)) {
//       return res.status(400).json({
//         message: "Invalid match ID"
//       });
//     }

//     const match = await Match.findById(id).lean();

//     if (!match) {
//       return res.status(404).json({
//         message: "Match not found"
//       });
//     }

//     return res.status(200).json({
//       match
//     });

//   } catch (error) {
//     console.error("Get Match Error:", error);

//     return res.status(500).json({
//       message: "Unable to fetch match"
//     });
//   }
// };




export const getMatchById = async (req, res) => {
  try {
    const { id } = req.params;

    let match;

    if (id === "demo") {
      match = await Match.findOne({ isDemo: true }).lean();
    } else {
      if (!mongoose.isValidObjectId(id)) {
        return res.status(400).json({
          message: "Invalid match ID"
        });
      }

      match = await Match.findById(id).lean();
    }

    if (!match) {
      return res.status(404).json({
        message: "Match not found"
      });
    }

    return res.status(200).json({ match });

  } catch (error) {
    console.error("Get Match Error:", error);

    return res.status(500).json({
      message: "Unable to fetch match"
    });
  }
};


// GET BALLS AFTER A PARTICULAR SEQUENCE
// export const getMatchBalls = async (req, res) => {
//   try {
//     const { id } = req.params;
//     const since = req.query.since ?? "0";

//     if (!mongoose.isValidObjectId(id)) {
//       return res.status(400).json({
//         message: "Invalid match ID"
//       });
//     }

//     if (!/^\d+$/.test(String(since))) {
//       return res.status(400).json({
//         message: "since must be a non-negative integer"
//       });
//     }

//     const sequence = Number(since);

//     if (!Number.isSafeInteger(sequence)) {
//       return res.status(400).json({
//         message: "Invalid sequence number"
//       });
//     }

//     const matchExists = await Match.exists({ _id: id });

//     if (!matchExists) {
//       return res.status(404).json({
//         message: "Match not found"
//       });
//     }

//     const balls = await Ball.find({
//       matchId: id,
//       seq: { $gt: sequence }
//     })
//       .sort({ seq: 1 })
//       .lean();

//     return res.status(200).json({
//       balls
//     });

//   } catch (error) {
//     console.error("Get Match Balls Error:", error);

//     return res.status(500).json({
//       message: "Unable to fetch match balls"
//     });
//   }
// };



export const getMatchBalls = async (req, res) => {
  try {
    const { id } = req.params;
    const since = req.query.since ?? "0";

    if (!/^\d+$/.test(String(since))) {
      return res.status(400).json({
        message: "since must be a non-negative integer"
      });
    }

    const sequence = Number(since);

    if (!Number.isSafeInteger(sequence)) {
      return res.status(400).json({
        message: "Invalid sequence number"
      });
    }

    let match;

    if (id === "demo") {
      match = await Match.findOne({ isDemo: true });
    } else if (mongoose.isValidObjectId(id)) {
      match = await Match.findById(id);
    } else {
      return res.status(400).json({
        message: "Invalid match ID"
      });
    }

    if (!match) {
      return res.status(404).json({
        message: "Match not found"
      });
    }

    const balls = await Ball.find({
      matchId: match._id,
      seq: { $gt: sequence }
    })
      .sort({ seq: 1 })
      .lean();

    return res.status(200).json({ balls });

  } catch (error) {
    console.error("Get Match Balls Error:", error);

    return res.status(500).json({
      message: "Unable to fetch match balls"
    });
  }
};






export const createDemoMatch = async (req, res) => {
  try {
    // Avoid creating duplicate demo matches
    let match = await Match.findOne({ isDemo: true });

    if (match) {
      return res.status(200).json({
        message: "Demo match already exists",
        match
      });
    }

    match = await Match.create({
      name: "India vs Australia",
      teamA: "India",
      teamB: "Australia",
      venue: "Melbourne Cricket Ground",
      status: "live",
      currentInnings: 1,
      totalOvers: 20,
      nextSeq: 1,
      isDemo: true,

      innings: [
        {
          battingTeam: "India",
          bowlingTeam: "Australia",
          runs: 0,
          wickets: 0,
          legalBalls: 0,
          runRate: 0,
          isCompleted: false
        }
      ]
    });

    return res.status(201).json({
      message: "Demo match created successfully",
      match
    });

  } catch (error) {
    console.error("Create Demo Match Error:", error);

    return res.status(500).json({
      message: "Unable to create demo match"
    });
  }
};

// ADMIN ONLY: Simulate a delivery for a match
export const simulateMatch = async (req, res) => {
  try {
    const { id } = req.params;

    let match;
    if (id === "demo") {
      match = await ensureDemoMatch();
    } else {
      const resolved = await resolveMatch(id);
      if (resolved.errorStatus) {
        return res
          .status(resolved.errorStatus)
          .json({ message: resolved.errorMessage });
      }
      match = resolved.match;
    }

    if (match.status !== "live") {
      match.status = "live";
      await match.save();
    }

    const customDelivery =
      req.body && Object.keys(req.body).length > 0 && req.body.runs !== undefined
        ? req.body
        : null;

    const result = await simulateBallForMatch(match, customDelivery);

    return res.status(200).json({
      message: "Ball simulated",
      ball: result.ball,
      score: result.score
    });
  } catch (error) {
    console.error("Simulate Match Error:", error);
    return res.status(500).json({
      message: error.message || "Unable to simulate delivery"
    });
  }
};
