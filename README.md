# RMWA Tenant Parking — Setup Guide

## What's new in this update

- **"Added By" tracking (admin only)**: the Records table now shows who created each entry — Admin, CEO, or which building's Coordinator — as a new column, and in Excel export. Requires the updated `users` security rule below (admin can now read all role docs, needed to show names instead of raw UIDs).
- **Back to Records button**: while editing an entry, a "← Back to Records" button sits next to Cancel Edit for a quick return without hunting for the tab bar.
- **Duplicate entry (⧉)**: every role can tap ⧉ on any record to prefill a brand-new registration with the same tenant/building/payment details — handy for a second vehicle for the same tenant. The vehicle number is left blank on purpose so nobody accidentally saves a duplicate plate, and it always gets a fresh Sr No — the original entry is never touched.

- **Fixed a cosmetic logout error**: logging out no longer briefly shows "Error syncing records: Missing or insufficient permissions" — the live listener now closes cleanly before the session ends. Your data was never actually affected by this; it was purely a timing quirk.

- **Role-based access — Admin, CEO, and per-building Coordinators**: You (admin) keep full access to everything. A **CEO** login sees and creates entries across all 3 buildings but has no admin powers (no edit/delete/export/Summary/Expenses/Rate/Stock). A **Coordinator** login per building (128/Razak Manzil, 137/Dilawar Mansion, 116/Patel Mansion) can only **add new registrations for their own building** and **view that building's records** — same restrictions as CEO, plus locked to one building. All the money and sticker calculations across every building (including entries CEO/coordinators add) still roll up in your admin Summary tab. See the **Setup: Roles & Accounts** section below.
- **Real-time sync across devices**: Records now use a live Firestore listener instead of a one-time fetch. If two people have the app open at once, a new/edited/deleted entry on one phone shows up instantly on the other — no tab switch or manual refresh needed.
- **New building added**: 116 / Patel Mansion, alongside 128/Razak Manzil and 137/Dilawar Mansion — in the New Entry form, Records filter, and Summary filter.
- **Edit button on entries**: in the Records tab, tap ✏️ on any row to load it back into the New Entry form for editing. Its Sr No is locked (so numbering stays intact) and the Save button becomes "Update Registration". "Cancel Edit" discards changes and returns to a blank form.
- **Sticker Handover tracking, separate from payment**: New Entry now has a "Sticker Handover" dropdown (Given / Not Given Yet) so you can register someone whose sticker was handed over even if payment is still pending — or vice versa. In Records, each row shows a Given/Not Given pill you can tap to flip — this is also how you manually backfill the status on old entries that predate this feature (they default to "Given" until you mark one as not given).
- **Records filter for sticker status**: filter the Records list to Given only or Not Given only, same place as the Building/Floor filters. Export Excel now includes a "Sticker Given" column too.
- **Vehicle number auto-advance**: typing the RTO code or series now automatically jumps the cursor to the next box once it's full (like an OTP input), and Backspace on an empty box jumps back — no more manual tapping between boxes.
- **Sticker Stock panel** (Summary tab): enter how many stickers you physically have on hand. The panel shows Stickers Given (all-time), Not Given Yet, your entered Stock, and the Balance Remaining (stock − given) — so you always know how many are left.

---


## 1. Create Firebase project (free)
1. Go to https://console.firebase.google.com → **Add project** → name it (e.g. `rmwa-parking`) → disable Google Analytics (not needed) → Create.
2. In the project: **Build → Firestore Database → Create database** → start in **Production mode** → pick a region close to India (e.g. `asia-south1`) → Enable.
3. **Build → Authentication → Get started** → enable **Email/Password** sign-in method.
4. Still in Authentication → **Users** tab → **Add user**, five times, once for each login:
   - Your own email — the **Admin** account.
   - An email for the **CEO** account (sees/creates entries for all 3 buildings, no admin powers).
   - An email for whoever handles 128/Razak Manzil — the **Razak Coordinator** account.
   - An email for whoever handles 137/Dilawar Mansion — the **Dilawar Coordinator** account.
   - An email for whoever handles 116/Patel Mansion — the **Patel Coordinator** account.
   
   After adding each, click into the user row and **copy their User UID** — you'll paste each one into Firestore in Step 4 below. Keep a note like:
   ```
   admin@you.com            → uid: abc123...
   ceo@rmwaparking.app      → uid: bcd234...
   razak@rmwaparking.app    → uid: cde345...
   dilawar@rmwaparking.app  → uid: def456...
   patel@rmwaparking.app    → uid: efg567...
   ```
5. Go to **Project settings (gear icon) → General → Your apps → Web (</> icon)** → register app (nickname anything) → copy the `firebaseConfig` object shown.

## 2. Paste config into the app
Open `index.html`, find this block near the top of the `<script type="module">` section:

```js
const firebaseConfig = {
  apiKey: "PASTE_API_KEY",
  ...
};
```

Replace it with the config you copied from Firebase. Save.

## 3. Firestore security rules
In Firebase Console → **Firestore Database → Rules**, paste this and Publish:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    function signedIn() { return request.auth != null; }
    function myProfile() { return get(/databases/$(database)/documents/users/$(request.auth.uid)).data; }
    function isAdmin() { return signedIn() && myProfile().role == 'admin'; }
    function isCeo() { return signedIn() && myProfile().role == 'ceo'; }
    function isCoordinator() { return signedIn() && myProfile().role == 'coordinator'; }
    function myBuilding() { return myProfile().building; }

    // Each login can read its own role document. Admin can additionally
    // read every login's document — needed to show "Added By" labels
    // (Admin/CEO/Razak Coordinator/...) in the Records table. Nobody,
    // including admin, can create or change a role document from inside
    // the app — that's on purpose, so no login can ever grant itself admin
    // rights. You manage these by hand in the Console (Step 4 below).
    match /users/{uid} {
      allow read: if isAdmin() || (signedIn() && request.auth.uid == uid);
      allow write: if false;
    }

    // Tenant registrations: admin sees/edits everything. CEO can create and
    // read entries for ANY building (all 3), same as admin's view, but can
    // never update or delete (including the sticker given/not-given toggle
    // — that's an update too). A coordinator is further limited to only
    // their OWN building — never another building's.
    match /parkingRegistrations/{id} {
      allow read:   if isAdmin() || isCeo() || (isCoordinator() && resource.data.building == myBuilding());
      allow create: if isAdmin() || isCeo() || (isCoordinator() && request.resource.data.building == myBuilding());
      allow update, delete: if isAdmin();
    }

    // Shared Sr No counter — every role needs to read and bump it when
    // saving a new entry, since sticker numbering is one continuous
    // sequence across all three buildings.
    match /meta/srCounter {
      allow read, write: if isAdmin() || isCeo() || isCoordinator();
    }

    // Sticker rate & stock: CEO/coordinators need to READ the rate (it gets
    // stamped onto every new entry) but only the admin can change rate/stock.
    match /meta/settings {
      allow read: if isAdmin() || isCeo() || isCoordinator();
      allow write: if isAdmin();
    }

    // Expense log — admin-only. Nobody else ever sees this collection.
    match /expenses/{id} {
      allow read, write: if isAdmin();
    }
  }
}
```

## 4. Assign roles (who's admin, who's CEO, who's a coordinator)
This is the step that actually turns your 5 logins from Step 1 into an Admin, a CEO, and 3 building Coordinators.

Create these 5 users in Authentication first (if you haven't already), then note each one's UID:

| Login | Password (example) | Role doc to create |
|---|---|---|
| your own email | — | `role: admin` |
| `ceo@rmwaparking.app` | `Ceo@123` | `role: ceo` |
| `razak@rmwaparking.app` | `Razak@123` | `role: coordinator`, `building: 128/Razak Manzil` |
| `dilawar@rmwaparking.app` | `Dilawar@123` | `role: coordinator`, `building: 137/Dilawar Mansion` |
| `patel@rmwaparking.app` | `Patel@123` | `role: coordinator`, `building: 116/Patel Mansion` |

Then in Firebase Console → **Firestore Database → Data**:

1. **Start collection** → Collection ID: `users` → Create.
2. For your **admin** account: **Document ID** = paste the admin's User UID → add one field:
   - `role` (string) = `admin`
   
   Save.
3. **Add document** — **Document ID** = the CEO's UID → add one field:
   - `role` (string) = `ceo`
   
   Save. (No `building` field — CEO sees and creates entries for all 3 buildings, but can't edit, delete, export, or see Summary/Expenses/Rate/Stock — same limits as a coordinator, just not locked to one building.)
4. **Add document** — **Document ID** = the Razak coordinator's UID → add two fields:
   - `role` (string) = `coordinator`
   - `building` (string) = `128/Razak Manzil`   ← must match exactly, including the slash
   
   Save.
5. **Add document** — **Document ID** = the Dilawar coordinator's UID → add two fields:
   - `role` (string) = `coordinator`
   - `building` (string) = `137/Dilawar Mansion`
   
   Save.
6. **Add document** — **Document ID** = the Patel coordinator's UID → add two fields:
   - `role` (string) = `coordinator`
   - `building` (string) = `116/Patel Mansion`
   
   Save.

You should end up with 5 documents under `users`, one per login. Any login that signs in **without** a matching document here gets an "account not configured" message and is signed straight back out — so nobody has access until you've explicitly set them up here.

To add another coordinator later, or change someone's role/building, just add/edit their document the same way — no code changes needed.

## 5. Host on GitHub Pages
1. Create a new GitHub repo (e.g. `rmwa-parking-app`), push all files in this folder (`index.html`, `manifest.json`, `sw.js`, `logo.png`, `icon-192.png`, `icon-512.png`) to it.
2. Repo → **Settings → Pages** → Source: `main` branch, `/ (root)` folder → Save.
3. After a minute, your app is live at `https://<your-username>.github.io/rmwa-parking-app/`.

## 6. Install as an app on your phone
Open the GitHub Pages link in Chrome (Android) or Safari (iPhone) → tap the browser menu → **Add to Home Screen / Install App**. It'll behave like a native app with the logo as its icon. Do this on the admin's phone and on each coordinator's phone — same link, same install steps; each just logs in with their own email/password and the app shows them their own view automatically.

## 7. Using the app
- **New Entry tab**: Sr No auto-fills as next number (tap ↻ to refresh it if someone else added an entry). Fill the form, tap **Save Registration**. Coordinators have their Building field locked to their own building; Admin and CEO can pick any of the 3.
- If you entered a phone number, a green **Send WhatsApp Confirmation** button appears after saving — tap it, review/edit the message, tap **Open WhatsApp**, then hit send inside WhatsApp. This is free and instant; no SMS charges. Available to all roles.
- **Records tab**: search by name/vehicle/room, filter by building/floor/sticker status. Admin also gets **Export Excel** and the ✏️ Edit / 🗑 Delete / sticker-toggle buttons. CEO sees all 3 buildings' records (with the building filter) but read-only apart from a WhatsApp button. Coordinators see the same read-only view scoped to just their own building.
- **Summary and Expenses tabs are admin-only** — CEO and coordinators don't see these tabs at all. All money and sticker-stock calculations there include every building's entries, regardless of who added them.
- Deleting an entry does **not** free up its Sr No — the counter only moves forward, so Sr Nos always stay unique and match physical stickers already handed out.

## 8. If you want automatic SMS later (paid)
Free automatic SMS to any number doesn't really exist in India — providers like Fast2SMS/MSG91 give ~50–100 free trial messages then charge ~10–15 paise/SMS, and require DLT registration (sender ID + message template approval, needs association PAN, takes a few days). If you want this later, get DLT-registered with one provider, then in `index.html` add a `fetch()` call to their SMS API right after `addDoc(...)` in the `saveRegistration()` function — I can wire this in whenever you're ready, just share the provider's API docs.

## Fixing a stuck old version on phones already using the app

This update changes how the app caches itself so future updates load automatically. But
for phones that already installed the old version, you need to force **one** refresh to
get the new service worker:

- **On the home-screen PWA icon:** open it, then pull down to refresh (or close it fully
  from recent apps and reopen). If it still shows the old version, remove the icon from
  the home screen, open the site once in Chrome, add to home screen again.
- **In a normal browser tab:** open the site, hard-refresh (on Chrome desktop hold the
  refresh button and pick "Empty cache and hard reload"; on Android Chrome go to
  Settings → Site settings → find the site → Clear & reset, then reopen).

After this one-time refresh, every future update you push to GitHub Pages will load
automatically the next time the phone has internet — no manual cache clearing needed
again.

## Offline use

Firestore's offline mode is turned on. You can open the app with no internet, fill in
and save a new registration — it's queued on the phone. The moment internet comes back,
it syncs to the cloud automatically. The app shell (login screen, form, styling) also
works offline because the service worker caches it.
