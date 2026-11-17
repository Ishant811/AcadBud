import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import "./index.css";
import App from "./App.jsx";
import ApplicationErrorBoundary from "./components/ApplicationErrorBoundary.jsx";
import { queryClient } from "./lib/queryClient.js";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ApplicationErrorBoundary>
          <App />
        </ApplicationErrorBoundary>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
