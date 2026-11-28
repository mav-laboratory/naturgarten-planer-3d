# 🌿 Naturgarten-Planer 3D (Mitteleuropa)

Ein interaktiver 3D-Naturgartensimulator für Deutschland und Mitteleuropa – lauffähig direkt im Browser und vorbereitet für **GitHub Pages**.

## ✨ Funktionen
- **16 heimische Leitarten (inspiriert von NaturaDB-Kriterien):** Weißdorn, Faulbaum, Hängebirke, Eberesche, Eibe, Kornelkirsche, Hunds-Rose, Gewöhnlicher Schneeball, Wilde Karde, Natternkopf, Wiesensalbei, Brennnessel, Blutweiderich, Wiesen-Flockenblume, Efeu und Wald-Geißblatt.
- **Baumschul-Wuchsformen & Größen:** Wahl zwischen *Hochstamm*, *Halbstamm*, *Mehrstämmiger Solitär*, *Wildstrauch*, *Kletterpflanze* oder *Stauden-Horst* inklusive stufenloser Wuchshöhe.
- **7 Zaun-, Mauer- & Heckenarten:** Kastanien-Staketenzaun, Benjeshecke (Totholzwall), Naturstein-Trockenmauer, Weiden-Flechtzaun, Freiwachsende Wildstrauchhecke, Immergrüne Eibenhecke und offener Wildschutzzaun.
- **Gartenhaus, Hängematte & Lebensraumzonen:** Blockbohlen-Gartenhaus mit Gründach, Lärchenholz-Hängematte, Sitzgruppe, Wildbienenhotel, Totholzhaufen, Kräuterspirale sowie Naturteich, Magerwiese und Sandarium.
- **4 Jahreszeiten & Ökologische Tierwelt:** Automatische Anlockung und 3D-Animation von Zitronenfalter, Tagpfauenauge, Roter Mauerbiene, Stieglitz, Rotkehlchen, Igel, Blaugrüner Mosaikjungfer und Hainschwebfliege.
- **2D-Vogelperspektive (Minimap):** Echtzeit-Anzeige von Kamerastandort, Blickwinkel-Sichtkegel und aktiven Wildtieren.

## 🚀 Auf GitHub Pages veröffentlichen
1. Erstelle ein neues GitHub-Repository (z. B. `naturgarten-planer-3d`).
2. Lade alle Dateien aus diesem Ordner in das Repository hoch (inkl. `.github/workflows/deploy.yml`).
3. Gehe in GitHub unter **Settings → Pages → Build and deployment** und wähle bei *Source* **GitHub Actions** aus.
4. Nach wenigen Sekunden ist der Simulator unter `https://<dein-name>.github.io/naturgarten-planer-3d/` live erreichbar.

## 💻 Lokal starten
Da ES-Module verwendet werden, starte einfach einen beliebigen lokalen Webserver im Projektordner:
```bash
npx serve .
# oder mit Python:
python3 -m http.server 8080
```
