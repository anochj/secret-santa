import { useCallback, useEffect, useState } from "react";
import { api, type Me } from "./api";
import { EventPage } from "./pages/EventPage";
import { EventsPage } from "./pages/EventsPage";
import { LoginPage } from "./pages/LoginPage";

/** `#/events/3` → 3. Hash routing keeps the API serving one static page. */
function readRoute(): number | null {
  const match = /^#\/events\/(\d+)/.exec(window.location.hash);
  return match ? Number(match[1]) : null;
}

function useRoute(): number | null {
  const [eventId, setEventId] = useState(readRoute);
  useEffect(() => {
    const onChange = () => setEventId(readRoute());
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return eventId;
}

export function App() {
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const eventId = useRoute();

  const loadMe = useCallback(async () => {
    const res = await api.auth.me.$get().catch(() => null);
    setMe(res?.ok ? await res.json() : null);
  }, []);
  useEffect(() => {
    void loadMe();
  }, [loadMe]);

  const logout = async () => {
    await api.auth.logout.$post();
    window.location.hash = "";
    setMe(null);
  };

  if (me === undefined) return <main className="page">Loading…</main>;
  if (me === null) return <LoginPage onSignedIn={loadMe} />;

  const manages = me.superadmin || me.organizerEventIds.length > 0;
  return (
    <main className="page">
      <header className="top">
        <a href="#/" className="brand">
          🎅 Secret Santa
        </a>
        <button type="button" className="link" onClick={logout}>
          Sign out
        </button>
      </header>
      {!manages ? (
        <p>
          Your participant page is coming soon. Santa will call or text you.
        </p>
      ) : eventId === null ? (
        <EventsPage me={me} />
      ) : (
        <EventPage eventId={eventId} me={me} />
      )}
    </main>
  );
}
