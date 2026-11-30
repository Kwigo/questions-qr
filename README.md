# questions-qr

Prototype de lecteur de cartes QR à voix haute, pour un jeu de société accessible aux personnes malvoyantes et aveugles.

Statut : prototype (MVP, itération 1). Tous droits réservés, voir `LICENSE`. Bibliothèques tierces : voir `THIRD-PARTY.md`.

## Contenu

- `index.html`, `style.css`, `app.js` : l'application.
- `data/questions.json` : les cartes (dix questions pour le MVP).
- `planche.html` : planche imprimable avec les QR codes des cartes.
- `sw.js`, `manifest.webmanifest` : fonctionnement hors ligne et installation.
- `lib/` : jsQR (lecture de QR) et qrcode-generator (génération de QR).

## Lancer en local

La caméra et le service worker ne fonctionnent qu'en HTTPS ou sur `localhost`.

```
python -m http.server 8000
```

puis ouvrir `http://localhost:8000`.

Pour tester sur téléphone : ouvrir la version publiée sur GitHub Pages dans Chrome Android.

## Imprimer les cartes

Ouvrir `planche.html`, choisir la plage de numéros, puis imprimer. Taille de carte : 13 x 6 cm. Taille du QR : 5 cm, à valider lors des tests.

## Ajouter une carte (provisoire)

Ajouter une entrée dans `data/questions.json`, puis incrémenter `VERSION` dans `sw.js`. L'outil de génération (itération 2) remplacera cette étape.

## Points à compléter

- Icônes PNG 192 et 512 px pour l'installation sur Android (non fournies).
- Impression recto/verso (itération 2).
- Mode playtest : écran maintenu allumé (itération 3).
