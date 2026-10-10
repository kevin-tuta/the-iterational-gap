import { useEffect } from "react";
import { useRoute } from "./route.js";
import { S } from "./strings.js";
import { BigScreen } from "./components/BigScreen.js";
import { Home } from "./components/Home.js";
import { PlayerPage } from "./components/PlayerPage.js";
import { Message, goHome } from "./components/Screens.js";

export function App() {
  const route = useRoute();

  useEffect(() => {
    document.title = route.kind === "player" || route.kind === "screen" ? `${route.code} · ${S.appName}` : S.appName;
  }, [route]);

  switch (route.kind) {
    case "home":
      return <Home />;
    case "player":
      return <PlayerPage key={route.code} code={route.code} />;
    case "screen":
      return <BigScreen key={route.code} code={route.code} />;
    case "unknown":
      return <Message title={S.notFound.title} body={S.notFound.body} action={{ label: S.join.home, onClick: goHome }} />;
  }
}
