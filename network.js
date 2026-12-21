import { request } from "./link";

const $ = (selector) => document.querySelector(selector);
const short = (id) => id.slice(0, 10).toUpperCase();
function codeFor(id, people) {
  return people.filter((p) => short(p.id) === short(id)).length === 1
    ? short(id)
    : id;
}
export function captureInvite() {
  const code = new URLSearchParams(location.hash.slice(1)).get("invite");
  if (!code) return;
  sessionStorage.setItem("invitation", code.slice(0, 256));
  history.replaceState(null, "", location.pathname + location.search + "#me");
  if ($("#referral")) $("#referral").value = code.slice(0, 256);
}
export function pendingInvite(people, me, modal) {
  const user = people.find((p) => p.id === me);
  const pending = sessionStorage.getItem("invitation");
  if (!pending || !user) return;
  sessionStorage.removeItem("invitation");
  if (user.referredBy) {
    modal(
      "<h2>Referral already set</h2><p>You already have an inviter. Your referral cannot be changed.</p>",
    );
    return;
  }
  showInvite(people, me, modal, pending);
}
function showInvite(people, me, modal, value = "") {
  modal(`<h2>Add a referral</h2>
    <form id="invite-form"><label>Referral code or link<input id="invite-code" required maxlength="256" autocomplete="off"></label>
    <p id="inviter-preview" role="status"></p>
    <strong>You can only do this once. Once saved, your inviter cannot be changed or removed.</strong>
    <button class="sel" disabled>Confirm referral</button></form>`);
  const input = $("#invite-code"),
    form = $("#invite-form"),
    button = form.querySelector("button"),
    note = $("#inviter-preview");
  function preview() {
    const code = input.value.trim().split("#invite=").pop();
    const matches = people.filter((p) =>
      code.length > 10 ? p.id === code : short(p.id) === code.toUpperCase(),
    );
    const person = matches.length === 1 ? matches[0] : null;
    button.disabled = !person || person.id === me;
    note.textContent = !code
      ? ""
      : !person
        ? "No member matches this code."
        : person.id === me
          ? "You cannot refer yourself."
          : "Invited by " +
            person.name +
            " (" +
            codeFor(person.id, people) +
            ")";
    return person;
  }
  input.value = value;
  input.oninput = preview;
  preview();
  input.focus();
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (button.disabled) return;
    const target = preview();
    if (button.disabled) return;
    input.disabled = button.disabled = true;
    note.textContent = "Saving referral...";
    let state;
    try {
      ({ state } = await request({ action: "refer", inviter: target.id }));
    } catch {}
    if (!form.isConnected) return;
    if (state === "saved") {
      form.closest("dialog").close();
      location.hash = "network";
      return;
    }
    note.textContent =
      {
        cycle: "This would create a loop. Choose someone outside your branch.",
        locked: "You already have an inviter.",
        invalid: "This member no longer exists.",
        denied: "Sign in again to continue.",
      }[state] ||
      "Could not confirm the referral. Check your connection and try again.";
    input.disabled = false;
    button.disabled = state === "locked";
  };
}
export function referrals(root, people, me, modal, esc) {
  const mine = people.find((p) => p.id === me);
  if (!mine) return;
  const code = codeFor(me, people);
  const inviter = people.find((p) => p.id === mine.referredBy);
  const link = location.origin + location.pathname + "#invite=" + code;
  root.innerHTML = `<div class="invite-line"><strong>Your referral code</strong> <code>${esc(code)}</code> <button class="copy-invite">Copy link</button></div>
  <div>${inviter ? `Invited by <button data-go="${esc(inviter.id)}">${esc(inviter.name)}</button>` : mine.referredBy ? "Inviter deleted · Referral locked" : '<button class="add-invite">Add referral</button>'}</div>`;
  const copy = root.querySelector(".copy-invite");
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(link);
      copy.textContent = "Copied";
      setTimeout(() => (copy.textContent = "Copy link"), 1800);
    } catch {
      modal(
        '<h2>Copy referral link</h2><input class="invite-url" readonly aria-label="Referral link">',
      );
      $(".invite-url").value = link;
      $(".invite-url").select();
    }
  };
  const add = root.querySelector(".add-invite");
  if (add) add.onclick = () => showInvite(people, me, modal);
}
export function network(main, people, me, modal, esc) {
  const children = new Map(people.map((p) => [p.id, []]));
  const roots = [];
  for (const p of people) (children.get(p.referredBy) || roots).push(p);
  function branch(p) {
    const kids = children.get(p.id);
    return `<li><div class="node ${p.id === me ? "self" : ""}">
    <button data-go="${esc(p.id)}">${esc(p.name)}</button>
    <small>#${p.rank} · ${p.score} pts</small>
    ${kids.length ? `<button class="fold" aria-expanded="true" aria-label="Toggle referrals for ${esc(p.name)}">−</button>` : ""}
    </div>${kids.length ? `<ul>${kids.map(branch).join("")}</ul>` : ""}</li>`;
  }
  const direct = children.get(me) || [];
  const count = (p) => 1 + children.get(p.id).reduce((n, k) => n + count(k), 0);
  const indirect = direct.reduce((n, k) => n + count(k) - 1, 0);
  main.innerHTML = `<div class="title"><h1>Referral network</h1><span>${direct.length} direct · ${indirect} indirect</span></div>
    <section class="panel invite-panel"></section>
    <div class="tree-tools"><span>Each line connects an inviter to a new member.</span><div><button id="out" aria-label="Zoom out">−</button><button id="center">Find me</button><button id="in" aria-label="Zoom in">+</button></div></div>
    <section class="panel tree" aria-label="Referral tree"><div class="forest">${roots.map((p) => `<ul>${branch(p)}</ul>`).join("")}</div></section>`;
  referrals($(".invite-panel"), people, me, modal, esc);
  function fold(btn, open) {
    btn.setAttribute("aria-expanded", String(open));
    btn.textContent = open ? "−" : "+";
    btn.parentElement.nextElementSibling.hidden = !open;
  }
  for (const btn of main.querySelectorAll(".fold"))
    btn.onclick = () => fold(btn, btn.getAttribute("aria-expanded") !== "true");
  let zoom = 1;
  function scale(step) {
    zoom = Math.max(0.5, Math.min(2, zoom + step));
    $(".forest").style.zoom = zoom;
  }
  $("#in").onclick = () => scale(0.25);
  $("#out").onclick = () => scale(-0.25);
  $("#center").onclick = () => {
    const self = $(".self");
    if (!self) return;
    for (
      let node = self.parentElement.parentElement;
      node.closest(".forest");
      node = node.parentElement
    ) {
      if (node.hidden)
        fold(node.previousElementSibling.querySelector(".fold"), true);
    }
    self.scrollIntoView({ block: "nearest", inline: "center" });
  };
}
