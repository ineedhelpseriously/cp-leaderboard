import { initializeApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  GithubAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from "firebase/auth";
import {
  getFirestore,
  doc,
  setDoc,
  onSnapshot,
  collection,
} from "firebase/firestore";
export function start(config, modal, update) {
  const app = initializeApp(config),
    auth = getAuth(app),
    db = getFirestore(app);
  let signed = false;
  const error = (e) =>
    modal(
      "<h2>Connection failed</h2><p>Check Firebase settings and league access. " +
        e.code +
        "</p>",
    );
  onAuthStateChanged(auth, async (user) => {
    if (!user) {
      if (signed) return location.reload();
      document.querySelector("#login").onclick = () => {
        modal(
          '<h2>Join the league</h2><button id="google">Continue with Google</button><button id="github">Continue with GitHub</button>',
        );
        for (const [id, P] of [
          ["google", GoogleAuthProvider],
          ["github", GithubAuthProvider],
        ])
          document.getElementById(id).onclick = () =>
            signInWithPopup(auth, new P())
              .then(() => document.querySelector("dialog").close())
              .catch(error);
      };
      return;
    }
    signed = true;
    let ref = doc(db, "members", user.uid);
    try {
      await setDoc(ref, { name: user.displayName || "Coder" }, { merge: true });
    } catch (e) {
      error(e);
      document.querySelector("#login").textContent = "Sign out";
      document.querySelector("#login").onclick = () => signOut(auth);
      return;
    }
    onSnapshot(
      collection(db, "members"),
      (snap) =>
        update(
          {
            logout: () => signOut(auth),
            save: (handles) => setDoc(ref, { handles }, { merge: true }),
          },
          user.uid,
          snap.docs.map((d) => ({
            handles: {},
            solves: [],
            ...d.data(),
            id: d.id,
          })),
        ),
      error,
    );
  });
}
