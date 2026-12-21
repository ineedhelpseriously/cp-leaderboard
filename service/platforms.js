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
