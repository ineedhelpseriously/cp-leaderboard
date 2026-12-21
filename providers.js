import { valid } from "./platforms.js";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function request(url, body) {
  const r = await fetch(url, {
    signal: AbortSignal.timeout(22000),
    headers: body
      ? {
          "Content-Type": "application/json",
          Referer: new URL(url).origin + "/",
        }
      : {},
    method: body ? "POST" : "GET",
    body: body && JSON.stringify(body),
  });
  if (!r.ok) throw Error("HTTP " + r.status);
  return r;
}
const json = async (...args) => (await request(...args)).json();
const html = async (url) => (await request(url)).text();
const lc = async (h) => {
  const result = await json("https://leetcode.com/graphql/", {
    query:
      "query Profile($h:String!){matchedUser(username:$h){username profile{aboutMe} submitStatsGlobal{acSubmissionNum{difficulty count}}}}",
    variables: { h },
  });
  const u = result.data?.matchedUser;
  if (u?.username?.toLowerCase() !== h.toLowerCase()) throw Error("profile");
  return u;
};
function extract(text, re) {
  const value = text.match(re)?.[1];
  if (value == null) throw Error("field");
  return value.trim();
}
export async function proof(p, h) {
  if (!valid(h)) throw Error("handle");
  switch (p) {
    case "Codeforces": {
      const u = (
        await json("https://codeforces.com/api/user.info?handles=" + h)
      ).result?.[0];
      if (u?.handle.toLowerCase() !== h.toLowerCase()) throw Error("profile");
      return u.firstName || "";
    }
    case "LeetCode":
      return (await lc(h)).profile.aboutMe || "";
    case "AtCoder":
      return extract(
        await html("https://atcoder.jp/users/" + h + "?lang=en"),
        /Affiliation<\/th>\s*<td[^>]*>([^<]*)</i,
      );
    case "HackerRank":
      return extract(
        await html("https://www.hackerrank.com/profile/" + h),
        /<h1 itemProp="name"[^>]*>([^<]*)</i,
      );
    case "CodeChef":
      return extract(
        await html("https://www.codechef.com/users/" + h),
        /<h1 class=["']h2-style["']>([^<]*)</i,
      );
    case "GeeksforGeeks":
      return extract(
        (await html("https://www.geeksforgeeks.org/profile/" + h)).replaceAll(
          '\\"',
          '"',
        ),
        /"articleCount":\{"name":"([^"]*)"/,
      );
    case "HackerEarth":
      return extract(
        (await html("https://www.hackerearth.com/@" + h + "/")).replaceAll(
          '\\"',
          '"',
        ),
        /"profileData":\{"full_name":"([^"]*)"/,
      );
    case "Topcoder": {
      const u = await json("https://api.topcoder.com/v6/members/" + h);
      if (u.handle?.toLowerCase() !== h.toLowerCase()) throw Error("profile");
      return u.description || "";
    }
    default:
      throw Error("provider");
  }
}
function first(map, key, entry) {
  if (!map.has(key) || entry[3] < map.get(key)[3]) map.set(key, entry);
}
export function cfRows(subs, rows = new Map()) {
  for (const { problem: q, verdict, creationTimeSeconds: t } of subs) {
    if (
      verdict !== "OK" ||
      !q?.contestId ||
      !Number.isInteger(q.rating) ||
      q.rating < 800 ||
      q.rating > 3500 ||
      q.rating % 100
    )
      continue;
    const id = q.contestId + "/" + q.index;
    first(rows, id, [
      q.name,
      "https://codeforces.com/problemset/problem/" + id,
      q.rating,
      Math.floor(t / 86400),
    ]);
  }
  return rows;
}
let models;
export async function results(p, h) {
  if (!valid(h)) throw Error("handle");
  const rows = new Map();
  switch (p) {
    case "Codeforces":
      for (let from = 1; ; from += 5000) {
        await wait(2200);
        const r = await json(
          `https://codeforces.com/api/user.status?handle=${h}&from=${from}&count=5000`,
        );
        if (r.status !== "OK") throw Error("submissions");
        cfRows(r.result, rows);
        if (r.result.length < 5000) break;
      }
      break;
    case "LeetCode": {
      let stats = (await lc(h)).submitStatsGlobal.acSubmissionNum;
      return [
        ["Easy", 900],
        ["Medium", 1400],
        ["Hard", 2300],
      ].map(([k, r]) => {
        let n = stats.find((x) => x.difficulty === k)?.count;
        if (!Number.isSafeInteger(n) || n < 0) throw Error("counts");
        return [k, n, r];
      });
    }
    case "AtCoder": {
      models ??= await json(
        "https://kenkoooo.com/atcoder/resources/problem-models.json",
      );
      for (let t = 0; ;) {
        await wait(1200);
        const arr = await json(
          `https://kenkoooo.com/atcoder/atcoder-api/v3/user/submissions?user=${h}&from_second=${t}`,
        );
        if (!Array.isArray(arr)) throw Error("submissions");
        for (let s of arr) {
          let d = models[s.problem_id]?.difficulty;
          if (
            s.result !== "AC" ||
            !Number.isFinite(d) ||
            s.user_id.toLowerCase() !== h.toLowerCase()
          )
            continue;
          if (d < 400) d = 400 * Math.exp((d - 400) / 400);
          first(rows, s.problem_id, [
            s.problem_id,
            `https://atcoder.jp/contests/${s.contest_id}/tasks/${s.problem_id}`,
            Math.min(3500, 800 + Math.floor(d / 100) * 100),
            Math.floor(s.epoch_second / 86400),
          ]);
        }
        if (arr.length < 500) break;
        let next = Math.max(...arr.map((s) => s.epoch_second)) + 1;
        if (next <= t) throw Error("pagination");
        t = next;
      }
      break;
    }
    case "GeeksforGeeks": {
      let r = await json(
        "https://practiceapi.geeksforgeeks.org/api/v1/user/problems/submissions/",
        { handle: h, requestType: "getSolvedProblemsList" },
      );
      if (r.status !== "success" || !r.result) throw Error("submissions");
      for (const [k, v] of Object.entries(r.result)) {
        const rating = {
          school: 800,
          basic: 800,
          easy: 900,
          medium: 1400,
          hard: 2300,
        }[k.toLowerCase()];
        if (!rating) continue;
        for (let [id, s] of Object.entries(v)) {
          let day = Math.floor(
            Date.parse(s.user_subtime?.slice(0, 10)) / 86400000,
          );
          if (Number.isFinite(day))
            first(rows, id, [
              s.pname,
              "https://www.geeksforgeeks.org/problems/" + s.slug + "/1",
              rating,
              day,
            ]);
        }
      }
      break;
    }
    default:
      return [];
  }
  return [...rows.values()];
}
