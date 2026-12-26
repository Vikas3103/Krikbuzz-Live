
import { useState } from "react";
import {
  Activity,
  Eye,
  EyeOff,
  Mail,
  LockKeyhole,
  User,
  ArrowRight,
  ShieldCheck
} from "lucide-react";
import "./Auth.css";

const API_URL =
  import.meta.env.VITE_API_URL || "http://localhost:5000/api";

function Auth({ onAuthSuccess }) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const isSignup = mode === "signup";

  const switchMode = () => {
    setMode(isSignup ? "login" : "signup");
    setError("");
    setSuccess("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (isSignup && !name.trim()) {
      setError("Please enter your full name.");
      return;
    }

    if (!email.trim() || !password) {
      setError("Please enter your email and password.");
      return;
    }

    if (isSignup && password.length < 8) {
      setError("Password must contain at least 8 characters.");
      return;
    }

    try {
      setLoading(true);

      const endpoint = isSignup ? "signup" : "login";

      const response = await fetch(
        `${API_URL}/auth/${endpoint}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify(
            isSignup
              ? {
                  name: name.trim(),
                  email: email.trim(),
                  password
                }
              : {
                  email: email.trim(),
                  password
                }
          )
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || data.error || "Authentication failed."
        );
      }

      if (!data.token || !data.user) {
        throw new Error("Invalid authentication response from server.");
      }

      // Store authentication information.
      localStorage.setItem("krikbuzz_token", data.token);
      localStorage.setItem(
        "krikbuzz_user",
        JSON.stringify(data.user)
      );

      setSuccess("Authentication successful!");

      onAuthSuccess(data.user);

    } catch (err) {
      setError(
        err.message || "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">

      {/* LEFT BRAND SECTION */}
      <div className="auth-brand-section">

        <a href="/" className="auth-brand">
          <div className="auth-brand-icon">
            <Activity size={26} />
          </div>

          <div>
            <h2>KRIKBUZZ <span>LIVE</span></h2>
            <small>THE GAME NEVER STOPS</small>
          </div>
        </a>

        <div className="auth-hero">
          <div className="auth-live-label">
            <span className="auth-pulse" />
            WELCOME TO THE GAME
          </div>

          <h1>
            FEEL THE
            <br />
            <span>CRICKET.</span>
            <br />
            LIVE IT.
          </h1>

          <p>
            Every delivery matters. Every moment counts.
            Join the ultimate live cricket experience.
          </p>

          <div className="auth-features">
            <div>
              <Activity size={18} />
              <span>Live Scores</span>
            </div>

            <div>
              <ShieldCheck size={18} />
              <span>Fan Community</span>
            </div>

            <div>
              <ArrowRight size={18} />
              <span>AI Insights</span>
            </div>
          </div>
        </div>

        <div className="auth-brand-footer">
          © 2026 KRIKBUZZ LIVE · BUILT FOR CRICKET FANS
        </div>

      </div>

      {/* RIGHT FORM SECTION */}
      <div className="auth-form-section">

        <div className="auth-form-wrapper">

          <div className="auth-mobile-logo">
            <Activity size={28} />
            <strong>KRIKBUZZ <span>LIVE</span></strong>
          </div>

          <div className="auth-form-heading">
            <div className="auth-kicker">
              {isSignup ? "JOIN THE COMMUNITY" : "WELCOME BACK"}
            </div>

            <h2>
              {isSignup ? "Create account" : "Welcome back!"}
            </h2>

            <p>
              {isSignup
                ? "Create your account and experience cricket like never before."
                : "Sign in to continue your cricket experience."}
            </p>
          </div>

          <div className="auth-tabs">
            <button
              type="button"
              className={!isSignup ? "selected" : ""}
              onClick={() => {
                setMode("login");
                setError("");
                setSuccess("");
              }}
            >
              Login
            </button>

            <button
              type="button"
              className={isSignup ? "selected" : ""}
              onClick={() => {
                setMode("signup");
                setError("");
                setSuccess("");
              }}
            >
              Sign Up
            </button>
          </div>

          <form onSubmit={handleSubmit} className="auth-form">

            {isSignup && (
              <div className="auth-input-group">
                <label htmlFor="auth-name">FULL NAME</label>

                <div className="auth-input-wrap">
                  <User size={18} />

                  <input
                    id="auth-name"
                    type="text"
                    placeholder="Enter your full name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                    required
                  />
                </div>
              </div>
            )}

            <div className="auth-input-group">
              <label htmlFor="auth-email">EMAIL ADDRESS</label>

              <div className="auth-input-wrap">
                <Mail size={18} />

                <input
                  id="auth-email"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  required
                />
              </div>
            </div>

            <div className="auth-input-group">
              <label htmlFor="auth-password">PASSWORD</label>

              <div className="auth-input-wrap">
                <LockKeyhole size={18} />

                <input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={
                    isSignup ? "new-password" : "current-password"
                  }
                  required
                />

                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={
                    showPassword ? "Hide password" : "Show password"
                  }
                >
                  {showPassword
                    ? <EyeOff size={18} />
                    : <Eye size={18} />
                  }
                </button>
              </div>
            </div>

            {error && (
              <div className="auth-message auth-error" role="alert">
                {error}
              </div>
            )}

            {success && (
              <div className="auth-message auth-success" role="status">
                {success}
              </div>
            )}

            <button
              type="submit"
              className="auth-submit"
              disabled={loading}
            >
              {loading
                ? "PLEASE WAIT..."
                : isSignup
                  ? "CREATE ACCOUNT"
                  : "LOGIN TO YOUR ACCOUNT"
              }

              {!loading && <ArrowRight size={19} />}
            </button>

          </form>

          <div className="auth-switch">
            {isSignup
              ? "Already have an account?"
              : "Don't have an account?"
            }

            <button type="button" onClick={switchMode}>
              {isSignup ? "Login" : "Create account"}
            </button>
          </div>

          <div className="auth-security">
            <ShieldCheck size={15} />
            Your account is protected by secure authentication.
          </div>

        </div>

      </div>

    </div>
  );
}

export default Auth;
