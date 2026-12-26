
import mongoose from "mongoose";

const inningsSchema = new mongoose.Schema(
  {
    battingTeam: {
      type: String,
      required: true
    },

    bowlingTeam: {
      type: String,
      required: true
    },

    runs: {
      type: Number,
      default: 0,
      min: 0
    },

    wickets: {
      type: Number,
      default: 0,
      min: 0,
      max: 10
    },

    legalBalls: {
      type: Number,
      default: 0,
      min: 0
    },

    runRate: {
      type: Number,
      default: 0
    },

    isCompleted: {
      type: Boolean,
      default: false
    },

    startSeq: {
      type: Number,
      default: null
    },

    summary: {
      type: String,
      default: null
    },

    highlights: {
      type: [String],
      default: []
    }
  },
  { _id: false }
);

const matchSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },

    teamA: {
      type: String,
      required: true
    },

    teamB: {
      type: String,
      required: true
    },

    venue: {
      type: String,
      default: "Demo Cricket Stadium"
    },

    status: {
      type: String,
      enum: ["upcoming", "live", "completed"],
      default: "upcoming"
    },

    currentInnings: {
      type: Number,
      default: 1,
      min: 1,
      max: 2
    },

    innings: {
      type: [inningsSchema],
      default: []
    },

    totalOvers: {
      type: Number,
      default: 20
    },

    nextSeq: {
      type: Number,
      default: 1
    },

    isDemo: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true
  }
);

const Match = mongoose.model("Match", matchSchema);

export default Match;
