import { useCallback, useEffect, useState } from "react";
import { api, type Me } from "./api";
import { EventPage } from "./pages/EventPage";
import { EventsPage } from "./pages/EventsPage";
import { LoginPage } from "./pages/LoginPage";
import { MyPage } from "./pages/MyPage";

type Route =
  | { page: "events" }
  | { page: "event"; id: number }
  | { page: "me" };

/** Hash routes (`#/`, `#/events/3`, `#/me`) keep the API serving one static page. */
function readRoute(): Route {
  const event = /^#\/events\/(\d+)/.exec(window.location.hash);
  if (event) return { page: "event", id: Number(event[1]) };
  if (window.location.hash.startsWith("#/me")) return { page: "me" };
  return { page: "events" };
}

function useRoute(): Route {
  const [route, setRoute] = useState(readRoute);
  useEffect(() => {
    const onChange = () => setRoute(readRoute());
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return route;
}

export function App() {
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const route = useRoute();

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
  // Participants who don't organize only ever see their own page.
  const page = !manages
    ? "me"
    : route.page === "me" && !me.participant
      ? "events"
      : route.page;
  return (
    <main className="page">
      <header className="top">
        <a href="#/" className="brand">
          🎅 Secret Santa
        </a>
        <nav className="row">
          {manages && me.participant && (
            <a href={page === "me" ? "#/" : "#/me"}>
              {page === "me" ? "Events" : "My Secret Santa"}
            </a>
          )}
          <button type="button" className="link" onClick={logout}>
            Sign out
          </button>
        </nav>
      </header>
      {page === "me" ? (
        <MyPage />
      ) : route.page === "event" ? (
        <EventPage eventId={route.id} me={me} />
      ) : (
        <EventsPage me={me} />
      )}
    </main>
  );
}
