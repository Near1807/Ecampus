import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "./index.css";
import App from "./App.tsx";
import { AuthProvider } from "./auth/AuthContext.tsx";
import { ServerWakeBanner } from "./components/ServerWakeBanner.tsx";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <ServerWakeBanner />
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
