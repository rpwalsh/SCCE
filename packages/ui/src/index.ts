// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
/**
 * @deprecated Legacy surface. The canonical workbench is packages/workbench
 * (served at /workbench/); this package remains for the static Pages export
 * and the shared workbench-model module. See README.md in this package.
 */
export * from "./workbench-model.js";
export * from "./decline.js";
export * from "./developer-surface.js";

import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_COMMANDS } from "./workbench-model.js";

/** The page loads the workbench model as a module, so the browser runs the same reducer the tests cover. */
export const WORKBENCH_MODEL_ROUTE = "/ui/workbench-model.js";

/** Embeds a value in a <script> body: JSON, with every character that could close the element neutralised. */
function scriptLiteral(value: unknown): string {
  let out = "";
  for (const char of JSON.stringify(value ?? null)) {
    if (char === "<") out += "\\u003c";
    else if (char === ">") out += "\\u003e";
    else if (char === "&") out += "\\u0026";
    else out += char;
  }
  return out;
}

export function workbenchModelModulePath(): string {
  return path.join(path.dirname(fileURLToPath(import.meta.url)), "workbench-model.js");
}

export interface WorkbenchRenderOptions {
  /** The benchmark suite the page's run command posts; the server owns the id, the page only names it. */
  benchmarkSuiteId?: string;
  /** Uses relative assets and includes the pinned-source form for static export. */
  staticConnector?: boolean;
}

export function renderWorkbench(serverUrl: string, options: WorkbenchRenderOptions = {}): string {
  const workbenchModelRoute = options.staticConnector ? "./ui/workbench-model.js" : WORKBENCH_MODEL_ROUTE;
  return `<!doctype html>
<html lang="und">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>SCCE</title>
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Ccircle cx='8' cy='8' r='6' fill='%235fb3c7'/%3E%3C/svg%3E" />
  <style>
    :root {
      color-scheme: dark;
      --bg:#1a1b1e; --panel:#212226; --panel2:#26272c; --line:#34363c; --text:#e8eaef; --muted:#8b8f98;
      --accent:#5fb3c7; --accent-strong:#4a97aa; --ok:#7ddc8b; --warn:#e7c664; --bad:#ff6b6b; --bubble-owner:#2f6f7a;
    }
    * { box-sizing:border-box; }
    body { margin:0; font:14px/1.5 -apple-system, "Segoe UI", system-ui, sans-serif; background:var(--bg); color:var(--text); height:100vh; overflow:hidden; }
    .app { display:flex; flex-direction:column; height:100vh; }
    .topbar { height:44px; flex:none; display:flex; align-items:center; gap:12px; padding:0 14px; border-bottom:1px solid var(--line); background:var(--panel); }
    .topbar .brand { display:flex; align-items:center; gap:8px; font-weight:600; }
    .topbar .brand .dot { width:8px; height:8px; border-radius:50%; background:var(--ok); box-shadow:0 0 0 3px rgba(125,220,139,0.15); }
    .topbar .origin { color:var(--muted); font-size:12px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .topbar .spacer { flex:1; }
    .badge {
      display:none; align-items:center; gap:6px; background:#3d2e17; color:var(--warn); border:1px solid #5a4520;
      border-radius:999px; padding:3px 10px; font-size:12px; cursor:pointer;
    }
    .badge.show { display:inline-flex; }
    .iconbtn {
      width:30px; height:30px; border-radius:6px; background:transparent; border:1px solid transparent; color:var(--muted);
      display:grid; place-items:center; cursor:pointer; font-size:15px;
    }
    .iconbtn:hover { background:var(--panel2); color:var(--text); border-color:var(--line); }
    .iconbtn.active { background:var(--panel2); color:var(--accent); border-color:var(--line); }
    .body { flex:1; display:flex; min-height:0; position:relative; }
    .chat-column { flex:1; display:flex; flex-direction:column; min-width:0; }
    .messages { flex:1; overflow-y:auto; padding:20px 0; }
    .messages-inner { max-width:760px; margin:0 auto; padding:0 20px; display:flex; flex-direction:column; gap:14px; }
    .empty-state { margin:auto; max-width:420px; text-align:center; color:var(--muted); padding:40px 20px; }
    .empty-state h2 { color:var(--text); font-size:17px; font-weight:600; margin:0 0 8px; }
    .empty-state p { margin:0; line-height:1.5; }
    .row { display:flex; }
    .row.owner { justify-content:flex-end; }
    .row.scce, .row.error { justify-content:flex-start; }
    .bubble { max-width:86%; padding:10px 14px; border-radius:12px; overflow-wrap:anywhere; }
    .row.owner .bubble { background:var(--bubble-owner); color:#fff; border-bottom-right-radius:3px; }
    .row.scce .bubble { background:var(--panel2); border:1px solid var(--line); border-bottom-left-radius:3px; }
    .row.error .bubble { background:#3a1e1e; border:1px solid #5a2b2b; color:#ffb4b4; }
    .row.notice { justify-content:flex-start; }
    .row.notice .bubble { background:transparent; border:1px dashed var(--line); color:var(--muted); font-size:13px; }
    .bubble p { margin:0 0 8px; }
    .bubble p:last-child { margin-bottom:0; }
    .bubble pre { background:rgba(0,0,0,0.28); padding:9px 11px; border-radius:6px; overflow-x:auto; margin:6px 0; }
    .bubble code { font:12.5px/1.4 Consolas, "SF Mono", monospace; }
    .bubble :not(pre) > code { background:rgba(0,0,0,0.28); padding:1px 5px; border-radius:4px; }
    .bubble ul, .bubble ol { margin:4px 0; padding-left:20px; }
    .bubble strong { font-weight:600; }
    .feedback { display:flex; gap:6px; margin:-6px 0 0 2px; }
    .feedback button { min-width:30px; width:30px; height:26px; padding:0; border-radius:5px; background:var(--panel2); border:1px solid var(--line); color:var(--muted); }
    .feedback button:hover { color:var(--text); }
    .feedback button.accept:hover { background:#204a30; border-color:#2f6f46; color:#bdf2c6; }
    .feedback button.reject:hover { background:#4a2024; border-color:#7a2f35; color:#f2bdc0; }
    .details { margin-top:8px; }
    .details summary { cursor:pointer; font-size:12px; color:var(--muted); user-select:none; }
    .details summary:hover { color:var(--text); }
    .details pre { font-size:12px; max-height:220px; overflow:auto; background:rgba(0,0,0,0.28); padding:8px; border-radius:5px; margin-top:6px; }
    .program-artifacts { margin-top:10px; border-top:1px solid var(--line); padding-top:6px; }
    .program-artifact { margin:6px 0; }
    .program-artifact a { color:var(--accent); font:12px Consolas, monospace; }
    .program-artifact details { margin-top:4px; }
    .typing { display:flex; align-items:center; gap:6px; color:var(--muted); font-size:13px; }
    .typing .dots span { animation:blink 1.2s infinite; opacity:0.2; }
    .typing .dots span:nth-child(2) { animation-delay:0.2s; }
    .typing .dots span:nth-child(3) { animation-delay:0.4s; }
    @keyframes blink { 0%, 80%, 100% { opacity:0.2; } 40% { opacity:1; } }
    .composer-wrap { flex:none; padding:12px 20px 18px; }
    .composer { max-width:760px; margin:0 auto; display:flex; align-items:flex-end; gap:8px; background:var(--panel2); border:1px solid var(--line); border-radius:12px; padding:8px; }
    .composer:focus-within { border-color:var(--accent); }
    textarea { flex:1; resize:none; min-height:24px; max-height:200px; background:transparent; color:var(--text); border:0; padding:6px 8px; font:14px/1.4 inherit; outline:0; }
    .composer button { min-width:76px; height:34px; border:0; border-radius:8px; background:var(--accent-strong); color:#fff; font-weight:600; cursor:pointer; }
    .composer button:hover { background:var(--accent); }
    .composer button.stop { background:#7a2f35; }
    .connector { border:1px solid var(--line); border-radius:8px; background:var(--panel2); color:var(--text); padding:5px 9px; cursor:pointer; }
    .connector-dialog { width:min(460px, calc(100vw - 32px)); border:1px solid var(--line); border-radius:12px; background:var(--panel); color:var(--text); padding:20px; }
    .connector-dialog::backdrop { background:rgba(0,0,0,.65); }
    .connector-dialog label { display:block; margin:12px 0; color:var(--muted); }
    .connector-dialog input { display:block; width:100%; margin-top:5px; padding:9px; border:1px solid var(--line); border-radius:6px; background:var(--bg); color:var(--text); }
    .connector-dialog .hint { line-height:1.45; }
    .connector-dialog .actions { display:flex; justify-content:flex-end; gap:8px; margin-top:16px; }
    .build-progress { white-space:pre-wrap; overflow-wrap:anywhere; color:var(--muted); }
    .static-build { text-align:left; margin-top:24px; padding:14px; border:1px solid var(--line); border-radius:10px; background:var(--panel); }
    .static-build label { display:block; margin:10px 0; text-align:left; color:var(--muted); font-size:12px; }
    .static-build input { display:block; width:100%; margin-top:4px; padding:8px; border:1px solid var(--line); border-radius:6px; background:var(--bg); color:var(--text); }
    .static-build button { min-height:34px; padding:0 10px; border:0; border-radius:6px; background:var(--accent-strong); color:white; cursor:pointer; }
    .devpanel {
      flex:none; width:0; overflow:hidden; border-left:1px solid var(--line); background:var(--panel);
      display:flex; flex-direction:column; transition:width 0.15s ease;
    }
    .devpanel.open { width:380px; }
    .devpanel-header { height:44px; flex:none; display:flex; align-items:center; justify-content:space-between; padding:0 12px; border-bottom:1px solid var(--line); }
    .devpanel-header strong { font-size:13px; }
    .devpanel-body { flex:1; overflow-y:auto; }
    .dev-section h3 {
      font-size:11px; letter-spacing:0.03em; text-transform:uppercase; margin:0; padding:10px 12px;
      color:var(--muted); border-bottom:1px solid var(--line); border-top:1px solid var(--line);
      display:flex; align-items:center; justify-content:space-between;
    }
    .dev-section h3 button { background:transparent; border:0; color:var(--muted); cursor:pointer; font-size:11px; }
    .dev-section h3 button:hover { color:var(--text); }
    .tree { padding:6px 0; }
    .tree div { padding:4px 12px 4px 20px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-size:12.5px; color:var(--muted); }
    .tree div:hover { background:var(--panel2); color:var(--text); }
    .approval-head { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:8px 12px; }
    .toggle { display:flex; align-items:center; gap:6px; color:var(--muted); font-size:12px; white-space:nowrap; }
    .toggle input { accent-color:var(--bad); }
    .approval-item { margin:6px 10px; padding:8px; border:1px solid var(--line); border-radius:6px; background:var(--panel2); }
    .approval-item strong { display:block; font-size:12px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .approval-item code { display:block; color:var(--muted); font:11px Consolas, monospace; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; margin-top:2px; }
    .approval-item button { margin-top:7px; min-width:0; height:26px; padding:0 10px; border-radius:5px; background:#7a4f2f; border:0; color:#fff; cursor:pointer; }
    .small-btn { background:var(--panel2); border:1px solid var(--line); color:var(--muted); border-radius:5px; height:24px; padding:0 9px; font-size:11px; cursor:pointer; }
    .small-btn:hover { color:var(--text); }
    .json, .flow { padding:10px 12px; font:11.5px/1.5 Consolas, monospace; color:#d7dae0; white-space:pre-wrap; overflow-wrap:anywhere; max-height:260px; overflow:auto; }
    .flow { color:#c3e88d; }
    .topbar .brand .dot.busy { background:var(--warn); box-shadow:0 0 0 3px rgba(231,198,100,0.15); }
    .topbar .brand .dot.down { background:var(--bad); box-shadow:0 0 0 3px rgba(255,107,107,0.15); }
    .palette { position:fixed; inset:60px auto auto 50%; transform:translateX(-50%); width:min(680px, calc(100vw - 28px)); background:var(--panel2); border:1px solid var(--line); box-shadow:0 18px 48px rgba(0,0,0,.42); border-radius:8px; display:none; z-index:20; }
    .palette.open { display:block; }
    .palette input { width:100%; height:42px; background:var(--panel); color:var(--text); border:0; border-bottom:1px solid var(--line); border-radius:8px 8px 0 0; padding:0 12px; font:13px inherit; outline:0; }
    .palette-list { max-height:340px; overflow:auto; padding:6px 0; }
    .cmd { display:grid; grid-template-columns:1fr auto; gap:10px; padding:8px 12px; cursor:pointer; }
    .cmd:hover, .cmd.active { background:var(--panel); }
    .cmd strong { font-weight:600; font-size:13px; }
    .cmd span { color:var(--muted); font-size:11.5px; }
    @media (max-width: 760px) {
      .devpanel.open { position:fixed; inset:44px 0 0 0; width:auto; z-index:15; }
    }
  </style>
</head>
<body>
  <div class="app">
    <div class="topbar">
      <div class="brand"><span class="dot" id="status-dot"></span><span>SCCE</span></div>
      <div class="origin" id="status-runtime" title="${escapeHtml(serverUrl)}"></div>
      <div class="spacer"></div>
      <button class="connector" id="connector-open">Connect runtime</button>
      <div class="badge" id="approvals-badge"></div>
      <button class="iconbtn" id="dev-toggle" title="Runtime panel" aria-label="Runtime panel">&#9881;</button>
    </div>
    <div class="body">
      <div class="chat-column">
        <div class="messages" id="messages">
          <div class="messages-inner" id="messages-inner">
            <div class="empty-state" id="empty-state">
              <h2>Connect your local brain</h2>
              <p>Connect runtime</p>
            ${options.staticConnector ? `<section class="static-build" aria-label="Pinned source">
              <strong>Pinned source</strong>
              <label>Repository URL<input id="build-repository" type="url" placeholder="https://github.com/owner/repository" /></label>
              <label>Exact 40-character commit<input id="build-commit" type="text" spellcheck="false" autocomplete="off" /></label>
              <button id="build-source" type="button">Acquire and train locally</button>
              <p class="build-progress" id="build-status" role="status">Connect runtime</p>
            </section>` : ''}
            </div>
          </div>
        </div>
        <div class="composer-wrap">
          <div class="composer">
            <textarea id="prompt" rows="1" placeholder="Ask SCCE a question"></textarea>
            <button id="send">Send</button>
          </div>
        </div>
      </div>
      <aside class="devpanel" id="devpanel">
        <div class="devpanel-header">
          <strong>Runtime details</strong>
          <button class="iconbtn" id="dev-close" aria-label="Close panel">&times;</button>
        </div>
        <div class="devpanel-body">
          <div class="dev-section">
            <h3>Workspace</h3>
            <div class="tree" id="explorer-tree"></div>
          </div>
          <div class="dev-section">
            <h3>Evidence</h3>
            <div class="tree" id="evidence-tree"><div>Evidence empty</div></div>
          </div>
          <div class="dev-section">
            <h3>Approvals<button id="refresh-approvals">Refresh</button></h3>
            <div class="approval-head"><label class="toggle"><input type="checkbox" id="operator-grant-toggle" /> Operator grant</label></div>
            <div id="approval-list" class="tree"><div>Approvals empty</div></div>
          </div>
          <div class="dev-section">
            <h3 data-surface-id="side.settings">Local settings</h3>
            <div class="hint" data-surface-id="side.settings.hint">Settings unavailable</div>
            <div id="settings-form" class="tree"></div>
          </div>
          <div class="dev-section">
            <h3 data-surface-id="side.models">Visual assets<button class="small-btn" id="model-download" data-surface-id="side.models.download">Manage assets</button></h3>
            <div id="models-list" class="tree"><div data-surface-id="side.models.empty">Assets empty</div></div>
          </div>
          <div class="dev-section">
            <h3>Learning review<button class="small-btn" id="refresh-learning">Refresh</button></h3>
            <div class="hint">Review pending</div>
            <div id="learning-list" class="tree"><div>Reviews empty</div></div>
          </div>
          <div class="dev-section">
            <h3>Turn inspector<button class="small-btn" id="inspect">Inspect</button></h3>
            <pre class="json" id="inspect-json">{}</pre>
          </div>
          <div class="dev-section">
            <h3>Local activity</h3>
            <pre class="json" id="terminal">Ready</pre>
          </div>
          <div class="dev-section">
            <h3>Runtime trace</h3>
            <pre class="flow" id="trace"></pre>
          </div>
        </div>
      </aside>
    </div>
  </div>
  <div class="palette" id="palette"><input id="palette-input" aria-label="palette.aria" /><div class="palette-list" id="palette-list"></div></div>
  <dialog class="connector-dialog" id="connector-dialog">
    <h2>Connect runtime</h2>
    <p class="hint">Loopback server. Exact origin. Local bearer token.</p>
    <form id="connector-form" method="dialog">
      <label>Local API address<input id="connector-origin" type="url" value="${escapeHtml(serverUrl || "http://127.0.0.1:3873")}" autocomplete="url" /></label>
      <label>API bearer token<input id="connector-token" type="password" autocomplete="off" /></label>
      <div class="build-progress" id="connector-status" role="status"></div>
      <div class="actions"><button class="connector" id="connector-close" type="button">Close</button><button class="connector" id="connector-save" type="button">Connect</button></div>
    </form>
  </dialog>
  <script type="module">
    import { createInitialWorkbenchState, reduceWorkbench, treeFromSnapshot, traceFromEvents, evidenceTreeFromTurn, withheldSurfaceView, programArtifactsFromTurn } from '${workbenchModelRoute}';
    const STATIC_EXPORT = ${scriptLiteral(options.staticConnector === true)};
    const CONNECTOR_ENABLED = true;
    const programArtifactUrls = new Set();
    window.addEventListener('pagehide', () => { for (const url of programArtifactUrls) URL.revokeObjectURL(url); programArtifactUrls.clear(); });
    let workbench = createInitialWorkbenchState(${scriptLiteral(serverUrl)});
    if (STATIC_EXPORT) workbench = reduceWorkbench(workbench, { type: 'tree.replace', tree: [] });
    const apply = action => { workbench = reduceWorkbench(workbench, action); return workbench; };
    const FRONTIER_SUITE_ID = ${scriptLiteral(options.benchmarkSuiteId ?? "")};
    const messages = document.getElementById('messages');
    const messagesInner = document.getElementById('messages-inner');
    const emptyState = document.getElementById('empty-state');
    const terminal = document.getElementById('terminal');
    const trace = document.getElementById('trace');
    const inspector = document.getElementById('inspect-json');
    const prompt = document.getElementById('prompt');
    const sendButton = document.getElementById('send');
    const devpanel = document.getElementById('devpanel');
    const devToggle = document.getElementById('dev-toggle');
    const approvalsBadge = document.getElementById('approvals-badge');
    const palette = document.getElementById('palette');
    const paletteInput = document.getElementById('palette-input');
    const paletteList = document.getElementById('palette-list');
    const sessionId = localStorage.getItem('scce.sessionId') || ('session.' + Math.random().toString(36).slice(2) + Date.now().toString(36));
    localStorage.setItem('scce.sessionId', sessionId);
    let typingRow = null;
    let streamingAnswerRow = null;
    let sending = false;
    let connectorOrigin = 'http://127.0.0.1:3873';
    let connectorToken = '';

    function toggleDevPanel(open) {
      devpanel.classList.toggle('open', open);
      devToggle.classList.toggle('active', open);
    }
    devToggle.addEventListener('click', () => toggleDevPanel(!devpanel.classList.contains('open')));
    document.getElementById('dev-close').addEventListener('click', () => toggleDevPanel(false));
    approvalsBadge.addEventListener('click', () => toggleDevPanel(true));

    function escapeHtml(value) {
      return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    function renderMarkdownLite(text) {
      const source = String(text || '');
      const blocks = source.split(/\\n{2,}/);
      return blocks.map(block => {
        const fence = /^\`\`\`([a-zA-Z0-9_+-]*)\\n([\\s\\S]*?)\\n?\`\`\`$/.exec(block.trim());
        if (fence) return '<pre><code>' + escapeHtml(fence[2]) + '</code></pre>';
        const lines = block.split(/\\n/).filter(Boolean);
        if (lines.length && lines.every(line => /^\\s*[-*]\\s+/.test(line))) {
          return '<ul>' + lines.map(line => '<li>' + inline(line.replace(/^\\s*[-*]\\s+/, '')) + '</li>').join('') + '</ul>';
        }
        return '<p>' + inline(block).replace(/\\n/g, '<br>') + '</p>';
      }).join('');
    }
    function inline(text) {
      let html = escapeHtml(text);
      html = html.replace(/\`([^\`\\n]+)\`/g, '<code>$1</code>');
      html = html.replace(/\\*\\*([^*\\n]+)\\*\\*/g, '<strong>$1</strong>');
      html = html.replace(/(^|\\s)\\*([^*\\n]+)\\*(?=\\s|$)/g, '$1<em>$2</em>');
      return html;
    }

    function add(role, text, detail, existingRow) {
      emptyState.style.display = 'none';
      const row = existingRow || document.createElement('div');
      row.className = 'row ' + role;
      const bubble = existingRow && existingRow.querySelector('.bubble') || document.createElement('div');
      bubble.className = 'bubble';
      if (role === 'owner') bubble.textContent = String(text || '');
      else bubble.innerHTML = renderMarkdownLite(text);
      if (!bubble.isConnected) row.appendChild(bubble);
      if (detail) {
        const details = document.createElement('details');
        details.className = 'details';
        const summary = document.createElement('summary');
        summary.textContent = 'Details';
        const pre = document.createElement('pre');
        pre.textContent = JSON.stringify(detail, null, 2);
        details.appendChild(summary);
        details.appendChild(pre);
        bubble.appendChild(details);
      }
      if (!row.isConnected) messagesInner.appendChild(row);
      messages.scrollTop = messages.scrollHeight;
      return row;
    }
    function showTyping(phase) {
      if (streamingAnswerRow) return;
      if (!typingRow) {
        typingRow = document.createElement('div');
        typingRow.className = 'row scce';
        typingRow.innerHTML = '<div class="bubble"><div class="typing"><span id="typing-phase"></span><span class="dots"><span>&bull;</span><span>&bull;</span><span>&bull;</span></span></div></div>';
        messagesInner.appendChild(typingRow);
      }
      typingRow.querySelector('#typing-phase').textContent = phase ? 'Working locally…' : 'Thinking locally…';
      messages.scrollTop = messages.scrollHeight;
    }
    function hideTyping() { if (typingRow) { typingRow.remove(); typingRow = null; } }
    let runningTaskId = '';
    function showAnswerPreview(answer) {
      hideTyping();
      streamingAnswerRow = add('scce', answer, undefined, streamingAnswerRow);
    }
    function setSending(next) {
      sending = next;
      setRuntimeStatus({ requestInFlight: next });
      sendButton.textContent = sending ? 'Stop' : 'Send';
      sendButton.classList.toggle('stop', sending);
    }

    function turnSurface(r) {
      if (r && typeof r.answer === 'string' && answerHasSpeech(r.answer)) return r.answer;
      const err = r && (r.error?.message || r.error || r.runtimeError || r.message);
      return err ? String(err) : 'turn.no_answer_surface';
    }
    function answerHasSpeech(text) { return /[\\p{L}\\p{N}]/u.test(String(text || '')); }
    // A withheld turn travels as typed data on the terminal frame; the error text is only a fallback surface.
    function terminalFrameError(frame) {
      const error = new Error(frame.error || JSON.stringify(frame.value) || 'stream.frame_failed');
      if (frame.detail !== undefined) error.detail = frame.detail;
      return error;
    }
    function withheldRow(error) {
      const view = withheldSurfaceView(error && error.detail);
      if (!view) return false;
      add('notice', view.message + (view.hint ? ' ' + view.hint : ''), { ...view.detail, reasonId: view.reasonId });
      return true;
    }
    function turnDetail(r) {
      return { dialogue: r.dialogue || null, proof: r.entailment?.proof || null, actionGraph: r.actionGraph || null, evidence: evidenceRows(r) };
    }
    function renderProgramArtifacts(row, turn) {
      const artifacts = programArtifactsFromTurn(turn);
      const bubble = row && row.querySelector('.bubble');
      if (!bubble || !artifacts.length || bubble.querySelector('.program-artifacts')) return;
      const section = document.createElement('section');
      section.className = 'program-artifacts';
      for (const artifact of artifacts) {
        const item = document.createElement('div');
        item.className = 'program-artifact';
        const link = document.createElement('a');
        link.href = '#';
        link.download = artifact.path.replaceAll('\\\\', '/').split('/').pop() || 'artifact';
        link.textContent = artifact.path;
        link.setAttribute('aria-label', artifact.path);
        link.addEventListener('click', () => {
          const url = URL.createObjectURL(new Blob([artifact.content], { type: artifact.mediaType }));
          link.href = url;
          programArtifactUrls.add(url);
          setTimeout(() => {
            URL.revokeObjectURL(url);
            programArtifactUrls.delete(url);
            if (link.href === url) link.href = '#';
          }, 1000);
        });
        item.appendChild(link);
        if (artifact.role === 'source' || artifact.role === 'test') {
          const details = document.createElement('details');
          const summary = document.createElement('summary');
          summary.textContent = artifact.path;
          const preview = document.createElement('pre');
          preview.textContent = artifact.content;
          details.appendChild(summary);
          details.appendChild(preview);
          item.appendChild(details);
        }
        section.appendChild(item);
      }
      bubble.appendChild(section);
    }
    function evidenceRows(r) {
      return (Array.isArray(r && r.evidence) ? r.evidence : []).slice(0, 12).map(span => {
        const provenance = (span && span.provenance) || {};
        return {
          id: String(span && span.id || ''),
          title: String(provenance.title || provenance.uri || span && span.sourceVersionId || ''),
          uri: String(provenance.uri || provenance.canonicalUri || ''),
          excerpt: String(span && (span.textPreview || span.text) || '').replace(/\\s+/g, ' ').slice(0, 240)
        };
      });
    }
    function renderEvidence(r) {
      const tree = document.getElementById('evidence-tree');
      if (!tree) return;
      const rows = evidenceRows(r);
      const derived = evidenceTreeFromTurn(r);
      apply({ type: 'evidence.replace', evidence: derived });
      tree.innerHTML = '';
      if (!rows.length) {
        if (!derived.length) { tree.textContent = 'side.evidence.empty'; return; }
        for (const item of derived) { const row = document.createElement('div'); row.textContent = item.label; tree.appendChild(row); }
        return;
      }
      for (const row of rows) {
        const item = document.createElement('div');
        item.className = 'evidence-item';
        const head = document.createElement('div');
        head.className = 'evidence-title';
        if (row.uri) {
          const link = document.createElement('a');
          link.href = row.uri; link.target = '_blank'; link.rel = 'noreferrer'; link.textContent = row.title || row.uri;
          head.appendChild(link);
        } else head.textContent = row.title || row.id;
        const body = document.createElement('div');
        body.className = 'evidence-excerpt';
        body.textContent = row.excerpt;
        item.appendChild(head); item.appendChild(body);
        tree.appendChild(item);
      }
    }
    function addFeedbackControls(dialogue, promptText) {
      if (!dialogue || !dialogue.conversationId) return;
      const row = document.createElement('div');
      row.className = 'feedback';
      const sendOutcome = async (status, correctionText) => {
        log('POST /api/turn/outcome ' + status);
        const body = { status, conversationId: dialogue.conversationId, turnId: dialogue.turnId, promptText };
        if (correctionText) body.correctionText = correctionText;
        const r = await post('/api/turn/outcome', body);
        setInspector({ dialogue, outcome: r });
        row.remove();
      };
      const accept = document.createElement('button'); accept.className = 'accept'; accept.title = 'turn.outcome.accepted'; accept.textContent = '\\u2713'; accept.onclick = () => sendOutcome('accepted');
      const reject = document.createElement('button'); reject.className = 'reject'; reject.title = 'turn.outcome.rejected'; reject.textContent = '\\u2717'; reject.onclick = () => sendOutcome('rejected');
      const correct = document.createElement('button'); correct.title = 'turn.outcome.corrected'; correct.textContent = '\\u270e'; correct.onclick = () => { const text = window.prompt('turn.outcome.corrected'); if (text && text.trim()) sendOutcome('corrected', text.trim()); };
      row.appendChild(accept); row.appendChild(reject); row.appendChild(correct);
      messagesInner.appendChild(row);
      messages.scrollTop = messages.scrollHeight;
    }
    function renderTerminal() {
      terminal.textContent = workbench.terminal.map(line => '$ ' + (line.text === 'terminal.ready' ? 'Ready' : line.text)).join('\\n');
      terminal.scrollTop = terminal.scrollHeight;
    }
    function log(text, stream) { apply({ type: 'terminal.append', line: { stream: stream || 'request', text } }); renderTerminal(); }
    function renderTrace() {
      trace.textContent = workbench.trace.map(event => event.typeId + ' ' + event.id + (event.summary ? ' ' + event.summary : '')).join('\\n');
    }
    function renderTree() {
      const host = document.getElementById('explorer-tree');
      if (!host) return;
      host.innerHTML = '';
      if (workbench.tree.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'hint';
        empty.textContent = 'Workspace offline';
        host.appendChild(empty);
        return;
      }
      for (const item of workbench.tree) {
        const row = document.createElement('div');
        row.textContent = item.label;
        row.title = item.kind;
        host.appendChild(row);
      }
    }
    function setInspector(value) {
      apply({ type: 'inspector.set', value });
      renderInspector();
    }
    function renderInspector() {
      inspector.textContent = JSON.stringify(workbench.inspector, null, 2);
    }
    function renderRuntimeStatus() {
      const pill = document.getElementById('status-runtime');
      const dot = document.getElementById('status-dot');
      if (!pill || !dot) return;
      const busy = Boolean(workbench.status.requestInFlight);
      pill.textContent = busy ? 'Request active' : (workbench.status.ready ? '' : 'Runtime offline');
      dot.classList.toggle('busy', busy);
      dot.classList.toggle('down', !busy && !workbench.status.ready);
    }
    function setRuntimeStatus(status) { apply({ type: 'status.patch', status }); renderRuntimeStatus(); }
    async function postTurnStream(url, body, onFrame) {
      const response = await apiFetch(url, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/x-ndjson' }, body: JSON.stringify(body) });
      return continueTurnStream(response, { reconnectUrl: '', latestSequence: 0, promptText: String(body.text || '') }, onFrame);
    }
    async function continueTurnStream(response, state, onFrame) {
      let result;
      while (!result) {
        let terminalFailure = false;
        if (!response.ok) { const text = await response.text(); throw new Error(text || ('HTTP ' + response.status)); }
        if (!response.body) throw new Error('stream.body_unavailable');
        const reader = response.body.getReader(); const decoder = new TextDecoder(); let pending = '';
        try {
          while (true) {
            const next = await reader.read(); pending += decoder.decode(next.value || new Uint8Array(), { stream: !next.done });
            const lines = pending.split('\\n'); pending = lines.pop() || '';
            for (const line of lines) {
              if (!line.trim()) continue;
              const frame = JSON.parse(line); onFrame(frame);
              if (frame.streamUrl) state.reconnectUrl = String(frame.streamUrl);
              if (Number.isFinite(Number(frame.sequence))) state.latestSequence = Math.max(state.latestSequence, Number(frame.sequence));
              if (frame.taskId) state.taskId = String(frame.taskId);
              if (state.reconnectUrl) localStorage.setItem('scce.activeTurnTask', JSON.stringify(state));
              if (frame.type === 'result') result = frame.value;
              if (frame.type === 'error' || frame.type === 'cancelled') { terminalFailure = true; throw terminalFrameError(frame); }
            }
            if (next.done) break;
          }
          if (pending.trim()) {
            const frame = JSON.parse(pending); onFrame(frame);
            if (frame.streamUrl) state.reconnectUrl = String(frame.streamUrl);
            if (Number.isFinite(Number(frame.sequence))) state.latestSequence = Math.max(state.latestSequence, Number(frame.sequence));
            if (frame.taskId) state.taskId = String(frame.taskId);
            if (frame.type === 'result') result = frame.value;
            if (frame.type === 'error' || frame.type === 'cancelled') { terminalFailure = true; throw terminalFrameError(frame); }
          }
        } catch (error) {
          if (terminalFailure || !state.reconnectUrl) throw error;
        }
        if (result) break;
        if (!state.reconnectUrl) throw new Error('stream.no_task_receipt');
        await new Promise(resolve => setTimeout(resolve, 500));
        response = await apiFetch(state.reconnectUrl + '?after=' + state.latestSequence, { headers: { accept: 'application/x-ndjson' } });
      }
      localStorage.removeItem('scce.activeTurnTask');
      return result;
    }
    async function resumeStoredTurn() {
      const raw = localStorage.getItem('scce.activeTurnTask'); if (!raw) return;
      let state; try { state = JSON.parse(raw); } catch { localStorage.removeItem('scce.activeTurnTask'); return; }
      if (!state || !state.reconnectUrl) { localStorage.removeItem('scce.activeTurnTask'); return; }
      setSending(true);
      showTyping('');
      try {
        const stream = await apiFetch(state.reconnectUrl + '?after=' + Number(state.latestSequence || 0), { headers: { accept: 'application/x-ndjson' } });
        const result = await continueTurnStream(stream, state, frame => {
          if (frame.type === 'progress') showTyping(frame.phase);
          if (typeof frame.answer === 'string' && answerHasSpeech(frame.answer)) showAnswerPreview(frame.answer);
        });
        hideTyping(); setSending(false);
        const answerRow = add('scce', turnSurface(result), turnDetail(result), streamingAnswerRow);
        renderProgramArtifacts(answerRow, result);
        streamingAnswerRow = null;
        addFeedbackControls(result.dialogue, String(state.promptText || ''));
        setInspector({ dialogue: result.dialogue, proof: result.entailment?.proof, actionGraph: result.actionGraph });
      } catch (error) {
        hideTyping(); setSending(false);
        if (streamingAnswerRow) { streamingAnswerRow.remove(); streamingAnswerRow = null; }
        if (!withheldRow(error)) add('error', error.message);
      }
    }
    async function post(url, body) { const r = await apiFetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); const t = await r.text(); const j = t ? JSON.parse(t) : null; if (!r.ok) throw httpFailure(r.status, j); return j; }
    function httpFailure(status, payload) { const error = new Error((payload && payload.error) || JSON.stringify(payload) || ('HTTP ' + status)); error.status = status; if (payload && payload.detail !== undefined) error.detail = payload.detail; return error; }
    // Settings and local models (Phase 6/8): labels come from the locale table (settings.<key>).
    async function loadSettings() {
      const host = document.getElementById('settings-form'); if (!host) return;
      try {
        const view = await get('/api/settings');
        host.innerHTML = '';
        for (const field of view.fields) {
          const row = document.createElement('label'); row.className = 'setting';
          const name = document.createElement('span'); name.textContent = field.key; row.appendChild(name);
          let input;
          if (field.kind === 'boolean') { input = document.createElement('input'); input.type = 'checkbox'; input.checked = field.value === true; }
          else if (field.kind === 'choice') { input = document.createElement('select'); for (const choice of field.choices || []) { const o = document.createElement('option'); o.value = choice; o.textContent = choice; if (choice === field.value) o.selected = true; input.appendChild(o); } }
          else { input = document.createElement('input'); input.type = field.kind === 'number' ? 'number' : 'text'; input.value = field.value == null ? '' : String(field.value); }
          const status = document.createElement('em');
          input.addEventListener('change', async () => {
            const value = field.kind === 'boolean' ? input.checked : input.value;
            try { await post('/api/settings', { key: field.key, value }); status.textContent = 'side.settings.saved'; }
            catch (error) { status.textContent = String(error.message || error).slice(0, 120); }
          });
          row.appendChild(input); row.appendChild(status); host.appendChild(row);
        }
      } catch (error) { host.textContent = String(error.message || error); }
    }
    async function loadModels() {
      const host = document.getElementById('models-list'); if (!host) return;
      try {
        const view = await get('/api/models');
        host.innerHTML = '';
        if (!view.models.length) { host.textContent = 'side.models.empty'; return; }
        for (const model of view.models) {
          const row = document.createElement('div'); row.className = 'model';
          row.appendChild(Object.assign(document.createElement('span'), { textContent: (model.active ? '* ' : '') + model.id + '  ' + model.size + (model.active ? '  (' + 'side.models.active' + ')' : '') }));
          for (const [label, action] of [['side.models.use_visual', () => Promise.all([post('/api/settings', { key: 'ingestion.visual.embeddings.modelId', value: model.id }), post('/api/settings', { key: 'ingestion.visual.embeddings.modelDir', value: view.modelDir })])], ['side.models.remove', () => post('/api/models/remove', { modelId: model.id })]]) {
            const button = document.createElement('button'); button.className = 'small-btn'; button.textContent = label;
            button.addEventListener('click', async () => { try { await action(); await loadModels(); await loadSettings(); } catch (error) { row.appendChild(Object.assign(document.createElement('em'), { textContent: String(error.message || error).slice(0, 120) })); } });
            row.appendChild(button);
          }
          host.appendChild(row);
        }
      } catch (error) { host.textContent = String(error.message || error); }
    }
    const modelDownload = document.getElementById('model-download');
    if (modelDownload) modelDownload.addEventListener('click', async () => {
      const modelId = window.prompt('side.models.download_prompt'); if (!modelId) return;
      modelDownload.disabled = true;
      try { await post('/api/models/download', { modelId, kind: 'clip' }); await loadModels(); }
      catch (error) { window.alert(String(error.message || error).slice(0, 200)); }
      finally { modelDownload.disabled = false; }
    });
    async function get(url) { const r = await apiFetch(url); const t = await r.text(); const j = t ? JSON.parse(t) : null; if (!r.ok) throw httpFailure(r.status, j); return j; }
    function localApiOrigin(value) {
      const parsed = new URL(String(value || '').trim());
      if (parsed.protocol !== 'http:' || parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash || !['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname.toLowerCase())) throw new Error('Loopback required');
      return parsed.origin;
    }
    try {
      const savedApiOrigin = localStorage.getItem('scce.localApiOrigin');
      const configuredApiOrigin = ${scriptLiteral(serverUrl || "http://127.0.0.1:3873")};
      connectorOrigin = localApiOrigin(STATIC_EXPORT ? (savedApiOrigin || configuredApiOrigin) : (configuredApiOrigin || savedApiOrigin));
    } catch {}
    function apiUrl(path) {
      const target = new URL(path, connectorOrigin);
      if (target.origin !== connectorOrigin) throw new Error('Loopback only');
      return target.href;
    }
    function apiFetch(path, init = {}) {
      const headers = new Headers(init.headers || {});
      if (CONNECTOR_ENABLED) {
        if (!connectorToken) throw new Error('Connect runtime');
        headers.set('authorization', 'Bearer ' + connectorToken);
      }
      return fetch(apiUrl(path), { ...init, headers });
    }
    if (CONNECTOR_ENABLED) {
      const dialog = document.getElementById('connector-dialog');
      const status = document.getElementById('connector-status');
      document.getElementById('connector-origin').value = connectorOrigin;
      document.getElementById('connector-open').addEventListener('click', () => dialog.showModal());
      document.getElementById('connector-close').addEventListener('click', () => dialog.close());
      document.getElementById('connector-save').addEventListener('click', async () => {
        const button = document.getElementById('connector-save');
        button.disabled = true;
        status.textContent = 'Checking runtime';
        try {
          connectorOrigin = localApiOrigin(document.getElementById('connector-origin').value);
          connectorToken = document.getElementById('connector-token').value.trim();
          if (!connectorToken) throw new Error('Token required');
          const response = await apiFetch('/api/ready');
          const payload = await response.json();
          if (response.status !== 200 && response.status !== 503) throw httpFailure(response.status, payload);
          localStorage.setItem('scce.localApiOrigin', connectorOrigin);
          setRuntimeStatus({ ready: payload.ok === true });
          status.textContent = payload.ok ? 'Connected' : 'Still warming';
          document.getElementById('connector-token').value = '';
          void loadSettings(); void loadModels(); void refreshApprovals();
          void resumeStoredTurn();
          setTimeout(() => dialog.close(), 700);
          if (new URLSearchParams(location.search).has('q')) setTimeout(() => sendButton.click(), 750);
        } catch (error) { connectorToken = ''; status.textContent = String(error.message || error); }
        finally { button.disabled = false; }
      });
      document.getElementById('build-source')?.addEventListener('click', async () => {
        const button = document.getElementById('build-source');
        const status = document.getElementById('build-status');
        const remoteUrl = document.getElementById('build-repository').value.trim();
        const commitSha = document.getElementById('build-commit').value.trim();
        if (!/^[0-9a-f]{40}$/iu.test(commitSha)) { status.textContent = 'SHA required'; return; }
        button.disabled = true;
        status.textContent = 'Submitting source';
        let serverFailure = false;
        let completed = false;
        const handleBuildFrame = frame => {
          if (frame.type === 'accepted') status.textContent = 'Build accepted';
          if (frame.type === 'result') {
            const receipt = frame.receipt || {}; const snapshot = receipt.snapshot || {}; const training = receipt.training || {};
            const bounds = receipt.bounds || {};
            status.textContent = 'Build complete. ' + String(receipt.remoteUrl || remoteUrl) + '@' + String(receipt.commitSha || commitSha) + ': ' + Number(snapshot.fileCount || 0) + ' source files (' + Number(snapshot.totalBytes || 0) + ' bytes; configured maximum ' + Number(bounds.maxTotalBytes || 0) + ' bytes); ' + Number(training.docsTrained || 0) + ' documents trained; snapshot ' + String(snapshot.snapshotHash || 'unreported') + '.';
            completed = true;
          }
          if (frame.type === 'error') { serverFailure = true; throw new Error(String(frame.error || 'Build failed')); }
        };
        try {
          const response = await apiFetch('/api/ingest/github?stream=1', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/x-ndjson' }, body: JSON.stringify({ remoteUrl, commitSha }) });
          if (!response.ok) { serverFailure = true; const body = await response.text(); throw new Error(body || ('HTTP ' + response.status)); }
          if (!response.body) throw new Error('Progress unavailable');
          const reader = response.body.getReader(); const decoder = new TextDecoder(); let pending = '';
          while (true) {
            const next = await reader.read(); pending += decoder.decode(next.value || new Uint8Array(), { stream: !next.done });
            const lines = pending.split('\\n'); pending = lines.pop() || '';
            for (const line of lines) {
              if (!line.trim()) continue;
              handleBuildFrame(JSON.parse(line));
            }
            if (next.done) break;
          }
          if (pending.trim()) handleBuildFrame(JSON.parse(pending));
          if (!completed) throw new Error('Build incomplete');
        } catch (error) { status.textContent = (serverFailure ? 'Build failed: ' : 'Build incomplete: ') + String(error.message || error); }
        finally { button.disabled = false; }
      });
    }
    async function refreshApprovals() { const r = await get('/api/session/approvals'); renderApprovals(r); return r; }
    function heldItem(item, onDone) {
      const box = document.createElement('div'); box.className = 'approval-item';
      const title = document.createElement('strong'); title.textContent = item.title || item.uri; box.appendChild(title);
      const uri = document.createElement('code'); uri.textContent = item.uri; box.appendChild(uri);
      const preview = document.createElement('div'); preview.className = 'hint'; preview.textContent = item.preview || item.snippet || ''; box.appendChild(preview);
      for (const decision of ['promoted', 'rejected']) {
        const button = document.createElement('button'); button.textContent = 'learning.review.' + decision;
        button.onclick = async () => { log('POST /api/learning/review ' + decision); try { const r = await post('/api/learning/review', { id: item.id, decision }); setInspector(r); box.remove(); if (onDone) await onDone(decision); } catch (e) { preview.textContent = e.message; } };
        box.appendChild(button);
      }
      return box;
    }
    async function refreshLearning() {
      const list = document.getElementById('learning-list'); if (!list) return;
      const r = await get('/api/learning/held'); list.innerHTML = '';
      if (!r.held || !r.held.length) { const d = document.createElement('div'); d.textContent = 'side.learning.none'; list.appendChild(d); return r; }
      for (const item of r.held) list.appendChild(heldItem(item, refreshLearning));
      return r;
    }
    // Consent and truthfulness controls ride on the answer row: ask before searching, confirm before learning.
    function addLearningControls(r, text) {
      const motion = r && r.runtimeMotion; if (!motion || typeof motion !== 'object') return;
      const resend = async () => { add('scce', 'learn.retry'); prompt.value = text; sendButton.onclick(); };
      if (motion.status === 'awaiting_consent' && motion.consent && motion.consent.planId) {
        const row = document.createElement('div'); row.className = 'row scce';
        const bubble = document.createElement('div'); bubble.className = 'bubble'; bubble.textContent = 'learn.offer';
        const button = document.createElement('button'); button.textContent = 'learn.offer.yes';
        button.onclick = async () => { log('POST /api/session/approve ' + motion.consent.planId); try { await post('/api/session/approve', { planId: motion.consent.planId }); button.disabled = true; await refreshApprovals(); await resend(); } catch (e) { bubble.textContent = e.message; } };
        const reject = document.createElement('button'); reject.textContent = 'learn.offer.no';
        reject.onclick = async () => { log('POST /api/session/reject ' + motion.consent.planId); try { await post('/api/session/reject', { planId: motion.consent.planId }); button.disabled = true; reject.disabled = true; bubble.textContent = 'learn.offer.declined'; await refreshApprovals(); } catch (e) { bubble.textContent = e.message; } };
        bubble.appendChild(document.createElement('br')); bubble.appendChild(button); bubble.appendChild(reject); row.appendChild(bubble); messages.appendChild(row); messages.scrollTop = messages.scrollHeight;
      }
      if (motion.status === 'held_for_review' && Array.isArray(motion.heldSources) && motion.heldSources.length) {
        const row = document.createElement('div'); row.className = 'row scce';
        const bubble = document.createElement('div'); bubble.className = 'bubble'; bubble.textContent = 'learn.held';
        let remaining = motion.heldSources.length;
        for (const item of motion.heldSources) bubble.appendChild(heldItem(item, async decision => { remaining--; await refreshLearning(); if (remaining === 0 && decision === 'promoted') await resend(); }));
        row.appendChild(bubble); messages.appendChild(row); messages.scrollTop = messages.scrollHeight;
      }
    }
    function renderApprovals(state) {
      document.getElementById('operator-grant-toggle').checked = Boolean(state.operatorGrant);
      const list = document.getElementById('approval-list');
      list.innerHTML = '';
      const pending = state.pending || [];
      approvalsBadge.classList.toggle('show', pending.length > 0);
      approvalsBadge.textContent = pending.length > 0 ? String(pending.length) : '';
      if (!pending.length) { const d = document.createElement('div'); d.textContent = state.operatorGrant ? 'side.approvals.operator_grant_enabled' : 'side.approvals.none'; list.appendChild(d); return; }
      pending.forEach(item => {
        const box = document.createElement('div'); box.className = 'approval-item';
        const curriculum = item.input && typeof item.input === 'object' && item.input.kind === 'learning_source_acquisition' && typeof item.input.query === 'string' ? item.input : null;
        if (curriculum) {
          const title = document.createElement('strong'); title.textContent = 'learn.curriculum.title' + ': ' + curriculum.query; box.appendChild(title);
          const why = document.createElement('code'); why.textContent = curriculum.rationale || item.reason || ''; box.appendChild(why);
          const button = document.createElement('button'); button.textContent = 'learn.curriculum.pursue';
          button.onclick = async () => { log('POST /api/learning/pursue ' + item.planId); button.disabled = true; try { const r = await post('/api/learning/pursue', { planId: item.planId }); setInspector(r); add('scce', r.answer || 'learn.held', r.runtimeMotion); addLearningControls(r, curriculum.query); await refreshLearning(); await refreshApprovals(); } catch (e) { why.textContent = e.message; button.disabled = false; } };
          box.appendChild(button); list.appendChild(box); return;
        }
        const title = document.createElement('strong'); title.textContent = item.capabilityId; box.appendChild(title);
        const code = document.createElement('code'); code.textContent = item.planId; box.appendChild(code);
        const reason = document.createElement('code'); reason.textContent = item.reason || 'approval.required'; box.appendChild(reason);
        const button = document.createElement('button'); button.textContent = 'side.approvals.approve'; button.onclick = async () => { log('POST /api/session/approve ' + item.planId); const r = await post('/api/session/approve', { planId: item.planId }); setInspector(r); renderApprovals(r.session); };
        const reject = document.createElement('button'); reject.textContent = 'side.approvals.reject'; reject.onclick = async () => { log('POST /api/session/reject ' + item.planId); const r = await post('/api/session/reject', { planId: item.planId }); setInspector(r); renderApprovals(r.session); };
        box.appendChild(button); box.appendChild(reject); list.appendChild(box);
      });
    }
    function openPalette() { apply({ type: 'palette.toggle', open: true }); palette.classList.add('open'); paletteInput.value = ''; renderPalette(''); paletteInput.focus(); }
    function closePalette() { apply({ type: 'palette.toggle', open: false }); palette.classList.remove('open'); }
    const commands = workbench.commands;
    function renderPalette(q) {
      const needle = q.toLowerCase();
      paletteList.innerHTML = '';
      commands
        .filter(c => (c.label + ' ' + c.detail + ' ' + c.group).toLowerCase().includes(needle))
        .forEach((c, i) => {
          const d = document.createElement('div');
          d.className = 'cmd' + (i === 0 ? ' active' : '');
          d.innerHTML = '<strong></strong><span></span>';
          d.querySelector('strong').textContent = c.label;
          d.querySelector('span').textContent = c.detail + (c.accelerator ? '  ' + c.accelerator : '');
          d.onclick = () => runCommand(c.id);
          paletteList.appendChild(d);
        });
    }
    async function editCode() {
      const targetPath = window.prompt('prompt.code_path');
      if (!targetPath || !targetPath.trim()) return;
      const request = window.prompt('prompt.code_request');
      if (!request || !request.trim()) return;
      const available = await get('/api/workspace/code/validation-policies');
      if (!Array.isArray(available.policies)) throw new Error('workspace.code.validation_policies.invalid');
      const policies = available.policies.concat([{ label: 'workspace.build', checks: ['workspace.code.validation_policy.none'] }]);
      const policyMenu = policies.map((policy, index) => (index + 1) + ') ' + (policy.id || policy.label) + ' [' + policy.checks.join(', ') + '] ' + available.provider).join('\\n');
      const policyChoice = window.prompt('workspace.code.validation_policy' + '\\n' + policyMenu);
      if (policyChoice === null) return;
      const policy = policies[Number(policyChoice) - 1];
      if (!policy) throw new Error('workspace.code.validation_policy.required');
      const validationPolicyId = policy.id;
      async function edit(codeRequest) {
        const input = { path: targetPath.trim(), request: codeRequest, ...(validationPolicyId ? { validationPolicyId } : {}) };
        let edited = await post('/api/workspace/code', input);
        if (edited && edited.pendingApproval) {
          const pending = edited.pendingApproval;
          if (pending.capabilityId !== 'workspace.code' || !pending.planId || !pending.fingerprint) throw new Error('workspace.code.approval.invalid');
          if (!window.confirm('workspace.code.approve: ' + targetPath.trim() + ' / ' + (validationPolicyId || 'workspace.build') + ' / ' + pending.planId + ' / ' + pending.fingerprint)) return edited;
          const approval = await post('/api/session/approve', { planId: pending.planId });
          if (!approval.approved || approval.approved.planId !== pending.planId || approval.approved.capabilityId !== 'workspace.code') throw new Error('workspace.code.approval.plan_mismatch');
          edited = await post('/api/workspace/code', input);
          if (edited && edited.pendingApproval) throw new Error('workspace.code.approval.renewal_required');
        }
        return edited;
      }
      log('POST /api/workspace/code ' + targetPath);
      let result = await edit(request.trim());
      // The compiler owns several fixes here; the owner chooses rather than SCCE guessing.
      if (result && result.outcome === 'awaiting_selection' && Array.isArray(result.candidates) && result.candidates.length) {
        const menu = result.candidates.map((candidate, index) => (index + 1) + ') TS' + candidate.diagnosticCode + ' ' + candidate.fixName).join('\\n');
        const choice = window.prompt('code.choose' + '\\n' + menu, '1');
        const index = Number(choice) - 1;
        const candidate = result.candidates[index];
        if (!candidate) { setInspector(result); toggleDevPanel(true); return; }
        result = await edit(request.trim() + ' codeFixIdentity:' + candidate.codeFixIdentity);
      }
      setInspector(result);
      toggleDevPanel(true);
      add('scce', 'workspace.code.' + String(result && (result.pendingApproval ? 'pending_approval' : result.outcome)) + ' ' + targetPath.trim(), result);
    }
    async function runCommand(id) {
      closePalette();
      try {
        if (id === 'kernel.turn') return sendButton.click();
        if (id === 'workspace.code') return await editCode();
        if (id === 'kernel.codebase_ingest') { const p = window.prompt('prompt.codebase_path'); if (!p || !p.trim()) return; log('POST /api/codebase/ingest'); const r = await post('/api/codebase/ingest', { path: p.trim() }); setInspector(r); toggleDevPanel(true); return; }
        if (id === 'workspace.init') { const p = window.prompt('prompt.workspace_path'); if (!p || !p.trim()) return; log('POST /api/workspace/init'); const r = await post('/api/workspace/init', { path: p.trim() }); setInspector(r); toggleDevPanel(true); return; }
        if (id === 'workspace.ingest') { const p = window.prompt('prompt.workspace_path'); log('POST /api/workspace/ingest'); const r = await post('/api/workspace/ingest', p && p.trim() ? { path: p.trim() } : {}); setInspector(r); toggleDevPanel(true); return; }
        if (id === 'workspace.ask') { const q = window.prompt('prompt.workspace_question'); if (!q || !q.trim()) return; log('POST /api/workspace/ask'); const r = await post('/api/workspace/ask', { question: q.trim() }); setInspector(r); add('scce', r.answer || JSON.stringify(r)); return; }
        if (id === 'session.approvals') { log('GET /api/session/approvals'); const r = await refreshApprovals(); setInspector(r); toggleDevPanel(true); return; }
        if (id === 'session.operator_grant') { const next = !document.getElementById('operator-grant-toggle').checked; log('POST /api/session/operator-grant ' + next); const r = await post('/api/session/operator-grant', { enabled: next }); renderApprovals(r); setInspector(r); toggleDevPanel(true); return; }
        if (id === 'kernel.ingest') { const target = window.prompt('prompt.ingest_target'); if (!target || !target.trim()) return; log('POST /api/ingest'); const r = await post('/api/ingest', target.trim().includes('://') ? { uri: target.trim() } : { path: target.trim() }); setInspector(r); toggleDevPanel(true); return; }
        if (id === 'kernel.train') { log('POST /api/train'); const r = await post('/api/train', { config: {} }); setInspector(r); toggleDevPanel(true); return; }
        if (id === 'benchmark.run') { if (!FRONTIER_SUITE_ID) { log('benchmark.suite_unconfigured', 'error'); return; } log('POST /api/benchmark'); const r = await post('/api/benchmark', { suite: FRONTIER_SUITE_ID }); setInspector(r); toggleDevPanel(true); return; }
        const command = commands.find(c => c.id === id);
        const endpoint = command && command.detail.startsWith('GET ') ? command.detail.slice(4) : '';
        if (!endpoint) { log('unhandled command ' + id, 'error'); return; }
        log('GET ' + endpoint);
        const r = await get(endpoint);
        setInspector(r);
        if (id === 'inspect.snapshot') { apply({ type: 'tree.replace', tree: treeFromSnapshot(r) }); renderTree(); }
        if (id === 'runtime.ready') setRuntimeStatus({ ready: Boolean(r && r.ok) });
        toggleDevPanel(true);
      } catch (e) { inspector.textContent = e.message; toggleDevPanel(true); }
    }
    paletteInput.oninput = () => renderPalette(paletteInput.value);
    paletteInput.onkeydown = e => { if (e.key === 'Escape') closePalette(); if (e.key === 'Enter') paletteList.querySelector('.cmd')?.click(); };
    document.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); }
      if (e.key === 'Escape' && palette.classList.contains('open')) closePalette();
    });
    function autoGrow() { prompt.style.height = 'auto'; prompt.style.height = Math.min(200, prompt.scrollHeight) + 'px'; }
    prompt.addEventListener('input', autoGrow);
    prompt.addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); sendButton.click(); }
    });
    sendButton.onclick = async () => {
      if (sending) {
        if (!runningTaskId) return;
        log('POST /api/turn/task/' + runningTaskId + '/cancel');
        try { await post('/api/turn/task/' + runningTaskId + '/cancel', {}); } catch (e) { add('error', e.message); }
        return;
      }
      const text = prompt.value.trim(); if (!text) return;
      add('owner', text);
      prompt.value = ''; autoGrow();
      setSending(true); showTyping('');
      log('POST /api/turn?stream=1');
      try {
        const r = await postTurnStream('/api/turn?stream=1', { text, operationId: crypto.randomUUID(), sessionId, conversationId: sessionId }, frame => {
          if (frame.taskId) runningTaskId = String(frame.taskId);
          if (frame.type === 'progress') showTyping(frame.phase);
          // The extension shows the answer the moment the kernel settles it; the workbench dropped that frame and waited.
          if (typeof frame.answer === 'string' && answerHasSpeech(frame.answer)) showAnswerPreview(frame.answer);
        });
        hideTyping(); setSending(false); runningTaskId = '';
        const hasValidatedProgramArtifacts = programArtifactsFromTurn(r).length > 0;
        // A source-tested program artifact is its own validated output even if unrelated factual evidence was inconclusive.
        const answerRow = add(!hasValidatedProgramArtifacts && r.assistantForce === 'insufficient_support' && !(r.evidence || []).length ? 'notice' : 'scce', turnSurface(r), turnDetail(r), streamingAnswerRow);
        renderProgramArtifacts(answerRow, r);
        streamingAnswerRow = null;
        renderEvidence(r);
        addLearningControls(r, text);
        addFeedbackControls(r.dialogue, text);
        setInspector({ dialogue: r.dialogue, proof: r.entailment?.proof, pca: r.proofCarryingAnswer, pface: r.pface, language: r.languageAcquisition, actionGraph: r.actionGraph, functionalCognition: r.functionalCognition });
        apply({ type: 'trace.replace', events: traceFromEvents(r.events || []) });
        renderTrace();
        await refreshApprovals();
      } catch (e) {
        hideTyping(); setSending(false); runningTaskId = '';
        if (streamingAnswerRow) { streamingAnswerRow.remove(); streamingAnswerRow = null; }
        if (!withheldRow(e)) add('error', e.message);
      }
    };
    document.getElementById('inspect').onclick = async () => { log('GET /api/inspect?target=snapshot'); try { const r = await get('/api/inspect?target=snapshot'); setInspector(r); } catch (e) { inspector.textContent = e.message; } };
    document.getElementById('refresh-learning').onclick = async () => { log('GET /api/learning/held'); try { const r = await refreshLearning(); setInspector(r); } catch (e) { inspector.textContent = e.message; } };
    document.getElementById('refresh-approvals').onclick = async () => { log('GET /api/session/approvals'); try { const r = await refreshApprovals(); setInspector(r); } catch (e) { inspector.textContent = e.message; } };
    document.getElementById('operator-grant-toggle').onchange = async e => { log('POST /api/session/operator-grant ' + e.target.checked); try { const r = await post('/api/session/operator-grant', { enabled: e.target.checked }); renderApprovals(r); setInspector(r); } catch (err) { inspector.textContent = err.message; e.target.checked = !e.target.checked; } };
    renderTree();
    renderTerminal();
    renderTrace();
    renderRuntimeStatus();
    // Wait for an operator-provided loopback token before checking runtime readiness.
    setRuntimeStatus({ ready: false });
    prompt.focus();
    // A shareable link that asks on arrival: /?q=Who%20is%20Ada%20Lovelace%3F
    const linkedQuestion = new URLSearchParams(location.search).get('q');
    if (linkedQuestion && linkedQuestion.trim()) {
      prompt.value = linkedQuestion.trim(); autoGrow();
      if (connectorToken) setTimeout(() => sendButton.click(), 250);
      else document.getElementById('connector-dialog').showModal();
    }
  </script>
</body>
</html>`;
}

function escapeHtml(value: string): string {
  let out = "";
  for (const char of value) {
    if (char === "&") out += "&amp;";
    else if (char === "<") out += "&lt;";
    else if (char === ">") out += "&gt;";
    else if (char === '"') out += "&quot;";
    else if (char === "'") out += "&#39;";
    else out += char;
  }
  return out;
}
