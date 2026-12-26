import Ball from "../models/Ball.js";
import Prediction from "../models/Prediction.js";
import User from "../models/User.js";

const getBucketIndex = (bucket) => {
  const buckets = ["0-5", "6-10", "11+"];
  return buckets.indexOf(bucket);
};

export const scorePredictionsForOver = async (
  matchId,
  innings,
  over
) => {
  // Calculate total runs in this over
  const result = await Ball.aggregate([
    {
      $match: {
        matchId,
        innings,
        over
      }
    },
    {
      $group: {
        _id: null,
        actualRuns: { $sum: "$totalRuns" }
      }
    }
  ]);

  const actualRuns = result[0]?.actualRuns ?? 0;

  const actualBucket =
    actualRuns <= 5
      ? "0-5"
      : actualRuns <= 10
        ? "6-10"
        : "11+";

  const actualIndex = getBucketIndex(actualBucket);

  const predictions = await Prediction.find({
    matchId,
    innings,
    over,
    status: "pending"
  });

  for (const prediction of predictions) {
    const predictedIndex = getBucketIndex(prediction.bucket);

    let points = 0;

    if (prediction.bucket === actualBucket) {
      points = 10;
    } else if (Math.abs(predictedIndex - actualIndex) === 1) {
      points = 3;
    }

    // Only score a prediction once
    const updated = await Prediction.findOneAndUpdate(
      {
        _id: prediction._id,
        status: "pending"
      },
      {
        $set: {
          actualRuns,
          points,
          status: "scored"
        }
      },
      { new: true }
    );

    if (updated && points > 0) {
      await User.findByIdAndUpdate(
        updated.userId,
        { $inc: { totalPoints: points } }
      );
    }
  }

  return {
    actualRuns,
    actualBucket,
    scoredPredictions: predictions.length
  };
};