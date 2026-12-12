import { ReviewSession, localDay, markNoPromise, readCard, remaining } from "./review-session.js";
import type { Item, Section } from "./review-session.js";
import {
  assignments,
  pilotVersion,
  rawTimingVersion,
  rawAssignments,
  recordMark,
} from "./pilot.js";
import type { Participant, Trial } from "./pilot.js";
import type { Report } from "./check.js";
import type { Candidate, Request, Scope } from "./schema.js";
import { completeScope, MAX_BYTES, sameScope } from "./schema.js";

type Example = Omit<Request, "candidates">;
declare const SAMPLE: Example;
declare const PILOT_TASKS: (Example & { id: string })[];
declare const RAW_DRAFTS: { id: string; draft: string }[];
declare const RAW_CARD: Pick<Example, "card" | "scope">;
type Finding = Report["findings"][number];
type Tab = Item["decision"];
const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
function node<K extends keyof HTMLElementTagNameMap>(tag: K, text = "", cls = "") {
  const e = document.createElement(tag);
  if (text) e.textContent = text;
  if (cls) e.className = cls;
  return e;
}
function btn(label: string, action: () => void, cls = "link") {
  const b = node("button", label, cls);
  b.type = "button";
  b.onclick = () => guard(action);
  return b;
}
function show(id: string, visible: boolean) {
  get(id).hidden = !visible;
}
function note(text: string) {
  get("notice").textContent = text;
  show("notice", !!text);
}
function guard(action: () => void) {
  try {
    action();
  } catch (err) {
    note(err instanceof Error ? err.message : "The action could not be completed.");
  }
}
function download(name: string, content: unknown) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(content, null, 2)], { type: "application/json" }),
  );
  const a = node("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
const personal = new ReviewSession();
let sample: ReviewSession | undefined,
  pilotSession: ReviewSession | undefined,
  pilotPage = false;
let tab: Tab = "pending";
let scopeHint: Scope;
const current = () => pilotSession ?? sample ?? personal;
const textarea = get<HTMLTextAreaElement>("draft");
const modal = get<HTMLDialogElement>("modal");
function dialog(title: string, body: HTMLElement) {
  get("modal-title").textContent = title;
  get("modal-body").replaceChildren(body);
  if (!modal.open) modal.showModal();
}
get("modal-close").onclick = () => modal.close();
function field(label: string, input: HTMLElement, wide = false) {
  const wrap = node("label", "", `field${wide ? " wide" : ""}`);
  wrap.append(node("span", label), input);
  return wrap;
}
function input(value: string | undefined, type = "text") {
  const e = node("input");
  e.type = type;
  e.value = value ?? "";
  e.maxLength = 256;
  return e;
}
function select(values: string[], value: string | undefined) {
  const e = node("select");
  for (const v of values) e.append(new Option(v, v));
  e.value = value ?? values[0] ?? "";
  return e;
}
function context(section: Section, c?: Candidate) {
  const p = node("p", "", "quotation");
  if (!c) {
    p.textContent = section.text;
    return p;
  }
  const l = c.start - section.start,
    r = c.end - section.start;
  p.append(
    document.createTextNode(section.text.slice(0, l)),
    node("mark", section.text.slice(l, r)),
    document.createTextNode(section.text.slice(r)),
  );
  return p;
}
function details(label: string, body: HTMLElement) {
  const d = node("details");
  d.append(node("summary", label), body);
  return d;
}
const labels: Record<Finding["status"], string> = {
  "supported-by-card": "Supported by card",
  "changed/new": "Changed or new",
  conditional: "Conditional",
  stale: "Stale",
  conflict: "Conflict",
  "needs-review": "Needs review",
};
function haveCard() {
  const c = current().card;
  return !!(c.id || c.approvals.length || c.sources.length);
}
function setTab(next: Tab) {
  tab = next;
  refresh();
}
function openScope() {
  const s = current();
  const wrap = node("div");
  const form = node("div", "", "fields");
  const project = input(s.scope?.project ?? scopeHint?.project),
    customer = input(s.scope?.customer ?? scopeHint?.customer),
    day = input(s.asOf, "date");
  form.append(
    field("Draft project", project),
    field("Draft customer", customer),
    field("Review as of", day, true),
  );
  const error = node("p", "", "form-error");
  wrap.append(
    node("p", "Confirm who this draft is for and the date of this review.", "small"),
    form,
    error,
    btn(
      "Use this scope",
      () => {
        if (!project.value.trim() || !customer.value.trim() || !day.value) {
          error.textContent = "Enter a project, customer and review date.";
          return;
        }
        const scope = { project: project.value, customer: customer.value };
        if (!sameScope(scope, s.scope) || day.value !== s.asOf)
          s.reset(s.draft, s.card, scope, day.value);
        modal.close();
        tab = "pending";
        refresh();
        note("Review scope set. Confirm suggestions for this customer and project.");
      },
      "primary",
    ),
  );
  dialog("Review scope", wrap);
}
function renderCard() {
  const s = current(),
    wrap = node("div", "", "card-contents");
  if (!haveCard()) {
    wrap.append(
      node("p", "Choose a reusable approval card", "card-title"),
      node("p", "Load the card prepared by your decision owner, or try the sample above.", "small"),
    );
    get("card-body").replaceChildren(wrap);
    return;
  }
  wrap.append(node("div", s.card.id || "Untitled card", "card-title"));
  wrap.append(
    node(
      "div",
      `Revision ${s.card.revision ?? "unknown"} · ${s.card.approvals.length} approval(s) · Valid through ${s.card.validThrough ?? "unknown"}`,
      "subtle",
    ),
  );
  const scope = node("div", "", "card-data");
  scope.append(
    node(
      "span",
      s.scope?.project && s.scope?.customer
        ? `${s.scope.project} / ${s.scope.customer}`
        : "Draft scope awaiting confirmation",
      "datum",
    ),
    node("span", `As of ${s.asOf}`, "datum"),
  );
  wrap.append(scope);
  if (!pilotSession) {
    const actions = node("div", "", "actions");
    actions.append(
      btn(completeScope(s.scope) ? "Edit scope and date" : "Set review scope", openScope),
      btn("Save card file", () =>
        download("approval-card.json", { schemaVersion: 1, card: s.card, scope: s.scope }),
      ),
    );
    wrap.append(actions);
  }
  const evidence = node("div", "", "card-contents");
  for (const a of s.card.approvals) {
    const b = node("div", "", "evidence");
    b.append(
      node("p", a.quote ?? "No recorded wording"),
      node(
        "div",
        `${a.scope?.project ?? "Unknown project"} / ${a.scope?.customer ?? "Unknown customer"} · ${a.authority ?? "Unknown authority"} · ${a.revision ?? "Unknown revision"}`,
        "meta",
      ),
    );
    for (const src of s.card.sources.filter((src) => src.id === a.sourceId)) {
      b.append(
        node("div", `${src.locator ?? "No locator"} · source ${src.revision ?? "unknown"}`, "meta"),
        node("p", src.excerpt ?? "No excerpt", "small"),
      );
    }
    evidence.append(b);
  }
  const d = details("Read card evidence", evidence);
  if (pilotSession) d.open = true;
  get("card-body").replaceChildren(wrap, d);
}
function editItem(section: Section, item: Item) {
  const s = current(),
    c = item.candidate,
    wrap = node("div"),
    form = node("div", "", "fields");
  const snippet = node("textarea");
  snippet.readOnly = true;
  snippet.value = section.text;
  const picked = node("p", `Selected phrase: “${c.text}”`, "small");
  let start = c.start,
    end = c.end;
  const value = input(c.value),
    subject = input(c.subject),
    kind = select(["date", "feature", "delivery"], c.type);
  const force = select(["ambiguous", "target", "commitment", "guarantee"], c.force),
    day = input(c.calendarDate, "date"),
    conditions = node("textarea");
  conditions.value = (c.conditions ?? []).join("\n");
  const project = input(c.scope?.project),
    customer = input(c.scope?.customer);
  const change = btn("Use highlighted words", () => {
    if (snippet.selectionStart === snippet.selectionEnd) {
      error.textContent = "Highlight the words in the sentence first.";
      return;
    }
    start = section.start + snippet.selectionStart;
    end = section.start + snippet.selectionEnd;
    picked.textContent = `Selected phrase: “${s.draft.slice(start, end)}”`;
    error.textContent = "";
  });
  const error = node("p", "", "form-error");
  form.append(
    field("Surrounding sentence · highlight to change the claim", snippet, true),
    change,
    picked,
    field("Promise type", kind),
    field("Strength", force),
    field("Literal value", value),
    field("Subject on card or new subject", subject),
    field("Calendar day (date promises)", day, true),
    field("Conditions, one per line", conditions, true),
    field("Claim project", project),
    field("Claim customer", customer),
  );
  wrap.append(
    form,
    error,
    btn(
      "Save suggestion",
      () => {
        const literal = s.draft.slice(start, end);
        const terms = conditions.value
          .split(/\r?\n/)
          .map((v) => v.trim())
          .filter(Boolean);
        if (
          !literal.trim() ||
          literal.length > 8192 ||
          terms.length > 32 ||
          terms.some((v) => v.length > 256)
        ) {
          error.textContent = "Choose a shorter phrase or condition list.";
          return;
        }
        s.saveSuggestion(section, item, {
          ...c,
          text: literal,
          start,
          end,
          type: kind.value as Candidate["type"],
          force: force.value as Candidate["force"],
          value: value.value,
          subject: subject.value,
          calendarDate: kind.value === "date" ? day.value || undefined : undefined,
          conditions: terms,
          scope: { project: project.value, customer: customer.value },
        });
        modal.close();
        tab = "pending";
        refresh();
        note("Correction saved. Confirm the revised suggestion to check it.");
      },
      "primary",
    ),
  );
  dialog("Correct suggestion", wrap);
  snippet.setSelectionRange(c.start - section.start, c.end - section.start);
}
function renderFinding(box: HTMLElement, f: Finding) {
  const badge = node("span", labels[f.status], "status");
  badge.dataset.value = f.status;
  box.append(badge, node("p", f.reason, "reason"));
  for (const c of f.citations) {
    const e = node("div", "", "evidence");
    e.append(
      node(
        "div",
        `${c.locator ?? "Missing locator"} · source ${c.sourceRevision ?? "?"} · approval ${c.approvalRevision ?? "?"}`,
        "meta",
      ),
      node("p", c.quote ?? "Exact quote unavailable"),
    );
    if (c.excerpt) e.append(details("Full source excerpt", node("p", c.excerpt, "small")));
    box.append(e);
  }
  if (!f.citations.length) box.append(node("p", "No reviewed approval cited.", "small"));
  const advice = node("div", "", "advice");
  advice.append(
    node("strong", f.advice.kind === "wording" ? "Wording for review" : "Clarification", "small"),
    node("p", f.advice.text),
  );
  box.append(advice);
  const body = node("div", "", "raw");
  for (const l of f.draftLines) body.append(node("pre", `L${l.number}  ${l.text}`));
  box.append(details("Exact draft line", body));
}
function renderQueue(report: Report) {
  const s = current(),
    items = s.items,
    pending = items.filter((i) => i.decision === "pending").length;
  get("pending-count").textContent = `${pending} pending`;
  const count = s.sections.filter(
    (section) =>
      remaining(section).length > 0 || section.items.some((i) => i.decision === "pending"),
  ).length;
  get("queue-summary").textContent = !s.draft
    ? "Suggestions start with your draft."
    : count === 0
      ? "The queue is empty. Reviewed text can still contain another promise."
      : `${count} sentence${count === 1 ? "" : "s"} still need${count === 1 ? "s" : ""} review. Confirm each interpretation to check it against the card.`;
  const names = { pending: "Suggestions", confirmed: "Findings", dismissed: "Dismissed" };
  for (const t of ["pending", "confirmed", "dismissed"] as const) {
    const b = get(`tab-${t}`);
    b.setAttribute("aria-pressed", String(tab === t));
    b.textContent = `${names[t]} ${items.filter((i) => i.decision === t).length}`;
  }
  const list = get("items");
  list.replaceChildren();
  const findings = new Map(report.findings.map((f) => [f.id, f]));
  for (const sec of s.sections) {
    for (const item of sec.items.filter((i) => i.decision === tab)) {
      const c = item.candidate,
        box = node("article", "", "item");
      const header = node("div", "", "item-top");
      header.append(
        node("span", c.type ?? "Unknown type", "kind"),
        node("span", c.force ?? "Unspecified strength", "meta"),
      );
      box.append(header, context(sec, c));
      const parts = [
        `Value: ${c.value ?? "unrecorded"}`,
        `Subject: ${c.subject ?? "unknown"}`,
        c.type === "date" ? `Day: ${c.calendarDate ?? "unresolved"}` : "",
        `Conditions: ${c.conditions?.join(", ") || "none recorded"}`,
        `Scope: ${c.scope?.project ?? "?"} / ${c.scope?.customer ?? "?"}`,
      ].filter(Boolean);
      box.append(node("p", parts.join(" · "), "terms"));
      const actions = node("div", "", "actions");
      if (tab === "pending") {
        actions.append(
          btn(
            "Confirm",
            () => {
              if (!haveCard()) {
                note("Load a card before checking evidence.");
                return;
              }
              if (!completeScope(s.scope)) {
                openScope();
                return;
              }
              s.setDecision(item, "confirmed");
              tab = s.items.some((i) => i.decision === "pending") ? "pending" : "confirmed";
              refresh();
              const f = s.report().findings.find((f) => f.id === c.id);
              note(f ? `Reviewed “${c.text}” · ${labels[f.status]}.` : "Claim reviewed.");
            },
            "primary",
          ),
          btn("Correct", () => editItem(sec, item), "secondary"),
          btn(
            "Dismiss",
            () => {
              s.setDecision(item, "dismissed");
              refresh();
              note("Suggestion dismissed. Its text remains available for sentence review.");
            },
            "plain",
          ),
        );
      } else if (tab === "confirmed") {
        const f = findings.get(c.id);
        if (f) renderFinding(box, f);
        actions.append(
          btn("Correct", () => editItem(sec, item)),
          btn("Reopen", () => {
            s.setDecision(item, "pending");
            setTab("pending");
          }),
        );
      } else
        actions.append(
          btn("Restore suggestion", () => {
            s.setDecision(item, "pending");
            setTab("pending");
          }),
        );
      box.append(actions);
      list.append(box);
    }
  }
  if (!list.children.length) {
    const empty = node("div", "", "empty");
    empty.append(
      node("span", "", "empty-art"),
      node(
        "strong",
        !s.draft
          ? "Ready for your first draft"
          : tab === "pending"
            ? "No pending suggestions"
            : tab === "confirmed"
              ? "No findings yet"
              : "No dismissed suggestions",
      ),
      node(
        "p",
        !s.draft
          ? "Paste an update or open the synthetic sample."
          : tab === "pending"
            ? "Read the full draft for any missed promise."
            : tab === "confirmed"
              ? "Confirm a suggestion to see the evidence."
              : "Dismissed suggestions can be restored here.",
      ),
    );
    list.append(empty);
  }
}
function renderCoverage(report: Report) {
  const s = current(),
    list = get("sentences");
  list.replaceChildren();
  const todo = s.sections.filter(
    (sec) => remaining(sec).length || sec.items.some((i) => i.decision === "pending"),
  );
  get("sentence-count").textContent = `${todo.length} pending`;
  if (!s.draft)
    list.append(node("div", "Unreviewed sentences will appear here.", "empty-light small"));
  if (s.draft && !todo.length)
    list.append(
      node(
        "div",
        "The sentence queue is empty. Read the full draft for promises the suggestions may have missed.",
        "empty-light small",
      ),
    );
  for (const sec of s.sections) {
    const gaps = remaining(sec);
    if (!gaps.length && !sec.noPromise.length && !sec.items.some((i) => i.decision === "pending"))
      continue;
    const row = node("div", "", "sent-block");
    row.append(node("p", sec.text));
    if (sec.noPromise.length)
      row.append(
        node("div", "Text marked reviewed, no promise.", "small"),
        btn("Undo no-promise mark", () => {
          sec.noPromise = [];
          refresh();
        }),
      );
    if (gaps.length) {
      const hasPending = sec.items.some((i) => i.decision === "pending");
      row.append(
        node(
          "div",
          hasPending
            ? "Pending suggestions in this sentence."
            : `Remaining text: ${gaps.map((g) => g.text.trim()).join(" / ")}`,
          "small",
        ),
      );
      if (!hasPending)
        row.append(
          btn("Reviewed, no promise in remaining text", () => {
            markNoPromise(sec);
            refresh();
            note("Recorded separately from approval evidence.");
          }),
        );
    }
    list.append(row);
  }
  const raw = get("raw-coverage");
  raw.className = "raw";
  raw.replaceChildren(
    node(
      "p",
      `${report.coverage.reviewedCodeUnits}/${report.coverage.totalCodeUnits} UTF-16 units in confirmed claim spans. No-promise marks are separate.`,
    ),
  );
  raw.append(
    node(
      "p",
      `${report.coverage.reviewedCandidates}/${report.coverage.suppliedCandidates} active candidates confirmed. ${report.coverage.suggestedCandidates} suggested.`,
    ),
  );
  raw.append(node("p", report.coverage.meaning));
  for (const finding of report.findings) {
    const span = finding.reviewedSpan;
    if (span)
      raw.append(
        node(
          "pre",
          `Confirmed [${span.start}, ${span.end}) ${JSON.stringify(finding.candidateText)}`,
        ),
      );
  }
  for (const gap of report.coverage.unreviewed)
    raw.append(node("pre", `Unreviewed [${gap.start}, ${gap.end}) ${JSON.stringify(gap.text)}`));
  for (const sec of s.sections)
    for (const gap of sec.noPromise)
      raw.append(
        node(
          "pre",
          `Reviewed, no promise [${gap.start}, ${gap.end}) ${JSON.stringify(s.draft.slice(gap.start, gap.end))}`,
        ),
      );
  for (const u of report.unknowns) raw.append(node("p", u, "small"));
  if (s.items.length >= 128)
    raw.prepend(node("p", "Candidate limit reached. Review the remaining sentences.", "small"));
}
function refresh() {
  const s = current(),
    assisted = !pilotSession || trialArm() === "assisted";
  show("workspace", !pilotPage || !!pilotSession);
  show("pilot-panel", pilotPage);
  show("lead-actions", !pilotPage);
  show("queue", assisted);
  show("coverage", assisted);
  show("record-panel", !!pilotSession);
  show("download-review", !pilotSession && !!s.draft);
  show("add-selection", assisted);
  show("mark-selection", assisted);
  show("import-proposals", !pilotSession);
  show("load-card", !pilotSession);
  get("nav-review").setAttribute("aria-current", pilotPage ? "false" : "page");
  get("nav-pilot").setAttribute("aria-current", pilotPage ? "page" : "false");
  get("title").textContent = pilotPage ? "Reviewer pilot" : "Draft review";
  get("subtitle").textContent = pilotPage
    ? "Compare your usual review with a review using PromiseCheck."
    : "Check confirmed promises against your approval card. Even fully reviewed text can contain a missed promise.";
  if (textarea.value !== s.draft) textarea.value = s.draft;
  textarea.readOnly = !!pilotSession;
  get("draft-mode").textContent = pilotSession
    ? "Study draft"
    : sample
      ? "Synthetic sample"
      : "Editable";
  get("draft-count").textContent =
    `${s.draft.trim() ? s.draft.trim().split(/\s+/u).length : 0} words`;
  get("sample").textContent = sample ? "Restart sample" : "▷  Try sample";
  show("new-draft", !!(sample || s.draft));
  get("new-draft").textContent = sample ? "Leave sample" : "New draft";
  renderCard();
  if (assisted) {
    try {
      const report = s.report();
      renderQueue(report);
      renderCoverage(report);
    } catch {
      get("items").replaceChildren();
      get("sentences").replaceChildren();
      get("raw-coverage").replaceChildren();
      get("queue-summary").textContent =
        "This request exceeds the checker’s input limits. Shorten the draft or load a smaller card.";
      get("pending-count").textContent = "Unchecked";
      get("sentence-count").textContent = "Unchecked";
    }
  }
  if (pilotPage) renderPilot();
}
textarea.oninput = () =>
  guard(() => {
    const s = current();
    const n = s.editDraft(textarea.value);
    if (
      n ||
      (s.items.some((i) => i.decision === "pending") && !s.items.some((i) => i.decision === tab))
    )
      tab = "pending";
    refresh();
    note(n ? `Draft changed. ${n} affected review decision(s) reopened.` : "");
  });
for (const t of ["pending", "confirmed", "dismissed"] as const)
  get(`tab-${t}`).onclick = () => setTab(t);
get("sample").onclick = () => {
  sample = new ReviewSession();
  sample.reset(SAMPLE.draft, SAMPLE.card, SAMPLE.scope, SAMPLE.asOf ?? localDay());
  tab = "pending";
  refresh();
  note("Synthetic sample loaded. Confirm or correct the two suggestions.");
};
get("new-draft").onclick = () => {
  if (sample) {
    sample = undefined;
    tab = "pending";
    refresh();
    note("");
    return;
  }
  const wrap = node("div");
  wrap.append(
    node("p", "This clears the draft and its decisions. Your loaded card stays available."),
    btn(
      "Clear draft",
      () => {
        personal.editDraft("");
        modal.close();
        tab = "pending";
        refresh();
        note("");
      },
      "primary",
    ),
  );
  dialog("Start a new draft", wrap);
};
get("download-review").onclick = () =>
  guard(() => download("promisecheck-review.json", current().exportReview()));
get("load-card").onclick = () => get<HTMLInputElement>("card-file").click();
get("import-proposals").onclick = () => get<HTMLInputElement>("proposal-file").click();
for (const id of ["card-file", "proposal-file"]) {
  const picker = get<HTMLInputElement>(id);
  let latestSelection = 0;
  picker.onchange = async () => {
    const ticket = ++latestSelection;
    const f = picker.files?.[0];
    picker.value = "";
    if (!f) return;
    const s = current();
    try {
      if (f.size > MAX_BYTES) throw new Error("Choose a file within 512 KiB.");
      const raw: unknown = JSON.parse(await f.text());
      if (ticket !== latestSelection || s !== current() || pilotPage) return;
      if (id === "card-file") {
        const loaded = readCard(raw);
        if (sample) {
          const draft = personal.draft || (s.draft === SAMPLE.draft ? "" : s.draft);
          personal.reset(draft, loaded.card, undefined, localDay());
          sample = undefined;
        } else s.reset(s.draft, loaded.card, undefined, localDay());
        scopeHint = loaded.scope;
        tab = "pending";
        refresh();
        note("Card loaded. Confirm the scope of this draft.");
        openScope();
      } else {
        const n = s.importSuggestions(raw);
        tab = "pending";
        refresh();
        note(`${n} new untrusted suggestion(s) loaded. Review each one.`);
      }
    } catch (e) {
      note(
        e instanceof SyntaxError
          ? "The selected file is not a readable JSON card or suggestion file."
          : e instanceof Error
            ? e.message
            : "Unable to load file.",
      );
    }
  };
}
get("mark-selection").onclick = () =>
  guard(() => {
    current().markSelection(textarea.selectionStart, textarea.selectionEnd);
    refresh();
    note("Selected text recorded as reviewed, no promise.");
  });
get("add-selection").onclick = () =>
  guard(() => {
    const { section, item } = current().selectClaim(textarea.selectionStart, textarea.selectionEnd);
    editItem(section, item);
  });
get("nav-review").onclick = () => {
  if (pilotSession) {
    note("Finish this study task or exit the pilot first.");
    return;
  }
  pilotPage = false;
  note("");
  refresh();
};
get("nav-pilot").onclick = () => {
  pilotPage = true;
  note("");
  refresh();
};

let rawStudy = false,
  participant: Participant = "P1",
  started = false,
  results: Trial[] = [],
  startedAt = 0,
  marks: Trial["marks"] = [],
  interrupted = false;
function trialPlan() {
  return rawStudy
    ? rawAssignments(
        RAW_DRAFTS.map((d) => d.id),
        participant,
      )
    : assignments[participant];
}
function trialArm() {
  return trialPlan()[results.length]?.arm;
}
function trialTask() {
  const id = trialPlan()[results.length]?.task;
  if (!rawStudy) return PILOT_TASKS.find((t) => t.id === id);
  const raw = RAW_DRAFTS.find((t) => t.id === id);
  return raw ? { ...raw, ...RAW_CARD, asOf: "2027-03-05" } : undefined;
}
function leavePilot() {
  rawStudy = false;
  started = false;
  results = [];
  marks = [];
  pilotSession = undefined;
  pilotPage = false;
  tab = "pending";
  refresh();
  note("");
}
function renderPilot() {
  const host = get("pilot-panel"),
    box = node("div", "", "pilot-content");
  host.replaceChildren(box);
  if (!started) {
    const options = select(["P1", "P2", "P3"], participant);
    options.className = "picker";
    options.setAttribute("aria-label", "Participant code");
    options.onchange = () => {
      participant = options.value as Participant;
    };
    box.append(
      node("h2", "Four short client updates"),
      node(
        "p",
        "Use the participant code assigned by your organizer. Each task shows a synthetic draft and its approval card. Flag the smallest phrase for each risky promise you would change or clarify.",
      ),
      node(
        "p",
        "Two tasks use your usual method and two include the review queue. Timing starts when you open each task. Only phrases you explicitly flag count. Keep the tab open until you download your result.",
        "small",
      ),
    );
    const line = node("div", "", "pilot-row");
    line.append(
      options,
      btn(
        "Begin pilot",
        () => {
          rawStudy = false;
          started = true;
          results = [];
          refresh();
        },
        "primary",
      ),
    );
    box.append(line);
    const extra = node("div", "", "card-contents");
    extra.append(
      node(
        "p",
        "Optional separate timing study. Each code gets eight or nine of 25 raw drafts. Complete it in a separate session after the comparison pilot.",
        "small",
      ),
      btn(
        "Start raw-draft timing",
        () => {
          rawStudy = true;
          started = true;
          results = [];
          refresh();
        },
        "secondary",
      ),
    );
    box.append(details("Time the 25-draft benchmark", extra));
    return;
  }
  const task = trialTask(),
    arm = trialArm();
  if (!task || !arm) {
    box.append(
      node("h2", "Pilot complete"),
      node(
        "p",
        `${participant} · ${results.length} tasks recorded locally. Download your anonymous result for the organizer.`,
      ),
      btn(
        "Download pilot result",
        () =>
          download(`promisecheck-${rawStudy ? "raw-" : ""}${participant}.json`, {
            version: rawStudy ? rawTimingVersion : pilotVersion,
            measure: "explicit-risk-flags-and-elapsed-time",
            promiseDiscovery: "unverified",
            participant,
            trials: results,
          }),
        "primary",
      ),
      btn("Return to workspace", leavePilot, "plain"),
    );
    return;
  }
  box.append(
    node(
      "h2",
      `Task ${results.length + 1} of ${trialPlan().length} · ${arm === "usual" ? "Usual review" : "Assisted review"}`,
    ),
  );
  if (!pilotSession) {
    box.append(
      node(
        "p",
        arm === "usual"
          ? "Review the draft and card using your usual judgment."
          : "Use the review queue and card to evaluate the draft.",
      ),
      btn(
        "Start timed task",
        () => {
          pilotSession = new ReviewSession();
          pilotSession.reset(task.draft, task.card, task.scope, task.asOf ?? localDay());
          marks = [];
          interrupted = false;
          tab = "pending";
          note("");
          refresh();
          startedAt = performance.now();
        },
        "primary",
      ),
    );
    return;
  }
  box.append(
    node(
      "p",
      "Select a risky phrase in the draft and add it to your flags. Finish when you would be ready to respond.",
      "small",
    ),
    interrupted
      ? node("span", "Interruption recorded. Timing continues.", "small")
      : btn("Mark an interruption", () => {
          interrupted = true;
          renderPilot();
        }),
    btn("Exit pilot", () => {
      const body = node("div");
      body.append(
        node("p", "Exit and discard this pilot session? Your personal review will be restored."),
        btn(
          "Discard pilot and exit",
          () => {
            modal.close();
            leavePilot();
          },
          "danger",
        ),
      );
      dialog("Exit pilot", body);
    }),
  );
  const panel = get("record-panel"),
    r = node("div", "", "card-contents"),
    list = node("ul", "", "marks");
  for (const [i, m] of marks.entries()) {
    const li = node("li");
    li.append(
      node("span", task.draft.slice(m.start, m.end)),
      btn("Remove", () => {
        marks.splice(i, 1);
        renderPilot();
      }),
    );
    list.append(li);
  }
  r.append(
    node("h2", "Your risk flags"),
    node("p", `${marks.length} phrase(s) flagged by you.`, "small"),
    list,
    btn(
      "Flag selected phrase",
      () => {
        recordMark(marks, task.draft, textarea.selectionStart, textarea.selectionEnd);
        renderPilot();
        note("Risk flag recorded.");
      },
      "secondary",
    ),
    btn(
      "Finish task",
      () => {
        results.push({
          task: task.id,
          arm,
          elapsedMs: Math.max(1, Math.round(performance.now() - startedAt)),
          marks: marks.map((m) => ({ ...m })),
          interrupted,
        });
        pilotSession = undefined;
        marks = [];
        tab = "pending";
        note("");
        refresh();
      },
      "primary",
    ),
  );
  panel.replaceChildren(r);
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden && pilotSession) interrupted = true;
  else if (pilotSession && interrupted) renderPilot();
});
refresh();
