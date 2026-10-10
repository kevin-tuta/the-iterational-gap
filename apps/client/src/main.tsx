import { createRoot } from "react-dom/client";
import { App } from "./App.js";
import { css } from "./styles.js";

const style = document.createElement("style");
style.textContent = css;
document.head.appendChild(style);

const root = document.getElementById("root");
if (!root) throw new Error("missing #root");
createRoot(root).render(<App />);
