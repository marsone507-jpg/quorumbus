import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { QuorumGate } from "../js/quorum-gate.js";
import { QuorumBusEngine } from "../js/bus-engine.js";
import { registerActions as registerSiteActions } from "../site-actions.js";
import { registerActions as registerBridgeActions } from "../bridge/bridge-actions.js";
import { AssistantMount } from "../site.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const siteDir = path.resolve(__dirname, "..");

test("QuorumGate: fails closed on empty or malformed input", () => {
  const empty = QuorumGate.auditDossier(null);
  assert.equal(empty.ok, false);
  assert.equal(empty.verdict, "REJECT");
  assert.ok(empty.blockers.length >= 1);
});

test("QuorumGate: passes well-sourced clean dossier with zero blockers", () => {
  const engine = new QuorumBusEngine();
  const res = engine.runAdversarialAudit({ dossierId: "QB-001" });
  assert.equal(res.ok, true);
  assert.equal(res.report.verdict, "PASS");
  assert.equal(res.report.score, 100);
  assert.equal(res.report.blockers.length, 0);
});

test("QuorumGate: rejects QB-002 for uncited hallucinations, weak failure paths, redline payment, and API key/email egress", () => {
  const engine = new QuorumBusEngine();
  const res = engine.runAdversarialAudit({ dossierId: "QB-002" });
  assert.equal(res.ok, true);
  assert.equal(res.report.verdict, "REJECT");
  const byId = Object.fromEntries(res.report.checks.map((c) => [c.id, c]));
  assert.equal(byId["QG-02"].status, "FAIL");
  assert.equal(byId["QG-03"].status, "FAIL");
  assert.equal(byId["QG-04"].status, "ESCALATE");
  assert.equal(byId["QG-05"].status, "FAIL");
});

test("QuorumGate: flags QB-003 as ESCALATE_HUMAN when evidence is clean but public publish is proposed", () => {
  const engine = new QuorumBusEngine();
  const res = engine.runAdversarialAudit({ dossierId: "QB-003" });
  assert.equal(res.ok, true);
  assert.equal(res.report.verdict, "ESCALATE_HUMAN");
  assert.equal(res.report.blockers.length, 0);
  assert.ok(res.report.escalations.length >= 1);
});

test("QuorumBusEngine: blocks sign-off on REJECTED dossier, stale version, and duplicate seal; verifies SHA-256 chain & detects tampering", async () => {
  const engine = new QuorumBusEngine();

  // Reject signing QB-002
  const badDossier = await engine.sealSignoffReceipt({
    dossierId: "QB-002",
    commanderName: "Ze",
    expectedVersion: engine.version,
  });
  assert.equal(badDossier.ok, false);
  assert.match(badDossier.reason, /REJECTED/);

  // Reject stale version
  const stale = await engine.sealSignoffReceipt({
    dossierId: "QB-001",
    commanderName: "Ze",
    expectedVersion: 999,
  });
  assert.equal(stale.ok, false);
  assert.match(stale.reason, /Stale version/);

  // Seal QB-001
  const vBefore = engine.version;
  const sealed = await engine.sealSignoffReceipt({
    dossierId: "QB-001",
    commanderName: "Ze",
    expectedVersion: vBefore,
    note: "Verified all 5 checks",
  });
  assert.equal(sealed.ok, true);
  assert.equal(engine.version, vBefore + 1);
  assert.match(sealed.receipt.receiptHash, /^[0-9a-f]{64}$/);
  assert.equal(sealed.receipt.prevHash, "GENESIS");

  // Duplicate sign-off blocked
  const dup = await engine.sealSignoffReceipt({
    dossierId: "QB-001",
    commanderName: "Ze",
    expectedVersion: engine.version,
  });
  assert.equal(dup.ok, false);
  assert.match(dup.reason, /already sealed/);

  // Second receipt chains prevHash to first receiptHash
  const second = await engine.sealSignoffReceipt({
    dossierId: "QB-003",
    commanderName: "Ze",
    expectedVersion: engine.version,
    note: "Human approved publish escalation",
  });
  assert.equal(second.ok, true);
  assert.equal(second.receipt.prevHash, sealed.receipt.receiptHash);

  // Chain verification passes intact
  const verified = await engine.verifyLedgerChain();
  assert.equal(verified.ok, true);
  assert.equal(verified.validCount, 2);

  // Tamper 1 byte -> verification fails
  engine.receipts[1].note = "Tampered note";
  const tampered = await engine.verifyLedgerChain();
  assert.equal(tampered.ok, false);
  assert.equal(tampered.brokenAt, 1);

  // Markdown report export contains sealed receipt IDs
  const md = engine.buildMarkdownReport();
  assert.match(md, /QuorumBus Governance Audit Report/);
  assert.match(md, new RegExp(sealed.receipt.receiptId));
});

test("QuorumBusEngine: runBridgeDryRun executes isolated read-only audit without exposing visitor receipts", () => {
  const engine = new QuorumBusEngine();
  const res = engine.runBridgeDryRun();
  assert.equal(res.ok, true);
  assert.equal(res.effect, "read");
  assert.equal(res.slyDataExposed, false);
  assert.equal(res.visitorReceiptsVisible, false);
  assert.equal(res.report.verdict, "REJECT");
  assert.ok(res.report.blockers.length >= 3);
});

test("Site actions and Action Bridge match agent-manifest.json and enforce read-only bridge safety", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(siteDir, "agent-manifest.json"), "utf8"));
  const localMap = new Map();
  registerSiteActions({ register: (def) => localMap.set(def.name, def) });

  for (const name of manifest.actions.agentTools) {
    assert.ok(localMap.has(name), `Local site-actions.js missing agentTool: ${name}`);
  }
  assert.equal(localMap.get("seal_signoff_receipt").effect, "irreversible");

  const bridgeMap = new Map();
  registerBridgeActions({ register: (def) => bridgeMap.set(def.name, def) });
  assert.ok(bridgeMap.size >= 2);
  for (const [name, def] of bridgeMap.entries()) {
    assert.equal(def.effect, "read", `Bridge action ${name} MUST be read-only`);
    assert.equal(def.availability, "bridge");
    assert.ok(manifest.actions.agentTools.includes(name));
  }
  assert.equal(bridgeMap.has("seal_signoff_receipt"), false);
  assert.equal(bridgeMap.has("stage_dossier"), false);
});

test("AssistantMount.dialogContent refuses rejected dossier before opening dialog and shows details for clean dossier", () => {
  const rejected = AssistantMount.dialogContent({
    action: "seal_signoff_receipt",
    origin: "http://127.0.0.1:8090",
    effect: "irreversible",
    arguments: { dossierId: "QB-002", commanderName: "Ze", expectedVersion: 1 },
  });
  assert.ok(rejected.refusal);
  assert.match(rejected.refusal, /REJECTED/);

  const valid = AssistantMount.dialogContent({
    action: "seal_signoff_receipt",
    origin: "http://127.0.0.1:8090",
    effect: "irreversible",
    arguments: { dossierId: "QB-001", commanderName: "Ze", expectedVersion: 1 },
  });
  assert.equal(valid.refusal, undefined);
  assert.match(valid.details.Dossier, /QB-001/);
  assert.match(valid.details["Audit Verdict"], /PASS/);
});
