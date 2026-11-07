import { createRoot } from "react-dom/client";
import { App } from "./App.js";
import { css } from "./styles.js";

const style = document.createElement("style");
style.textContent = css;
document.head.appendChild(style);

// The phones are game controllers: the page itself never zooms. Android follows the viewport tag; iPhones ignore it,
// so their pinch gesture is stopped here (a board that zooms, like Tile Towns', handles the gesture itself).
for (const type of ["gesturestart", "gesturechange"]) document.addEventListener(type, (e) => e.preventDefault(), { passive: false });

const root = document.getElementById("root");
if (!root) throw new Error("missing #root");
createRoot(root).render(<App />);
