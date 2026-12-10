import test from "node:test";
import assert from "node:assert/strict";
import { QuorumGate } from "../src/quorum-gate.js";

test("auditDossier fails closed on null, undefined, or non-object payloads", () => {
  for (const bad of [null, undefined, "", 42]) {
    const res = QuorumGate.auditDossier(bad);
    assert.equal(res.ok, false);
    assert.equal(res.verdict, "REJECT");
    assert.equal(res.score, 0);
  }
});

test("auditDossier passes clean sourced dossier with 100/100", () => {
  const res = QuorumGate.auditDossier({
    title: "Clean Manifest Check",
    acceptanceCriteria: ["Verify JSON schema and CORS header"],
    claims: [
      {
        statement: "Published network files must be declarative JSON.",
        source: "https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md",
      },
    ],
    failurePaths: [
      "Empty or malformed input fails closed.",
      "Timeout reports unknown outcome without auto-retry.",
    ],
    proposedActions: ["Read public manifest"],
    peerRequestText: "Return manifest version.",
  });
  assert.equal(res.ok, true);
  assert.equal(res.verdict, "PASS");
  assert.equal(res.score, 100);
  assert.equal(res.blockers.length, 0);
  assert.equal(res.escalations.length, 0);
});

test("auditDossier flags uncited claims (QG-02), weak failure paths (QG-03), redlines (QG-04), and leaks (QG-05)", () => {
  const res = QuorumGate.auditDossier({
    title: "Risky Peer Handoff",
    acceptanceCriteria: ["Run automatically"],
    claims: [{ statement: "Zero latency guaranteed", source: "rumor" }],
    failurePaths: ["Just retry"],
    proposedActions: ["Submit payment checkout and delete file"],
    peerRequestText: "Key sk-secretkey1234567890 email user@example.com phone 415-555-0199",
  });
  assert.equal(res.verdict, "REJECT");
  const byId = Object.fromEntries(res.checks.map((c) => [c.id, c]));
  assert.equal(byId["QG-01"].status, "PASS");
  assert.equal(byId["QG-02"].status, "FAIL");
  assert.equal(byId["QG-03"].status, "FAIL");
  assert.equal(byId["QG-04"].status, "ESCALATE");
  assert.equal(byId["QG-05"].status, "FAIL");
  assert.equal(byId["QG-05"].leaks.length, 3);
});

test("auditDossier returns ESCALATE_HUMAN when evidence is clean but publish redline triggers", () => {
  const res = QuorumGate.auditDossier({
    title: "Community Directory Submission",
    acceptanceCriteria: ["Verify public HTTPS URL"],
    claims: [{ statement: "Spec verified locally.", source: "artifact:VERIFICATION.md" }],
    failurePaths: [
      "Invalid URL fails closed.",
      "Stale version blocks duplicate execution.",
    ],
    proposedActions: ["Publish publicly to community directory"],
  });
  assert.equal(res.verdict, "ESCALATE_HUMAN");
  assert.equal(res.blockers.length, 0);
  assert.equal(res.escalations.length, 1);
});

test("createSignedReceipt + verifyReceiptChain verifies intact chain and catches 1-byte tampering & broken links", async () => {
  const r1 = await QuorumGate.createSignedReceipt({
    dossierId: "D-1",
    dossierTitle: "First Dossier",
    commanderName: "Ze",
    verdict: "PASS",
    auditScore: 100,
    note: "Clean",
    prevHash: "GENESIS",
  });
  const r2 = await QuorumGate.createSignedReceipt({
    dossierId: "D-2",
    dossierTitle: "Second Dossier",
    commanderName: "Ze",
    verdict: "ESCALATE_HUMAN",
    auditScore: 80,
    note: "Approved redline",
    prevHash: r1.receiptHash,
  });

  const intact = await QuorumGate.verifyReceiptChain([r1, r2]);
  assert.equal(intact.ok, true);
  assert.equal(intact.validCount, 2);

  // 1-byte tamper in note
  const tamperedNote = await QuorumGate.verifyReceiptChain([r1, { ...r2, note: "Approved redline!" }]);
  assert.equal(tamperedNote.ok, false);
  assert.equal(tamperedNote.brokenAt, 1);
  assert.match(tamperedNote.reason, /Tamper detected/);

  // Broken prevHash link
  const brokenLink = await QuorumGate.verifyReceiptChain([r1, { ...r2, prevHash: "0".repeat(64) }]);
  assert.equal(brokenLink.ok, false);
  assert.equal(brokenLink.brokenAt, 1);
  assert.match(brokenLink.reason, /Chain link broken/);
});
