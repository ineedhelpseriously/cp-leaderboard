import "@fontsource-variable/manrope";
import "./style.css";
import { createAvatar } from "@dicebear/core";
import * as style from "@dicebear/adventurer";
import {
  createIcons,
  SquareTerminal,
  Trophy,
  User,
  BookOpen,
  Search,
  ChevronRight,
  Flame,
  Medal,
  ArrowLeft,
  LogIn,
  Link,
  Users,
} from "lucide";
import { draw } from "./peak";
const $ = (s) => document.querySelector(s),
  main = $("main"),
  dialog = $("dialog"),
  icons = () =>
    createIcons({
      icons: {
        SquareTerminal,
        Trophy,
        User,
        BookOpen,
        Search,
        ChevronRight,
        Flame,
        Medal,
        ArrowLeft,
        LogIn,
        Link,
        Users,
      },
    });
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
const scales = [
  1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 18, 22, 26, 32, 38, 45, 55, 65, 76, 88, 100,
  125, 150, 175, 200, 230, 265, 300,
];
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
const names = [
  "Aarav Shah",
  "Meera Joshi",
  "Kabir Singh",
  "Ananya Rao",
  "Ishaan Jain",
  "Riya Patel",
  "Dev Kapoor",
  "Neha Gupta",
  "Arjun Sen",
  "Zoya Khan",
];
let me = "3",
  period = 0,
  query = "",
  people = names.map((name, i) => {
    let seed = 742 + i,
      rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let solves = [];
    for (let j = 0; j < 480; j++) {
      if (rand() > 0.89 - i * 0.061) continue;
      let platform = Object.keys(bases)[j % 4],
        r = 800 + ((j * 13 + Math.floor(j / 4)) % 17) * 100;
      if (platform === "LeetCode") r = [900, 1400, 2300][Math.floor(j / 4) % 3];
      solves.push({
        platform,
        title: "Challenge #" + (j + 1),
        rating: r,
        date: today - Math.floor(rand() * 110),
      });
    }
    return {
      id: String(i),
      name,
      solves,
      handles:
        i === 3 ? JSON.parse(localStorage.getItem("demoHandles") || "{}") : {},
    };
  });
let cloud,
  config = import.meta.env.VITE_FIREBASE_CONFIG;
const points = (s) => scales[(s.rating - 800) / 100] || 0,
  total = (a) => a.reduce((n, s) => n + points(s), 0);
function ranked() {
  let prev, rank;
  return people
    .map((p) => {
      let list = p.solves.filter((s) => !period || s.date > today - period);
      return { ...p, list, score: total(list) };
    })
    .sort((a, b) => b.score - a.score)
    .map((p, i) => {
      if (prev !== p.score) rank = i + 1;
      prev = p.score;
      return { ...p, rank };
    });
}
function avatar(p) {
  return createAvatar(style, {
    seed: p.name,
    backgroundColor: [
      ["bfaaff", "ffcf9e", "8ed7db", "ffc4dd", "9fc4ff"][
        people.findIndex((x) => x.id === p.id) % 5
      ],
    ],
  }).toString();
}
function spark(p) {
  let data = Array.from({ length: 14 }, (_, i) =>
      total(p.solves.filter((s) => today - s.date === 13 - i)),
    ),
    max = Math.max(1, ...data);
  return `<svg viewBox="0 0 106 32" width="106" aria-label="Daily points: ${data.join(", ")}"><polyline points="${data.map((n, i) => i * 8 + "," + (29 - (n / max) * 25)).join(" ")}" fill="none" stroke="#58dec2" stroke-linejoin="round" stroke-width="2"/></svg>`;
}
function rows() {
  $("#rows").innerHTML =
    ranked()
      .filter((p) => p.name.toLowerCase().includes(query.toLowerCase()))
      .map(
        (p) =>
          `<button class="row ${p.id === me ? "mine" : ""}" data-go="${p.id}"><span class="rank r${p.rank}">${p.rank <= 3 ? '<i data-lucide="medal"></i>' : ""}${p.rank}</span><span class="person">${avatar(p)}${esc(p.name)} ${p.id === me ? "<small>You</small>" : ""}</span><span>${fmt(p.list.length)}</span><span class="chart">${spark(p)}</span><b>${fmt(p.score)}</b><i data-lucide="chevron-right"></i></button>`,
      )
      .join("") || "<p>No matching friends</p>";
  icons();
}
function render() {
  let id = location.hash.slice(1),
    p = ranked().find((x) => x.id === (id === "me" ? me : id));
  $("#login").innerHTML = cloud
    ? "Sign out"
    : '<i data-lucide="log-in"></i> Sign in';
  document
    .querySelectorAll("nav [data-go]")
    .forEach((b) =>
      b.classList.toggle("active", b.dataset.go === (id === "me" ? id : "")),
    );
  if (p) {
    profile(p);
    icons();
    return;
  }
  main.innerHTML = `<section class="hero"><canvas width="300" height="90"></canvas><div><small><i data-lucide="users"></i> FRIENDS LEAGUE</small><h1>Leaderboard</h1>${people.length} coders &nbsp; · &nbsp; ${cloud ? "Shared league" : "Demo league"}</div></section>
<div class="tools"><div class="tabs">${[0, 30, 7].map((n, i) => `<button class="${period === n ? "sel" : ""}" data-time="${n}">${["All time", "30 days", "7 days"][i]}</button>`).join("")}</div><label><i data-lucide="search"></i><input placeholder="Search friends" aria-label="Search friends" value="${esc(query)}"></label></div>
<section class="panel"><div class="row head"><span>Rank</span><span>Coder</span><span>Solved</span><span class="chart">Last 14 days</span><span>Points</span></div><div id="rows"></div></section>`;
  draw();
  rows();
  $("input").oninput = (e) => {
    query = e.target.value;
    rows();
  };
}
function profile(p) {
  let mine = people.find((x) => x.id === me),
    key = (s) => s.platform + ":" + (s.url || s.title),
    done = new Set(mine?.solves.map(key));
  main.innerHTML = `<button data-go=""><i data-lucide="arrow-left"></i> Leaderboard</button><section class="panel detail"><h2 class="person">${avatar(p)}${esc(p.name)}</h2><h3>#${p.rank} &nbsp; · &nbsp; ${p.list.length} solved &nbsp; · &nbsp; <b>${fmt(p.score)} pts</b></h3><p>${period ? "Last " + period + " days" : "All time"} · ${cloud ? "League" : "Demo"} statistics</p><div class="stack">${Object.keys(
    bases,
  )
    .map((k) => {
      let a = p.list.filter((s) => s.platform === k),
        h = p.handles[k];
      return a.length || h
        ? `<div>${k}<p>${a.length} solved · ${total(a)} pts</p>${h ? `<a target="_blank" rel="noopener" href="${bases[k] + encodeURIComponent(h)}">${esc(h)} ↗</a>` : ""}</div>`
        : "";
    })
    .join(
      "",
    )}</div>${p.id === me ? '<button id="edit">＋ Link profiles</button>' : ""}<p>Profile links are self-reported.</p></section><h2>Solved problems</h2><select><option value="">All platforms</option>${Object.keys(
    bases,
  )
    .map((k) => `<option>${k}</option>`)
    .join(
      "",
    )}</select> ${p.id !== me ? '<label><input type="checkbox"> Only problems I haven’t solved</label>' : ""}<section class="panel" id="history"></section>`;
  function history() {
    let a = p.list
      .filter(
        (s) =>
          (!$("select").value || s.platform === $("select").value) &&
          (!$("input:checked") || !done.has(key(s))),
      )
      .sort((a, b) => b.date - a.date);
    $("#history").innerHTML =
      a
        .map(
          (s) =>
            `<div class="problem"><span>${s.url?.startsWith("https://") ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)} ↗</a>` : esc(s.title)}<p>${esc(s.platform)} · ${new Date(s.date * day).toISOString().slice(0, 10)}</p></span> ${s.rating} equivalent <b>+${points(s)}</b></div>`,
        )
        .join("") || "<p>No matching solves</p>";
  }
  history();
  $("select").onchange = history;
  if ($("input")) $("input").onchange = history;
  if ($("#edit"))
    $("#edit").onclick = () => {
      modal(
        `<h2>Link profiles</h2><p>Links alone do not award points.</p><form>${Object.keys(
          bases,
        )
          .map(
            (k) =>
              `<label>${k}<input name="${k}" maxlength="60" placeholder="Username" value="${esc(p.handles[k] || "")}"></label>`,
          )
          .join("")}<button class="sel">Save links</button></form>`,
      );
      $("form").onsubmit = async (e) => {
        e.preventDefault();
        let handles = Object.fromEntries(new FormData(e.target));
        if (cloud) await cloud.save(handles);
        else {
          mine.handles = handles;
          localStorage.setItem("demoHandles", JSON.stringify(handles));
        }
        dialog.close();
        render();
      };
    };
}
function modal(html) {
  $("article").innerHTML = html;
  dialog.showModal();
}
$("#close").onclick = () => dialog.close();
$("#guide").onclick = () =>
  modal(
    `<h2>Progressive scoring</h2><p>One award per unique solved problem per platform. LeetCode Easy, Medium and Hard count as 900, 1400 and 2300. Other platforms need normalized ratings.</p>${scales.map((n, i) => `<div class="problem">${800 + 100 * i} <b>${n} pts</b></div>`).join("")}`,
  );
document.onclick = (e) => {
  let d = e.target.closest("button")?.dataset;
  if (!d) return;
  if ("go" in d) location.hash = d.go;
  if ("time" in d) {
    period = +d.time;
    render();
  }
};
window.onhashchange = () => {
  render();
  scrollTo(0, 0);
};
$("#login").onclick = () =>
  cloud
    ? cloud.logout()
    : modal(
        "<h2>Sign in</h2><p>Google and GitHub sign-in require Firebase setup. See README.md. You can explore My profile in demo mode.</p>",
      );
render();
if (config)
  import("./auth").then((m) =>
    m.start(JSON.parse(config), modal, (api, uid, list) => {
      cloud = api;
      me = uid;
      people = list;
      render();
    }),
  );
