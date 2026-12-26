
import mongoose from "mongoose";

const ballSchema = new mongoose.Schema(
  {
    matchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Match",
      required: true
    },

    seq: {
      type: Number,
      required: true
    },

    innings: {
      type: Number,
      required: true,
      min: 1,
      max: 2
    },

    over: {
      type: Number,
      required: true,
      min: 1
    },

    deliveryNumber: {
      type: Number,
      required: true,
      min: 1
    },

    batsman: {
      type: String,
      default: "Batter"
    },

    bowler: {
      type: String,
      default: "Bowler"
    },

    runs: {
      type: Number,
      default: 0,
      min: 0
    },

    extras: {
      type: Number,
      default: 0,
      min: 0
    },

    extraType: {
      type: String,
      enum: ["none", "wide", "no-ball", "bye", "leg-bye"],
      default: "none"
    },

    totalRuns: {
      type: Number,
      default: 0,
      min: 0
    },

    isLegal: {
      type: Boolean,
      default: true
    },

    isWicket: {
      type: Boolean,
      default: false
    },

    dismissalType: {
      type: String,
      default: null
    },

    commentary: {
      type: String,
      default: "Delivery recorded."
    }
  },
  {
    timestamps: true
  }
);

// A sequence number must be unique inside each match.
ballSchema.index(
  { matchId: 1, seq: 1 },
  { unique: true }
);

// Efficient retrieval of deliveries in sequence order.
ballSchema.index({ matchId: 1, innings: 1, seq: 1 });

const Ball = mongoose.model("Ball", ballSchema);

export default Ball;
