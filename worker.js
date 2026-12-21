import { initializeApp, deleteApp } from "firebase/app";
import { getAuth, signInWithEmailAndPassword } from "firebase/auth";
import {
  getFirestore,
  doc,
  getDocs,
  getDoc,
  query,
  collection,
  where,
  runTransaction,
  deleteField,
} from "firebase/firestore";
import { proof, results } from "./providers.js";
import { codeFor, fields, scored, valid } from "./platforms.js";
import { pathToFileURL } from "node:url";
export async function processJob(db, job, lookup = proof, load = results) {
  const { uid, platform: p, handle: h, created, action } = job.data();
  if (!valid(h) || !Object.hasOwn(fields, p)) throw Error("Invalid job");
  const ref = doc(db, "members", uid),
    allowed = doc(db, "allowed", uid);
  let status = "done",
    data;
  if (Date.now() - created.toMillis() > 7200000) status = "expired";
  else if (!(await getDoc(allowed)).exists()) status = "denied";
  else if (action === "verify") {
    try {
      const field = await lookup(p, h);
      if (!field.split(/\s+/).includes(await codeFor(job.id, uid, p, h)))
        status = "missing";
    } catch {
      status = "unavailable";
    }
  }
  if (status === "done" && action !== "unlink" && scored.includes(p)) {
    try {
      data = JSON.stringify(await load(p, h));
      if (Buffer.byteLength(data) > 850000) throw Error("size");
    } catch {
      status = "pendingScores";
      data = undefined;
    }
  }
  return runTransaction(db, async (tx) => {
    const current = await tx.get(job.ref);
    if (current.data()?.state !== "queued") return;
    const finish = (state) => tx.update(job.ref, { state });
    if (!["done", "pendingScores"].includes(status)) return finish(status);
    if (!(await tx.get(allowed)).exists()) return finish("denied");
    const account = (await tx.get(ref)).data(),
      old = account?.verified?.[p];
    if (!account || ((action !== "verify" || old) && old?.handle !== h))
      return finish("changed");
    const claim = doc(db, "claims", p + "_" + h.toLowerCase()),
      existing = await tx.get(claim);
    if (existing.exists() && existing.data().uid !== uid)
      return finish("taken");
    if (action === "unlink") {
      tx.delete(claim);
      tx.update(ref, { ["verified." + p]: deleteField() });
    } else {
      const value = {
        handle: h,
        data: data ?? old?.data ?? "[]",
        updated: data ? Date.now() : old?.updated || 0,
      };
      if (
        Buffer.byteLength(JSON.stringify({ ...account.verified, [p]: value })) >
        920000
      )
        return finish("tooLarge");
      tx.set(claim, { uid });
      tx.update(ref, { ["verified." + p]: value });
    }
    finish(status);
  });
}
async function run() {
  const app = initializeApp(JSON.parse(process.env.VITE_FIREBASE_CONFIG));
  try {
    const { email, password } = JSON.parse(process.env.PROFILE_WORKER);
    await signInWithEmailAndPassword(getAuth(app), email, password);
    const db = getFirestore(app);
    const jobs = await getDocs(
      query(collection(db, "jobs"), where("state", "==", "queued")),
    );
    for (const job of jobs.docs) {
      await processJob(db, job);
      await new Promise((r) => setTimeout(r, 2200));
    }
    console.log("Queue checked");
  } finally {
    await deleteApp(app);
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  run().catch((e) => {
    console.error(e.code || "Worker failed");
    process.exitCode = 1;
  });
