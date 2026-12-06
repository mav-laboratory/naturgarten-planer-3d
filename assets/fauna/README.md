# Platzhalter-Assets für Tierkarten / Custom Sprites (`assets/fauna/`)

In diesem Ordner liegen Platzhalter-PNG-Dateien (`128x128 px`, RGBA mit Transparenz) für alle 10 Tierarten:

- `zitronenfalter.png`
- `tagpfauenauge.png`
- `mauerbiene.png`
- `erdhummel.png`
- `stieglitz.png`
- `rotkehlchen.png`
- `blaumeise.png`
- `igel.png`
- `libelle.png`
- `zauneidechse.png`

## Eigene Dateien einbinden
Du kannst jede dieser PNG-Dateien einfach durch eine eigene Grafik mit identischem Dateinamen ersetzen.
Die Tierkarten in der rechten Seitenleiste (`Ökologie & Tiere`) laden `./assets/fauna/<tier-id>.png` automatisch als Icon-Badge (mit automatischem Fallback, falls eine Datei fehlt).
Die 3D-Szene selbst nutzt weiterhin leichte, bewegliche 3D-Polygonmodelle ohne störende 2D-Billboards.
