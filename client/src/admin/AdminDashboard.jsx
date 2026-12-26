import React, { useEffect, useState } from "react";
import "./AdminDashboard.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

const AdminDashboard = ({ user, onLogout }) => {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [simulatingId, setSimulatingId] = useState("");
  const [simStatus, setSimStatus] = useState("");

  const fetchMatches = async () => {
    try {
      const response = await fetch(`${API_URL}/matches`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to load matches");
      }

      setMatches(data.matches || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMatches();
  }, []);

  const handleSimulateBall = async (matchId) => {
    const token = localStorage.getItem("krikbuzz_token");
    try {
      setSimulatingId(matchId);
      setSimStatus("");
      const response = await fetch(`${API_URL}/matches/${matchId}/simulate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        }
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Simulation failed");
      }
      setSimStatus(
        `Simulated Ball #${data.ball?.seq}: ${data.score?.runs}/${data.score?.wickets} (${data.score?.overs})`
      );
      await fetchMatches();
    } catch (err) {
      setError(err.message);
    } finally {
      setSimulatingId("");
    }
  };

  const liveMatches = matches.filter(
    (match) => match.status === "live"
  );

  const completedMatches = matches.filter(
    (match) => match.status === "completed"
  );

  return (
    <div className="admin-dashboard">
      <header className="admin-header">
        <h2>Krikbuzz Live Admin</h2>

        <div>
          <span>{user?.name || "Admin"}</span>
          <button onClick={onLogout}>Logout</button>
        </div>
      </header>

      <main className="admin-content">
        <h1>Dashboard Overview</h1>
        <p>Welcome back, {user?.name || "Admin"}!</p>

        <section className="admin-stats">
          <div className="admin-card">
            <h3>Total Matches</h3>
            <h2>{matches.length}</h2>
          </div>

          <div className="admin-card">
            <h3>Live Matches</h3>
            <h2>{liveMatches.length}</h2>
          </div>

          <div className="admin-card">
            <h3>Completed Matches</h3>
            <h2>{completedMatches.length}</h2>
          </div>
        </section>

        <section className="admin-matches">
          <h2>Match Management</h2>

          {loading && <p>Loading matches...</p>}
          {error && <p className="admin-error">{error}</p>}
          {simStatus && <p style={{ color: "#4ade80", marginBottom: 12 }}>{simStatus}</p>}

          {!loading && !error && matches.length === 0 && (
            <p>No matches found.</p>
          )}

          {matches.map((match) => {
            const innings = match.innings?.[match.currentInnings - 1];

            return (
              <div className="admin-match" key={match._id}>
                <div>
                  <h3>
                    {match.teamA} vs {match.teamB}
                  </h3>
                  <p>{match.venue}</p>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                  <div>
                    <strong>
                      {innings
                        ? `${innings.runs}/${innings.wickets}`
                        : "0/0"}
                    </strong>
                    <p>{match.status}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSimulateBall(match._id)}
                    disabled={simulatingId === match._id}
                    style={{
                      padding: "8px 14px",
                      borderRadius: 8,
                      border: "none",
                      background: "#22c55e",
                      color: "#052e16",
                      fontWeight: 700,
                      cursor: "pointer"
                    }}
                  >
                    {simulatingId === match._id ? "Simulating..." : "Simulate Ball"}
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      </main>
    </div>
  );
};

export default AdminDashboard;