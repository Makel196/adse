import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@/styles/tokens.css";
import "@/styles/global.css";
import "@/styles/icon-animations.css";
import { App } from "./App";
import { initializeTheme } from "@/services/themeService";
import { mayBootApp } from "@/utils/appFrame";

if (mayBootApp(window)) {
  initializeTheme();

  // Native Android applies system/keyboard insets around the WebView itself.
  if (/ADSEAndroid\//i.test(navigator.userAgent)) {
    document.documentElement.dataset.systemInsets = "native";
  }

  const rootEl = document.getElementById("root");
  if (rootEl) {
    createRoot(rootEl).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  }
}
