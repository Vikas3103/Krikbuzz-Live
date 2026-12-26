import mongoose from "mongoose";
import Ball from "../models/Ball.js";
import Prediction from "../models/Prediction.js";
import { resolveMatch } from "../utils/resolveMatch.js";

const ALLOWED_BUCKETS = ["0-5", "6-10", "11+"];

// Create a prediction
export const createPrediction = async (req, res) => {
  try {
    const { innings, over, bucket } = req.body;
    const { match, errorStatus, errorMessage } = await resolveMatch(req.params.id);

    if (errorStatus) {
      return res.status(errorStatus).json({ message: errorMessage });
    }

    if (
      !Number.isInteger(innings) ||
      !Number.isInteger(over) ||
      innings < 1 ||
      innings > 2 ||
      over < 1 ||
      !ALLOWED_BUCKETS.includes(bucket)
    ) {
      return res.status(400).json({
        message: "Invalid prediction details"
      });
    }

    if (match.status !== "live") {
      return res.status(404).json({
        message: "Live match not found"
      });
    }

    if (innings !== match.currentInnings) {
      return res.status(400).json({
        message: "Prediction is allowed only for the current innings"
      });
    }

    const currentInnings = match.innings[innings - 1];

    if (!currentInnings || currentInnings.isCompleted) {
      return res.status(400).json({
        message: "This innings is not active"
      });
    }

    const currentOver = Math.floor(currentInnings.legalBalls / 6) + 1;
    const minSeq = Number(currentInnings.startSeq || 1);

    // Check if the requested over has already started (including wides/no-balls)
    const requestedOverStarted = await Ball.exists({
      matchId: match._id,
      innings,
      over,
      seq: { $gte: minSeq }
    });

    if (requestedOverStarted || over < currentOver) {
      return res.status(400).json({
        message: "Prediction is locked because this over has started"
      });
    }

    const currentOverStarted = await Ball.exists({
      matchId: match._id,
      innings,
      over: currentOver,
      seq: { $gte: minSeq }
    });

    const allowedOver = currentOverStarted ? currentOver + 1 : currentOver;

    if (allowedOver > match.totalOvers) {
      return res.status(400).json({
        message: "No upcoming overs left in this innings"
      });
    }

    if (over !== allowedOver) {
      return res.status(400).json({
        message: `Prediction is currently available for over ${allowedOver} only`
      });
    }

    const prediction = await Prediction.create({
      matchId: match._id,
      userId: req.user.id,
      innings,
      over,
      bucket
    });

    return res.status(201).json({
      message: "Prediction submitted successfully",
      prediction
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "You have already predicted for this over"
      });
    }

    console.error("Create Prediction Error:", error);

    return res.status(500).json({
      message: "Unable to submit prediction"
    });
  }
};

// Get the current user's predictions for a match
export const getMyPredictions = async (req, res) => {
  try {
    const { match, errorStatus, errorMessage } = await resolveMatch(req.params.id, {
      lean: true
    });

    if (errorStatus) {
      return res.status(errorStatus).json({ message: errorMessage });
    }

    const predictions = await Prediction.find({
      matchId: match._id,
      userId: req.user.id
    }).sort({ innings: -1, over: -1 });

    return res.status(200).json({
      count: predictions.length,
      predictions
    });
  } catch (error) {
    console.error("Get Predictions Error:", error);

    return res.status(500).json({
      message: "Unable to fetch predictions"
    });
  }
};

// Get match leaderboard
export const getLeaderboard = async (req, res) => {
  try {
    const { match, errorStatus, errorMessage } = await resolveMatch(req.params.id, {
      lean: true
    });

    if (errorStatus) {
      return res.status(errorStatus).json({ message: errorMessage });
    }

    const leaderboard = await Prediction.aggregate([
      {
        $match: {
          matchId: new mongoose.Types.ObjectId(match._id),
          status: "scored"
        }
      },
      {
        $group: {
          _id: "$userId",
          totalPoints: { $sum: "$points" }
        }
      },
      {
        $sort: {
          totalPoints: -1
        }
      },
      {
        $limit: 20
      },
      {
        $lookup: {
          from: "users",
          localField: "_id",
          foreignField: "_id",
          as: "user"
        }
      },
      {
        $unwind: "$user"
      },
      {
        $project: {
          _id: 0,
          userId: "$_id",
          name: "$user.name",
          totalPoints: 1
        }
      }
    ]);

    return res.status(200).json({
      leaderboard: leaderboard.map((user, index) => ({
        rank: index + 1,
        ...user
      }))
    });
  } catch (error) {
    console.error("Leaderboard Error:", error);

    return res.status(500).json({
      message: "Unable to fetch leaderboard"
    });
  }
};
