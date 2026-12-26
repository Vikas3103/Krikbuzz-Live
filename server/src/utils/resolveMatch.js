import mongoose from "mongoose";
import Match from "../models/Match.js";

/**
 * Resolve a match by either "demo" alias or MongoDB ObjectId.
 * Returns { match } or { errorStatus, errorMessage }.
 */
export const resolveMatch = async (id, { lean = false } = {}) => {
  let query;

  if (id === "demo") {
    query = Match.findOne({ isDemo: true });
  } else if (mongoose.isValidObjectId(id)) {
    query = Match.findById(id);
  } else {
    return {
      errorStatus: 400,
      errorMessage: "Invalid match ID"
    };
  }

  const match = lean ? await query.lean() : await query;

  if (!match) {
    return {
      errorStatus: 404,
      errorMessage: "Match not found"
    };
  }

  return { match };
};
