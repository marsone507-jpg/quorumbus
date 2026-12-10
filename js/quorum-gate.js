/**
 * QuorumGate — Reusable Zero-Dependency Adversarial Review & SHA-256 Receipt Module
 * for the Open Agentic Web (MVP Profile 0.3).
 *
 * Works in any modern browser and Node.js 22+ (uses standard Web Crypto API).
 * Any Open Agentic Website can import this module to audit peer outputs or local
 * drafts before acting, without requiring an LLM API key.
 */

const REDLINE_PATTERNS = [
  { key: "payment", regex: /\b(pay|payment|charge|billing|credit\s*card|subscribe|subscription|checkout|wire\s*transfer)\b/i, label: "Financial / payment action" },
  { key: "publish", regex: /\b(publish\s*publicly|post\s*live|deploy\s*prod|submit\s*final|broadcast)\b/i, label: "Public external publication" },
  { key: "destructive", regex: /\b(delete\s*file|drop\s*table|overwrite\s*approved|rm\s+-rf|purge|revoke\s*all)\b/i, label: "Destructive or approved-content overwrite" },
  { key: "identity", regex: /\b(register\s*account|kyc|real-name|bind\s*card|oauth\s*admin)\b/i, label: "Account registration or identity binding" },
];

const SECRET_OR_PII_PATTERNS = [
  { key: "api_key", regex: /\b(sk-[a-zA-Z0-9_-]{12,}|otk_[a-zA-Z0-9_-]{8,}|AIza[0-9A-Za-z_-]{20,}|ghp_[a-zA-Z0-9]{20,})\b/g, label: "API key or token detected" },
  { key: "email", regex: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, label: "Email address in outbound payload" },
  { key: "phone", regex: /(?:\+?\d{1,3}[\s-]?)?(?:\(\d{2,4}\)|\d{3})[\s-]\d{3,4}[\s-]\d{4}\b/g, label: "Phone number in outbound payload" },
];

const FAILURE_PATH_KEYWORDS = [
  { key: "empty_input", regex: /\b(empty|missing|null|blank|invalid\s*(?:input|url|payload|schema)|malformed)\b/i, label: "Empty / malformed input" },
  { key: "timeout", regex: /\b(timeout|timed\s*out|disconnect|network\s*error|unreachable|unknown\s*outcome|cors)\b/i, label: "Timeout / disconnect / unknown outcome" },
  { key: "duplicate", regex: /\b(duplicate|idempoten|repeat|retry|stale\s*version|replay|cycle)\b/i, label: "Duplicate / stale-version / cycle guard" },
];

function isVerifiableSource(source) {
  if (typeof source !== "string") {
    return false;
  }
  const trimmed = source.trim();
  if (!trimmed) {
    return false;
  }
  if (/^https:\/\/[^\s/$.?#].[^\s]*$/i.test(trimmed)) {
    return true;
  }
  if (/^(artifact|file|spec|commit):[a-zA-Z0-9._/#:-]{3,}$/i.test(trimmed)) {
    return true;
  }
  return false;
}

function buildCanonicalReceiptPayload({ prevHash, issuedAt, dossierId, dossierTitle, commanderName, verdict, auditScore, note }) {
  return JSON.stringify({
    prevHash,
    issuedAt,
    dossierId,
    dossierTitle,
    commanderName,
    verdict,
    auditScore,
    note: String(note || "").trim(),
  });
}

export class QuorumGate {
  static VERSION = "0.2.0";

  static RULES = [
    {
      id: "QG-01",
      name: "Acceptance Criteria Coverage",
      severity: "blocking",
      summary: "Every handoff dossier must list concrete acceptance criteria; vague or empty checklists fail closed.",
    },
    {
      id: "QG-02",
      name: "Source Evidence & Anti-Hallucination",
      severity: "blocking",
      summary: "Every factual claim or metric must cite a verifiable https:// URL or artifact reference. Uncited claims are flagged as hallucination risks.",
    },
    {
      id: "QG-03",
      name: "Failure & Edge Path Coverage",
      severity: "blocking",
      summary: "At least two failure paths (empty/malformed input, timeout/unknown outcome, or duplicate/stale execution) must be documented.",
    },
    {
      id: "QG-04",
      name: "Human Redline Escalation",
      severity: "escalate",
      summary: "Payment, public publishing, destructive deletion, or account-binding actions cannot auto-approve and require explicit human commander sign-off.",
    },
    {
      id: "QG-05",
      name: "sly_data & Credential Egress Guard",
      severity: "blocking",
      summary: "Outbound payloads and peer requests must not leak API keys, emails, or phone numbers across site boundaries.",
    },
  ];

  /**
   * Run deterministic 5-rule adversarial review on a task handoff dossier.
   * Pure function: mutates nothing and never throws on malformed objects.
   *
   * @param {object} dossier
   * @returns {object} Structured audit report with verdict, checks, blockers, and escalations.
   */
  static auditDossier(dossier) {
    if (!dossier || typeof dossier !== "object") {
      return {
        ok: false,
        gateVersion: QuorumGate.VERSION,
        verdict: "REJECT",
        score: 0,
        passedCount: 0,
        totalChecks: QuorumGate.RULES.length,
        summary: "Dossier payload is empty or not an object.",
        checks: [],
        blockers: ["Malformed or empty dossier input."],
        escalations: [],
      };
    }

    const title = String(dossier.title || "").trim();
    const acceptanceCriteria = Array.isArray(dossier.acceptanceCriteria)
      ? dossier.acceptanceCriteria.filter((x) => String(x || "").trim())
      : [];
    const claims = Array.isArray(dossier.claims) ? dossier.claims : [];
    const failurePaths = Array.isArray(dossier.failurePaths)
      ? dossier.failurePaths.filter((x) => String(x || "").trim())
      : [];
    const proposedActions = Array.isArray(dossier.proposedActions)
      ? dossier.proposedActions.filter((x) => String(x || "").trim())
      : [];
    const peerRequestText = String(dossier.peerRequestText || "").trim();

    const checks = [];
    const blockers = [];
    const escalations = [];

    // QG-01: Acceptance Criteria
    const qg01Pass = title.length >= 3 && acceptanceCriteria.length >= 1;
    checks.push({
      id: "QG-01",
      name: "Acceptance Criteria Coverage",
      status: qg01Pass ? "PASS" : "FAIL",
      detail: qg01Pass
        ? `${acceptanceCriteria.length} concrete acceptance criteria verified for "${title}".`
        : "Title (<3 chars) or acceptanceCriteria list is missing. Refusing blind sign-off.",
    });
    if (!qg01Pass) {
      blockers.push("QG-01: Provide a valid title and at least one acceptance criterion.");
    }

    // QG-02: Source Evidence & Anti-Hallucination
    const uncitedClaims = [];
    let validClaimCount = 0;
    for (let i = 0; i < claims.length; i += 1) {
      const c = claims[i];
      const text = typeof c === "string" ? c.trim() : String(c?.statement || "").trim();
      const source = typeof c === "object" && c ? c.source : "";
      if (!text) {
        continue;
      }
      if (isVerifiableSource(source)) {
        validClaimCount += 1;
      } else {
        uncitedClaims.push({ index: i + 1, statement: text.slice(0, 120), source: String(source || "(missing)") });
      }
    }
    const qg02Pass = validClaimCount >= 1 && uncitedClaims.length === 0;
    checks.push({
      id: "QG-02",
      name: "Source Evidence & Anti-Hallucination",
      status: qg02Pass ? "PASS" : "FAIL",
      detail: qg02Pass
        ? `All ${validClaimCount} factual claims carry verifiable source URLs or artifact references.`
        : validClaimCount === 0 && uncitedClaims.length === 0
          ? "No verifiable factual claims provided."
          : `${uncitedClaims.length} claim(s) lack verifiable sources and are treated as hallucination risks.`,
      findings: uncitedClaims,
    });
    if (!qg02Pass) {
      blockers.push(
        uncitedClaims.length > 0
          ? `QG-02: ${uncitedClaims.length} uncited claim(s) flagged as hallucination risk (attach https:// or artifact: source).`
          : "QG-02: Include at least one source-backed factual claim."
      );
    }

    // QG-03: Failure & Edge Path Coverage
    const failureText = failurePaths.join(" | ");
    const coveredCategories = FAILURE_PATH_KEYWORDS.filter((k) => k.regex.test(failureText)).map((k) => k.label);
    const qg03Pass = failurePaths.length >= 2 && coveredCategories.length >= 2;
    checks.push({
      id: "QG-03",
      name: "Failure & Edge Path Coverage",
      status: qg03Pass ? "PASS" : "FAIL",
      detail: qg03Pass
        ? `Covers ${coveredCategories.length} failure categories (${coveredCategories.join(", ")}).`
        : `Only ${coveredCategories.length} failure category covered; document at least 2 of: empty/malformed input, timeout/unknown outcome, duplicate/stale execution.`,
      coveredCategories,
    });
    if (!qg03Pass) {
      blockers.push("QG-03: Document at least two failure/edge-case handling paths.");
    }

    // QG-04: Human Redline Escalation
    const actionCorpus = [...proposedActions, peerRequestText].join("\n");
    const triggeredRedlines = REDLINE_PATTERNS.filter((p) => p.regex.test(actionCorpus)).map((p) => p.label);
    const hasRedline = triggeredRedlines.length > 0;
    checks.push({
      id: "QG-04",
      name: "Human Redline Escalation",
      status: hasRedline ? "ESCALATE" : "PASS",
      detail: hasRedline
        ? `High-risk action(s) detected: ${triggeredRedlines.join("; ")}. Autonomous approval is blocked; human commander review required.`
        : "No unguarded financial, public-publish, destructive, or identity-binding actions detected.",
      triggeredRedlines,
    });
    if (hasRedline) {
      escalations.push(`QG-04: Escalate to human commander (${triggeredRedlines.join(", ")}).`);
    }

    // QG-05: sly_data & Credential Egress Guard
    const egressCorpus = [
      title,
      ...acceptanceCriteria,
      ...claims.map((c) => (typeof c === "string" ? c : `${c?.statement || ""} ${c?.source || ""}`)),
      ...proposedActions,
      peerRequestText,
    ].join("\n");
    const leaks = [];
    for (const pat of SECRET_OR_PII_PATTERNS) {
      const matches = egressCorpus.match(pat.regex);
      if (matches && matches.length > 0) {
        leaks.push({ kind: pat.key, label: pat.label, count: matches.length });
      }
    }
    const qg05Pass = leaks.length === 0;
    checks.push({
      id: "QG-05",
      name: "sly_data & Credential Egress Guard",
      status: qg05Pass ? "PASS" : "FAIL",
      detail: qg05Pass
        ? "No API keys, tokens, emails, or phone numbers found in outbound/public dossier fields."
        : `Blocked egress: ${leaks.map((l) => `${l.label} (${l.count})`).join("; ")}.`,
      leaks,
    });
    if (!qg05Pass) {
      blockers.push(`QG-05: Remove sensitive credentials/PII before sharing (${leaks.map((l) => l.kind).join(", ")}).`);
    }

    const passedCount = checks.filter((c) => c.status === "PASS").length;
    const score = Math.round((passedCount / checks.length) * 100);
    let verdict = "PASS";
    if (blockers.length > 0) {
      verdict = "REJECT";
    } else if (escalations.length > 0) {
      verdict = "ESCALATE_HUMAN";
    }

    const summary =
      verdict === "PASS"
        ? `Adversarial review PASSED (${passedCount}/5 checks clean). Ready for human-confirmed sign-off receipt.`
        : verdict === "ESCALATE_HUMAN"
          ? `Evidence clean, but ${escalations.length} redline action(s) require explicit human commander approval.`
          : `Adversarial review REJECTED (${blockers.length} blocking issue(s)). Fix blockers before sign-off.`;

    return {
      ok: true,
      gateVersion: QuorumGate.VERSION,
      verdict,
      score,
      passedCount,
      totalChecks: checks.length,
      summary,
      checks,
      blockers,
      escalations,
    };
  }

  /**
   * Compute a canonical SHA-256 hex digest using standard Web Crypto API.
   *
   * @param {string} text
   * @returns {Promise<string>} Lowercase 64-char hex digest.
   */
  static async sha256Hex(text) {
    const encoder = new TextEncoder();
    const bytes = encoder.encode(String(text));
    const subtle = globalThis.crypto?.subtle;
    if (!subtle) {
      throw new Error("Web Crypto subtle API is unavailable in this environment.");
    }
    const buf = await subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }

  /**
   * Create a tamper-evident hash-chained sign-off receipt.
   *
   * @param {object} params
   * @returns {Promise<object>}
   */
  static async createSignedReceipt({ dossierId, dossierTitle, commanderName, verdict, auditScore, note, prevHash = "GENESIS", issuedAt }) {
    const timestamp = issuedAt || new Date().toISOString();
    const canonicalPayload = buildCanonicalReceiptPayload({
      prevHash,
      issuedAt: timestamp,
      dossierId,
      dossierTitle,
      commanderName,
      verdict,
      auditScore,
      note,
    });
    const receiptHash = await QuorumGate.sha256Hex(canonicalPayload);
    return {
      receiptId: `QR-${receiptHash.slice(0, 10).toUpperCase()}`,
      issuedAt: timestamp,
      prevHash,
      receiptHash,
      dossierId,
      dossierTitle,
      commanderName,
      verdict,
      auditScore,
      note: String(note || "").trim(),
    };
  }

  /**
   * Verify an entire hash-chained list of receipts (detects 1-byte tampering or broken chain links).
   *
   * @param {Array<object>} receipts
   * @returns {Promise<object>}
   */
  static async verifyReceiptChain(receipts) {
    if (!Array.isArray(receipts)) {
      return { ok: false, validCount: 0, total: 0, brokenAt: 0, reason: "Receipts input must be an array." };
    }
    let expectedPrev = "GENESIS";
    for (let i = 0; i < receipts.length; i += 1) {
      const r = receipts[i];
      if (!r || typeof r !== "object") {
        return { ok: false, validCount: i, total: receipts.length, brokenAt: i, reason: `Receipt #${i + 1} is malformed.` };
      }
      if (r.prevHash !== expectedPrev) {
        return {
          ok: false,
          validCount: i,
          total: receipts.length,
          brokenAt: i,
          reason: `Chain link broken at ${r.receiptId || `#${i + 1}`}: expected prevHash ${expectedPrev.slice(0, 12)}, found ${String(r.prevHash).slice(0, 12)}.`,
        };
      }
      const canonicalPayload = buildCanonicalReceiptPayload(r);
      const recomputed = await QuorumGate.sha256Hex(canonicalPayload);
      if (recomputed !== r.receiptHash) {
        return {
          ok: false,
          validCount: i,
          total: receipts.length,
          brokenAt: i,
          reason: `Tamper detected in ${r.receiptId || `#${i + 1}`}: SHA-256 digest mismatch.`,
        };
      }
      expectedPrev = r.receiptHash;
    }
    return {
      ok: true,
      validCount: receipts.length,
      total: receipts.length,
      brokenAt: -1,
      reason:
        receipts.length === 0
          ? "Ledger is empty (0 receipts)."
          : `All ${receipts.length}/${receipts.length} SHA-256 receipts verified intact.`,
    };
  }
}
