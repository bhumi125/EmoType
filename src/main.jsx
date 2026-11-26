import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/noto-serif-thai";
import "@fontsource-variable/noto-sans-thai";
import "@fontsource-variable/jost";
import "@fontsource/cormorant-garamond/400.css";
import "./App.css";
import App from "./App.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>
);
