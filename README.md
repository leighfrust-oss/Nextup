# Nextup

A movie and series tracker for Windows (Electron). It shows what's coming out, reminds you on release day or when a new episode airs, and has a dice for when you can't decide what to watch.

- **Home:** poster grid (Coming up, Watching, Watchlist) and the dice
- **Upcoming:** every title with a date, grouped (Today, Next 7 days, Next 30 days, Later) with posters
- **Library:** Watchlist / Watching / Watched, add, remove (with Undo), rate, notes, episode progress
- **Calendar:** month view of releases, episodes and your own reminders
- **Discover:** coming soon, in cinemas, series on air, trending
- **Search:** movies and series from TMDB, or add a **custom title** TMDB doesn't have
- **Style filter:** All / Live action / Animation on the dice, Library, Discover and Search
- **Dice:** random movie from 2000 to 2026 (filters: style, years, genre, language, length, how well known, only my streaming services). "Watch tonight" sets a reminder.
- **Reminders:** release day or N days before, at the time you choose, plus your own custom ones
- **Sync (optional):** same account on every device through Supabase
- **Backup:** export and import as a JSON file

---

## 1. First run (Windows 11, PowerShell)

### 1.1 Check Node.js

Run in: PowerShell, any folder.
```powershell
node --version
npm --version
```
- **What it does:** shows your Node.js and npm versions.
- **Expected result:** Node `v20` or higher.
- **If it errors or Node is older:** install the LTS version from nodejs.org, close and reopen PowerShell, and run it again.

### 1.2 Install the packages

Run in: PowerShell, inside the unzipped `nextup` folder (for example `D:\Projects\nextup`).
```powershell
cd D:\Projects\nextup
npm install
```
- **What it does:** downloads everything the app needs (this also downloads Electron, about 100 MB).
- **Expected result:** it ends with "added N packages". Warnings about "vulnerabilities" are normal for dev tools and can be ignored.
- **If it errors:** if you see "running scripts is disabled", run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, answer `Y`, then retry. If a download times out, run `npm install` again.

### 1.3 Start the app

Run in: PowerShell, inside the `nextup` folder.
```powershell
npm start
```
- **What it does:** builds the app and opens it in a desktop window.
- **Expected result:** a Nextup window opens showing "Start your first list".
- **If it errors:** if the build step shows a red TypeScript error, send me the message. If no window opens, run `npm run build` on its own and read the last lines.

For development with live reload (changes you make in `src` appear immediately):
```powershell
npm run electron:dev
```

### 1.4 Connect movie data (needed once)

Inside the app: **Settings → Movie data (TMDB)**.
1. Sign up free at themoviedb.org.
2. Go to Settings → API and request a developer key.
3. Copy the long **API Read Access Token** and paste it into Nextup, then press **Save and test**.

- **Expected result:** a green "Connected to TMDB."
- **If it says "rejected your token":** you probably copied the short "API Key". Copy the long "API Read Access Token" instead.

Then set your **Country** and tick your **streaming services** in the same Settings page.

---

## 2. Sync between devices (optional)

Without this, everything is saved on the device only.

1. Create a free project at supabase.com (name it `nextup`).
2. Open **SQL Editor → New query**, paste the contents of `supabase\schema.sql`, press **Run**.
   - **Expected result:** "Success. No rows returned."
3. Open **Project Settings → API** and copy the **Project URL** and the **anon public** key.
4. In Nextup: **Settings → Sync between devices**. Paste both, press **Save project details**, then **Create account** (or **Sign in**).
   - If Supabase asks you to confirm your email, open the email it sends, then sign in. For a personal project you can switch this off under Authentication → Providers → Email → "Confirm email".

Use the same account on your other devices. Edits sync a couple of seconds after you make them, when the window regains focus, and every 5 minutes. Deleting a title on one device removes it on the others too.

- **If Settings shows "The nextup_items table is missing":** step 2 wasn't run. Run the SQL again.
- Only use the **anon** key in the app. Never paste the `service_role` key.

---

## 3. Reminders

- Nextup checks every 30 seconds while it is running.
- Turn on **Settings → Keep running in the system tray** so closing the window doesn't stop reminders.
- Turn on **Start Nextup when I sign in to Windows** (works in the installed app, see below).
- Use **Send a test notification** to confirm Windows shows them. If nothing appears, check Windows Settings → System → Notifications.
- Reminder time and how many days early are set in Settings. Reminders missed while the app was closed show up when it next opens. Release and episode reminders older than a day and a half, and custom reminders older than a week, are skipped instead of shown late.

---

## 4. Build an installer

Run in: PowerShell, inside the `nextup` folder.
```powershell
npm run dist
```
- **What it does:** creates a Windows installer.
- **Expected result:** `release\Nextup Setup 1.0.0.exe`. Run it to install; you get a Start menu entry.
- **If it errors:** the first run downloads build tools and can take a few minutes. If it fails on a download, run it again.

---

## 5. Project layout

```
electron/        main.cjs (window, tray, notifications), preload.cjs (safe bridge)
src/lib/         all the logic: store, tmdb, dice, reminders, sync, dates, merge
src/views/       Home, Upcoming, Library, Calendar, Discover, Search, Settings
src/components/  posters, modals (title, dice, custom), toasts
src/styles.css   theme (dark, light, or match device) and responsive layout
supabase/        schema.sql for sync
```

To expand it later: add a screen in `src/views`, register it in `src/App.tsx` and `src/lib/ui.ts`. Item fields live in `src/lib/types.ts`, and the whole item is synced as one JSON document, so new fields need no database change.

Run the logic tests with `npm test` (reminders, dice, merge/sync, dates, and more).

## 6. Android (next step)

The screens already adapt to phone width (bottom tab bar). What remains is wrapping the same code with Capacitor and replacing the reminder timer with scheduled Android notifications (Capacitor Local Notifications), because Android doesn't let an app run a timer in the background. That step is not done yet.

---

This product uses the TMDB API but is not endorsed or certified by TMDB. Streaming availability data comes from JustWatch via TMDB.
