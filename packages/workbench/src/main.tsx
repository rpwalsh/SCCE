// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { Component, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { RelayEnvironmentProvider } from "react-relay";
import { fetchQuery } from "relay-runtime";
import { Workbench, runtimeQuery } from "./Workbench";
import type { WorkbenchRuntimeQuery } from "./__generated__/WorkbenchRuntimeQuery.graphql";
import { createLocalEnvironment } from "./network";
import { discoverBearerToken } from "./chat";
import "./style.css";

function App() {
  const [connection, setConnection] = useState<ReturnType<typeof createLocalEnvironment> | null>(null);
  const [endpoint, setEndpoint] = useState(() => ["127.0.0.1", "localhost", "[::1]"].includes(location.hostname)
    ? `${location.origin}/api/graphql` : "http://127.0.0.1:3873/api/graphql");
  const [token, setToken] = useState(() => discoverBearerToken(document) ?? "");
  const [sessionToken, setSessionToken] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const autoConnect = useRef(false);
  useEffect(() => () => connection?.close(), [connection]);
  async function connect() {
    setBusy(true); setError("");
    let candidate: ReturnType<typeof createLocalEnvironment> | undefined;
    try {
      candidate = createLocalEnvironment({ endpoint, token });
      await fetchQuery<WorkbenchRuntimeQuery>(candidate.environment, runtimeQuery, {}).toPromise();
      setConnection(candidate); setSessionToken(token); setToken("");
    } catch (error) { candidate?.close(); setError(error instanceof Error ? error.message : String(error)); }
    finally { setBusy(false); }
  }
  // When the daemon serves this page it has already supplied everything
  // the page needs -- the same-origin endpoint and the injected token --
  // so connect at once and skip the form entirely. The form below is the
  // fallback for a page the daemon did not serve, or when the automatic
  // attempt fails.
  useEffect(() => {
    if (autoConnect.current) return;
    autoConnect.current = true;
    if (["127.0.0.1", "localhost", "[::1]"].includes(location.hostname)) void connect();
  }, []);
  if (!connection) return <main className="connect"><span className="eyebrow">SCCE WORKBENCH</span><h1>Start your local engine</h1><p>Your engine and learned state stay on your computer.</p>
    <form onSubmit={event => { event.preventDefault(); void connect(); }}>
      <label htmlFor="host">Local GraphQL endpoint</label><input id="host" type="url" value={endpoint} onChange={event => setEndpoint(event.target.value)} required />
      <label htmlFor="token">Bearer token (your local engine fills this in when it serves this page)</label><input id="token" type="password" value={token} onChange={event => setToken(event.target.value)} autoComplete="off" />
      <p>Connects to the native SCCE server and its full learned brain. Mutating requests need the server bearer token unless the operator explicitly opted out for local development.</p>
      {error && <p role="alert">{error}</p>}<button className="primary" disabled={busy}>{busy ? "Connecting…" : "Connect"}</button></form></main>;
  return <ErrorBoundary reset={() => setConnection(null)}><RelayEnvironmentProvider environment={connection.environment}><Suspense fallback={<main className="connect" role="status">Loading your workspace…</main>}><Workbench connectionScope={new URL(endpoint).href} apiToken={sessionToken} disconnect={() => { setToken(discoverBearerToken(document) ?? ""); setConnection(null); }} /></Suspense></RelayEnvironmentProvider></ErrorBoundary>;
}
class ErrorBoundary extends Component<{ children: ReactNode; reset(): void }, { error: string }> {
  state = { error: "" };
  static getDerivedStateFromError(error: Error) { return { error: error.message }; }
  render() { return this.state.error ? <main className="connect"><h1>Local connection interrupted</h1><p role="alert">{this.state.error}</p><button onClick={this.props.reset}>Reconnect</button></main> : this.props.children; }
}
createRoot(document.getElementById("root")!).render(<App />);
