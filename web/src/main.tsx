import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Toaster } from "sonner";
import { App } from "./app.tsx";
import { SessionProvider } from "./lib/session.tsx";
import "./theme.css";

const root = document.getElementById("root");
if (!root) throw new Error("index.html has no #root.");
createRoot(root).render(
  <StrictMode>
    <BrowserRouter basename="/app">
      <SessionProvider>
        <App />
        <Toaster theme="dark" position="bottom-right" />
      </SessionProvider>
    </BrowserRouter>
  </StrictMode>,
);
