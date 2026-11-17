import { useEffect, useState } from "react";

import { RefreshCw } from "lucide-react";

import { API } from "@/lib/config.js";

import { Panel } from "./SettingsUI.jsx";

export default function ConnectionPanel() {
  const [attempt, setAttempt] = useState(0);
  const [health, setHealth] = useState("Checking");
  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API}/health`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then((data) =>
        setHealth(
          data.status === "ok" && data.database === "connected"
            ? "Connected"
            : "Unknown",
        ),
      )
      .catch((error) => {
        if (error.name !== "AbortError") setHealth("Unavailable");
      });
    return () => controller.abort();
  }, [attempt]);
  return (
    <Panel>
      <h3>Workspace connection</h3>
      <div className="ab-detail-rows">
        <div>
          <span>AcadBud service</span>
          <b role="status">{health}</b>
        </div>
      </div>
      <button
        type="button"
        className="fresh-action fresh-action-outline"
        disabled={health === "Checking"}
        onClick={() => {
          setHealth("Checking");
          setAttempt((value) => value + 1);
        }}
      >
        <RefreshCw size={14} /> Check connection
      </button>
      <details className="ab-service-details">
        <summary>Service details</summary>
        <code>{API}</code>
      </details>
    </Panel>
  );
}
