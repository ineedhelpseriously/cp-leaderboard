import { randomInt } from "node:crypto";
import {
  doc,
  getDoc,
  collection,
  getDocs,
  query,
  where,
  documentId,
  writeBatch,
  limit,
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
export async function eraseProfile(db, uid) {
  const member = doc(db, "members", uid);
  const claims = collection(db, "claims");
  const prefix = "challenge_" + uid + "_";
  const pending = query(
    claims,
    where(documentId(), ">=", prefix),
    where(documentId(), "<", prefix + "~"),
    limit(400),
  );
  // Clear pending codes in bounded batches. Ownership changes stay transactional.
  for (;;) {
    const codes = await getDocs(pending);
    if (!codes.empty) {
      const batch = writeBatch(db);
      codes.forEach((code) => batch.delete(code.ref));
      await batch.commit();
    }
    if (codes.size < 400) break;
  }
  return runTransaction(db, async (tx) => {
    const profile = (await tx.get(member)).data();
    const owned = [];
    for (const [platform, account] of Object.entries(profile?.verified || {})) {
      const ref = doc(claims, platform + "_" + account.handle.toLowerCase());
      if ((await tx.get(ref)).data()?.uid === uid) owned.push(ref);
    }
    for (const ref of owned) tx.delete(ref);
    tx.delete(member);
    return { state: "erased" };
  });
}
async function refer(db, uid, inviter) {
  if (typeof inviter !== "string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(inviter))
    return { state: "invalid" };
  return runTransaction(db, async (tx) => {
    const ref = doc(db, "members", uid);
    const member = (await tx.get(ref)).data();
    if (!member) return { state: "denied" };
    if (member.referredBy)
      return { state: member.referredBy === inviter ? "saved" : "locked" };
    // Read every ancestor in the same transaction so simultaneous invites cannot form a cycle.
    const seen = new Set([uid]);
    let id = inviter;
    while (id) {
      if (seen.has(id)) return { state: "cycle" };
      seen.add(id);
      const parent = (await tx.get(doc(db, "members", id))).data();
      if (!parent && id === inviter) return { state: "invalid" };
      id = parent?.referredBy;
    }
    tx.update(ref, { referredBy: inviter });
    return { state: "saved" };
  }).catch(async (error) => {
    // The write-once rule can reject a competing transaction before Firestore retries it.
    if (error.code === "permission-denied") {
      const winner = (await getDoc(doc(db, "members", uid))).data()?.referredBy;
      if (winner) return { state: winner === inviter ? "saved" : "locked" };
    }
    throw error;
  });
}
export async function perform(
  db,
  uid,
  { action, platform: p, handle: h, code, inviter },
  lookup = proof,
  load = results,
) {
  if (action === "refer") return refer(db, uid, inviter);
  if (
    !valid(h) ||
    !Object.hasOwn(fields, p) ||
    !["issue", "verify", "sync", "unlink"].includes(action)
  )
    return { state: "invalid" };
  const ref = doc(db, "members", uid),
    challenge = doc(db, "claims", "challenge_" + uid + "_" + p + "_" + h),
    claim = doc(db, "claims", p + "_" + h.toLowerCase());
  const profile = await getDoc(ref);
  if (!profile.exists()) return { state: "denied" };
  const old = profile.data().verified?.[p];
  if (action === "issue" || action === "verify") {
    if (old) return { state: old.handle === h ? "linked" : "changed" };
    if (action === "issue")
      return runTransaction(db, async (tx) => {
        if (!(await tx.get(ref)).exists()) return { state: "denied" };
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
    const account = (await tx.get(ref)).data(),
      current = account?.verified?.[p];
    if (!account) return { state: "denied" };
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
