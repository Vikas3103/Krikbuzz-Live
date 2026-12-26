import mongoose from "mongoose";

const predictionSchema = new mongoose.Schema(
  {
    matchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Match",
      required: true
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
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
    bucket: {
      type: String,
      enum: ["0-5", "6-10", "11+"],
      required: true
    },
    actualRuns: {
      type: Number,
      default: null
    },
    points: {
      type: Number,
      default: 0
    },
    status: {
      type: String,
      enum: ["pending", "scored"],
      default: "pending"
    }
  },
  { timestamps: true }
);

predictionSchema.index(
  { matchId: 1, userId: 1, innings: 1, over: 1 },
  { unique: true }
);

const Prediction = mongoose.model("Prediction", predictionSchema);

export default Prediction;