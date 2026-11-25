# Application Android — Alerte Gaz Sonelgaz · Sidi Ali

Ce dossier contient le projet Android Gradle complet prêt à être compilé en fichier `.apk` via **GitHub Actions** (sans installer Android Studio).

## Générer le fichier `AlerteGaz-SidiAli.apk` sur GitHub

1. Poussez ce dépôt sur **GitHub** (branche `main` ou `master`).
2. Ouvrez l'onglet **Actions** sur votre dépôt GitHub.
3. Le workflow **Compiler Android APK (Alerte Gaz Sidi Ali)** se lance automatiquement (ou cliquez sur **Run workflow**).
4. Une fois terminé (environ 2 minutes), téléchargez l'artefact **`AlerteGaz-SidiAli-APK`** en bas de la page du workflow : il contient le fichier **`AlerteGaz-SidiAli.apk`** prêt à installer sur Android.

## Fonctions incluses

- **Icône officielle** Alerte Gaz Sonelgaz · Sidi Ali (`mipmap-mdpi` à `mipmap-xxxhdpi`).
- **Scanner Data Matrix / QR** de facture avec extraction stricte de la référence à **15 chiffres** (ex. `279011350015199`).
- **Contrôle GPS strict** limité au périmètre de la **commune de Sidi Ali (Wilaya de Mostaganem)** : bloque l'envoi si le GPS est éteint ou hors commune.
- **Envoi SMS direct** vers le poste d'astreinte (numéro masqué dans l'interface) + synchronisation vers la console Windows 7.
