/**
 * Registers QuorumBus local page actions with the Open Agentic Web browser runtime.
 * `agent-manifest.json` loads this module via `actions.module`.
 * Only names listed in `actions.agentTools` become `website_<name>` tools.
 */
import { App } from "./script.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getBusStateAction());
    actions.register(SiteActions.runAdversarialAuditAction());
    actions.register(SiteActions.stageDossierAction());
    actions.register(SiteActions.sealSignoffReceiptAction());
  }

  static getBusStateAction() {
    return {
      name: "get_bus_state",
      description:
        "Read the current QuorumBus governance rules, staged dossiers, deterministic audit scores, sealed SHA-256 receipts, and the current state version. Call this before answering about dossiers, rules, or receipts, and again before calling seal_signoff_receipt to get the fresh expectedVersion.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => App.page.getState(),
    };
  }

  static runAdversarialAuditAction() {
    return {
      name: "run_adversarial_audit",
      description:
        "Run the deterministic 5-rule QuorumGate adversarial review (acceptance criteria, source evidence anti-hallucination, failure paths, redline escalation, and sly_data egress guard) on an existing dossierId or an ad-hoc dossier payload. Pure read: changes no receipts.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          dossierId: {
            type: "string",
            description: "Existing dossier ID from website_get_bus_state (e.g., QB-001, QB-002, QB-003).",
          },
          payload: {
            type: "object",
            description: "Optional ad-hoc dossier object to audit when not referencing an existing dossierId.",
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
      execute: (args) => App.page.runAdversarialAudit(args),
    };
  }

  static stageDossierAction() {
    return {
      name: "stage_dossier",
      description:
        "Stage a new task handoff dossier into the local browser workbench and run its initial deterministic adversarial audit. Reversible local draft; does not seal a sign-off receipt.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["title"],
        properties: {
          title: {
            type: "string",
            minLength: 3,
            maxLength: 120,
            description: "Short descriptive title of the task handoff dossier.",
          },
          proposer: {
            type: "string",
            maxLength: 80,
            description: "Agent or team role proposing the dossier.",
          },
          acceptanceCriteria: {
            type: "array",
            items: { type: "string" },
            description: "List of concrete acceptance checks.",
          },
          claims: {
            type: "array",
            items: {
              type: "object",
              properties: {
                statement: { type: "string" },
                source: { type: "string" },
              },
            },
            description: "Factual claims paired with verifiable https:// or artifact: sources.",
          },
          failurePaths: {
            type: "array",
            items: { type: "string" },
            description: "Edge cases and failure handling (empty input, timeout, duplicate execution).",
          },
          proposedActions: {
            type: "array",
            items: { type: "string" },
            description: "Actions the agent network intends to execute.",
          },
          peerRequestText: {
            type: "string",
            maxLength: 280,
            description: "Optional outbound peer request text to screen for redlines and PII leaks.",
          },
        },
      },
      execute: (args) => App.page.stageDossier(args),
    };
  }

  static sealSignoffReceiptAction() {
    return {
      name: "seal_signoff_receipt",
      description:
        "Irreversibly seal a Web Crypto SHA-256 hash-chained governance sign-off receipt for an audited dossier. First ask for commanderName, and call website_get_bus_state in the same turn to obtain the current expectedVersion. The browser asks the human visitor to confirm. Rejected dossiers and stale versions are refused.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["dossierId", "commanderName", "expectedVersion"],
        properties: {
          dossierId: {
            type: "string",
            minLength: 1,
            maxLength: 32,
            description: "The audited dossier ID from website_get_bus_state.",
          },
          commanderName: {
            type: "string",
            minLength: 1,
            maxLength: 80,
            description: "Name of the human commander approving the sign-off.",
          },
          expectedVersion: {
            type: "integer",
            minimum: 1,
            description: "The latest workbench version from website_get_bus_state in this turn.",
          },
          note: {
            type: "string",
            maxLength: 200,
            description: "Optional short approval note recorded in the SHA-256 receipt.",
          },
        },
      },
      execute: (args) => App.page.sealSignoffReceipt(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
