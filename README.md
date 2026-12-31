# Arbre de famille

**[Ouvrir l'application](https://catonlaubergiste.github.io/arbre-genealogique-gratuit-en-ligne-et-local/)**

Outil de généalogie en français, sans installation : tableau, carte mentale, impression sur plusieurs feuilles A4.

https://catonlaubergiste.github.io/arbre-genealogique-gratuit-en-ligne-et-local/

Par Caton l'Aubergiste.

## Mettre en ligne avec GitHub Pages

1. Créez un dépôt public, puis déposez-y tous les fichiers de ce dossier, à la racine.
2. Ouvrez **Settings > Pages**, choisissez **Deploy from a branch**, la branche **main** et le dossier **/ (root)**, puis **Save**.
3. L'adresse apparaît en haut de la même page au bout de quelques minutes.

## Où sont les données ?

Dans le navigateur de chaque appareil, jamais sur GitHub. Deux appareils ne se synchronisent donc pas :

- **Fichier > Faire une sauvegarde locale** crée un fichier `.json` avec toutes les personnes et leurs photos.
- **Fichier > Ouvrir une sauvegarde locale** le recharge, sur le même appareil ou sur un autre.

Ne déposez pas ces sauvegardes dans le dépôt : elles contiennent des informations personnelles et le dépôt est public.

## Photos

Touchez une case, puis **Choisir une photo**. Vous pouvez la recadrer, la tourner, choisir sa taille et sa qualité JPEG, et l'attribuer à plusieurs personnes. Seule la zone cadrée est gardée.

## Tablette

Sur iPad (Safari, Partager > Sur l'écran d'accueil) ou Android (Chrome, menu > Ajouter à l'écran d'accueil), l'outil s'ouvre comme une application, même sans internet.

## Composants

- [jsPDF](https://github.com/parallax/jsPDF) 2.5.2, licence MIT (`jspdf.js`)
- Police Carlito, licence SIL OFL 1.1 (`polices.js`), utilisée quand Calibri est absente
