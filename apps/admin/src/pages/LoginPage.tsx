import { type FormEvent, useState } from "react";
import { api } from "../api";

export function LoginPage({ onSignedIn }: { onSignedIn: () => void }) {
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const requestCode = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    await api.auth["request-code"].$post({ json: { phone } }).catch(() => null);
    setBusy(false);
    setSent(true);
  };

  const verify = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await api.auth.verify
      .$post({ json: { phone, code } })
      .catch(() => null);
    setBusy(false);
    if (res?.ok) onSignedIn();
    else setError("That code didn't work. Check it, or ask for a new one.");
  };

  return (
    <main className="page narrow">
      <h1>🎅 Secret Santa</h1>
      {!sent ? (
        <form onSubmit={requestCode} className="stack">
          <label>
            Your phone number
            <input
              type="tel"
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="416 555 0123"
              required
            />
          </label>
          <button type="submit" disabled={busy}>
            Text me a code
          </button>
        </form>
      ) : (
        <form onSubmit={verify} className="stack">
          <p>
            If {phone} is in a Secret Santa, Santa just texted it a 6-digit
            code.
          </p>
          <label>
            Code
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              maxLength={6}
              required
            />
          </label>
          {error && <p className="error">{error}</p>}
          <button type="submit" disabled={busy}>
            Sign in
          </button>
          <button
            type="button"
            className="link"
            onClick={() => {
              setSent(false);
              setCode("");
            }}
          >
            Use a different number
          </button>
        </form>
      )}
    </main>
  );
}
