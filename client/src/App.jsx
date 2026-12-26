import Auth from "./Auth.jsx";
import PredictionPanel from "./PredictionPanel.jsx";
import ChatPanel from "./ChatPanel.jsx";
import AskMatchPanel from "./AskMatchPanel.jsx";
import { useEffect, useRef, useState } from "react";
import {
  Activity,
  Trophy,
  Radio,
  CircleDot,
  RefreshCw,
  Wifi,
  WifiOff,
  Zap,
  Clock3,
  Target
} from "lucide-react";
import AdminDashboard from "./admin/AdminDashboard.jsx";

const API_URL =
  import.meta.env.VITE_API_URL || "http://localhost:5000/api";

const WS_URL =
  import.meta.env.VITE_WS_URL || "ws://localhost:5000/ws";

function App() {

  const [match, setMatch] = useState(null);
  const [balls, setBalls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(false);
  const [lastSeq, setLastSeq] = useState(0);
  const [liveChatMessages, setLiveChatMessages] = useState([]);
  const [inningsSummary, setInningsSummary] = useState(null);

  // Keep the latest sequence without reconnecting on every ball.
  const lastSeqRef = useRef(0);

  const [authUser, setAuthUser] = useState(() => {
  try {
    const savedUser = localStorage.getItem("krikbuzz_user");
    return savedUser ? JSON.parse(savedUser) : null;
  } catch {
    return null;
  }
});

  // STEP 1: Load match and historical balls.
  useEffect(() => {
    let cancelled = false;

    async function loadMatch() {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(`${API_URL}/matches/demo`);

        if (!response.ok) {
          throw new Error(`Match request failed: ${response.status}`);
        }

        const data = await response.json();
        const matchData = data.match || data;

        if (cancelled) return;

        if (!matchData) {
          throw new Error("Demo match was not found.");
        }

        setMatch(matchData);

        const ballResponse = await fetch(
          `${API_URL}/matches/demo/balls?since=0`
        );

        if (!ballResponse.ok) {
          throw new Error(
            `Ball history request failed: ${ballResponse.status}`
          );
        }

        const ballData = await ballResponse.json();
        const history = Array.isArray(ballData.balls)
          ? ballData.balls
          : [];

        if (cancelled) return;

        const orderedBalls = [...history].sort(
          (a, b) => b.seq - a.seq
        );

        setBalls(orderedBalls.slice(0, 50));

        // Save the last historical sequence.
        const highestSeq = history.reduce(
          (max, ball) => Math.max(max, Number(ball.seq) || 0),
          0
        );

        lastSeqRef.current = highestSeq;
        setLastSeq(highestSeq);

      } catch (err) {
        console.error("Match loading error:", err);

        if (!cancelled) {
          setError(err.message || "Unable to load match.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadMatch();

    return () => {
      cancelled = true;
    };
  }, []);

  // STEP 2: Connect to live WebSocket.
  useEffect(() => {
    if (!match || loading || error) return;

    let socket;
    let reconnectTimer;
    let stopped = false;

    const connect = () => {
      if (stopped) return;

      const socketUrl =
        `${WS_URL}?matchId=demo&since=${lastSeqRef.current}`;

      socket = new WebSocket(socketUrl);

      socket.onopen = () => {
        console.log("Krikbuzz WebSocket connected");
        setConnected(true);
      };

      // STEP 3: Receive live balls.
      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);

          if (message.type === "chat" && message.message) {
            setLiveChatMessages((prev) => [...prev, message.message].slice(-60));
            return;
          }

          if (message.type === "commentary" && message.seq && message.commentary) {
            setBalls((prev) =>
              prev.map((b) =>
                Number(b.seq) === Number(message.seq)
                  ? { ...b, commentary: message.commentary }
                  : b
              )
            );
            return;
          }

          if (message.type === "innings_summary") {
            setInningsSummary(message);
            return;
          }

          if (message.type !== "ball" || !message.ball) {
            return;
          }

          // Ignore already received deliveries.
          if (Number(message.seq) <= lastSeqRef.current) {
            return;
          }

          // Update sequence immediately.
          lastSeqRef.current = Number(message.seq);
          setLastSeq(Number(message.seq));

          // Update commentary feed.
          setBalls((previous) => {
            if (
              previous.some(
                (ball) => Number(ball.seq) === Number(message.seq)
              )
            ) {
              return previous;
            }

            return [message.ball, ...previous].slice(0, 50);
          });

          // Update scoreboard using the new delivery.
          setMatch((previous) => {
            if (!previous) return previous;

            const ball = message.ball;
            const inningsIndex = Number(ball.innings || 1) - 1;

            const innings = [...(previous.innings || [])];

            const current = {
              ...(innings[inningsIndex] || {
                battingTeam:
                  inningsIndex === 0
                    ? previous.teamA
                    : previous.teamB,
                bowlingTeam:
                  inningsIndex === 0
                    ? previous.teamB
                    : previous.teamA,
                runs: 0,
                wickets: 0,
                legalBalls: 0,
                runRate: 0
              })
            };

            current.runs =
              Number(current.runs || 0) +
              Number(ball.totalRuns ?? ball.runs ?? 0);

            if (ball.isWicket) {
              current.wickets = Number(current.wickets || 0) + 1;
            }

            if (ball.isLegal) {
              current.legalBalls =
                Number(current.legalBalls || 0) + 1;
            }

            const legalBalls = Number(current.legalBalls || 0);

            current.runRate = legalBalls
              ? Number(
                  (
                    current.runs /
                    (legalBalls / 6)
                  ).toFixed(2)
                )
              : 0;

            innings[inningsIndex] = current;

            return {
              ...previous,
              innings
            };
          });

        } catch (err) {
          console.error("WebSocket message error:", err);
        }
      };

      socket.onclose = () => {
        setConnected(false);

        if (!stopped) {
          console.log("WebSocket disconnected. Reconnecting...");

          reconnectTimer = setTimeout(connect, 2000);
        }
      };

      socket.onerror = (err) => {
        console.error("WebSocket error:", err);
        socket.close();
      };
    };

    connect();

    return () => {
      stopped = true;
      clearTimeout(reconnectTimer);

      if (socket) {
        socket.close();
      }
    };
  }, [match?._id, loading, error]);

  // Current innings.
  const currentInnings =
    match?.innings?.[(match?.currentInnings || 1) - 1];

  // Convert legal balls into cricket overs.
  const formatOvers = (legalBalls = 0) => {
    const ballsCount = Number(legalBalls || 0);

    return `${Math.floor(ballsCount / 6)}.${ballsCount % 6}`;
  };

  // Ball result.
  const getBallLabel = (ball) => {
    if (ball.isWicket) return "W";
    if (ball.extraType === "wide") return "WD";
    if (ball.extraType === "no-ball") return "NB";
    if (ball.extraType === "bye") return `${ball.extras || 0}B`;
    if (ball.extraType === "leg-bye") {
      return `${ball.extras || 0}LB`;
    }

    return String(ball.runs ?? 0);
  };

  // Ball result styling.
  const getBallColor = (ball) => {
    if (ball.isWicket) return "wicket";

    const runs = Number(ball.totalRuns ?? ball.runs ?? 0);

    if (runs === 6 && ball.isLegal) return "six";
    if (runs === 4 && ball.isLegal) return "four";

    return "normal";
  };

  // LOADING SCREEN.

 // AUTHENTICATION SCREEN
if (!authUser) {
  return <Auth onAuthSuccess={setAuthUser} />;
}

// ADMIN DASHBOARD
if (authUser.role === "admin") {
  return (
    <AdminDashboard
      user={authUser}
      onLogout={() => setAuthUser(null)}
    />
  );
}
  if (loading) {
    return (
      <div className="screen-center">
        <RefreshCw className="spin" size={30} />
        <h2>Loading Krikbuzz Live...</h2>
        <p>Please wait while we load the match.</p>
      </div>
    );
  }

  // ERROR SCREEN.
  if (error || !match) {
    return (
      <div className="screen-center">
        <Activity size={35} />

        <h2>Unable to load match</h2>

        <p>{error || "Demo match not found."}</p>

        <button
          className="retry-btn"
          onClick={() => window.location.reload()}
        >
          Try Again
        </button>

        <p className="hint">
          Make sure your backend is running on port 5000.
        </p>
      </div>
    );
  }

  // MAIN DASHBOARD.
  return (
    <div className="app-shell">

      {/* NAVBAR */}
      <header className="navbar">
        <a className="brand" href="#home">
          <div className="brand-icon">
            <Activity size={23} />
          </div>

          <div>
            <h1>
              KRIKBUZZ <span>LIVE</span>
            </h1>
            <small>THE GAME NEVER STOPS</small>
          </div>
        </a>

        <nav className="nav-links">
          <a className="active" href="#home">Home</a>
          <a href="#live">Live Matches</a>
          <a href="#commentary">Commentary</a>
        </nav>

        <div className="nav-status">
          <span className={`status-dot ${connected ? "online" : ""}`} />
          {connected ? "LIVE CONNECTED" : "CONNECTING"}
        </div>

        <button
  type="button"
  className="auth-logout-btn"
  onClick={() => {
    localStorage.removeItem("krikbuzz_token");
    localStorage.removeItem("krikbuzz_user");
    setAuthUser(null);
  }}
>
  Logout
</button>

      </header>

      <main className="main-container" id="home">

        {/* HERO SECTION */}
        <section className="hero-section">
          <div>
            <div className="eyebrow">
              <span className="live-pulse" />
              YOUR HOME FOR LIVE CRICKET
            </div>

            <h2>
              EVERY BALL.
              <br />
              <span>EVERY MOMENT.</span>
            </h2>

            <p>
              Real-time scores, match insights and cricket
              action — all in one place.
            </p>
          </div>

          <div className="hero-decoration">
            <div className="hero-ball">
              <CircleDot size={75} strokeWidth={1.1} />
            </div>

            <span>CRICKET IS LIFE.</span>
          </div>
        </section>

        {/* MATCH HEADING */}
        <section className="section-heading" id="live">
          <div>
            <div className="section-kicker">MATCH CENTRE</div>
            <h2>Live Match</h2>
          </div>

          <div className="live-badge">
            <span className="live-pulse" />
            LIVE
          </div>
        </section>

        {/* SCORECARD */}
        <section className="score-card">

          <div className="match-top">
            <div className="match-label">
              <Trophy size={16} />
              INTERNATIONAL T20 · DEMO MATCH
            </div>

            <span className="match-live">
              <span className="live-pulse" />
              IN PROGRESS
            </span>
          </div>

          <div className="teams-container">

            <div className="team">
              <div className="team-flag india">IND</div>
              <h3>{match.teamA || "India"}</h3>
              <small>HOME TEAM</small>
            </div>

            <div className="score-display">
              <div className="score-number">
                {currentInnings?.runs ?? 0}
                <span>/</span>
                {currentInnings?.wickets ?? 0}
              </div>

              <div className="overs-display">
                {formatOvers(currentInnings?.legalBalls)}
                {" "}OVERS
              </div>

              <div className="vs-divider">VS</div>
            </div>

            <div className="team">
              <div className="team-flag australia">AUS</div>
              <h3>{match.teamB || "Australia"}</h3>
              <small>AWAY TEAM</small>
            </div>

          </div>

          <div className="match-details">
            <span>
              <Activity size={15} />
              {currentInnings?.battingTeam || match.teamA} batting
            </span>

            <span>
              <Target size={15} />
              {match.totalOvers || 20} Overs
            </span>

            <span>
              <Radio size={15} />
              {match.venue || "Cricket Ground"}
            </span>
          </div>

          {/* STATISTICS */}
          <div className="stats-grid">

            <div className="stat-box">
              <span>RUN RATE</span>
              <strong>
                {Number(currentInnings?.runRate || 0).toFixed(2)}
              </strong>
              <small>Runs per over</small>
            </div>

            <div className="stat-box">
              <span>WICKETS</span>
              <strong>
                {currentInnings?.wickets ?? 0}/10
              </strong>
              <small>Wickets fallen</small>
            </div>

            <div className="stat-box">
              <span>LEGAL BALLS</span>
              <strong>
                {currentInnings?.legalBalls ?? 0}
              </strong>
              <small>Deliveries bowled</small>
            </div>

          </div>
        </section>

        {/* BALL BY BALL COMMENTARY */}

                {/* PREDICTIONS AND LEADERBOARD */}
        <PredictionPanel
          match={match}
          currentInnings={currentInnings}
          balls={balls}
        />

        {/* G2: AI INNINGS SUMMARY */}
        {inningsSummary && (
          <section className="summary-card" aria-label="AI Innings Summary">
            <div className="panel-kicker">
              INNINGS {inningsSummary.innings} SUMMARY · {inningsSummary.battingTeam} ({inningsSummary.runs}/{inningsSummary.wickets})
            </div>
            <h3>{inningsSummary.summary}</h3>
            {Array.isArray(inningsSummary.highlights) && inningsSummary.highlights.length > 0 && (
              <ul className="summary-highlights">
                {inningsSummary.highlights.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            )}
          </section>
        )}

        {/* FAN CHAT & ASK THE MATCH */}
        <section className="community-grid" aria-label="Fan Chat and Match AI">
          <ChatPanel
            matchId={match._id}
            liveMessages={liveChatMessages}
          />
          <AskMatchPanel matchId={match._id} />
        </section>

        <section className="commentary-section" id="commentary">

          <div className="commentary-heading">
            <div>
              <div className="section-kicker">FOLLOW THE ACTION</div>
              <h2>Ball by Ball</h2>
            </div>

            <div className="connection-label">
              {connected ? (
                <>
                  <Wifi size={16} />
                  Live updates
                </>
              ) : (
                <>
                  <WifiOff size={16} />
                  Reconnecting
                </>
              )}
            </div>
          </div>

          <div className="commentary-card">

            <div className="commentary-top">
              <span>DELIVERY FEED</span>
              <span>
                {balls.length} DELIVERIES LOADED
              </span>
            </div>

            {balls.length === 0 ? (
              <div className="empty-state">
                <Clock3 size={30} />
                <p>Waiting for the first delivery...</p>
              </div>
            ) : (
              <div className="ball-list">
                {balls.map((ball) => (
                  <div className="ball-row" key={ball.seq}>

                    <div className="ball-over">
                      {ball.over ?? 0}.{ball.deliveryNumber ?? 0}
                    </div>

                    <div className={`ball-result ${getBallColor(ball)}`}>
                      {getBallLabel(ball)}
                    </div>

                    <div className="ball-info">
                      <strong>
                        {ball.commentary || "Delivery recorded"}
                      </strong>

                      <small>
                        {ball.batsman || "Batsman"}
                        {" · "}
                        {ball.bowler || "Bowler"}
                      </small>
                    </div>

                    <div className="ball-total">
                      +{ball.totalRuns ?? ball.runs ?? 0}
                    </div>

                  </div>
                ))}
              </div>
            )}

          </div>
        </section>

        {/* FOOTER */}
        <footer className="footer">
          <div className="footer-brand">
            <Zap size={17} />
            KRIKBUZZ LIVE
          </div>

          <p>
            Built for cricket fans. Powered by real-time technology.
          </p>

          <span>© 2026 Krikbuzz Live</span>
        </footer>

      </main>
    </div>
  );
}

export default App;
