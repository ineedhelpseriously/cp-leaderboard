import { initializeApp } from "firebase/app";
import { getAuth, signInWithEmailAndPassword } from "firebase/auth";
import { getFirestore } from "firebase/firestore/lite";
import { perform } from "../verify.js";
let app, session;
async function database(config) {
  app ??= initializeApp(config);
  if (!session) {
    const { email, password } = JSON.parse(process.env.PROFILE_WORKER);
    session = signInWithEmailAndPassword(getAuth(app), email, password)
      .then(() => getFirestore(app))
      .catch((e) => {
        session = null;
        throw e;
      });
  }
  return session;
}
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader(
    "Access-Control-Allow-Origin",
    "https://ineedhelpseriously.github.io",
  );
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Max-Age", "3600");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).end();
  const idToken = req.headers.authorization?.match(/^Bearer ([^ ]+)$/)?.[1];
  if (!idToken) return res.status(401).json({ state: "denied" });
  try {
    const config = JSON.parse(process.env.FIREBASE_CONFIG);
    const identity = await fetch(
      "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" +
        config.apiKey,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(6500),
      },
    );
    const u = (await identity.json()).users?.[0];
    if (!u?.emailVerified || u.disabled || !u.localId)
      return res.status(403).json({ state: "denied" });
    const result = await perform(
      await database(config),
      u.localId,
      req.body || {},
    );
    return res.status(200).json(result);
  } catch (e) {
    console.error(e.code || "service error");
    return res.status(503).json({ state: "service" });
  }
}
