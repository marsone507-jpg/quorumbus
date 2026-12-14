/**
 * QuorumBus Page Controller.
 *
 * Exports `App` so both manual page interactions and the Open Agentic Web runtime
 * (`site-actions.js`, `site.js`) call the exact same business methods and stay in sync.
 */
import { QuorumBusEngine, SAMPLE_PEER_PAYLOAD } from "./js/bus-engine.js";

function openHumanConfirmDialog(check, args) {
  return new Promise((resolve) => {
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    dialog.setAttribute("aria-labelledby", "manual-review-title");

    const heading = document.createElement("h2");
    heading.id = "manual-review-title";
    heading.textContent = "Seal immutable SHA-256 governance sign-off?";
    heading.tabIndex = -1;
    heading.autofocus = true;

    const sentence = document.createElement("p");
    sentence.textContent =
      "This appends a tamper-evident hash-chained sign-off receipt to the workbench ledger and locks the dossier as SEALED.";

    const detailsMap = {
      Dossier: `${check.dossierId} — ${check.dossierTitle}`,
      "Audit Verdict": `${check.verdict} (${check.auditScore}/100)`,
      "Human Commander": check.commanderName,
      "Expected Version": `v${args.expectedVersion}`,
      "Previous Hash": check.prevHash.slice(0, 20),
      Escalations: check.escalations.length ? check.escalations.join("; ") : "None",
    };

    const dl = document.createElement("dl");
    for (const [k, v] of Object.entries(detailsMap)) {
      const dt = document.createElement("dt");
      dt.textContent = k;
      const dd = document.createElement("dd");
      dd.textContent = String(v);
      dl.append(dt, dd);
    }

    const tech = document.createElement("details");
    const sum = document.createElement("summary");
    sum.textContent = "Technical details";
    const pre = document.createElement("pre");
    pre.textContent = `seal_signoff_receipt (irreversible)\n${JSON.stringify(args, null, 2)}`;
    tech.append(sum, pre);

    const confirmBtn = document.createElement("button");
    confirmBtn.type = "button";
    confirmBtn.className = "btn btn-primary";
    confirmBtn.textContent = "Seal sign-off receipt";
    confirmBtn.addEventListener("click", () => dialog.close("confirm"));

    const declineBtn = document.createElement("button");
    declineBtn.type = "button";
    declineBtn.className = "btn assistant-decline";
    declineBtn.textContent = "Keep dossier unsealed";
    declineBtn.addEventListener("click", () => dialog.close("decline"));

    dialog.addEventListener("close", () => {
      const ok = dialog.returnValue === "confirm";
      dialog.remove();
      resolve(ok);
    });

    dialog.append(heading, sentence, dl, tech, confirmBtn, declineBtn);
    document.body.append(dialog);
    dialog.showModal();
  });
}

function triggerDownload(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}

class QuorumBusPage {
  constructor() {
    this.engine = new QuorumBusEngine();
    this.lastChainCheck = null;
    this.lastBridgeDryRun = null;
  }

  getState() {
    return this.engine.getPublicState({ includeReceipts: true });
  }

  dossierIds() {
    return this.engine.dossierIds();
  }

  selectDossier(dossierId) {
    const res = this.engine.selectDossier(dossierId);
    this.render();
    this.triggerPulse("#pipeline-strip");
    this.triggerPulse("#dossier-detail");
    return res;
  }

  runAdversarialAudit(args) {
    const res = this.engine.runAdversarialAudit(args);
    if (res.ok && res.dossierId && res.dossierId !== "AD-HOC") {
      this.engine.selectedDossierId = res.dossierId;
    }
    this.render();
    this.triggerPulse("#pipeline-strip");
    this.triggerPulse("#dossier-detail");
    return res;
  }

  stageDossier(args) {
    const res = this.engine.stageDossier(args);
    this.render();
    this.triggerPulse("#pipeline-strip");
    this.triggerPulse("#dossier-detail");
    return res;
  }

  checkSignoff(args) {
    return this.engine.checkSignoff(args);
  }

  async sealSignoffReceipt(args) {
    const res = await this.engine.sealSignoffReceipt(args);
    this.lastChainCheck = null;
    this.render();
    this.triggerPulse("#pipeline-strip");
    return res;
  }

  async verifyLedgerChain() {
    this.lastChainCheck = await this.engine.verifyLedgerChain();
    this.render();
    return this.lastChainCheck;
  }

  runBridgeDryRun(payload = SAMPLE_PEER_PAYLOAD) {
    this.lastBridgeDryRun = this.engine.runBridgeDryRun(payload);
    this.render();
    this.triggerPulse(".bridge-console");
    return this.lastBridgeDryRun;
  }

  triggerPulse(selector) {
    if (typeof document === "undefined") {
      return;
    }
    const el = document.querySelector(selector);
    if (!el) {
      return;
    }
    el.classList.remove("is-pulsing");
    void el.offsetWidth;
    el.classList.add("is-pulsing");
  }

  mount() {
    if (typeof document === "undefined") {
      return;
    }
    this.bindEvents();
    this.render();
  }

  bindEvents() {
    const listEl = document.querySelector("#dossier-list");
    if (listEl) {
      listEl.addEventListener("click", (event) => {
        const btn = event.target.closest("[data-dossier-id]");
        if (!btn) {
          return;
        }
        this.selectDossier(btn.dataset.dossierId);
      });
    }

    const auditBtn = document.querySelector("#btn-run-audit");
    if (auditBtn) {
      auditBtn.addEventListener("click", () => {
        const res = this.runAdversarialAudit({ dossierId: this.engine.selectedDossierId });
        this.setFlash(res.ok ? `Adversarial audit refreshed for ${res.dossierId}: ${res.report.verdict} (${res.report.score}/100).` : res.reason, !res.ok);
      });
    }

    const signoffForm = document.querySelector("#signoff-form");
    if (signoffForm) {
      signoffForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const commanderInput = document.querySelector("#commander-name");
        const noteInput = document.querySelector("#signoff-note");
        const commanderName = commanderInput ? commanderInput.value.trim() : "";
        const note = noteInput ? noteInput.value.trim() : "";
        const args = {
          dossierId: this.engine.selectedDossierId,
          commanderName,
          expectedVersion: this.engine.version,
          note,
        };
        const check = this.checkSignoff(args);
        if (!check.ok) {
          this.setFlash(check.reason, true);
          return;
        }
        const confirmed =
          typeof HTMLDialogElement !== "undefined"
            ? await openHumanConfirmDialog(check, args)
            : true;
        if (!confirmed) {
          this.setFlash("Sign-off cancelled by human commander. No receipt sealed.", false);
          return;
        }
        const res = await this.sealSignoffReceipt(args);
        if (!res.ok) {
          this.setFlash(res.reason, true);
        } else {
          this.setFlash(`Sealed immutable receipt ${res.receipt.receiptId} (SHA-256: ${res.receipt.receiptHash.slice(0, 16)}…).`, false);
          if (noteInput) {
            noteInput.value = "";
          }
        }
      });
    }

    const stageForm = document.querySelector("#stage-form");
    if (stageForm) {
      stageForm.addEventListener("submit", (event) => {
        event.preventDefault();
        const title = document.querySelector("#stage-title")?.value || "";
        const proposer = document.querySelector("#stage-proposer")?.value || "Manual Entry";
        const criteriaRaw = document.querySelector("#stage-criteria")?.value || "";
        const claimText = document.querySelector("#stage-claim")?.value || "";
        const claimSource = document.querySelector("#stage-source")?.value || "";
        const failureRaw = document.querySelector("#stage-failures")?.value || "";
        const actionsRaw = document.querySelector("#stage-actions")?.value || "";
        const peerReq = document.querySelector("#stage-peer")?.value || "";

        const res = this.stageDossier({
          title,
          proposer,
          acceptanceCriteria: criteriaRaw.split("\n").map((s) => s.trim()).filter(Boolean),
          claims: claimText.trim() ? [{ statement: claimText.trim(), source: claimSource.trim() }] : [],
          failurePaths: failureRaw.split("\n").map((s) => s.trim()).filter(Boolean),
          proposedActions: actionsRaw.split("\n").map((s) => s.trim()).filter(Boolean),
          peerRequestText: peerReq,
        });
        if (!res.ok) {
          this.setFlash(res.reason, true);
        } else {
          this.setFlash(`Staged ${res.dossierId} (verdict: ${res.report.verdict}).`, false);
          stageForm.reset();
        }
      });
    }

    const verifyBtn = document.querySelector("#btn-verify-chain");
    if (verifyBtn) {
      verifyBtn.addEventListener("click", async () => {
        const res = await this.verifyLedgerChain();
        this.setFlash(res.reason, !res.ok);
      });
    }

    const exportJsonBtn = document.querySelector("#btn-export-json");
    if (exportJsonBtn) {
      exportJsonBtn.addEventListener("click", () => {
        const json = JSON.stringify(this.getState(), null, 2);
        triggerDownload("quorumbus-governance-ledger.json", json, "application/json");
        this.setFlash("Exported quorumbus-governance-ledger.json locally in browser.", false);
      });
    }

    const exportMdBtn = document.querySelector("#btn-export-md");
    if (exportMdBtn) {
      exportMdBtn.addEventListener("click", () => {
        const md = this.engine.buildMarkdownReport();
        triggerDownload("quorumbus-audit-report.md", md, "text/markdown");
        this.setFlash("Exported quorumbus-audit-report.md locally in browser.", false);
      });
    }

    const bridgeBtn = document.querySelector("#btn-bridge-dryrun");
    if (bridgeBtn) {
      bridgeBtn.addEventListener("click", () => {
        const res = this.runBridgeDryRun(SAMPLE_PEER_PAYLOAD);
        this.setFlash(
          `Bridge dry-run completed (${res.bridgeAction}): verdict ${res.report.verdict} (${res.report.blockers.length} blockers, ${res.report.escalations.length} escalations); zero private visitor state exposed.`,
          false
        );
      });
    }
  }

  setFlash(message, isError = false) {
    const el = document.querySelector("#workbench-flash");
    if (!el) {
      return;
    }
    el.textContent = message;
    el.dataset.tone = isError ? "error" : "ok";
  }

  render() {
    if (typeof document === "undefined") {
      return;
    }
    const state = this.getState();
    const versionEl = document.querySelector("#bus-version");
    if (versionEl) {
      versionEl.textContent = `v${state.version}`;
    }

    const listEl = document.querySelector("#dossier-list");
    if (listEl) {
      listEl.replaceChildren();
      for (const dossier of state.dossiers) {
        const audit = dossier.latestAudit;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "dossier-item" + (dossier.id === state.selectedDossierId ? " is-selected" : "");
        btn.dataset.dossierId = dossier.id;

        const top = document.createElement("div");
        top.className = "dossier-item-top";

        const idTag = document.createElement("span");
        idTag.className = "mono-id";
        idTag.textContent = dossier.id;

        const badge = document.createElement("span");
        const verdict = dossier.stage === "SEALED" ? "SEALED" : (audit?.verdict || "PENDING");
        badge.className = `verdict-badge verdict-${verdict.toLowerCase()}`;
        badge.textContent = verdict;

        top.append(idTag, badge);

        const titleEl = document.createElement("div");
        titleEl.className = "dossier-item-title";
        titleEl.textContent = dossier.title;

        const metaEl = document.createElement("div");
        metaEl.className = "dossier-item-meta";
        metaEl.textContent = `${dossier.proposer} · Score ${audit ? audit.score : 0}/100`;

        btn.append(top, titleEl, metaEl);
        listEl.append(btn);
      }
    }

    const selected = state.dossiers.find((d) => d.id === state.selectedDossierId) || state.dossiers[0];
    this.renderPipeline(selected, state);
    this.renderDetail(selected);
    this.renderReceipts(state.receipts);
    this.renderBridgeDryRun();
  }

  renderPipeline(dossier, state) {
    const strip = document.querySelector("#pipeline-strip");
    if (!strip || !dossier) {
      return;
    }
    const audit = dossier.latestAudit;
    const isSealed = dossier.stage === "SEALED";
    const isRejected = audit?.verdict === "REJECT";
    const isEscalate = audit?.verdict === "ESCALATE_HUMAN";

    const steps = [
      {
        role: "1. quorum_dispatcher",
        title: "Intake & Version Lock",
        status: "done",
        detail: `${dossier.id} locked at v${state.version}`,
      },
      {
        role: "2. adversarial_reviewer",
        title: "5-Rule Deterministic Gate",
        status: isRejected ? "blocked" : isEscalate ? "warn" : "done",
        detail: `${audit?.verdict || "PENDING"} · ${audit ? audit.score : 0}/100`,
      },
      {
        role: "3. Human Commander Gate",
        title: "Browser Confirmation Dialog",
        status: isSealed ? "done" : isRejected ? "blocked" : "active",
        detail: isSealed ? "Commander approved" : isRejected ? "Blocked by QG findings" : "Awaiting human confirmation",
      },
      {
        role: "4. SHA-256 Receipt Ledger",
        title: "Tamper-Evident Handoff",
        status: isSealed ? "done" : "idle",
        detail: isSealed ? `Sealed (${state.receipts.length} in chain)` : "Not sealed yet",
      },
    ];

    strip.replaceChildren();
    for (const s of steps) {
      const node = document.createElement("div");
      node.className = `pipe-node pipe-${s.status}`;
      const role = document.createElement("span");
      role.className = "pipe-role";
      role.textContent = s.role;
      const title = document.createElement("strong");
      title.textContent = s.title;
      const detail = document.createElement("span");
      detail.className = "pipe-detail";
      detail.textContent = s.detail;
      node.append(role, title, detail);
      strip.append(node);
    }
  }

  renderDetail(dossier) {
    const container = document.querySelector("#dossier-detail");
    if (!container || !dossier) {
      return;
    }
    const audit = dossier.latestAudit;
    container.replaceChildren();

    const header = document.createElement("div");
    header.className = "detail-header";
    const h3 = document.createElement("h3");
    h3.textContent = `${dossier.id} — ${dossier.title}`;
    const verdict = dossier.stage === "SEALED" ? "SEALED" : (audit?.verdict || "PENDING");
    const badge = document.createElement("span");
    badge.className = `verdict-badge verdict-${verdict.toLowerCase()}`;
    badge.textContent = verdict;
    header.append(h3, badge);

    const summary = document.createElement("p");
    summary.className = "detail-summary";
    summary.textContent = audit ? audit.summary : "Not audited yet.";

    const meta = document.createElement("p");
    meta.className = "detail-meta";
    meta.textContent = `Proposer: ${dossier.proposer} · Stage: ${dossier.stage} · Peer Request: "${dossier.peerRequestText || "(none)"}"`;

    const checksWrap = document.createElement("div");
    checksWrap.className = "checks-grid";
    for (const check of audit?.checks || []) {
      const card = document.createElement("div");
      card.className = `check-card check-${check.status.toLowerCase()}`;
      const row = document.createElement("div");
      row.className = "check-row";
      const label = document.createElement("strong");
      label.textContent = `${check.id} · ${check.name}`;
      const st = document.createElement("span");
      st.className = `check-status status-${check.status.toLowerCase()}`;
      st.textContent = check.status;
      row.append(label, st);
      const desc = document.createElement("p");
      desc.textContent = check.detail;
      card.append(row, desc);
      checksWrap.append(card);
    }

    const claimsBox = document.createElement("div");
    claimsBox.className = "evidence-box";
    const claimsHeading = document.createElement("h4");
    claimsHeading.textContent = "Claims & Source Evidence";
    const ul = document.createElement("ul");
    for (const c of dossier.claims) {
      const li = document.createElement("li");
      const stmt = document.createElement("span");
      stmt.textContent = c.statement + " ";
      const src = document.createElement("code");
      src.className = c.source ? "source-tag source-verified" : "source-tag source-missing";
      src.textContent = c.source ? `[Source: ${c.source}]` : "[Source: MISSING — flagged as hallucination risk]";
      li.append(stmt, src);
      ul.append(li);
    }
    claimsBox.append(claimsHeading, ul);

    container.append(header, summary, meta, checksWrap, claimsBox);
  }

  renderReceipts(receipts) {
    const list = document.querySelector("#receipt-list");
    const statusBadge = document.querySelector("#chain-status");
    if (statusBadge) {
      if (!this.lastChainCheck) {
        statusBadge.textContent = receipts.length ? `${receipts.length} receipt(s) · Unverified` : "0 receipts";
        statusBadge.className = "pill";
      } else {
        statusBadge.textContent = this.lastChainCheck.ok
          ? `CHAIN INTACT (${this.lastChainCheck.validCount}/${this.lastChainCheck.total})`
          : `TAMPER ALERT`;
        statusBadge.className = this.lastChainCheck.ok ? "pill pill-ok" : "pill pill-danger";
      }
    }
    if (!list) {
      return;
    }
    list.replaceChildren();
    if (!receipts.length) {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent =
        "No sign-off receipts sealed yet. Select QB-001 (or QB-003 for redline escalation), enter a Commander Name, and confirm the browser dialog to generate a Web Crypto SHA-256 hash-chained receipt.";
      list.append(empty);
      return;
    }
    for (const r of receipts) {
      const card = document.createElement("article");
      card.className = "receipt-card";
      const top = document.createElement("div");
      top.className = "receipt-top";
      const id = document.createElement("strong");
      id.className = "mono-id";
      id.textContent = `${r.receiptId} · ${r.dossierId}`;
      const time = document.createElement("span");
      time.className = "muted";
      time.textContent = r.issuedAt;
      top.append(id, time);

      const line = document.createElement("p");
      line.textContent = `Commander: ${r.commanderName} · Verdict: ${r.verdict} (${r.auditScore}/100) · ${r.note}`;

      const hash = document.createElement("code");
      hash.className = "hash-line";
      hash.textContent = `SHA-256: ${r.receiptHash}  ← prev: ${r.prevHash.slice(0, 16)}`;

      card.append(top, line, hash);
      list.append(card);
    }
  }

  renderBridgeDryRun() {
    const out = document.querySelector("#bridge-dryrun-output");
    if (!out) {
      return;
    }
    if (!this.lastBridgeDryRun) {
      out.textContent =
        "Click \"Run Peer Bridge Dry-Run\" to simulate an external Open Agentic Website calling QuorumBus's read-only action bridge with a rogue peer payload.";
      out.dataset.state = "idle";
      return;
    }
    const r = this.lastBridgeDryRun;
    out.dataset.state = "done";
    out.textContent = JSON.stringify(
      {
        bridgeAction: r.bridgeAction,
        callerOrigins: r.callerOrigins,
        effect: r.effect,
        slyDataExposed: r.slyDataExposed,
        visitorReceiptsVisible: r.visitorReceiptsVisible,
        verdict: r.report.verdict,
        score: r.report.score,
        blockers: r.report.blockers,
        escalations: r.report.escalations,
      },
      null,
      2
    );
  }
}

export const App = {
  page: new QuorumBusPage(),
};

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => App.page.mount());
  } else {
    App.page.mount();
  }
}
