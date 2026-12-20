// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import * as vscode from "vscode";
import { ScceClient, ScceWithheldTurnError } from "./client.js";
import { ChatParticipantSessionRegistry, historyPromptsOf } from "./chat-session-registry.js";
import { withheldSurfaceView } from "./withheld-surface.js";

export const CHAT_PARTICIPANT_ID = "scce.chat";

/**
 * The native VS Code chat participant (`@scce` in the Chat view). It is a
 * surface over the same local server turn path as the SCCE chat view -- no
 * second cognitive path, no model call. A decline is rendered as the reply,
 * with its typed reason, exactly as in the other clients.
 */
export function registerChatParticipant(
  client: () => Promise<ScceClient>,
  output: vscode.OutputChannel
): vscode.Disposable {
  // One registry per participant registration: threads are distinguished by
  // their history chains, never by a shared constant (see the registry).
  const sessions = new ChatParticipantSessionRegistry();
  const handler: vscode.ChatRequestHandler = async (request, context, stream, token) => {
    const prompt = request.prompt.trim();
    if (!prompt) {
      stream.markdown("Ask me about the workspace or anything the local brain has learned.");
      return;
    }
    const controller = new AbortController();
    const cancellation = token.onCancellationRequested(() => controller.abort());
    try {
      stream.progress("Asking the local SCCE engine…");
      const activeClient = await client();
      const sessionId = sessions.resolve(historyPromptsOf(context.history), prompt);
      const answer = await activeClient.streamTurn(
        { text: prompt, sessionId },
        frame => {
          if (frame.phase) stream.progress(frame.phase);
        },
        controller.signal
      );
      const text = typeof answer.answer === "string" ? answer.answer.trim() : "";
      if (text) {
        stream.markdown(text);
      } else {
        stream.markdown("The engine returned no answer surface for that request.");
      }
      const evidence = Array.isArray(answer.evidence) ? answer.evidence : [];
      if (evidence.length) {
        stream.markdown(`\n\n_Evidence admitted: ${evidence.length} span${evidence.length === 1 ? "" : "s"}._`);
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      const withheld = error instanceof ScceWithheldTurnError ? withheldSurfaceView(error.withheld) : undefined;
      if (withheld) {
        output.appendLine(`[chat-participant] withheld ${withheld.reasonId}`);
        stream.markdown(withheld.message);
        if (withheld.hint) stream.markdown(`\n\n${withheld.hint}`);
        stream.markdown(`\n\n_Declined: \`${withheld.reasonId}\`_`);
        return;
      }
      const message = error instanceof Error ? error.message : String(error);
      output.appendLine(`[chat-participant] ${message}`);
      stream.markdown(`SCCE could not complete that request: ${message}`);
      stream.markdown("\n\nCheck that the local server is running and that a bearer token is set (`SCCE: Set Local Server Token`) -- mutating requests require one.");
    } finally {
      cancellation.dispose();
    }
  };
  const participant = vscode.chat.createChatParticipant(CHAT_PARTICIPANT_ID, handler);
  participant.iconPath = new vscode.ThemeIcon("pulse");
  participant.followupProvider = {
    provideFollowups: () => [
      { prompt: "What evidence do you have for that?", label: "Ask about evidence" },
      { prompt: "Summarize what you know about this workspace.", label: "Workspace summary" }
    ]
  };
  return participant;
}
