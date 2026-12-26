import { useEffect, useMemo, useState } from "react";
import {
  Target,
  Trophy,
  LockKeyhole,
  CheckCircle2,
  AlertCircle,
  RefreshCw
} from "lucide-react";
import "./PredictionPanel.css";

const API_URL =
  import.meta.env.VITE_API_URL || "http://localhost:5000/api";

const BUCKETS = ["0-5", "6-10", "11+"];

export default function PredictionPanel({
  match,
  currentInnings,
  balls = []
}) {
  const [selectedBucket, setSelectedBucket] = useState("");
  const [predictions, setPredictions] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("info");

  const token = localStorage.getItem("krikbuzz_token");

  const inningsNumber = Number(match?.currentInnings || 1);
  const legalBalls = Number(currentInnings?.legalBalls || 0);
  const currentOver = Math.floor(legalBalls / 6) + 1;

  const currentOverHasStarted = useMemo(() => {
    return (
      legalBalls % 6 !== 0 ||
      balls.some(
        (ball) =>
          Number(ball.innings) === inningsNumber &&
          Number(ball.over) === currentOver
      )
    );
  }, [balls, inningsNumber, legalBalls, currentOver]);

  const nextOver = currentOverHasStarted ? currentOver + 1 : currentOver;
  const noOversLeft = nextOver > Number(match?.totalOvers || 20);

  const existingPrediction = predictions.find(
    (prediction) =>
      Number(prediction.innings) === inningsNumber &&
      Number(prediction.over) === nextOver
  );

  const canPredict =
    Boolean(token) &&
    Boolean(match?._id) &&
    match?.status === "live" &&
    !currentInnings?.isCompleted &&
    !noOversLeft &&
    !existingPrediction;

  const loadData = async () => {
    if (!match?._id) return;

    try {
      setLoading(true);

      const leaderboardResponse = await fetch(
        `${API_URL}/matches/${match._id}/leaderboard`
      );

      if (leaderboardResponse.ok) {
        const leaderboardData = await leaderboardResponse.json();
        setLeaderboard(
          Array.isArray(leaderboardData.leaderboard)
            ? leaderboardData.leaderboard
            : []
        );
      }

      if (token) {
        const predictionResponse = await fetch(
          `${API_URL}/matches/${match._id}/predictions`,
          {
            headers: {
              Authorization: `Bearer ${token}`
            }
          }
        );

        if (predictionResponse.ok) {
          const predictionData = await predictionResponse.json();
          setPredictions(
            Array.isArray(predictionData.predictions)
              ? predictionData.predictions
              : []
          );
        }
      }
    } catch (error) {
      console.error("Prediction data loading error:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [match?._id, token]);

  useEffect(() => {
    if (!match?._id) return;

    loadData();
  }, [balls.length, currentInnings?.legalBalls]);

  const submitPrediction = async () => {
    if (!selectedBucket || !canPredict) return;

    try {
      setSubmitting(true);
      setMessage("");

      const response = await fetch(
        `${API_URL}/matches/${match._id}/predictions`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            innings: inningsNumber,
            over: nextOver,
            bucket: selectedBucket
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Prediction submission failed");
      }

      setMessage("Your prediction has been submitted successfully!");
      setMessageType("success");
      setSelectedBucket("");
      await loadData();
    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
    } finally {
      setSubmitting(false);
    }
  };

  const getPredictionStatus = (prediction) => {
    if (prediction.status === "scored") {
      return `${prediction.points} points · Actual runs: ${prediction.actualRuns}`;
    }

    return "Waiting for over result";
  };

  return (
    <section className="prediction-section" id="predictions">
      <div className="prediction-heading">
        <div>
          <span className="prediction-kicker">MAKE YOUR CALL</span>
          <h2>Predict the Over</h2>
          <p>Predict how many runs will be scored in the next over.</p>
        </div>

        <div className="prediction-icon">
          <Target size={25} />
        </div>
      </div>

      <div className="prediction-grid">
        <div className="prediction-card">
          <div className="prediction-card-top">
            <div>
              <span className="prediction-label">CURRENT PREDICTION</span>
              <h3>Over {nextOver}</h3>
            </div>

            <span className="prediction-innings">
              Innings {inningsNumber}
            </span>
          </div>

          {!token ? (
            <div className="prediction-notice">
              Please log in to submit a prediction.
            </div>
          ) : existingPrediction ? (
            <div className="prediction-result-box">
              <CheckCircle2 size={20} />
              <div>
                <strong>Your prediction: {existingPrediction.bucket}</strong>
                <span>{getPredictionStatus(existingPrediction)}</span>
              </div>
            </div>
          ) : noOversLeft ? (
            <div className="prediction-notice">
              <LockKeyhole size={18} />
              No upcoming overs left in this innings.
            </div>
          ) : (
            <>
              <p className="prediction-question">
                How many runs will be scored?
              </p>

              <div className="prediction-options">
                {BUCKETS.map((bucket) => (
                  <button
                    type="button"
                    key={bucket}
                    className={`prediction-option ${
                      selectedBucket === bucket ? "selected" : ""
                    }`}
                    onClick={() => {
  setSelectedBucket(bucket);
  setMessage("");
}}
                    disabled={!canPredict || submitting}
                  >
                    <strong>{bucket}</strong>
                    <span>
                      {bucket === "0-5"
                        ? "Low scoring"
                        : bucket === "6-10"
                          ? "Medium scoring"
                          : "High scoring"}
                    </span>
                  </button>
                ))}
              </div>

              <button
                type="button"
                className="prediction-submit"
                onClick={submitPrediction}
                disabled={!selectedBucket || !canPredict || submitting}
              >
                {submitting ? "Submitting..." : "Submit Prediction"}
              </button>
            </>
          )}

          {message && (
            <div className={`prediction-message ${messageType}`}>
              {messageType === "error" ? (
                <AlertCircle size={17} />
              ) : (
                <CheckCircle2 size={17} />
              )}
              {message}
            </div>
          )}

          <div className="prediction-scoring">
            <strong>Points system</strong>
            <span>Exact bucket: 10 points</span>
            <span>Adjacent bucket: 3 points</span>
            <span>Wrong prediction: 0 points</span>
          </div>
        </div>

        <div className="prediction-card leaderboard-card">
          <div className="leaderboard-heading">
            <div>
              <span className="prediction-label">TOP FANS</span>
              <h3>Leaderboard</h3>
            </div>
            <Trophy size={25} />
          </div>

          {loading ? (
            <div className="prediction-loading">
              <RefreshCw className="prediction-spin" size={20} />
              Loading leaderboard...
            </div>
          ) : leaderboard.length === 0 ? (
            <div className="prediction-empty">
              No points yet. Be the first to predict!
            </div>
          ) : (
            <div className="leaderboard-list">
              {leaderboard.map((player, index) => (
                <div className="leaderboard-row" key={player.userId}>
                  <span className="leaderboard-rank">
                    #{player.rank || index + 1}
                  </span>

                  <div className="leaderboard-player">
                    <strong>{player.name}</strong>
                    <small>Cricket fan</small>
                  </div>

                  <strong className="leaderboard-points">
                    {player.totalPoints} pts
                  </strong>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="my-predictions-card">
        <div className="my-predictions-heading">
          <div>
            <span className="prediction-label">YOUR PERFORMANCE</span>
            <h3>My Predictions</h3>
          </div>
        </div>

        {!token ? (
          <p className="prediction-empty">
            Log in to see your prediction history.
          </p>
        ) : predictions.length === 0 ? (
          <p className="prediction-empty">
            You have not submitted any predictions yet.
          </p>
        ) : (
          <div className="my-predictions-list">
            {[...predictions]
              .sort(
                (a, b) =>
                  b.innings - a.innings || b.over - a.over
              )
              .slice(0, 8)
              .map((prediction) => (
                <div
                  className="my-prediction-row"
                  key={prediction._id}
                >
                  <span>
                    Innings {prediction.innings} · Over {prediction.over}
                  </span>
                  <strong>{prediction.bucket}</strong>
                  <span>
                    {prediction.status === "scored"
                      ? `${prediction.points} pts`
                      : "Pending"}
                  </span>
                </div>
              ))}
          </div>
        )}
      </div>
    </section>
  );
}