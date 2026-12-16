# Torii Rush

An original 3D ninja crowd-launcher for phone and desktop. Slide your launcher along its rail,
hold to fire a stream of ninjas, multiply them through torii gates, and storm the oni fortress
before its imps break through your line.

**Play:** https://tarangrana.github.io/ToriiRush/ · **On your phone:** [install guide](docs/INSTALL.md)

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/menu.png" width="240" alt="Main menu"><br><sub>Main menu</sub></td>
    <td align="center"><img src="docs/screenshots/gates.png" width="240" alt="A crowd of ninjas running through torii gates at night"><br><sub>Multiply through the gates</sub></td>
    <td align="center"><img src="docs/screenshots/winter.png" width="240" alt="Winter level with a thunder seal"><br><sub>Elemental seals</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/boss.png" width="240" alt="Storm Dragon boss level"><br><sub>Bosses that fight back</sub></td>
    <td align="center"><img src="docs/screenshots/duel.png" width="240" alt="Rival Duel against an enemy launcher"><br><sub>Rival Duels</sub></td>
    <td align="center"><img src="docs/screenshots/victory.png" width="240" alt="Victory screen with stars and the lucky lantern"><br><sub>Stars and the lucky lantern</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/armory-heroes.png" width="240" alt="Armory showing the Celestial hero"><br><sub>12 heroes</sub></td>
    <td align="center"><img src="docs/screenshots/armory-launchers.png" width="240" alt="Armory showing the Phoenix launcher"><br><sub>12 launchers</sub></td>
    <td align="center"><img src="docs/screenshots/pilgrimage.png" width="240" alt="Pilgrimage run map"><br><sub>Pilgrimage runs</sub></td>
  </tr>
</table>

## What's in it

- **Campaign:** 20 handmade levels, then endless generated ones, with a Journey map and 3 stars per level.
- **Rival Duels** against an AI clan whose launcher fires back, a **Pilgrimage** roguelite run, and a **Daily** challenge.
- **On the road:** multiplier and cursed gates, fire/ice/wind/thunder seals, shrines to capture, an ink brush to draw paths.
- **Enemies:** oni, brutes, runners, shield oni, archers, bombers, rival clans, and bosses every 5th level.
- **Armory:** 12 heroes, 12 launchers (each with its own sound) and 8 sashes in a 3D showroom, bought with coins or earned.
- Runs offline once installed, and updates itself when you push a new version.

Everything is made in code: models, textures, music and sound.

## Install on your phone

- **Android:** open the play link in Chrome → ⋮ → **Install app**.
- **iPhone:** open it in Safari → Share → **Add to Home Screen**.
- **Updates are automatic:** push to `main`, and the game offers a Restart into the new version.
- Prefer an APK? Run **Android APK** in the Actions tab and download it from
  [Releases](https://github.com/Tarangrana/ToriiRush/releases/latest).

First time only: turn on GitHub Pages (Settings → Pages → Source: **GitHub Actions**).
Full steps in [docs/INSTALL.md](docs/INSTALL.md).

## Develop

```bash
npm install
```

```bash
npm run dev
```

```bash
npm test
```

More in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md): scripts, releasing updates, the Android
build and how the code is organised. Design notes are in [docs/GDD.md](docs/GDD.md) and the
build history in [docs/DEVLOG.md](docs/DEVLOG.md).
