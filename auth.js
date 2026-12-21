import { initializeApp } from "firebase/app";
import {
  connectAuthEmulator,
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
} from "firebase/auth";
import {
  connectFirestoreEmulator,
  getFirestore,
  getDocFromServer,
  doc,
  setDoc,
  onSnapshot,
  collection,
} from "firebase/firestore";
import { siGoogle, siGithub } from "simple-icons";

const $ = (s) => document.querySelector(s);
const provider = (icon) =>
  `<button type="button" id="${icon.slug}"><svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor"><path d="${icon.path}"/></svg>${icon.title}</button>`;
const nameFields = `<div class="names">
<label>First name<input id="firstName" autocomplete="given-name" required maxlength="50" pattern=".*\\S.*"></label>
<label>Last name<input id="lastName" autocomplete="family-name" required maxlength="50" pattern=".*\\S.*"></label></div>
<label>Alias<input id="nickname" autocomplete="nickname" required maxlength="50" pattern=".*\\S.*" aria-describedby="nameHint"></label>
<small id="nameHint">Your alias appears on the leaderboard. Other members can see your full name on your profile.</small>
<label>Referral code or link (optional)<input id="referral" autocomplete="off" maxlength="256" placeholder="You can add this later"></label>`;
function readNames() {
  sessionStorage.setItem("invitation", $("#referral").value.trim());
  return {
    name: $("#nickname").value.trim(),
    firstName: $("#firstName").value.trim(),
    lastName: $("#lastName").value.trim(),
  };
}
export function start(config, update) {
  let auth,
    db,
    creating = false,
    unsubscribe;
  let timer,
    generation = 0;
  function cancel() {
    generation++;
    clearTimeout(timer);
    unsubscribe?.();
    unsubscribe = undefined;
  }
  const settings = { url: location.origin + location.pathname };
  const logout = async () => {
    cancel();
    await signOut(auth);
    location.reload();
  };
  function message(text) {
    if ($("#notice")) $("#notice").textContent = text;
  }
  function error(e) {
    message(
      {
        "auth/operation-not-allowed":
          "This sign-in provider is not enabled yet. Try Google or email.",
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
  async function sendLink(user) {
    const button = $("#resend");
    button.disabled = true;
    message("Sending verification link...");
    try {
      await sendEmailVerification(user, settings);
      if (button.isConnected)
        message(
          "Verification link sent to " +
            user.email +
            ". Check your inbox and spam folder.",
        );
    } finally {
      button.disabled = false;
    }
  }
  function screen(mode) {
    const previousEmail = $("#email")?.value;
    clearTimeout(timer);
    if (mode === "loading")
      timer = setTimeout(() => {
        cancel();
        screen("offline");
      }, 12000);
    document.querySelector("dialog").close();
    document.body.classList.add("locked");
    let signup = mode === "signup",
      setup = mode === "setup",
      reset = mode === "reset",
      verify = mode === "verify",
      entry = signup || mode === "login";
    let titles = {
      setup: "Set up your profile",
      login: "Welcome back",
      signup: "Create your account",
      reset: "Reset password",
      verify: "Verify your email",
      offline: "Couldn’t connect",
      loading: "Connecting…",
    };
    let sub = {
      setup: "Choose how you appear to other members.",
      login: "Sign in to see your friends’ rankings.",
      signup: "Use a provider or verify your email to join.",
      reset: "Enter your email to request a reset link.",
      verify: "Open the verification link in your email, then return here.",
      offline:
        "Check your connection and try again. Your account is still saved.",
      loading: "Checking your session.",
    };
    $("main").innerHTML =
      `<section class="gate"><div class="entry"><h2>${titles[mode]}</h2><p>${sub[mode]}</p>
${entry ? `<div class="providers">${provider(siGoogle)}${provider(siGithub)}</div><div class="divide">or use email</div>` : ""}
${
  entry || reset
    ? `<form id="account">${signup ? nameFields : ""}
<label>Email address<input required type="email" autocomplete="email" id="email" placeholder="you@example.com"></label>
${reset ? "" : `<label>Password<input type="password" id="password" required minlength="${signup ? 8 : 1}" autocomplete="${signup ? "new" : "current"}-password" placeholder="${signup ? "At least 8 characters" : "Your password"}"></label>`}
${mode === "login" ? '<button type="button" id="forgot">Forgot password?</button>' : ""}
<button class="sel">${reset ? "Send reset link" : signup ? "Create account" : "Sign in"}</button></form>
<button id="switch">${mode === "login" ? "New here? Create an account" : "Back to sign in"}</button>`
    : ""
}
${setup ? `<form id="setup">${nameFields}<button class="sel">Save profile</button></form>` : ""}
${verify ? '<button class="sel" id="check">I’ve verified my email</button><button id="resend">Resend verification link</button>' : ""}
${mode === "offline" ? '<button class="sel" id="retry">Try again</button>' : ""}
${setup || verify || mode === "offline" || mode === "loading" ? '<button id="exit">Sign out</button>' : ""}
<p id="notice" role="status"></p></div></section>`;

    if ($("#referral"))
      $("#referral").value = sessionStorage.getItem("invitation") || "";
    if (previousEmail && $("#email")) $("#email").value = previousEmail;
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
          message(
            "If an account exists for " +
              email +
              ", check your inbox and spam folder for the reset link.",
          );
          return;
        }
        let pass = $("#password").value;

        creating = true;
        try {
          if (!signup) {
            const { user } = await signInWithEmailAndPassword(
              auth,
              email,
              pass,
            );
            await enter(user, true);
            return;
          }
          const names = readNames();
          let { user } = await createUserWithEmailAndPassword(
            auth,
            email,
            pass,
          );
          sessionStorage.setItem("signup:" + user.uid, JSON.stringify(names));
          screen("verify");
          await sendLink(user);
        } finally {
          creating = false;
        }
      },
      "onsubmit",
    );
    bind("#exit", logout);
    bind("#retry", () => location.reload());
    bind("#resend", () => sendLink(auth.currentUser));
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
  async function enter(user, signedIn = false, names) {
    cancel();
    const epoch = generation;
    if (!user) return screen("login");
    if (!user.emailVerified) {
      screen("verify");
      if (!user.email)
        message(
          "No email was supplied. Sign out and use an account with an email address.",
        );
      else if (
        signedIn ||
        !user.providerData.some((p) => p.providerId === "password")
      ) {
        await sendLink(user);
      }
      return;
    }
    screen("loading");
    let ref = doc(db, "members", user.uid);
    const denied = (e) => {
      if (epoch !== generation) return;
      cancel();
      screen("offline");
      error(e);
    };
    try {
      const draftKey = "signup:" + user.uid;
      const current = (await getDocFromServer(ref)).data();
      if (epoch !== generation) return;
      if (!current?.firstName || !current?.lastName || !current?.name) {
        const profile = names || JSON.parse(sessionStorage.getItem(draftKey));
        if (!profile) {
          screen("setup");
          $("#nickname").value = current?.name || "";
          bind("#setup", () => enter(user, false, readNames()), "onsubmit");
          return;
        }
        await setDoc(ref, profile, { merge: true });
      }
      sessionStorage.removeItem(draftKey);
      if (epoch !== generation) return;
      unsubscribe = onSnapshot(
        collection(db, "members"),
        { includeMetadataChanges: true },
        (snap) => {
          if (epoch !== generation || snap.metadata.fromCache) return;
          clearTimeout(timer);
          update(
            {
              logout,
              db,
            },
            user.uid,
            snap.docs.map((d) => ({
              handles: {},
              solves: [],
              ...d.data(),
              id: d.id,
            })),
          );
        },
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
    if (
      import.meta.env.DEV &&
      import.meta.env.VITE_EMULATE === "1" &&
      app.options.projectId === "demo-rankbyte"
    ) {
      connectAuthEmulator(auth, "http://127.0.0.1:9099", {
        disableWarnings: true,
      });
      connectFirestoreEmulator(db, "127.0.0.1", 8181);
    }
    onAuthStateChanged(auth, (u) => {
      if (!creating) {
        if (!u && !document.body.classList.contains("locked"))
          return location.reload();
        enter(u).catch(error);
      }
    });
  } catch {
    auth = null;
    screen("login");
  }
}
