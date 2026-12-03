import { type FormEvent, useState } from "react";
import { Hint, LogoMark } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
    <main className="grid min-h-dvh place-items-center bg-ground px-6 py-10">
      <div className="flex w-full max-w-[380px] flex-col gap-6">
        <div className="flex items-center gap-3">
          <LogoMark className="size-10 rounded-[11px] [&>svg]:size-[22px]" />
          <h1 className="text-[26px] font-bold">Secret Santa</h1>
        </div>
        {!sent ? (
          <form onSubmit={requestCode} className="flex flex-col gap-3.5">
            <Label>
              Your phone number
              <Input
                type="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="416 555 0123"
                required
              />
            </Label>
            <Button type="submit" size="lg" disabled={busy}>
              Text me a code
            </Button>
          </form>
        ) : (
          <form onSubmit={verify} className="flex flex-col gap-3.5">
            <Hint>
              If {phone} is in a Secret Santa, Santa just texted it a 6-digit
              code.
            </Hint>
            <Label>
              Code
              <Input
                inputMode="numeric"
                autoComplete="one-time-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                maxLength={6}
                required
                className="h-13 text-center text-2xl tracking-[0.35em] tabular-nums"
              />
            </Label>
            {error && (
              <p
                className="text-sm font-semibold text-destructive"
                role="alert"
              >
                {error}
              </p>
            )}
            <Button type="submit" size="lg" disabled={busy}>
              Sign in
            </Button>
            <Button
              type="button"
              variant="text"
              onClick={() => {
                setSent(false);
                setCode("");
              }}
            >
              Use a different number
            </Button>
          </form>
        )}
      </div>
    </main>
  );
}
