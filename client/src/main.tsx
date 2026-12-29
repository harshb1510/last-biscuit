import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { screenCodeFromUrl } from "./net/joinLink.ts";
import { BigScreen } from "./screens/BigScreen.tsx";
import "./index.css";

const screenCode = screenCodeFromUrl();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {screenCode ? <BigScreen code={screenCode} /> : <App />}
  </StrictMode>,
);
