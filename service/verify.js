import { randomInt } from "node:crypto";
import {
  doc,
  getDoc,
  runTransaction,
  deleteField,
} from "firebase/firestore/lite";
import { valid, fields, scored } from "./platforms.js";
import { proof, results } from "./providers.js";
export const lifetime = 30 * 60 * 1000;
function generate() {
  return (
    "RB" +
    Array.from({ length: 16 }, () =>
      String.fromCharCode(97 + randomInt(26)),
    ).join("")
  );
}
export async function perform(
  db,
  uid,
  { action, platform: p, handle: h, code },
  lookup = proof,
  load = results,
) {
  if (
    !valid(h) ||
    !Object.hasOwn(fields, p) ||
    !["issue", "verify", "sync", "unlink"].includes(action)
  )
    return { state: "invalid" };
  const ref = doc(db, "members", uid),
    allowed = doc(db, "allowed", uid),
    challenge = doc(db, "claims", "challenge_" + uid + "_" + p + "_" + h),
    claim = doc(db, "claims", p + "_" + h.toLowerCase());
  const [membership, profile] = await Promise.all([
    getDoc(allowed),
    getDoc(ref),
  ]);
  if (!membership.exists() || !profile.exists()) return { state: "denied" };
  const old = profile.data().verified?.[p];
  if (action === "issue" || action === "verify") {
    if (old) return { state: old.handle === h ? "linked" : "changed" };
    if (action === "issue")
      return runTransaction(db, async (tx) => {
        const saved = (await tx.get(challenge)).data();
        const now = Date.now();
        if (saved?.until > now) return { state: "ready", ...saved, now };
        const fresh = { code: generate(), until: now + lifetime };
        tx.set(challenge, fresh);
        return { state: "ready", ...fresh, now };
      });
    const ticket = (await getDoc(challenge)).data();
    if (!ticket || ticket.until <= Date.now() || code !== ticket.code)
      return { state: "expired" };
    let field;
    try {
      field = await lookup(p, h);
    } catch {
      return { state: "unavailable" };
    }
    if (!field.trim().split(/\s+/).includes(code)) return { state: "missing" };
  } else if (!old || old.handle !== h) return { state: "changed" };
  let data;
  if (action === "sync") {
    if (!scored.includes(p)) return { state: "linked" };
    try {
      data = JSON.stringify(await load(p, h));
    } catch {
      return { state: "pendingScores" };
    }
  }
  return runTransaction(db, async (tx) => {
    const member = await tx.get(allowed),
      account = (await tx.get(ref)).data(),
      current = account?.verified?.[p];
    if (!member.exists() || !account) return { state: "denied" };
    const existing = (await tx.get(claim)).data();
    if (existing && existing.uid !== uid) return { state: "taken" };
    if (action === "verify") {
      const t = (await tx.get(challenge)).data();
      if (!t || t.until <= Date.now() || code !== t.code)
        return { state: "expired" };
      if (current) return { state: "changed" };
      tx.delete(challenge);
      tx.set(claim, { uid });
      tx.update(ref, {
        ["verified." + p]: {
          handle: h,
          data: "[]",
          updated: 0,
          linked: Date.now(),
        },
      });
      return { state: "linked" };
    }
    if (
      current?.handle !== h ||
      current.linked !== old.linked ||
      existing?.uid !== uid
    )
      return { state: "changed" };
    if (action === "unlink") {
      tx.delete(claim);
      tx.update(ref, { ["verified." + p]: deleteField() });
      return { state: "removed" };
    }
    if (
      Buffer.byteLength(data) +
        Buffer.byteLength(JSON.stringify(account)) -
        Buffer.byteLength(current.data) >
      940000
    )
      return { state: "tooLarge" };
    if (current.updated === old.updated)
      tx.update(ref, {
        ["verified." + p]: { ...current, data, updated: Date.now() },
      });
    return { state: "synced" };
  });
}
