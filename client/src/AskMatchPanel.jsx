import { useState } from "react";
import { Sparkles, Send, AlertTriangle } from "lucide-react";
import "./AskMatchPanel.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

const QUICK_QUESTIONS = [
  "Who is the top scorer?",
  "Who has the most wickets?",
  "What is the current score and run rate?",
  "How many extras have been bowled?"
];

export default function AskMatchPanel({ matchId }) {
  const [question, setQuestion] = useState("");
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const askQuestion = async (qText) => {
    const trimmed = qText.trim();
    if (!trimmed || loading || !matchId) return;

    try {
      setLoading(true);
      setError("");

      const response = await fetch(`${API_URL}/matches/${matchId}/ask`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ question: trimmed })
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Unable to answer question");
      }

      setHistory((prev) => [
        {
          id: Date.now(),
          question: trimmed,
          answer: data.answer
        },
        ...prev
      ].slice(0, 10));

      setQuestion("");
    } catch (err) {
      setError(err.message || "Failed to query match AI");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    askQuestion(question);
  };

  return (
    <section className="ask-panel" aria-labelledby="ask-match-heading">
      <div className="panel-header">
        <div>
          <div className="panel-kicker">GROUNDED MATCH AI</div>
          <h2 id="ask-match-heading">Ask the Match</h2>
        </div>
        <span className="panel-badge">
          <Sparkles size={14} aria-hidden="true" />
          Data-Grounded
        </span>
      </div>

      <p className="ask-subtitle">
        Answers strictly from recorded ball-by-ball data. Never invents stats.
      </p>

      <div className="ask-chips" role="group" aria-label="Suggested match questions">
        {QUICK_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            className="ask-chip"
            onClick={() => askQuestion(q)}
            disabled={loading}
          >
            {q}
          </button>
        ))}
      </div>

      <form className="ask-form" onSubmit={handleSubmit}>
        <label htmlFor="ask-match-input" className="sr-only">
          Ask a question about the match
        </label>
        <input
          id="ask-match-input"
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask e.g. Who is the top scorer?"
          disabled={loading}
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          aria-label="Ask match AI"
        >
          <Send size={16} aria-hidden="true" />
          <span>{loading ? "Asking..." : "Ask"}</span>
        </button>
      </form>

      {error && (
        <div className="panel-error" role="alert">
          <AlertTriangle size={15} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <div className="ask-history" aria-live="polite">
        {history.length === 0 ? (
          <div className="panel-empty">
            <Sparkles size={22} aria-hidden="true" />
            <p>Ask any question about scores, batters, bowlers, or overs.</p>
          </div>
        ) : (
          history.map((item) => (
            <div className="ask-item" key={item.id}>
              <div className="ask-q">Q: {item.question}</div>
              <div className="ask-a">{item.answer}</div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
