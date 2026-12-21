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

## Profile verification

Use My profile → Link profiles, type a handle and select Get code. Put the temporary code in the named public field, save it on that site and select Verify. Leave it there until the check succeeds. A verified link can be refreshed or removed. Verification checks run on a five-minute GitHub Actions schedule, subject to runner delays. Queued requests expire after two hours.

Only the worker can issue verified links. The PROFILE_WORKER repository secret holds the dedicated Firebase Authentication login. The UID in firestore.rules grants this account access to the verification queue, claims and member data, with member writes confined to verified records. It is not a league member. Keep credentials out of client variables and logs. The worker uses the public Firebase configuration in VITE_FIREBASE_CONFIG. Manual workflow dispatch also checks public provider availability with sample accounts, without adding them to the league.

Codeforces uses unique rated accepted problems. AtCoder uses public AtCoder Problems submissions and estimated difficulty. GeeksforGeeks uses solved problems by difficulty. LeetCode provides all-time totals by difficulty and is excluded from date filters and per-problem comparison. CodeChef, HackerRank, HackerEarth and Topcoder currently support verification only. External public fields may change or be cached. Recheck with Refresh after solving new problems. Scores come from the latest successful import.

## Hosting

[Open Rankbyte](https://ineedhelpseriously.github.io/cp-leaderboard/)

Pushes to main rebuild and publish dist through GitHub Actions. To activate Firebase, set the repository Actions variable VITE_FIREBASE_CONFIG to the public web app JSON described above, authorize ineedhelpseriously.github.io and rerun the workflow.


## Integration checks

Run npm run integration with Chrome and Java 21–24 installed. The test launches isolated Auth and Firestore emulators for demo-rankbyte, uses a temporary Vite server on port 5196 and checks verification, membership, score protection, filters, profile persistence, a simulated database outage and password recovery. No production records are seeded. To approve a verified friend, create allowed/{their Firebase UID} in Firestore with a role field of member. They can then select Try again.
