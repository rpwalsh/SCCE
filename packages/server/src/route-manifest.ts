// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.

/**
 * The REST route manifest: the single declaration every surface reads.
 * Auth policy (which routes mutate), the /api/manifest payload, and the
 * generated OpenAPI document (openapi.ts) all derive from this table, so a
 * route cannot exist without declaring whether it mutates durable state.
 */
export interface RouteManifestEntry {
  method: string;
  path: string;
  label: string;
  mutates: boolean;
  requiresDb: boolean;
}

export const ROUTES: RouteManifestEntry[] = [
  { method: "POST", path: "/api/graphql", label: "local GraphQL application", mutates: true, requiresDb: true },
  { method: "GET", path: "/", label: "workbench", mutates: false, requiresDb: false },
  { method: "GET", path: "/health", label: "health", mutates: false, requiresDb: true },
  { method: "GET", path: "/api/manifest", label: "api manifest", mutates: false, requiresDb: false },
  { method: "GET", path: "/api/openapi.json", label: "OpenAPI document generated from the route manifest", mutates: false, requiresDb: false },
  { method: "GET", path: "/api/settings", label: "settings view", mutates: true, requiresDb: false },
  { method: "POST", path: "/api/settings", label: "settings update", mutates: true, requiresDb: false },
  { method: "GET", path: "/api/models", label: "local models", mutates: true, requiresDb: false },
  { method: "GET", path: "/api/learning/held", label: "material held for owner review", mutates: false, requiresDb: true },
  { method: "POST", path: "/api/learning/review", label: "confirm or reject held material", mutates: true, requiresDb: true },
  { method: "GET", path: "/api/learning/curriculum", label: "self-proposed learning awaiting consent", mutates: false, requiresDb: false },
  { method: "POST", path: "/api/learning/pursue", label: "consent to a curriculum item and learn it", mutates: true, requiresDb: true },
  { method: "GET", path: "/api/learning/about-me", label: "what the system has recorded about its owner", mutates: false, requiresDb: true },
  { method: "POST", path: "/api/learning/forget", label: "withdraw one recorded claim for good", mutates: true, requiresDb: true },
  { method: "POST", path: "/api/models/download", label: "model download (explicit)", mutates: true, requiresDb: false },
  { method: "POST", path: "/api/models/remove", label: "model remove", mutates: true, requiresDb: false },
  { method: "GET", path: "/api/brain/status", label: "brain status", mutates: false, requiresDb: true },
  { method: "GET", path: "/api/language/finalization", label: "language identity finalization", mutates: false, requiresDb: true },
  { method: "GET", path: "/api/ready", label: "readiness", mutates: false, requiresDb: true },
  { method: "POST", path: "/api/db/init", label: "database initialize", mutates: true, requiresDb: true },
  { method: "POST", path: "/api/db/migrate", label: "database migrate", mutates: true, requiresDb: true },
  { method: "GET", path: "/api/executive/resume", label: "executive resume plan", mutates: false, requiresDb: true },
  { method: "POST", path: "/api/executive/run", label: "run or resume an approved local task goal", mutates: true, requiresDb: true },
  { method: "GET", path: "/api/db/verify", label: "database verify", mutates: false, requiresDb: true },
  { method: "GET", path: "/api/db/stats", label: "database stats", mutates: false, requiresDb: true },
  { method: "GET", path: "/api/tools", label: "tool diagnostics", mutates: false, requiresDb: false },
  { method: "GET", path: "/api/session/approvals", label: "session approvals", mutates: false, requiresDb: false },
  { method: "POST", path: "/api/session/approve", label: "approve pending capability", mutates: true, requiresDb: false },
  { method: "POST", path: "/api/session/reject", label: "reject pending capability", mutates: true, requiresDb: false },
  { method: "POST", path: "/api/session/operator-grant", label: "toggle temporary operator grant", mutates: true, requiresDb: false },
  { method: "GET", path: "/api/conversation/history", label: "conversation history for a session", mutates: false, requiresDb: true },
  { method: "GET", path: "/api/connectors/quota", label: "connector quota", mutates: false, requiresDb: false },
  { method: "POST", path: "/api/connectors/search", label: "web search", mutates: false, requiresDb: false },
  { method: "POST", path: "/api/connectors/fetch", label: "web fetch", mutates: false, requiresDb: false },
  { method: "POST", path: "/api/connectors/outlook/search", label: "outlook search mail", mutates: false, requiresDb: false },
  { method: "POST", path: "/api/connectors/outlook/read", label: "outlook read mail", mutates: false, requiresDb: false },
  { method: "POST", path: "/api/connectors/outlook/draft", label: "outlook create draft", mutates: true, requiresDb: false },
  { method: "POST", path: "/api/connectors/outlook/draft/rollback", label: "roll back a created draft", mutates: true, requiresDb: false },
  { method: "POST", path: "/api/connectors/outlook/send", label: "outlook send draft", mutates: true, requiresDb: false },
  { method: "POST", path: "/api/connectors/outlook/calendar", label: "outlook read calendar", mutates: false, requiresDb: false },
  { method: "POST", path: "/api/connectors/outlook/calendar/create", label: "outlook create calendar event", mutates: true, requiresDb: false },
  { method: "POST", path: "/api/connectors/outlook/calendar/rollback", label: "roll back a created calendar event", mutates: true, requiresDb: false },
  { method: "POST", path: "/api/connectors/outlook/contacts", label: "outlook read contacts", mutates: false, requiresDb: false },
  { method: "POST", path: "/api/connectors/youtube/search", label: "youtube search", mutates: false, requiresDb: false },
  { method: "POST", path: "/api/connectors/youtube/video", label: "youtube video metadata", mutates: false, requiresDb: false },
  { method: "POST", path: "/api/connectors/youtube/channel", label: "youtube channel metadata", mutates: false, requiresDb: false },
  { method: "POST", path: "/api/connectors/youtube/comments", label: "youtube comments", mutates: false, requiresDb: false },
  { method: "POST", path: "/api/connectors/telephone/call", label: "telephone call", mutates: true, requiresDb: false },
  { method: "GET", path: "/api/config/public", label: "public config", mutates: false, requiresDb: false },
  { method: "POST", path: "/api/ingest", label: "ingest", mutates: true, requiresDb: true },
  { method: "POST", path: "/api/ingest/github", label: "public GitHub OSS ingest", mutates: true, requiresDb: true },
  { method: "POST", path: "/api/codebase/ingest", label: "codebase ingest", mutates: true, requiresDb: true },
  { method: "POST", path: "/api/workspace/init", label: "workspace initialize", mutates: true, requiresDb: true },
  { method: "POST", path: "/api/workspace/ingest", label: "workspace ingest", mutates: true, requiresDb: true },
  { method: "POST", path: "/api/workspace/actions/register", label: "register bounded workspace actions", mutates: true, requiresDb: true },
  { method: "GET", path: "/api/workspace/sources", label: "workspace sources", mutates: false, requiresDb: true },
  { method: "POST", path: "/api/workspace/ask", label: "workspace ask", mutates: true, requiresDb: true },
  { method: "POST", path: "/api/workspace/outcome", label: "workspace answer outcome", mutates: true, requiresDb: true },
  { method: "POST", path: "/api/workspace/patch/plan", label: "workspace patch plan", mutates: false, requiresDb: true },
  { method: "POST", path: "/api/workspace/patch/plan/request", label: "workspace coding request plan", mutates: true, requiresDb: true },
  { method: "POST", path: "/api/workspace/patch", label: "workspace patch transaction", mutates: true, requiresDb: true },
  { method: "GET", path: "/api/workspace/code/validation-policies", label: "workspace code validation policies", mutates: false, requiresDb: false },
  { method: "POST", path: "/api/workspace/code", label: "workspace code edit", mutates: true, requiresDb: false },
  // These legacy GET handlers persist workspace/report records. The manifest
  // advertises that side effect so clients cannot mistake them for read-only.
  { method: "GET", path: "/api/project/summary", label: "project summary", mutates: true, requiresDb: true },
  { method: "GET", path: "/api/project/map", label: "project map", mutates: true, requiresDb: true },
  { method: "GET", path: "/api/project/symbols", label: "project symbols", mutates: true, requiresDb: true },
  { method: "GET", path: "/api/project/gaps", label: "project gaps", mutates: true, requiresDb: true },
  { method: "GET", path: "/api/project/contradictions", label: "project contradictions", mutates: true, requiresDb: true },
  { method: "GET", path: "/api/project/tasks", label: "project tasks", mutates: true, requiresDb: true },
  { method: "GET", path: "/api/reports/brief", label: "workspace brief", mutates: true, requiresDb: true },
  { method: "GET", path: "/api/reports/patch-plan", label: "workspace patch plan", mutates: true, requiresDb: true },
  { method: "GET", path: "/api/reports/handoff", label: "workspace handoff", mutates: true, requiresDb: true },
  { method: "GET", path: "/api/reports/review", label: "workspace review", mutates: true, requiresDb: true },
  { method: "POST", path: "/api/train", label: "train", mutates: true, requiresDb: true },
  { method: "POST", path: "/api/causal/analyze", label: "identified causal analysis", mutates: true, requiresDb: true },
  { method: "POST", path: "/api/causal/discover", label: "temporal causal discovery", mutates: true, requiresDb: true },
  { method: "POST", path: "/api/turn", label: "turn", mutates: true, requiresDb: true },
  { method: "POST", path: "/api/turn/outcome", label: "turn dialogue outcome", mutates: true, requiresDb: true },
  { method: "POST", path: "/api/turn/graded", label: "turn graded outcome", mutates: true, requiresDb: true },
  { method: "GET", path: "/api/turn/task/:id", label: "long-running turn status", mutates: false, requiresDb: true },
  { method: "GET", path: "/api/turn/task/:id/stream", label: "long-running turn stream", mutates: false, requiresDb: true },
  { method: "GET", path: "/api/turn/task/:id/surface", label: "turn surface projection", mutates: false, requiresDb: true },
  { method: "POST", path: "/api/turn/task/:id/cancel", label: "cancel long-running turn", mutates: true, requiresDb: true },
  { method: "GET", path: "/api/turn/:id", label: "turn lookup", mutates: false, requiresDb: true },
  { method: "GET", path: "/api/inspect/brain", label: "inspect brain", mutates: false, requiresDb: true },
  { method: "GET", path: "/api/inspect/alpha", label: "inspect persisted alpha traces", mutates: false, requiresDb: true },
  { method: "GET", path: "/api/inspect/grammar", label: "inspect learned construction grammar", mutates: false, requiresDb: true },
  { method: "GET", path: "/api/inspect/import/:id", label: "inspect import", mutates: false, requiresDb: true },
  { method: "GET", path: "/api/inspect", label: "inspect", mutates: false, requiresDb: true },
  { method: "GET", path: "/api/replay/:episodeId", label: "replay", mutates: false, requiresDb: true },
  { method: "POST", path: "/api/benchmark", label: "benchmark", mutates: true, requiresDb: true }
];

export function routeFor(method: string, pathname: string): RouteManifestEntry | undefined {
  return ROUTES.find(route => route.method === method && routePathMatches(route.path, pathname));
}

export function routePathMatches(routePath: string, pathname: string): boolean {
  if (routePath === pathname) return true;
  const routeParts = routePath.split("/").filter(Boolean);
  const pathParts = pathname.split("/").filter(Boolean);
  if (routeParts.length !== pathParts.length) return false;
  return routeParts.every((part, index) => part.startsWith(":") || part === pathParts[index]);
}
