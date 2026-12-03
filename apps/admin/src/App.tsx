import { LogOut } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { LogoMark } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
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

  if (me === undefined)
    return <p className="p-7 text-muted-foreground">Loading…</p>;
  if (me === null)
    return (
      <>
        <LoginPage onSignedIn={loadMe} />
        <Toaster />
      </>
    );

  const manages = me.superadmin || me.organizerEventIds.length > 0;
  // Participants who don't organize only ever see their own page.
  const page = !manages
    ? "me"
    : route.page === "me" && !me.participant
      ? "events"
      : route.page;
  const navLink =
    "rounded-md px-2.5 py-1.5 text-sm font-semibold text-muted-foreground no-underline hover:bg-muted hover:text-foreground aria-[current=page]:bg-muted aria-[current=page]:text-foreground";
  return (
    <>
      <nav
        className="flex items-center gap-3 border-b px-4 py-2.5 sm:gap-5 sm:px-7 sm:py-3"
        aria-label="Main"
      >
        <a
          href="#/"
          className="flex items-center gap-2.5 text-base font-bold text-foreground no-underline"
        >
          <LogoMark />
          <span className="max-sm:sr-only">Secret Santa</span>
        </a>
        <div className="ml-auto flex items-center gap-1">
          {manages && (
            <a
              href="#/"
              className={navLink}
              aria-current={page !== "me" ? "page" : undefined}
            >
              Events
            </a>
          )}
          {manages && me.participant && (
            <a
              href="#/me"
              className={navLink}
              aria-current={page === "me" ? "page" : undefined}
            >
              My Secret Santa
            </a>
          )}
          <Button
            type="button"
            variant="text"
            onClick={logout}
            aria-label="Sign out"
          >
            <LogOut />
            <span className="max-sm:hidden">Sign out</span>
          </Button>
        </div>
      </nav>
      <main>
        {page === "me" ? (
          <MyPage />
        ) : route.page === "event" ? (
          <EventPage eventId={route.id} me={me} />
        ) : (
          <EventsPage me={me} />
        )}
      </main>
      <Toaster />
    </>
  );
}
