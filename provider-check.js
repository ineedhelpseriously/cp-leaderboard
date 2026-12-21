import { proof, results } from "./service/providers.js";
const examples = {
  Codeforces: "tourist",
  LeetCode: "leetcode",
  AtCoder: "tourist",
  GeeksforGeeks: "striver",
  CodeChef: "gennady.korotkevich",
  HackerRank: "harishvc",
  HackerEarth: "admin",
  Topcoder: "Petr",
};
for (const [p, h] of Object.entries(examples)) {
  try {
    await proof(p, h);
    console.log(p, "public field OK");
    if (["GeeksforGeeks", "LeetCode"].includes(p))
      console.log(p, "score records", (await results(p, h)).length);
  } catch (e) {
    console.log(p, "unavailable", e.message.slice(0, 25));
    process.exitCode = 1;
  }
}
