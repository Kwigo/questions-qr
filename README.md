# Lecteur de cartes — prototype (MVP, itération 1)

Tous droits réservés. Prototype non publié pour diffusion.

## Contenu

- `index.html`, `style.css`, `app.js` : l'application.
- `data/questions.json` : les cartes (dix questions pour le MVP).
- `planche.html` : page imprimable avec les QR codes des cartes.
- `sw.js`, `manifest.webmanifest` : fonctionnement hors ligne et installation.
- `lib/` : bibliothèques jsQR (lecture de QR) et qrcode-generator (génération de QR). Téléchargées depuis jsDelivr, versions 1.4.0 et 1.4.4.

## Lancer en local

La caméra et le service worker ne fonctionnent qu'en HTTPS ou sur `localhost`.

Pour un test sur ordinateur :

```
cd D:\JeuAveugle\app
python -m http.server 8000
```

puis ouvrir `http://localhost:8000`.

Pour un test sur téléphone : publier le dossier sur GitHub Pages (HTTPS), puis ouvrir l'adresse dans Chrome Android.

## Imprimer les cartes

Ouvrir `planche.html` (via le serveur local ou GitHub Pages), choisir la plage de numéros, puis imprimer. Taille de carte : 13 x 6 cm. Taille du QR : 5 cm, à valider lors des tests.

## Ajouter une carte (provisoire)

Ajouter une entrée dans `data/questions.json`, puis incrémenter `VERSION` dans `sw.js`. L'outil de génération (itération 2) remplacera cette étape.

## Points à compléter

- Icônes PNG 192 et 512 px pour l'installation sur Android (non fournies).
- Impression recto/verso (itération 2).
- Mode playtest : écran maintenu allumé (itération 3).
