<p align="center"><img src="docs/banner.svg" width="100%" alt="AetherCam – Die Kamera für deine Fantasie"></p>

<h1 align="center">AetherCam</h1>

<p align="center"><b>Setz eine Figur in deine echte Welt, sag was passiert, nimm es auf.</b></p>

<p align="center">Kein Konto. Keine Credits. Kein Upload. Deutsch und Englisch.</p>

<p align="center">
  <img src="https://img.shields.io/badge/Android-7.0%2B-B85C38?style=for-the-badge&logo=android&logoColor=FFF8EF" alt="Android 7.0+">
  <img src="https://img.shields.io/badge/Code-JavaScript%20%2F%20React-F7DF1E?style=for-the-badge&logo=javascript&logoColor=111" alt="JavaScript / React">
  <img src="https://img.shields.io/badge/Größe-5%2C0%20MB-B85C38?style=for-the-badge" alt="5,0 MB">
  <img src="https://img.shields.io/badge/Preis-kostenlos-5E6B4F?style=for-the-badge" alt="Kostenlos">
  <img src="https://img.shields.io/badge/Lizenz-MIT-2B211C?style=for-the-badge" alt="MIT">
</p>

<p align="center">
  <a href="../../releases/latest"><img src="https://img.shields.io/badge/APK%20herunterladen-Releases-B85C38?style=for-the-badge&logo=github&logoColor=FFF8EF" alt="APK herunterladen"></a>
</p>

---

## Was AetherCam macht

AetherCam ist eine Kamera-App mit Figuren. Du wählst eine von 14 Figuren, sagst in
einem Satz was passieren soll („Dance and jump“), und die Figur macht es vor deiner
echten Kamera. Der weiße Knopf nimmt die Szene als kurzes Video auf, der Foto-Knopf
macht ein Standbild. Alles bleibt auf dem Handy.

Du kannst auch ein eigenes Foto nehmen: Die App schneidet das Motiv auf dem Handy
aus und macht daraus eine 3D-Figur oder ein aufrechtes Standbild.

AetherCam ist **kein Klon und kein Ersatz für Simulon**. Es ist ein eigenes Projekt
mit eigenem Namen, eigenen Figuren und eigenem Code, angeregt von der Idee einer
„AR-Figuren-Kamera“. AetherCam erzeugt kein fotorealistisches KI-Video.

## Funktionen

| | |
|---|---|
| **14 Start-Figuren** | Explorer, Fuchs, Hoverbot, Ritter, Zauberer, Goblin, Geist, Alien, Rakete, Dino, Qualle, Kristall, Drohne, Slime. Alle aus Code gebaut, keine fremden Dateien. |
| **Eigene Figur** | Foto wählen. Die App schneidet das Motiv auf dem Handy aus. Aufrechte Fotos werden Figuren mit Armen und Kopf, flache Dinge werden ein Standbild. |
| **Aktion dirigieren** | Prompt tippen oder Chip wählen: winken, springen, tanzen, gehen, jubeln, verbeugen, schweben, drehen, schlafen. |
| **Kamera bewegen** | Sätze wie „pan from left to right“, „push in“ oder „orbit around it“ bewegen die Kamera während der Aufnahme. |
| **AR-Platzierung** | Auf ARCore-Handys in Chrome findet der AR-Knopf den Boden. Figur stellen, Größe, Drehung und Höhe ändern. |
| **Aufnahme** | Video-Knopf (bis 10 Sekunden, automatischer Stopp) und Foto-Knopf. Filter: warm, kühl, mono, vivid. |
| **Galerie** | Aufnahmen bleiben auf dem Gerät. Erneut herunterladen, teilen oder löschen. |
| **Offline** | Die Webversion startet auch ohne Netz. AR braucht kein Netz. |
| **Höhe** | Miniatur, Tischgröße oder lebensgroß, 0,05 m bis 4 m. |

## Screenshots

Screenshots kommen direkt aus der App (Android-Emulator oder Handy). Für den ersten
Release fehlen sie noch. Der Platz ist vorbereitet: `docs/01-camera.jpg`,
`docs/02-characters.jpg`, `docs/03-gallery.jpg`.

## Download und Installation

Die APK liegt nur unter **[Releases](../../releases/latest)**.

1. Auf der Release-Seite `aethercam-v1.0.0.apk` herunterladen.
2. Die Datei auf dem Handy öffnen.
3. Android fragt nach der Erlaubnis für unbekannte Apps. Für den Browser oder den
   Dateimanager erlauben.
4. Installieren und öffnen.

Die APK ist mit dem Debug-Schlüssel signiert. Sie lässt sich direkt installieren,
ist aber nicht für den Play Store gedacht.

## Technik

- **Web-App:** React 18, Vite 5, Three.js 0.170. Die Figuren und Animationen sind
  prozedural in `src/characters.js` und `src/animate.js`.
- **Hülle:** Capacitor 7 (Android). WebView lädt die gebaute Seite aus `dist/`.
- **AR:** WebXR mit `hit-test` und `anchors` (ARCore in Chrome).
- **Foto-Figur:** Freistellung über Füllung vom Bildrand und größte zusammenhängende
  Fläche, dann 3D-Figur mit Textur.
- **Person im Vordergrund:** MediaPipe `selfie_segmenter.tflite` (liegt in
  `public/models/`, holt `scripts/fetch-models.mjs` bei Bedarf), sonst einfacher
  Hautfarben-Fallback.
- **Speicher:** IndexedDB (Figuren, Galerie). Kein Server, kein Konto.
- **Berechtigungen:** Kamera. Internet nur für die WebView-Hülle.

<details>
<summary>Selbst bauen</summary>

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # gebaute Seite in dist/
npx cap sync android
cd android && ./gradlew assembleDebug
# android/app/build/outputs/apk/debug/app-debug.apk
```

Voraussetzungen: Node 22, JDK 21, Android SDK 35.

Die APK wird bei jedem Tag `v*` und bei jedem veröffentlichten Release von
`.github/workflows/release.yml` gebaut und an das Release gehängt.

</details>

<details>
<summary>Projektbaum</summary>

```
src/
  App.jsx              Kamera-Oberfläche, Aufnahme, Galerie, AR-Bedienung
  arEngine.js          Three.js-Bühne, WebXR, Kamera-Bewegungen
  characters.js        14 prozedurale Figuren
  animate.js           Gesten-Engine, Prompt-Regeln
  customCharacter.js   Foto → Freistellung → 3D-Figur
  people.js            Person im Vordergrund (MediaPipe oder Fallback)
  thumbs.js            Vorschaubilder der Figuren
  studio.js            IndexedDB für Galerie und Figuren
  styles.css           Oberfläche
android/               Capacitor-Android-Projekt
public/                Manifest, Service Worker, Icons, Modelle
docs/                  Banner und Screenshots
.github/workflows/     APK-Bau bei jedem Tag
```

</details>

## Grenzen und Hinweise

- **Kein KI-Video.** Eine Aufnahme ist eine echte Mischung aus Kamera und
  animierter 3D-Figur. Fotorealistische Videos aus einem Prompt brauchen bezahlte
  KI-Dienste und gehören nicht zu dieser App.
- **AR braucht WebXR.** Auf iOS Safari und älteren Android-Handys läuft der
  Kamera-Modus ohne Bodenerkennung.
- **Person im Vordergrund** ist best effort und ungetestet.
- **Sprache:** Prompts werden getippt, keine Spracherkennung.
- **Handy-Test:** Auf einem echten Gerät wurde die App noch nicht geprüft.
- AetherCam ist ein eigenes Projekt. Keine Verbindung zu Simulon oder Beamm
  Technologies. Simulon, das Logo und die Assets gehören ihren Rechteinhabern.
- Lizenz: MIT, siehe [LICENSE](LICENSE).
