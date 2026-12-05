import { useState, type FormEvent } from "react";
import { ArrowRight, Eye, EyeOff, Mail, Sparkles } from "lucide-react";
import { Button } from "./components/ui/button";
import { Card } from "./components/ui/card";
import { Input } from "./components/ui/input";

export default function App() {
  const [showPassword, setShowPassword] = useState(false);
  const [notice, setNotice] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("Preview only: connect an authentication provider before using real accounts.");
  }

  return (
    <main className="page-shell">
      <div className="ambient ambient-one" aria-hidden="true" />
      <div className="ambient ambient-two" aria-hidden="true" />

      <header className="topbar">
        <a className="wordmark" href="/" aria-label="ITC and Zepto workspace home">
          <span className="brand-mark" aria-hidden="true">i</span>
          <span>ITC <span className="wordmark-divider">×</span> Zepto</span>
        </a>
        <span className="topbar-note"><span className="status-dot" /> Workspace access</span>
      </header>

      <div className="content-wrap">
        <div className="welcome-copy">
          <div className="eyebrow"><Sparkles size={15} strokeWidth={1.8} /> CAMPAIGN WORKSPACE</div>
          <h1>Everything in<br /><span>good company.</span></h1>
          <p>Sign in to continue to your ITC × Zepto workspace and pick up where your team left off.</p>
          <div className="welcome-footnote">
            <span className="footnote-line" />
            <span>One place for your team’s work.</span>
          </div>
        </div>

        <Card className="auth-panel">
          <div className="card-topline">
            <div className="mini-mark" aria-hidden="true">i</div>
            <span className="preview-badge">PREVIEW</span>
          </div>
          <div className="card-heading">
            <p className="card-kicker">WELCOME BACK</p>
            <h2>Sign in to your account</h2>
            <p className="card-description">Enter your details below to access your workspace.</p>
          </div>

          <form className="login-form" onSubmit={handleSubmit}>
            <label className="field-label" htmlFor="email">Work email</label>
            <div className="input-wrap">
              <Mail className="input-icon" size={17} aria-hidden="true" />
              <Input
                id="email"
                name="email"
                type="email"
                placeholder="you@company.com"
                autoComplete="username"
                aria-label="Work email"
                required
              />
            </div>

            <div className="password-label-row">
              <label className="field-label" htmlFor="password">Password</label>
              <button
                className="forgot-link"
                type="button"
                onClick={() => setNotice("Password recovery is not connected in this preview.")}
              >
                Forgot password?
              </button>
            </div>
            <div className="input-wrap">
              <Input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                placeholder="Enter your password"
                autoComplete="current-password"
                aria-label="Password"
                required
              />
              <button
                className="password-toggle"
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>

            <Button className="submit-button" type="submit">
              <span>Sign in</span><ArrowRight size={17} aria-hidden="true" />
            </Button>
            <p className="form-notice" role="status" aria-live="polite">{notice}</p>
          </form>

          <div className="card-footer">
            <span className="footer-rule" />
            <p>Need access? Ask your workspace administrator.</p>
          </div>
        </Card>
      </div>

      <footer className="page-footer">
        <span>© {new Date().getFullYear()} ITC × Zepto Workspace</span>
        <span className="demo-warning">Authentication is not configured. Do not enter real credentials.</span>
      </footer>
    </main>
  );
}
