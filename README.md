# QuorumBus — Open Agentic Governance & Adversarial Review Bus

> **Live Open Agentic Website:** <https://marsone507-jpg.github.io/quorumbus/>  
> **Published Network URL:** <https://marsone507-jpg.github.io/quorumbus/quorum_bus>  
> **Manifest:** <https://marsone507-jpg.github.io/quorumbus/agent-manifest.json>  
> **Network Definition:** <https://marsone507-jpg.github.io/quorumbus/quorum_bus.network.json>  
> **Reusable MIT Module:** [`packages/quorum-gate/`](./packages/quorum-gate/README.md)

**QuorumBus** is a 100% browser-native Open Agentic Website built for the [Cognizant Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/) conforming to **Worldwide Agentic Web MVP Profile 0.3**.

It separates task dispatch from independent adversarial first-review right in the visitor's browser—stopping cascading hallucinations, rubber-stamp self-reviews, unauthorized high-risk writes, and `sly_data` credential leaks without requiring a centralized server.

---

## Key Capabilities

1. **Zero-Key 5-Rule Deterministic Adversarial Gate (`QuorumGate`)**: Works immediately in any browser with **no API key required**:
   - `QG-01` Acceptance Criteria Coverage (fails closed on missing title or empty criteria)
   - `QG-02` Source Evidence & Anti-Hallucination (every factual claim must carry a verifiable `https://` or `artifact:`/`spec:`/`commit:` source)
   - `QG-03` Failure & Edge Path Coverage (requires ≥2 failure categories: empty/malformed input, timeout/unknown outcome, duplicate/stale version)
   - `QG-04` Human Redline Escalation (blocks autonomous approval of payment, public-publish, destructive, or identity-binding actions)
   - `QG-05` `sly_data` & Credential Egress Guard (blocks API keys `sk-`/`otk_`/`AIza`/`ghp_`, emails, and phone numbers from leaking out)
2. **2-Agent Closed-Loop Neuro SAN Network (`quorum_bus.network.json`)**:
   - `quorum_dispatcher` (Front Agent) inspects dossiers, stages local drafts, delegates deep rule-by-rule auditing to `adversarial_reviewer`, and triggers human-confirmed sign-off.
   - `adversarial_reviewer` (Specialist Agent) runs independently on deterministic tool outputs and never verbally approves a `REJECT` dossier.
3. **User-Owned Irreversible Writes**: `seal_signoff_receipt` (`effect: "irreversible"`) runs a read-only pre-check, enforces optimistic `expectedVersion` locking, and opens a browser-owned confirmation `<dialog>` before sealing a **Web Crypto SHA-256 hash-chained receipt** (with one-click **Verify Hash Chain** 1-byte tamper detection and **JSON / Markdown** export).
4. **Cross-Origin Read-Only Action Bridge**: Exposes strictly read-only `get_bus_state` and `run_adversarial_audit` (`availability: "bridge"`, `callerOrigins: ["*"]`) on a fresh isolated engine instance—visitor receipts, local drafts, and BYOK keys never cross the bridge.
5. **Pluggable BYOK Inference**: Visitors can connect any CORS-enabled OpenAI-compatible provider (OpenRouter, Google AI Studio, OpenAI, Hosted Otari). Your chat messages and the dossier data the assistant reads go only to the provider you choose; your API key remains strictly in your browser storage. When finished testing your own key, select **Delete setup** in **⚙ AI model settings** and close the tab.

---

## Try It in 60 Seconds (Zero-Key)

1. Open <https://marsone507-jpg.github.io/quorumbus/>.
2. Click **`QB-002`** (`REJECT 20/100`) to see `QG-02` hallucination detection, `QG-04` payment/publish redlines, and `QG-05` API key/email egress blocking; attempt to seal it and observe automatic fail-closed refusal.
3. Click **`QB-001`** (`PASS 100/100`), enter any Commander Name, and click **Review & Seal SHA-256 Receipt** to confirm the browser-owned `<dialog>` and generate a hash-chained receipt.
4. Click **Verify Hash Chain** (`CHAIN INTACT (1/1)`), and click **Run Peer Bridge Dry-Run** to test isolated cross-origin read-only auditing.

---

## MVP Profile 0.3 Artifacts & Layout

| File / Folder | Purpose |
| :--- | :--- |
| `agent-manifest.json` | Site manifest (`quorum_bus`, `front_man: quorum_dispatcher`, `peer_policy: closed`, static BYOK) |
| `quorum_bus.hocon` → `quorum_bus.network.json` | Source HOCON & compiled data-only 2-agent network definition |
| `links.json`, `agent-mcp.json`, `.well-known/nsdeploy*.json` | Peer link map & discovery metadata |
| `site-actions.js`, `site.js` | Four local `website_*` actions & browser confirmation dialog handler |
| `bridge/action-bridge.html`, `bridge/agent-manifest.json`, `bridge/bridge-actions.js` | Cross-origin read-only action bridge (`callerOrigins: ["*"]`) |
| `runtime/` | Official browser runtime copied unmodified from [`cognizant-ai-labs/agentic-web`](https://github.com/cognizant-ai-labs/agentic-web) (Apache 2.0, see `runtime/LICENSE.txt`) |
| `js/quorum-gate.js` & `packages/quorum-gate/` | Reusable standalone MIT-licensed adversarial gate + SHA-256 chain verifier |
| `tests/quorum_bus.test.mjs` | Node.js 22 unit test suite (8/8 passing) |

---

## Local Verification (Node.js ≥ 22)

```shell
# Run site unit tests
node --test "tests/*.test.mjs"

# Run standalone quorum-gate package tests & example
node --test "packages/quorum-gate/tests/*.test.mjs"
node packages/quorum-gate/examples/basic-audit.mjs

# Verify live cross-origin conformance using the official Cognizant checker
node <agentic-web-repo>/skills/agentify-website/scripts/check_partner.mjs \
  https://marsone507-jpg.github.io/quorumbus/quorum_bus
```

## Licenses

- QuorumBus application code & `packages/quorum-gate/`: **MIT License** (see [`LICENSE`](./LICENSE))
- `runtime/`: **Apache License 2.0** (derived unmodified from `cognizant-ai-labs/agentic-web`, see [`runtime/LICENSE.txt`](./runtime/LICENSE.txt))
