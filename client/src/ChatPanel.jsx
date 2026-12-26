import { useEffect, useRef, useState } from "react";
import { MessageSquare, Send, AlertTriangle, ShieldCheck } from "lucide-react";
import "./ChatPanel.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

export default function ChatPanel({
  matchId,
  liveMessages = [],
  onMessageSent
}) {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const listRef = useRef(null);

  const token = localStorage.getItem("krikbuzz_token");

  useEffect(() => {
    if (!matchId) return;
    let cancelled = false;

    const loadChat = async () => {
      try {
        setLoading(true);
        setError("");
        const response = await fetch(`${API_URL}/matches/${matchId}/chat`);
        if (!response.ok) {
          throw new Error("Unable to load fan chat");
        }
        const data = await response.json();
        if (!cancelled) {
          setMessages(Array.isArray(data.messages) ? data.messages : []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Unable to load fan chat");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadChat();
    return () => {
      cancelled = true;
    };
  }, [matchId]);

  useEffect(() => {
    if (liveMessages.length === 0) return;
    setMessages((prev) => {
      const seen = new Set(prev.map((m) => String(m._id)));
      const additions = liveMessages.filter((m) => !seen.has(String(m._id)));
      if (additions.length === 0) return prev;
      return [...prev, ...additions].slice(-60);
    });
  }, [liveMessages]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages.length]);

  const handleSend = async (event) => {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || sending || !matchId) return;

    try {
      setSending(true);
      setError("");

      const response = await fetch(`${API_URL}/matches/${matchId}/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ text: trimmed })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not send message");
      }

      if (data.message) {
        setMessages((prev) => {
          if (prev.some((m) => String(m._id) === String(data.message._id))) {
            return prev;
          }
          return [...prev, data.message].slice(-60);
        });
        if (onMessageSent) onMessageSent(data.message);
      }

      setText("");
    } catch (err) {
      setError(err.message || "Failed to send message");
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="chat-panel" aria-labelledby="fan-chat-heading">
      <div className="panel-header">
        <div>
          <div className="panel-kicker">LIVE COMMUNITY</div>
          <h2 id="fan-chat-heading">Fan Chat</h2>
        </div>
        <span className="panel-badge" title="Protected by AI moderation">
          <ShieldCheck size={14} aria-hidden="true" />
          AI Moderated
        </span>
      </div>

      <div
        className="chat-messages"
        ref={listRef}
        role="log"
        aria-live="polite"
        aria-label="Live fan chat messages"
      >
        {loading ? (
          <p className="panel-muted">Loading fan chat...</p>
        ) : messages.length === 0 ? (
          <div className="panel-empty">
            <MessageSquare size={24} aria-hidden="true" />
            <p>No messages yet. Start the match banter!</p>
          </div>
        ) : (
          messages.map((msg) => (
            <div className="chat-item" key={msg._id || `${msg.userName}-${msg.createdAt}`}>
              <div className="chat-meta">
                <strong className="chat-author">{msg.userName || "Fan"}</strong>
                <span className="chat-time">
                  {msg.createdAt
                    ? new Date(msg.createdAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit"
                      })
                    : ""}
                </span>
              </div>
              <p className="chat-text">{msg.text}</p>
            </div>
          ))
        )}
      </div>

      {error && (
        <div className="panel-error" role="alert">
          <AlertTriangle size={15} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <form className="chat-form" onSubmit={handleSend}>
        <label htmlFor="fan-chat-input" className="sr-only">
          Send a chat message
        </label>
        <input
          id="fan-chat-input"
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={
            token ? "Say something about the match..." : "Log in to chat"
          }
          maxLength={500}
          disabled={!token || sending}
        />
        <button
          type="submit"
          disabled={!token || sending || !text.trim()}
          aria-label="Send chat message"
        >
          <Send size={16} aria-hidden="true" />
          <span>{sending ? "Sending" : "Send"}</span>
        </button>
      </form>
    </section>
  );
}
