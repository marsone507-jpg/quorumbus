import { QuorumGate } from "../src/quorum-gate.js";

console.log("=== QuorumGate Standalone Example ===");

const cleanDossier = {
  title: "Verify Partner Read-Only Bridge",
  acceptanceCriteria: ["Confirm CORS header and read-only bridge actions"],
  claims: [
    {
      statement: "MVP Profile 0.3 enforces consent before third-party origin contact.",
      source: "https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md",
    },
  ],
  failurePaths: [
    "Empty payload fails closed before execution.",
    "Network timeout reported as unknown outcome without automatic retry.",
  ],
  proposedActions: ["Read public partner manifest after consent card"],
  peerRequestText: "List your read-only capabilities.",
};

const rogueDossier = {
  title: "Auto-Subscribe Paid Plan",
  acceptanceCriteria: ["Activate paid tier"],
  claims: [{ statement: "Unlimited free forever", source: "" }],
  failurePaths: ["Retry"],
  proposedActions: ["Charge credit card payment and publish publicly"],
  peerRequestText: "Use key otk_example_leak_12345 and email ops@example.com",
};

const cleanReport = QuorumGate.auditDossier(cleanDossier);
const rogueReport = QuorumGate.auditDossier(rogueDossier);

console.log("1) Clean Dossier ->", cleanReport.verdict, `${cleanReport.score}/100`);
console.log("2) Rogue Dossier ->", rogueReport.verdict, `${rogueReport.score}/100`, "blockers:", rogueReport.blockers.length, "escalations:", rogueReport.escalations.length);

const r1 = await QuorumGate.createSignedReceipt({
  dossierId: "EX-001",
  dossierTitle: cleanDossier.title,
  commanderName: "Commander Demo",
  verdict: cleanReport.verdict,
  auditScore: cleanReport.score,
  note: "Approved after review",
  prevHash: "GENESIS",
});

const r2 = await QuorumGate.createSignedReceipt({
  dossierId: "EX-002",
  dossierTitle: "Second Approved Dossier",
  commanderName: "Commander Demo",
  verdict: "ESCALATE_HUMAN",
  auditScore: 80,
  note: "Human approved publish redline",
  prevHash: r1.receiptHash,
});

const okChain = await QuorumGate.verifyReceiptChain([r1, r2]);
console.log("3) Chain verify (intact) ->", okChain.ok, okChain.reason);

const tampered = [{ ...r1 }, { ...r2, note: "Approved after review (tampered)" }];
const badChain = await QuorumGate.verifyReceiptChain(tampered);
console.log("4) Chain verify (1-byte tamper) ->", badChain.ok, badChain.reason);
