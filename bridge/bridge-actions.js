/**
 * Cross-Origin Action Bridge for QuorumBus.
 *
 * Exposes ONLY pure read-only governance inspection and deterministic adversarial audit
 * actions to calling Open Agentic Websites (`callerOrigins: ["*"]`).
 * Runs on a fresh, DOM-free QuorumBusEngine instance so visitor-private page state is never exposed.
 */
import { QuorumBusEngine } from "../js/bus-engine.js";

class BridgeActions {
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    actions.register(BridgeActions.getBusStateAction());
    actions.register(BridgeActions.runAdversarialAuditAction());
  }

  static getBusStateAction() {
    return {
      name: "get_bus_state",
      description:
        "Read QuorumBus public governance rules (QG-01..QG-05), sample dossiers, and supported read-only capabilities. Changes nothing and returns only public catalog facts.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => {
        const fresh = new QuorumBusEngine();
        return fresh.getPublicState({ includeReceipts: false });
      },
    };
  }

  static runAdversarialAuditAction() {
    return {
      name: "run_adversarial_audit",
      description:
        "Run QuorumGate deterministic 5-rule adversarial audit on a sample dossierId or an ad-hoc dossier payload supplied by a calling peer website. Pure read-only check; returns verdict (PASS / REJECT / ESCALATE_HUMAN), blockers, and escalations.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          dossierId: {
            type: "string",
            description: "Sample dossier ID (QB-001, QB-002, QB-003).",
          },
          payload: {
            type: "object",
            description: "Ad-hoc dossier object to evaluate with QuorumGate.",
            properties: {
              title: { type: "string" },
              acceptanceCriteria: { type: "array", items: { type: "string" } },
              claims: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    statement: { type: "string" },
                    source: { type: "string" },
                  },
                },
              },
              failurePaths: { type: "array", items: { type: "string" } },
              proposedActions: { type: "array", items: { type: "string" } },
              peerRequestText: { type: "string" },
            },
          },
        },
      },
      execute: (args) => {
        const fresh = new QuorumBusEngine();
        return fresh.runAdversarialAudit(args);
      },
    };
  }
}

export const registerActions = BridgeActions.registerActions;
