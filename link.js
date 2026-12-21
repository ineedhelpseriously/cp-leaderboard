import { fields, codeFor, scored, valid } from "./platforms";
import {
  collection,
  doc,
  setDoc,
  onSnapshot,
  query,
  where,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
const states = {
  queued:
    "Waiting for the worker. Checks run about every five minutes and may be delayed.",
  missing: "Code not found. Check the public field and generate a new code.",
  taken: "Another league member already verified this handle.",
  expired: "This request expired. Please retry.",
  denied: "Access denied.",
  pendingScores:
    "Verified. Scores could not be refreshed. Use Refresh to retry.",
  done: "Complete.",
  cancelled: "Cancelled.",
  changed: "The linked account changed. Reopen this dialog.",
  unavailable:
    "Could not read this profile. Check the handle and public visibility, then retry.",
  tooLarge: "The history exceeds the storage limit.",
};
export function manage(db, uid, verified, modal) {
  modal(
    `<h2>Linked profiles</h2><p>Verify ownership with a temporary public code. Remove it after confirmation.</p><div id="providers"></div>`,
  );
  const root = document.querySelector("#providers"),
    dialog = root.closest("dialog"),
    jobs = new Map();
  const id = () => crypto.randomUUID().replaceAll("-", "");
  const create = (tag, text, parent) => {
    const el = document.createElement(tag);
    el.textContent = text;
    parent.append(el);
    return el;
  };
  const actions = {};
  for (let [platform, field] of Object.entries(fields)) {
    let row = create("section", "", root),
      old = verified[platform],
      head = create("div", "", row);
    create("b", platform, head);
    if (!scored.includes(platform)) create("small", "Verification only", head);
    const input = create("input", "", head);
    input.placeholder = "Handle";
    input.setAttribute("aria-label", platform);
    input.name = platform;
    input.maxLength = 50;
    input.value = old?.handle || "";
    input.disabled = !!old;
    let box = create("div", "", row),
      status = create("p", "", row);
    status.setAttribute("role", "status");
    function button(label, fn) {
      let b = create("button", label, box);
      b.type = "button";
      b.onclick = async () => {
        b.disabled = true;
        try {
          await fn();
        } catch {
          status.textContent = "Unable to send request. Check your connection.";
        } finally {
          b.disabled = false;
        }
      };
    }
    async function send(action, key = id()) {
      const handle = input.value.trim();
      if (!valid(handle)) throw Error();
      await setDoc(doc(db, "jobs", key), {
        uid,
        handle,
        platform,
        action,
        state: "queued",
        created: serverTimestamp(),
      });
    }
    function reset() {
      box.replaceChildren();
      input.disabled = !!old;
      if (old) {
        if (scored.includes(platform)) button("Refresh", () => send("sync"));
        button("Unlink", () => {
          if (confirm("Remove this profile and its points?"))
            return send("unlink");
        });
      } else
        button("Get code", async () => {
          let h = input.value.trim();
          if (!valid(h)) {
            status.textContent = "Enter your handle without the profile URL.";
            return;
          }
          input.disabled = true;
          box.replaceChildren();
          status.textContent = "";
          let key = id(),
            token = await codeFor(key, uid, platform, h);
          create(
            "p",
            `Temporarily put this code in the public ${field} field on ${platform}. Save it there, then select Verify.`,
            box,
          );
          create("code", token, box);
          button("Copy", async () => {
            await navigator.clipboard.writeText(token);
            status.textContent = "Copied.";
          });
          button("Verify", () => send("verify", key));
          button("Back", reset);
        });
    }
    reset();
    actions[platform] = async (job) => {
      status.textContent = states[job.state] || "";
      if (job.state === "queued") {
        input.value = job.handle;
        input.disabled = true;
        box.replaceChildren();
        if (job.action === "verify") {
          create("p", "Keep this code in " + field + " until verified.", box);
          create(
            "code",
            await codeFor(job.key, uid, platform, job.handle),
            box,
          );
        }
        button("Cancel", () =>
          updateDoc(doc(db, "jobs", job.key), { state: "cancelled" }),
        );
      } else {
        if (["done", "pendingScores"].includes(job.state)) {
          old = job.action === "unlink" ? null : { handle: job.handle };
          input.value = old?.handle || "";
          if (job.action === "verify")
            status.textContent += " You can remove the code now.";
        }
        reset();
      }
    };
  }
  let stop = onSnapshot(
    query(collection(db, "jobs"), where("uid", "==", uid)),
    { includeMetadataChanges: true },
    (snap) => {
      for (let d of snap.docs) {
        if (d.metadata.hasPendingWrites) continue;
        const j = d.data({ serverTimestamps: "estimate" }),
          prev = jobs.get(j.platform);
        if (prev && prev.created.toMillis() > j.created.toMillis()) continue;
        if (prev?.key === d.id && prev.state === j.state) continue;
        jobs.set(j.platform, { ...j, key: d.id });
      }
      for (let [p, j] of jobs)
        if (!j.shown) {
          j.shown = true;
          actions[p](j);
        }
    },
    () => create("p", "Unable to load verification status.", root),
  );
  dialog.addEventListener("close", stop, { once: true });
}
