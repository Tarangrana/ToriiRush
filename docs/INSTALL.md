# Play Torii Rush on your phone

There are two ways. Most people want the first.

| | Install from the website | Android APK |
|---|---|---|
| Phones | Android and iPhone | Android only |
| Updates | **Automatic**: every push to `main` reaches your phone | Download and install each new APK |
| Offline | Yes, after the first launch | Yes |
| Setup | Turn on GitHub Pages once | Run a workflow, allow installing an APK |

---

## 1. Install from the website (recommended)

### One-time setup on GitHub

1. Open the repository on GitHub → **Settings** → **Pages**.
2. Under **Build and deployment**, set **Source** to **GitHub Actions**.
3. Open the **Actions** tab → **Deploy to GitHub Pages** → **Run workflow** (or push any change).
   Wait for the green tick, about 2 minutes. (If an earlier run failed with a red cross, that
   was only because Pages was still off.)
4. The game is now live at **https://tarangrana.github.io/ToriiRush/**

### Android (Chrome)

1. Open **https://tarangrana.github.io/ToriiRush/** in Chrome.
2. Tap the **⋮** menu → **Install app** (on some phones: **Add to Home screen** → **Install**).
3. Torii Rush is now in your app drawer. It opens full screen, without the browser bar, and
   works offline.

### iPhone / iPad (Safari)

1. Open **https://tarangrana.github.io/ToriiRush/** in **Safari** (other browsers can't install
   web apps on iOS).
2. Tap **Share** (the square with an arrow) → **Add to Home Screen** → **Add**.
3. Always play from the Home Screen icon: it has its own save, separate from Safari tabs.

### How updates reach your phone

1. Push a change to `main`. **Deploy to GitHub Pages** rebuilds the site (about 2 minutes).
2. The next time you open the game, or switch back to it, it quietly downloads the new version.
3. On the main menu you'll see **"A new version of Torii Rush is ready"**. Tap **Restart**.
   If you tap **Later**, the new version starts the next time you open the app.
4. To check which version you're on: **Settings** (gear icon) → the line at the bottom says
   e.g. "Torii Rush v1.1.1". Raise `version` in `package.json` with each update so you can tell.

Your progress (level, coins, upgrades, Armory) is stored on the phone and is kept through
updates. It's deleted if you uninstall the app or clear the site's data.

Changes that don't touch the game, like editing this file, don't trigger an update.

---

## 2. Android APK

A real app file with the game inside it.

1. On GitHub: **Actions** tab → **Android APK** → **Run workflow**. It takes about 5–8 minutes.
   (Pushing a tag such as `v1.1.2` also runs it.)
2. On your phone, open
   **https://github.com/Tarangrana/ToriiRush/releases/latest/download/torii-rush.apk**
   (or the repository's **Releases** page) and download the APK.
3. Open the downloaded file. The first time, Android asks you to allow installing apps from
   your browser: allow it. If Play Protect says the app is from an unknown developer, tap
   **Install anyway**: that's normal for an app you built yourself.

**Updating:** run the workflow again and install the new APK the same way. It installs over the
old one and keeps your progress, because every build is signed with the same key
(`android/app/torii-debug.keystore`) and gets a higher version number. The APK does not check
for updates by itself.

The APK and the website install keep separate saves.

About the key: it's a debug key with Android's well-known password, kept in the repository on
purpose so GitHub can sign every build the same way. That's fine for playing yourself and
sharing with friends. If you ever publish on the Play Store, create a private release key
instead.

---

## Troubleshooting

- **The link shows a 404:** Pages isn't on yet, or the last **Deploy to GitHub Pages** run
  failed. Check the Actions tab, then run it again.
- **No "Install app" option:** wait until the game has fully loaded, then look again in the ⋮
  menu, or use **Add to Home screen**.
- **The update doesn't show up:** check the deploy run has a green tick, then close the app
  completely and open it again.
- **The APK won't install over the old one:** an APK built before this signing setup used a
  different key. Uninstall the old app once (this deletes its save), then install the new one.
