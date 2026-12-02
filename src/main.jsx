import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import "./index.css";
import App from "./App.jsx";
import { installModernSelect } from "./utils/modernSelect.js";
import { installReveal } from "./utils/reveal.js";
import { installScrollBorder } from "./utils/scrollBorder.js";
import { installRipple } from "./utils/ripple.js";
import "./styles/pro.css";
import "./styles/responsive.css";
import { preloadRoute } from "./utils/preloadRoute.js";
import { initTranslator } from "./i18n/engine.js";
import { restoreSession } from "./auth/authStore.js";

initTranslator();
installReveal();
const later = (fn) => (typeof requestIdleCallback === "function" ? requestIdleCallback(fn, { timeout: 2000 }) : setTimeout(fn, 600));
later(() => {
    installModernSelect();
    installScrollBorder();
    installRipple();
});

const root = createRoot(document.getElementById("root"));

// Who is signed in is decided by the server (HttpOnly cookie), so ask once before drawing the app.
// A failed or slow answer just means "signed out" - the login page then handles it.
root.render(
  <div role="status" aria-live="polite" style={{ minHeight: "100vh", display: "grid", placeItems: "center", color: "#64748b", fontFamily: "system-ui, sans-serif", fontSize: 14 }}>
    Loading...
  </div>
);

restoreSession()
  .catch(() => null)
  .finally(() => {
    preloadRoute();
    root.render(
      <StrictMode>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </StrictMode>
    );
  });
