// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { createServer } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { createCapabilityRegistry, createConnectorCapabilityOperations, createRuntimeCapabilities, DEFAULT_POLICY, type ConnectorPort } from "@scce/kernel";
import { capabilityRuntimeFixture } from "../../../kernel/src/__tests__/fixtures/capability-runtime.js";
import { handleRequest, type ApiContext } from "../routes.js";

// Draft rollback is the compensation path for outlook.create_draft (outlook.delete_draft):
// it must delete the draft the create actually produced, and only for an approved caller
// identifying that same create operation.

const servers: ReturnType<typeof createServer>[] = [];

afterEach(async () => {
  await Promise.all(servers.splice(0).map(server => new Promise<void>(resolve => server.close(() => resolve()))));
});

function fakeApprovals(approvedCapabilityIds: Set<string>) {
  return {
    isApproved: (input: { capabilityId: string }) => approvedCapabilityIds.has(input.capabilityId),
    requestApproval: (input: { capabilityId: string; input: unknown; reason: string }) => ({ capabilityId: input.capabilityId, reason: input.reason, requestedAt: 0 }),
    snapshot: () => ({ pending: [] })
  };
}

async function startFixture(input: { approvedCapabilityIds?: Set<string>; connectors: Record<string, (...args: never[]) => Promise<unknown>> }): Promise<string> {
  const durable = capabilityRuntimeFixture();
  const executive = durable.executive();
  const capabilities = createRuntimeCapabilities({ executive, blobs: durable.blobs,
    operations: createConnectorCapabilityOperations({ connectors: input.connectors as unknown as ConnectorPort, blobs: durable.blobs,
      capabilities: createCapabilityRegistry({ outlook: true }).all() }) });
  const context = {
    runtime: {
      approvals: fakeApprovals(input.approvedCapabilityIds ?? new Set()),
      connectors: input.connectors,
      executive,
      capabilities
    },
    config: { server: { url: "http://127.0.0.1:0" }, policy: DEFAULT_POLICY, security: { informationAccess: { principalId: "owner.test" } } },
    startupReadiness: { snapshot: () => ({ phase: "ready" as const, complete: true }) }
  } as unknown as ApiContext;
  const server = createServer((request, response) => {
    void handleRequest(request, response, context);
  });
  servers.push(server);
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("fixture server has no TCP address");
  return `http://127.0.0.1:${address.port}`;
}

async function post(url: string, path: string, payload: unknown, operationId = "draft.operation.1"): Promise<{ status: number; body: Record<string, unknown> }> {
  const response = await fetch(`${url}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", "idempotency-key": operationId },
    body: JSON.stringify(payload)
  });
  return { status: response.status, body: await response.json() as Record<string, unknown> };
}

const draftBody = { to: ["a@example.com"], subject: "hello", body: "text" };

function draftConnectors(deleted: string[], created: string[]) {
  return {
    outlookCreateDraft: async () => { created.push("draft.1"); return { id: "draft.1", changeKey: "version.1" }; },
    outlookDeleteDraft: async (messageId: string, approved: boolean) => {
      expect(approved).toBe(true);
      deleted.push(messageId);
      return { id: messageId, deleted: true };
    }
  };
}

describe("outlook draft rollback route", () => {
  it("rollback after a create that failed after the provider created the draft deletes the real draft id, exactly once", async () => {
    // This is the compensation semantics the calendar rollback route already has: the executive only
    // readies a rollback for a non-accepted outcome, i.e. a create whose provider side effect happened
    // but whose acknowledgement failed (partial result carries the real draft id).
    const deleted: string[] = [];
    const created: string[] = [];
    const connectors = {
      outlookCreateDraft: async () => {
        created.push("draft.1");
        throw Object.assign(new Error("provider created the draft before its acknowledgement failed"), { messageId: "draft.1" });
      },
      outlookDeleteDraft: async (messageId: string, approved: boolean) => {
        expect(approved).toBe(true);
        deleted.push(messageId);
        return { id: messageId, deleted: true };
      }
    };
    const url = await startFixture({ connectors, approvedCapabilityIds: new Set(["outlook.create_draft"]) });

    const create = await post(url, "/api/connectors/outlook/draft", draftBody);
    expect(create.status).toBe(500);
    expect(created).toEqual(["draft.1"]);

    const rollback = await post(url, "/api/connectors/outlook/draft/rollback", draftBody);
    expect(rollback.status, JSON.stringify(rollback.body)).toBe(200);
    expect(rollback.body.disposition).toBe("rolled_back");
    expect(deleted).toEqual(["draft.1"]);

    const again = await post(url, "/api/connectors/outlook/draft/rollback", draftBody);
    expect(again.status, JSON.stringify(again.body)).toBe(200);
    expect(again.body.disposition).toBe("rolled_back");
    expect(deleted).toEqual(["draft.1"]);
    expect(created).toEqual(["draft.1"]);
  });

  it("rollback of a cleanly succeeded create is not_ready and deletes nothing (compensation is for non-accepted outcomes)", async () => {
    const deleted: string[] = [];
    const created: string[] = [];
    const url = await startFixture({ connectors: draftConnectors(deleted, created), approvedCapabilityIds: new Set(["outlook.create_draft"]) });

    const create = await post(url, "/api/connectors/outlook/draft", draftBody);
    expect(create.status, JSON.stringify(create.body)).toBe(200);
    expect(create.body.id).toBe("draft.1");

    const rollback = await post(url, "/api/connectors/outlook/draft/rollback", draftBody);
    expect(rollback.status, JSON.stringify(rollback.body)).toBe(200);
    expect(rollback.body.disposition).toBe("not_ready");
    expect(deleted).toEqual([]);
  });

  it("rollback with no prior create returns no_rollback_needed and deletes nothing", async () => {
    const deleted: string[] = [];
    const created: string[] = [];
    const url = await startFixture({ connectors: draftConnectors(deleted, created), approvedCapabilityIds: new Set(["outlook.create_draft"]) });

    const rollback = await post(url, "/api/connectors/outlook/draft/rollback", draftBody);
    expect(rollback.status, JSON.stringify(rollback.body)).toBe(200);
    expect(rollback.body.disposition).toBe("no_rollback_needed");
    expect(deleted).toEqual([]);
    expect(created).toEqual([]);
  });

  it("rollback under a different operation identity does not touch the created draft", async () => {
    const deleted: string[] = [];
    const created: string[] = [];
    const url = await startFixture({ connectors: draftConnectors(deleted, created), approvedCapabilityIds: new Set(["outlook.create_draft"]) });

    expect((await post(url, "/api/connectors/outlook/draft", draftBody)).status).toBe(200);
    const rollback = await post(url, "/api/connectors/outlook/draft/rollback", draftBody, "draft.operation.other");
    expect(rollback.status, JSON.stringify(rollback.body)).toBe(200);
    expect(rollback.body.disposition).toBe("no_rollback_needed");
    expect(deleted).toEqual([]);
  });

  it("unapproved rollback returns the pending-approval response and deletes nothing", async () => {
    const deleted: string[] = [];
    const created: string[] = [];
    const url = await startFixture({ connectors: draftConnectors(deleted, created) });

    const denied = await post(url, "/api/connectors/outlook/draft/rollback", draftBody);
    expect(denied.status).toBe(202);
    expect(denied.body.ok).toBe(false);
    expect((denied.body.pendingApproval as { capabilityId: string }).capabilityId).toBe("outlook.create_draft");
    expect(deleted).toEqual([]);
    expect(created).toEqual([]);
  });

  it("malformed rollback body is rejected and deletes nothing", async () => {
    const deleted: string[] = [];
    const created: string[] = [];
    const url = await startFixture({ connectors: draftConnectors(deleted, created), approvedCapabilityIds: new Set(["outlook.create_draft"]) });

    for (const malformed of [{ subject: "hello", body: "text" }, { to: ["a@example.com"], body: "text" }, { to: ["a@example.com"], subject: "hello" }, "not-an-object"]) {
      const rejected = await post(url, "/api/connectors/outlook/draft/rollback", malformed);
      expect(rejected.status, JSON.stringify(malformed)).toBe(400);
    }
    expect(deleted).toEqual([]);
    expect(created).toEqual([]);
  });
});
