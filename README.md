# RMWA Tenant Parking — Setup Guide

## What's new in this update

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
4. Still in Authentication → **Users** tab → **Add user** → enter your own email + a password. This is your admin login for the app.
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
    match /{document=**} {
      allow read, write: if request.auth != null
        && request.auth.uid == 'PdJk0IuSJmQSVmh1A5wRAkzZhJq2';
    }
  }
}
```

This means only your specific admin UID (`PdJk0IuSJmQSVmh1A5wRAkzZhJq2`) can read/write data — locked the same way as the CADD CST admin login.

## 4. Host on GitHub Pages
1. Create a new GitHub repo (e.g. `rmwa-parking-app`), push all files in this folder (`index.html`, `manifest.json`, `sw.js`, `logo.png`, `icon-192.png`, `icon-512.png`) to it.
2. Repo → **Settings → Pages** → Source: `main` branch, `/ (root)` folder → Save.
3. After a minute, your app is live at `https://<your-username>.github.io/rmwa-parking-app/`.

## 5. Install as an app on your phone
Open the GitHub Pages link in Chrome (Android) or Safari (iPhone) → tap the browser menu → **Add to Home Screen / Install App**. It'll behave like a native app with the logo as its icon.

## 6. Using the app
- **New Entry tab**: Sr No auto-fills as next number (tap ↻ to refresh it if someone else added an entry). Fill the form, tap **Save Registration**.
- If you entered a phone number, a green **Send WhatsApp Confirmation** button appears after saving — tap it, review/edit the message, tap **Open WhatsApp**, then hit send inside WhatsApp. This is free and instant; no SMS charges.
- **Records tab**: search by name/vehicle/room, filter by building, and **Export Excel** downloads exactly what's currently filtered (or everything if no filter is set).
- Deleting an entry does **not** free up its Sr No — the counter only moves forward, so Sr Nos always stay unique and match physical stickers already handed out.

## 7. If you want automatic SMS later (paid)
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
