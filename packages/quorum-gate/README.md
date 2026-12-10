# `quorum-gate`

Zero-dependency, browser-native **5-rule adversarial review gate** and **Web Crypto SHA-256 hash-chained receipt verifier** for the [Open Agentic Web](https://worldwideagenticweb.org) (MVP Profile 0.3).

> Extracted from **QuorumBus** for the Cognizant Open Agentic Web Challenge. Works identically in modern web browsers and Node.js 22+ with **zero external dependencies** and **zero LLM API key required**.

## Why `quorum-gate`?

When Open Agentic Websites chain across origins, three failures happen silently:
1. **Cascading hallucinations** — an upstream agent invents a number or claim without a source and a downstream agent acts on it.
2. **Rubber-stamp self-review** — the same agent drafts and approves its own work without checking failure paths.
3. **Unguarded writes & `sly_data` leaks** — outbound requests or proposals carry API keys, emails, or autonomous payment/publish actions.

`quorum-gate` drops a deterministic, fail-closed code boundary right in front of any site action or peer handoff.

## The Five Deterministic Gates

| Rule ID | Gate | Mode | What it catches |
| :--- | :--- | :--- | :--- |
| `QG-01` | Acceptance Criteria Coverage | Blocking | Missing title or empty acceptance criteria checklist |
| `QG-02` | Source Evidence & Anti-Hallucination | Blocking | Factual claims lacking a verifiable `https://` URL or `artifact:` / `spec:` / `commit:` reference |
| `QG-03` | Failure & Edge Path Coverage | Blocking | Fewer than 2 failure categories (empty/malformed input, timeout/unknown outcome, duplicate/stale version) |
| `QG-04` | Human Redline Escalation | Escalate | Payment/billing, public publishing, destructive deletion, or identity/account-binding actions |
| `QG-05` | `sly_data` & Credential Egress Guard | Blocking | API keys (`sk-`, `otk_`, `AIza`, `ghp_`), email addresses, or phone numbers leaking into outbound payloads |

Verdicts: `PASS` (all 5 clean) · `ESCALATE_HUMAN` (evidence clean, redline action requires explicit human sign-off) · `REJECT` (one or more blocking failures).

## Quick Usage (Browser or Node.js 22+)

```js
import { QuorumGate } from "./src/quorum-gate.js";

const report = QuorumGate.auditDossier({
  title: "Cross-Origin Manifest Onboarding",
  acceptanceCriteria: ["Confirm HTTP 200 and Access-Control-Allow-Origin: *"],
  claims: [
    {
      statement: "MVP Profile 0.3 requires declarative JSON artifacts.",
      source: "https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md",
    },
  ],
  failurePaths: [
    "Empty or malformed manifest JSON fails closed.",
    "Cross-origin timeout reports unknown outcome without blind retries.",
  ],
  proposedActions: ["Read public peer manifest after consent card"],
  peerRequestText: "List public read-only capabilities.",
});

console.log(report.verdict, report.score); // "PASS" 100

// Seal a tamper-evident Web Crypto SHA-256 receipt
const receipt = await QuorumGate.createSignedReceipt({
  dossierId: "QB-001",
  dossierTitle: "Cross-Origin Manifest Onboarding",
  commanderName: "Alex Chen",
  verdict: report.verdict,
  auditScore: report.score,
  note: "Verified all 5 checks.",
  prevHash: "GENESIS",
});

// Verify the entire chain (detects 1-byte tampering)
const verification = await QuorumGate.verifyReceiptChain([receipt]);
console.log(verification.ok, verification.reason); // true "All 1/1 SHA-256 receipts verified intact."
```

## Run Locally

```shell
npm test      # Runs all unit tests via Node 22 built-in test runner
npm run example
```

## License

MIT — see [LICENSE](./LICENSE).
