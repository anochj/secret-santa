import { useEffect, useState } from "react";
import { api } from "./api";

type ApiState = "checking" | "up" | "down";

export function App() {
  const [apiState, setApiState] = useState<ApiState>("checking");

  useEffect(() => {
    api.health
      .$get()
      .then(async (res) => setApiState((await res.json()).ok ? "up" : "down"))
      .catch(() => setApiState("down"));
  }, []);

  return (
    <main>
      <h1>Secret Santa admin</h1>
      <p>API: {apiState}</p>
    </main>
  );
}
