import mongoose from "mongoose";
import Match from "../models/Match.js";
import Ball from "../models/Ball.js";
import { scorePredictionsForOver } from "./prediction.service.js";
import { generateInningsSummary } from "./ai.service.js";
import { broadcastMatchEvent } from "../sockets/matchSocket.js";

export const recordDelivery = async (matchId, delivery) => {
  if (!mongoose.isValidObjectId(matchId)) {
    throw new Error("Invalid match ID");
  }

  const {
    runs = 0,
    extras = 0,
    extraType = "none",
    isWicket = false,
    dismissalType = null,
    batsman = "Batter",
    bowler = "Bowler",
    commentary = "Delivery recorded."
  } = delivery;

  if (
    !Number.isInteger(runs) ||
    !Number.isInteger(extras) ||
    runs < 0 ||
    extras < 0 ||
    typeof isWicket !== "boolean"
  ) {
    throw new Error("Invalid delivery values");
  }

  const allowedExtras = [
    "none",
    "wide",
    "no-ball",
    "bye",
    "leg-bye"
  ];

  if (!allowedExtras.includes(extraType)) {
    throw new Error("Invalid extra type");
  }

  if (extraType === "none" && extras !== 0) {
    throw new Error("Normal delivery cannot contain extras");
  }

  if (
    ["wide", "no-ball"].includes(extraType) &&
    extras < 1
  ) {
    throw new Error("Wide and no-ball require at least one extra run");
  }

  if (
    ["bye", "leg-bye"].includes(extraType) &&
    runs !== 0
  ) {
    throw new Error("Bye and leg-bye cannot be batsman runs");
  }

  if (extraType === "wide" && runs !== 0) {
    throw new Error("Wide cannot contain batsman runs");
  }

  if (
    typeof batsman !== "string" ||
    typeof bowler !== "string" ||
    typeof commentary !== "string"
  ) {
    throw new Error("Invalid player or commentary data");
  }

  if (isWicket && typeof dismissalType !== "string") {
    throw new Error("Dismissal type is required for a wicket");
  }

  const isLegal = !["wide", "no-ball"].includes(extraType);
  const totalRuns = runs + extras;

  const match = await Match.findOneAndUpdate(
    {
      _id: matchId,
      status: "live"
    },
    {
      $inc: { nextSeq: 1 }
    },
    {
      returnDocument: "after"
    }
  );

  if (!match) {
    throw new Error("Live match not found");
  }

  const inningsNumber = match.currentInnings;
  const inningsIndex = inningsNumber - 1;

  if (!match.innings[inningsIndex]) {
    match.innings.set(inningsIndex, {
      battingTeam: inningsNumber === 1 ? match.teamA : match.teamB,
      bowlingTeam: inningsNumber === 1 ? match.teamB : match.teamA,
      runs: 0,
      wickets: 0,
      legalBalls: 0,
      runRate: 0,
      isCompleted: false
    });
  }

  const currentInnings = match.innings[inningsIndex];

  if (currentInnings.isCompleted) {
    throw new Error("Current innings is already completed");
  }

  if (
    currentInnings.wickets >= 10 ||
    currentInnings.legalBalls >= match.totalOvers * 6
  ) {
    throw new Error("Innings has already reached its limit");
  }

  const over = Math.floor(currentInnings.legalBalls / 6) + 1;
  const deliveryNumber = (currentInnings.legalBalls % 6) + 1;

  const ball = await Ball.create({
    matchId,
    seq: match.nextSeq - 1,
    innings: inningsNumber,
    over,
    deliveryNumber,
    batsman,
    bowler,
    runs,
    extras,
    extraType,
    totalRuns,
    isLegal,
    isWicket,
    dismissalType,
    commentary
  });

  currentInnings.runs += totalRuns;

  if (isWicket) {
    currentInnings.wickets += 1;
  }

  if (isLegal) {
    currentInnings.legalBalls += 1;
  }

  const oversCompleted = currentInnings.legalBalls / 6;

  currentInnings.runRate =
    oversCompleted > 0
      ? Number((currentInnings.runs / oversCompleted).toFixed(2))
      : 0;

  if (
    currentInnings.wickets >= 10 ||
    currentInnings.legalBalls >= match.totalOvers * 6
  ) {
    currentInnings.isCompleted = true;
  }

  await match.save();

  // Score predictions when an over or innings finishes.
  const overCompleted =
    isLegal && currentInnings.legalBalls % 6 === 0;

  if (overCompleted || currentInnings.isCompleted) {
    try {
      await scorePredictionsForOver(
        match._id,
        inningsNumber,
        over
      );
    } catch (predictionError) {
      console.error(
        "Prediction scoring error:",
        predictionError.message
      );
    }
  }

  // G2: Non-blocking AI innings summary with 3 highlights when innings ends
  if (currentInnings.isCompleted) {
    const matchIdStr = match._id.toString();
    Ball.find({ matchId: match._id })
      .sort({ seq: 1 })
      .lean()
      .then((allBalls) => generateInningsSummary(match, inningsNumber, allBalls))
      .then(async ({ summary, highlights }) => {
        await Match.updateOne(
          { _id: match._id },
          {
            $set: {
              [`innings.${inningsIndex}.summary`]: summary,
              [`innings.${inningsIndex}.highlights`]: highlights
            }
          }
        );
        broadcastMatchEvent(matchIdStr, {
          type: "innings_summary",
          innings: inningsNumber,
          battingTeam: currentInnings.battingTeam,
          runs: currentInnings.runs,
          wickets: currentInnings.wickets,
          summary,
          highlights
        });
      })
      .catch((err) => {
        console.error("Innings summary error:", err.message);
      });
  }

  return {
    ball,
    score: {
      runs: currentInnings.runs,
      wickets: currentInnings.wickets,
      legalBalls: currentInnings.legalBalls,
      overs: `${Math.floor(currentInnings.legalBalls / 6)}.${currentInnings.legalBalls % 6}`,
      runRate: currentInnings.runRate
    }
  };
};