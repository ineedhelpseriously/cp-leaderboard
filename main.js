import { captureInvite, pendingInvite, network, referrals } from "./network";
captureInvite();
import { manage, deleteProfile } from "./link";
import { counts, expand } from "./service/platforms";
import "./style.css";
const $ = (s) => document.querySelector(s),
  main = $("main"),
  dialog = $("dialog");
function theme(mode) {
  document.documentElement.dataset.theme = mode;
  const button = $("#theme");
  button.title = mode === "dark" ? "Light theme" : "Dark theme";
  button.setAttribute("aria-label", button.title);
  button.innerHTML = `<svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8">${mode === "light" ? '<path d="M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z"/>' : '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>'}</svg>`;
}
theme(localStorage.getItem("rankbyte-theme") === "dark" ? "dark" : "light");
$("#theme").onclick = () => {
  const next =
    document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  theme(next);
  localStorage.setItem("rankbyte-theme", next);
};
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
const scales = [
  1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 18, 22, 26, 32, 38, 45, 55, 65, 76, 88, 100,
  125, 150, 175, 200, 230, 265, 300,
];
const scoreTier = (n) =>
  [2, 5, 8, 15, 32, 55].filter((limit) => n >= limit).length;
const bases = {
  Codeforces: "https://codeforces.com/profile/",
  LeetCode: "https://leetcode.com/u/",
  AtCoder: "https://atcoder.jp/users/",
  CodeChef: "https://www.codechef.com/users/",
  HackerRank: "https://www.hackerrank.com/profile/",
  GeeksforGeeks: "https://www.geeksforgeeks.org/user/",
  HackerEarth: "https://www.hackerearth.com/@",
  Topcoder: "https://www.topcoder.com/members/",
};
const day = 86400000,
  today = Math.floor(Date.now() / day),
  fmt = (n) => n.toLocaleString("en-US");
let me,
  people = [],
  period = 0,
  query = "";
let cloud,
  config = import.meta.env.VITE_FIREBASE_CONFIG;
const solved = (a) => a.reduce((n, s) => n + (s.count ?? 1), 0);
const points = (s) => (scales[(s.rating - 800) / 100] || 0) * (s.count ?? 1),
  total = (a) => a.reduce((n, s) => n + points(s), 0);
function ranked() {
  let prev, rank;
  return people
    .map((p) => {
      let list = p.solves.filter((s) => !period || s.date > today - period);
      if (!period) list.push(...p.summary);
      return { ...p, list, score: total(list) };
    })
    .sort((a, b) => b.score - a.score)
    .map((p, i) => {
      if (prev !== p.score) rank = i + 1;
      prev = p.score;
      return { ...p, rank };
    });
}
function spark(p) {
  let data = Array.from({ length: 14 }, (_, i) =>
      total(p.solves.filter((s) => today - s.date === 13 - i)),
    ),
    max = Math.max(1, ...data);
  return `<svg viewBox="0 0 106 32" width="106" aria-label="Daily points: ${data.join(", ")}"><polyline points="${data.map((n, i) => i * 8 + "," + (29 - (n / max) * 25)).join(" ")}" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="2"/></svg>`;
}
function rows() {
  $("#rows").innerHTML =
    ranked()
      .filter((p) => p.name.toLowerCase().includes(query.toLowerCase()))
      .map(
        (p) =>
          `<tr class="${p.id === me ? "mine" : ""}"><td>${p.rank}</td><td><button data-go="${esc(p.id)}">${esc(p.name)}</button>${p.id === me ? " <small>(you)</small>" : ""}</td><td>${fmt(solved(p.list))}</td><td class="${p.score >= 1000 || solved(p.list) >= 1000 ? "wide" : ""}"><b>${fmt(p.score)}</b></td></tr>`,
      )
      .join("") || '<tr><td colspan="4">No matching friends</td></tr>';
}
function render() {
  if (!cloud || document.body.classList.contains("locked")) return;
  let id = location.hash.slice(1),
    p = ranked().find((x) => x.id === (id === "me" ? me : id));
  document
    .querySelectorAll("nav [data-go]")
    .forEach((b) =>
      b.classList.toggle(
        "active",
        b.dataset.go === (id === "network" ? id : ""),
      ),
    );
  if (id === "network") return network(main, ranked(), me, modal, esc);
  if (p) {
    profile(p);

    return;
  }
  main.innerHTML = `<div class="title"><h1>Leaderboard</h1><span>League · ${people.length} coder${people.length === 1 ? "" : "s"} </span></div>
<div class="tools"><div class="tabs">${[0, 30, 7].map((n, i) => `<button class="${period === n ? "sel" : ""}" data-time="${n}">${["All time", "30 days", "7 days"][i]}</button>`).join("")}</div><label><input placeholder="Search aliases" aria-label="Search aliases" value="${esc(query)}"></label></div>
<table aria-label="League standings"><colgroup><col class="rank"><col><col class="number"><col class="pts"></colgroup><thead><tr><th title="Rank" aria-label="Rank">#</th><th>Alias</th><th title="Solved" aria-label="Solved">AC</th><th title="Points" aria-label="Points">Pts</th></tr></thead><tbody id="rows"></tbody></table>`;

  rows();
  $(".tools input").oninput = (e) => {
    query = e.target.value;
    rows();
  };
}
function profile(p) {
  let mine = people.find((x) => x.id === me),
    key = (s) => s.platform + ":" + (s.url || s.title),
    done = new Set(mine?.solves.map(key));
  main.innerHTML = `<button data-go="">← Leaderboard</button><section class="panel detail"><h2 class="person">${esc(p.name)}</h2>${p.firstName && p.lastName ? `<small class="full-name">${esc(p.firstName)} ${esc(p.lastName)}</small>` : ""}<h3>#${p.rank} &nbsp; · &nbsp; ${solved(p.list)} solved &nbsp; · &nbsp; <b>${fmt(p.score)} pts</b></h3><p>${period ? "Last " + period + " days" : "All time"} · League statistics</p><div class="stack">${Object.keys(
    bases,
  )
    .map((k) => {
      let a = p.list.filter((s) => s.platform === k),
        h = p.handles[k];
      return a.length || h
        ? `<div>${k}<p>${solved(a)} solved · ${total(a)} pts</p>${h ? `<a target="_blank" rel="noopener" href="${bases[k] + encodeURIComponent(h)}">${esc(h)} ↗</a>` : ""}</div>`
        : "";
    })
    .join(
      "",
    )}</div>${p.id === me ? '<button id="edit">＋ Link profiles</button><button id="delete-profile">Delete profile</button>' : ""}<p>Verified accounts · LeetCode totals apply to all time only.</p><p class="chart">Last 14 days ${spark(p)}</p>${p.id === me ? '<div class="invite-panel"></div>' : ""}</section><h2>Solved problems</h2><select><option value="">All platforms</option>${Object.keys(
    bases,
  )
    .map((k) => `<option>${k}</option>`)
    .join(
      "",
    )}</select> ${p.id !== me ? '<label><input type="checkbox"> Only problems I haven’t solved</label>' : ""}<section id="history"></section>`;
  function history() {
    let a = p.list
      .filter(
        (s) =>
          (!$("select").value || s.platform === $("select").value) &&
          (!$("input:checked") || (s.count == null && !done.has(key(s)))),
      )
      .sort((a, b) => b.date - a.date);
    const rows = a
      .map(
        (s) =>
          `<tr class="solve"><td>${s.count != null ? s.count + " " + s.difficulty + " solves" : s.url?.startsWith("https://") ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)} ↗</a>` : esc(s.title)}<p>${esc(s.platform)} · ${s.count != null ? "All time" : new Date(s.date * day).toISOString().slice(0, 10)}</p></td><td>${s.rating}</td><td><b class="tier-${scoreTier(points(s))}">+${points(s)}</b></td></tr>`,
      )
      .join("");
    $("#history").innerHTML = rows
      ? `<table aria-label="Solved problems"><thead><tr><th scope="col">Problem</th><th scope="col">Equivalent rating</th><th scope="col">Points</th></tr></thead><tbody>${rows}</tbody></table>`
      : "<p>No matching solves</p>";
  }
  history();
  $("select").onchange = history;
  if ($("input")) $("input").onchange = history;
  if ($(".invite-panel")) referrals($(".invite-panel"), people, me, modal, esc);
  if ($("#delete-profile"))
    $("#delete-profile").onclick = () => confirmDelete(p);
  if ($("#edit"))
    $("#edit").onclick = () => manage(cloud.db, me, p.verified, modal);
}
function confirmDelete(p) {
  modal(`<h2 class="danger">Delete profile?</h2>
    <p>This permanently deletes <strong>${esc(p.name)}</strong> from Rankbyte, including your login, solved problems, points and linked profiles. Your accounts on other sites stay intact.</p>
    <strong>This cannot be undone.</strong>
    <p role="alert" id="delete-error"></p>
    <div class="delete-actions"><button id="keep">Cancel</button><button id="erase">Permanently delete profile</button></div>`);
  const keep = $("#keep"),
    erase = $("#erase"),
    notice = $("#delete-error");
  keep.focus();
  keep.onclick = () => dialog.close();
  erase.onclick = async () => {
    keep.disabled = erase.disabled = true;
    erase.textContent = "Deleting...";
    let state;
    try {
      state = await deleteProfile(p.id);
    } catch {
      state = "unknown";
    }
    if (state === "deleted") return location.reload();
    keep.disabled = erase.disabled = false;
    if (["reauth", "denied", "partial"].includes(state)) {
      notice.textContent =
        state === "partial"
          ? "Profile data removed. Your login could not be deleted. Sign in again and retry deletion."
          : "For your security, sign out and sign in again before deleting your profile.";
      erase.textContent = "Sign out";
      erase.onclick = () => cloud.logout();
    } else {
      notice.textContent =
        "Could not confirm deletion. Check your connection and retry.";
      erase.textContent = "Retry deletion";
    }
  };
}
function modal(html) {
  $("article").innerHTML = html;
  dialog.showModal();
}
$("#close").onclick = () => dialog.close();
// Older browsers lack native light dismissal. Ignore padding and drags from inside.
if (!("closedBy" in dialog)) {
  let startedOutside = false;
  function onBackdrop(event) {
    if (event.target !== dialog) return false;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    const { clientX: x, clientY: y } = event;
    return x < left || x >= right || y < top || y >= bottom;
  }
  dialog.onpointerdown = (event) => {
    startedOutside = onBackdrop(event);
  };
  dialog.onclick = (event) => {
    if (startedOutside && onBackdrop(event)) dialog.close();
    startedOutside = false;
  };
}
$("#guide").onclick = () =>
  modal(
    `<h2>Progressive scoring</h2><p>One award per unique solved problem per platform. LeetCode Easy, Medium and Hard count as 900, 1400 and 2300. Codeforces uses published ratings. AtCoder uses estimated difficulty rounded down to hundreds plus 800, capped at 3500. GeeksforGeeks School and Basic earn 1 point. Easy, Medium and Hard use the LeetCode scale. Unrated problems are excluded.</p>${scales.map((n, i) => `<div class="problem">${800 + 100 * i} <b class="tier-${scoreTier(n)}">${n} pts</b></div>`).join("")}`,
  );
document.onclick = (e) => {
  let d = e.target.closest("button")?.dataset;
  if (!d) {
    e.target.closest("#rows tr")?.querySelector("button")?.click();
    return;
  }
  if ("go" in d) location.hash = d.go;
  if ("time" in d) {
    period = +d.time;
    render();
  }
};
window.onhashchange = () => {
  captureInvite();
  render();
  if (cloud) pendingInvite(people, me, modal);
  scrollTo(0, 0);
};

import { start } from "./auth";

start(config, (api, uid, list) => {
  cloud = api;
  me = uid;
  people = list.map((x) => {
    let verified = x.verified || {},
      handles = {},
      imported = [];
    for (let [platform, v] of Object.entries(verified)) {
      handles[platform] = v.handle;
      imported.push(...expand(platform, v));
    }
    return {
      ...x,
      verified,
      handles,
      solves: [
        ...new Map(
          [...x.solves, ...imported].map((s) => [
            s.platform + ":" + (s.url || s.title),
            s,
          ]),
        ).values(),
      ],
      summary: counts(verified.LeetCode),
    };
  });
  document.body.classList.remove("locked");
  $("#login").onclick = api.logout;
  render();
  pendingInvite(people, me, modal);
});
