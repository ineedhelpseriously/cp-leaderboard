export const fields = {
  Codeforces: "First name",
  LeetCode: "About me",
  AtCoder: "Affiliation",
  CodeChef: "Display name",
  HackerRank: "Display name",
  GeeksforGeeks: "Display name",
  HackerEarth: "Full name",
  Topcoder: "Profile description",
};
export const scored = ["Codeforces", "LeetCode", "AtCoder", "GeeksforGeeks"];
export const valid = (h) =>
  typeof h === "string" && /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,49}$/.test(h);
export async function codeFor(...parts) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify(parts)),
  );
  return (
    "RB" +
    Array.from(new Uint8Array(bytes).slice(0, 16), (b) =>
      String.fromCharCode(97 + (b % 26)),
    ).join("")
  );
}
export function expand(platform, record) {
  const data = JSON.parse(record.data);
  if (platform === "LeetCode") return [];
  return data.map(([title, url, rating, date]) => ({
    platform,
    title,
    url,
    rating,
    date,
  }));
}
export function counts(record) {
  if (!record) return [];
  return JSON.parse(record.data).map(([difficulty, count, rating]) => ({
    platform: "LeetCode",
    difficulty,
    count,
    rating,
  }));
}
