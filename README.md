# Rankbyte

Run npm ci on a new machine, then npm run dev -- --port 5178. Open http://localhost:5178. Run npm test with that server running and Chrome installed. npm run build writes dist.

Signed-out visitors see only the login page. Sign-in stays disabled until Firebase is configured. Scores use UTC days.

## Connect a private league

1. Create a Firebase web app and Firestore database. Publish firestore.rules from this folder in the Firestore rules editor before connecting clients.
2. Enable Email/Password, Google and GitHub in Firebase Authentication. For GitHub, register the callback shown by Firebase in your GitHub OAuth app and put its ID and secret in Firebase's provider settings. Add localhost and your deployed hostname to authorized domains.
3. Create .env.local here with the web app configuration as single-line JSON, for example

    VITE_FIREBASE_CONFIG='{"apiKey":"REPLACE","authDomain":"PROJECT.firebaseapp.com","projectId":"PROJECT","appId":"REPLACE"}'

   Restart Vite or rebuild after changing this. Never put service account credentials or the GitHub secret in Vite.
4. Each friend signs in once. The first league read will be denied until you add a document in the allowed collection with their Firebase Authentication UID as document ID and a field member set to true. Reload afterward. Delete the document to revoke access. All approved members share one league and see each other's names, handles and solve history. Email accounts must verify through the emailed link. A verified email is required for league access. Configure Firebase verification and reset templates under Authentication.

## Scores

Only trusted administrators can populate members/{uid}.solves. A fresh account starts empty. Links are unverified. Automatic platform ownership checking and ingestion are pending. For testing, use the Firestore console to add an array of maps to a member after first login. Example entry

    {"platform":"Codeforces","title":"Watermelon","url":"https://codeforces.com/problemset/problem/4/A","rating":800,"date":20000}

Use the UTC day number since 1970 for date and normalized rating in steps of 100 from 800 to 3500. The importer must keep one first acceptance per platform and problem URL. The provisional points table lives in main.js. Move histories to paginated collections before large imports.

Adventurer avatars by Lisa Wischofsky via DiceBear, CC BY 4.0 https://www.dicebear.com/styles/adventurer/

## Hosting

[Open Rankbyte](https://ineedhelpseriously.github.io/cp-leaderboard/)

Pushes to main rebuild and publish dist through GitHub Actions. To activate Firebase, set the repository Actions variable VITE_FIREBASE_CONFIG to the public web app JSON described above, authorize ineedhelpseriously.github.io and rerun the workflow.


## Integration checks

Run npm run integration with Chrome and Java 21–24 installed. The test launches isolated Auth and Firestore emulators for demo-rankbyte, uses a temporary Vite server on port 5196 and checks verification, membership, score protection, filters, profile persistence, a simulated database outage and password recovery. No production records are seeded. To approve a verified friend, create allowed/{their Firebase UID} in Firestore with a role field of member. They can then select Try again.
