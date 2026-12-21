import { initializeApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  GithubAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  updateProfile,
} from "firebase/auth";
import {
  getFirestore,
  doc,
  setDoc,
  onSnapshot,
  collection,
} from "firebase/firestore";
import { siGoogle, siGithub } from "simple-icons";
import { draw } from "./peak";
const $ = (s) => document.querySelector(s);
const provider = (icon) =>
  `<button type="button" id="${icon.slug}"><svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor"><path d="${icon.path}"/></svg>${icon.title}</button>`;
export function start(config, update) {
  let auth,
    db,
    creating = false,
    unsubscribe;
  const settings = { url: location.origin + location.pathname };
  const logout = async () => {
    unsubscribe?.();
    await signOut(auth);
    location.reload();
  };
  function message(text) {
    if ($("#notice")) $("#notice").textContent = text;
  }
  function error(e) {
    message(
      {
        "auth/invalid-credential":
          "Check your email and password and try again.",
        "auth/email-already-in-use":
          "Try signing in or resetting your password.",
        "auth/too-many-requests":
          "Please wait a few minutes before trying again.",
        "auth/popup-closed-by-user": "Sign-in cancelled.",
        "auth/popup-blocked": "Allow pop-ups and try again.",
        "auth/account-exists-with-different-credential":
          "Sign in with your original provider.",
        "auth/network-request-failed": "Check your connection and try again.",
      }[e.code] ||
        "Could not complete this request. " + (e.code || "Please try again."),
    );
  }
  function bind(selector, action, type = "onclick") {
    const element = $(selector);
    if (!element) return;
    element[type] = async (e) => {
      e.preventDefault();
      if (!auth) return;
      let btn = e.submitter || element;
      btn.disabled = true;
      message("");
      try {
        await action();
      } catch (e) {
        error(e);
      } finally {
        btn.disabled = false;
      }
    };
  }
  function screen(mode) {
    document.body.classList.add("locked");
    let signup = mode === "signup",
      reset = mode === "reset",
      verify = mode === "verify",
      access = mode === "access",
      entry = signup || mode === "login";
    let titles = {
      login: "Welcome back",
      signup: "Create your account",
      reset: "Reset password",
      verify: "Check your inbox",
      access: "League access pending",
      loading: "Connecting…",
    };
    let sub = {
      login: "Sign in to see your friends’ rankings.",
      signup: "Use a provider or verify your email to join.",
      reset: "Enter your email to request a reset link.",
      verify: "Open the verification link in your email, then return here.",
      access:
        "Ask your league owner to approve this account. Reload after approval.",
      loading: "Checking your session.",
    };
    $("main").innerHTML =
      `<section class="gate"><aside><strong>${$("header strong").innerHTML}</strong><h1>Climb the<br>leaderboard<span>.</span></h1><p>One score across your coding platforms.</p><canvas width="300" height="90"></canvas></aside><div class="entry"><h2>${titles[mode]}</h2><p>${sub[mode]}</p>
${entry ? `<div class="providers">${provider(siGoogle)}${provider(siGithub)}</div><div class="divide">or use email</div>` : ""}
${
  entry || reset
    ? `<form id="account">${signup ? '<label>Display name<input required maxlength="50" autocomplete="nickname" id="nickname" pattern=".*\\S.*"></label>' : ""}
<label>Email address<input required type="email" autocomplete="email" id="email" placeholder="you@example.com"></label>
${reset ? "" : `<label>Password<input type="password" id="password" required minlength="${signup ? 8 : 1}" autocomplete="${signup ? "new" : "current"}-password" placeholder="${signup ? "At least 8 characters" : "Your password"}"></label>`}
${mode === "login" ? '<button type="button" id="forgot">Forgot password?</button>' : ""}
<button class="sel">${reset ? "Send reset link" : signup ? "Create account" : "Sign in"}</button></form>
<button id="switch">${mode === "login" ? "New here? Create an account" : "Back to sign in"}</button>`
    : ""
}
${verify ? '<button class="sel" id="check">I’ve verified my email</button><button id="resend">Resend verification link</button>' : ""}
${access || verify ? '<button id="exit">Sign out</button>' : ""}
<p id="notice" role="status"></p></div></section>`;
    draw();
    if (!auth && mode !== "loading") {
      message(
        "Sign-in is unavailable until the league owner connects Firebase.",
      );
      document
        .querySelectorAll(".providers button,#account input,#account .sel")
        .forEach((x) => (x.disabled = true));
    }
    if ($("#switch"))
      $("#switch").onclick = () =>
        screen(mode === "login" ? "signup" : "login");
    if ($("#forgot")) $("#forgot").onclick = () => screen("reset");
    for (let [id, P] of [
      ["google", GoogleAuthProvider],
      ["github", GithubAuthProvider],
    ])
      bind("#" + id, () => signInWithPopup(auth, new P()));
    bind(
      "#account",
      async () => {
        let email = $("#email").value.trim();
        if (reset) {
          await sendPasswordResetEmail(auth, email, settings);
          message("If an account exists, check your inbox for the reset link.");
          return;
        }
        let pass = $("#password").value;
        if (!signup) return signInWithEmailAndPassword(auth, email, pass);
        creating = true;
        try {
          let { user } = await createUserWithEmailAndPassword(
            auth,
            email,
            pass,
          );
          await updateProfile(user, {
            displayName: $("#nickname").value.trim(),
          });
          screen("verify");
          await sendEmailVerification(user, settings);
          message("Verification email sent.");
        } finally {
          creating = false;
        }
      },
      "onsubmit",
    );
    bind("#exit", logout);
    bind("#resend", async () => {
      await sendEmailVerification(auth.currentUser, settings);
      message("Verification email sent.");
    });
    bind("#check", async () => {
      let u = auth.currentUser;
      await u.reload();
      if (!u.emailVerified)
        return message(
          "Verification is still pending. Check spam or request a new link.",
        );
      await u.getIdToken(true);
      await enter(u);
    });
  }
  async function enter(user) {
    if (!user) return screen("login");
    if (!user.emailVerified) {
      screen("verify");
      if (!user.email)
        message(
          "No email was supplied. Sign out and use an account with an email address.",
        );
      else if (!user.providerData.some((p) => p.providerId === "password")) {
        await sendEmailVerification(user, settings);
        message("Verification email sent.");
      }
      return;
    }
    screen("loading");
    let ref = doc(db, "members", user.uid);
    const denied = (e) => {
      screen("access");
      if (e.code !== "permission-denied") error(e);
    };
    try {
      await setDoc(ref, { name: user.displayName || "Coder" }, { merge: true });
      unsubscribe = onSnapshot(
        collection(db, "members"),
        (snap) =>
          update(
            {
              logout,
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
        denied,
      );
    } catch (e) {
      denied(e);
    }
  }
  if (!config) return screen("login");
  try {
    screen("loading");
    const app = initializeApp(JSON.parse(config));
    db = getFirestore(app);
    auth = getAuth(app);
    onAuthStateChanged(auth, (u) => {
      if (!creating) enter(u).catch(error);
    });
  } catch {
    auth = null;
    screen("login");
  }
}
