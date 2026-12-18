<div align="center">

# Qiguang · 栖光

**Un simulateur de maison intelligente en 3D, interactif, vocal et vivant**

Réunissez un appartement WebGL 2 orientable, 10 circuits d’éclairage, 3 rideaux animés, la météo et le cycle jour/nuit en direct, un assistant vocal chinois local **SenseVoice INT8**, un habitant autonome et son chat **Cancan** dans une seule fenêtre de navigateur.

[![License](https://img.shields.io/badge/License-Apache_2.0-7c6cf0?style=flat-square)](../LICENSE)
[![Docker](https://img.shields.io/badge/Docker-Full_Featured-2496ed?style=flat-square&logo=docker&logoColor=white)](#démarrage-en-un-clic-docker-complet)
[![WebGL 2](https://img.shields.io/badge/Render-WebGL_2-967afa?style=flat-square)](#expérience-principale)
[![ASR](https://img.shields.io/badge/Voice-SenseVoice_INT8_Local-58b89a?style=flat-square)](#exemples-de-commandes-vocales)

[简体中文](../README.md) · [English](README.en.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · **Français**

<br>

![Aperçu 3D de Qiguang](screenshots/overview.jpg)

</div>

> **Remarque** : Qiguang est un simulateur domotique local qui ne pilote aucun appareil physique par défaut. Les états des équipements, la routine de l’habitant et le comportement du chat sont simulés localement. Toutes les ressources 3D sont des créations originales de l’auteur et ne contiennent aucune donnée personnelle, photo, vidéo ou enregistrement audio réel.

---

## Démarrage en un clic (Docker complet)

Qiguang utilise **exclusivement Docker** afin que toutes les fonctionnalités soient opérationnelles immédiatement : scène WebGL 2 complète, éclairages et rideaux animés, vie autonome de l’habitant et de Cancan, synchronisation météo, ainsi que la reconnaissance vocale chinoise locale **SenseVoice INT8** préchauffée en conteneur (sans cloud, aucun audio envoyé ni sauvegardé).

### Prérequis

Installez simplement [Docker Desktop](https://www.docker.com/products/docker-desktop/) (macOS / Windows) ou Docker Engine + Compose v2 (Linux). Aucune installation de Node.js n’est requise.

### Lancement

**macOS / Linux :**

```sh
git clone https://github.com/RonkyTang/qiguang.git
cd qiguang
./start.sh
```

**Windows :**

```bat
git clone https://github.com/RonkyTang/qiguang.git
cd qiguang
start.bat
```

> Sous Windows, vous pouvez également double-cliquer directement sur `start.bat` dans l’Explorateur.

Le script vérifie Docker, construit et démarre les conteneurs `web` et `asr`, attend que leurs contrôles de santé passent au vert, puis ouvre automatiquement **[http://127.0.0.1:8756/](http://127.0.0.1:8756/)**.

<details>
<summary>Commandes de gestion et miroir de modèle personnalisé</summary>

| Action | macOS / Linux | Windows |
| --- | --- | --- |
| Démarrer et ouvrir le navigateur | `./start.sh` | `start.bat` |
| Démarrer sans ouvrir le navigateur | `./start.sh --no-open` | `start.bat --no-open` |
| Vérifier l’état des conteneurs | `./start.sh status` | `start.bat status` |
| Suivre les journaux en direct | `./start.sh logs` | `start.bat logs` |
| Redémarrer les services | `./start.sh restart` | `start.bat restart` |
| Arrêter et nettoyer | `./start.sh stop` | `start.bat stop` |

- **Première construction** : télécharge environ **229 Mo** pour le modèle SenseVoice INT8 depuis Hugging Face, vérifie son empreinte **SHA-256**, puis le met en cache dans les couches Docker.
- **Miroir personnalisé** :
  ```sh
  ./start.sh --mirror "https://votre-miroir.example/model.int8.onnx"
  ```
  ou via la variable d’environnement `SENSEVOICE_MODEL_URL` (l’empreinte SHA-256 doit correspondre à la version fixée).
- **Sécurité et inférence** : `asr` exécute l’inférence CPU sur un réseau Docker interne (`internal: true`, aucun port exposé). Les deux conteneurs fonctionnent en système de fichiers lecture seule, et `web` écoute uniquement sur `127.0.0.1:8756`.

</details>

---

## Expérience principale

### 1. Maison 3D plein écran orientable

- **Navigation fluide** : rotation par glisser/toucher, zoom par molette/pincement, panoramique (`Shift + glisser`), orbite automatique, double-clic pour recentrer et contrôle au clavier.
- **Points de vue multiples** : vue d’ensemble en coupe orthographique, **8 vues intérieures à la première personne** (entrée, cuisine, salon/salle à manger, balcon, coin repas, salle de bain, chambre secondaire, chambre principale) et **plan 2D interactif**.
- **Reflets et météo en direct** : reflets temps réel au sol et dans les miroirs ; la météo de la ville choisie pilote le ciel, les nuages, la pluie/neige et la lumière naturelle selon le lever et le coucher du soleil.

![Vue 3D immersive plein écran](screenshots/immersive.jpg)

### 2. 10 éclairages, 3 rideaux et équipements

- **Éclairage précis** : réglage individuel de 10 circuits lumineux, pilotage par pièce ou allumage/extinction globale en un clic.
- **Rideaux animés physiquement** : rideaux en lin à double pan dans le salon, la chambre principale et la chambre secondaire avec plis réalistes et atténuation de la lumière du jour.
- **Fonctions complètes de simulation** : climatisation du salon (16–30°C), boucle musicale synthétisée localement, rôles Propriétaire / Invité, simulation de panne, visite guidée, relecture d’instantanés et export JSON.

![Contrôles instantanés des appareils](screenshots/controls.png)

![Contrôle des rideaux multi-pièces](screenshots/curtains.jpg)

### 3. Habitant autonome et le chat Cancan

- **Exécution physique** : en mode Acteur par défaut, l’habitant contourne les obstacles du maillage pour actionner physiquement les interrupteurs muraux ou les rideaux, et frappe toujours à la porte de la chambre de sa mère avant d’entrer.
- **10 routines quotidiennes** : boire, dormir, faire la sieste sur le canapé, regarder la télévision, nettoyer, jouer avec Cancan, travailler sur ordinateur, manger, faire la lessive et se préparer devant le miroir.
- **Cancan et clins d’œil** : le chat explore les pièces autorisées, court, saute, dort, se roule sur le dos, joue avec sa pelote et laisse passer l’habitant. Cliquez dessus pour le caresser, lui taper dans la patte ou agiter un plumeau ; les commandes globales d’éclairage ou de rideaux déclenchent des animations complices exclusives.

![Interaction entre l’habitant et Cancan](screenshots/interaction.jpg)

---

### 4. Commandes en langage naturel et paramètres du modèle

- Le bouton des paramètres ouvre un panneau latéral élargi avec une page dédiée au modèle. Saisissez l’URL de base, la clé API et le nom du modèle pour Chat Completions compatible OpenAI, puis testez la connexion.
- La configuration reste enregistrée uniquement dans ce navigateur. Les services de modèles locaux sont pris en charge, sous réserve d’autoriser les requêtes CORS du navigateur.
- Les transcriptions vocales finales et les commandes saisies utilisent le même chemin d’interprétation multilingue, y compris pour les demandes composées. Les réponses sont limitées aux actions simulées connues et passent toujours par les contrôles existants de permissions et d’état. Aucune modification n’est appliquée en cas de configuration absente ou d’échec.

### 5. Persistance de la configuration avec SQLite

- Les préférences du résident et les paramètres du modèle sont enregistrés dans la base SQLite du conteneur web ; `localStorage` n’est pas le stockage principal.
- Docker Compose conserve `/app/data/qiguang.sqlite` dans le volume persistant `qiguang-data`, afin de préserver les paramètres après redémarrage ou mise à jour de l’image.
- Les requêtes du modèle désactivent explicitement le raisonnement avec `reasoning_effort: "none"` et demandent uniquement un JSON contrôlé, sans sortie de raisonnement.

## Exemples de commandes vocales

Cliquez sur l’**orbe lumineux** en bas à droite pour prononcer une commande en mandarin (envoi automatique après une pause), ou utilisez le bouton clavier à côté pour saisir du texte et consulter l’historique.

| Catégorie | Exemples de commandes (mandarin) | Signification |
| --- | --- | --- |
| **Clarification** | `把灯打开` → `次卧` / `打开窗帘` → `主卧` | Allumer la lumière → Chambre 2 / Ouvrir les rideaux → Chambre principale |
| **Référence & variation** | `主卧顶灯调到50%` → `再暗一点` → `关掉它` | Plafonnier chambre principale à 50% → Plus sombre → Éteins-la |
| **Unitaire & maison** | `打开客厅吊灯` · `客餐厅灯带调到40%` · `关闭所有灯` | Allumer suspension salon · Bandeau à 40% · Tout éteindre |
| **Rideaux** | `拉上客厅窗帘` · `关闭主卧窗帘` · `打开所有窗帘` | Fermer rideaux salon · Fermer chambre principale · Ouvrir tous les rideaux |
| **Clim & musique** | `把空调调到二十六度` · `播放轻音乐` · `暂停音乐` | Clim à 26°C · Lancer la musique · Mettre en pause |
| **Lecture seule & garde-fous** | `看看哪些灯亮着` · `查看窗帘状态` · `别关客厅灯` · `取消` | Vérifier les lampes · État des rideaux · Négation rejetée · Annuler |

---

## Guide développeur

<details>
<summary>Structure du projet, compilation et tests</summary>

```text
qiguang/
├── start.sh / start.bat       # Lanceurs Docker tout-en-un
├── compose.yaml / Dockerfile  # Orchestration Docker Compose et passerelle Web
├── src/                       # Sources front-end (zéro dépendance npm)
│   ├── shell.html             # Coquille HTML et politique CSP
│   ├── app/                   # Moteur de règles, machine à états, UI, météo
│   ├── scene/                 # Rendu WebGL 2, optique/audio, rideaux, plan 2D
│   ├── resident/              # Modèle humain, navigation, file d’actions, routines
│   ├── cat/                   # Modèle Cancan, champ de distance, IA, audio synthétisé
│   ├── speech/                # Contrôleur vocal et adaptateurs ASR
│   └── styles/                # Feuilles de style
├── assets/                    # Maillage 3D compressé (model.gz), icônes et textures
├── baker/                     # Chaîne C++17 hors ligne de géométrie et d’éclairage
├── server/                    # Passerelle locale Web / ASR (serve.cjs)
├── scripts/                   # Empaqueteur HTML mono-fichier (build.cjs)
├── dist/                      # Artefact compilé (栖光-实景住宅.html)
├── voice/                     # Service SenseVoice INT8, OpenCC et route ASR
├── tests/                     # 14 suites unitaires + tests navigateur (browser/)
└── docs/                      # README multilingues et captures d’écran
```

Avec Node.js 18+ (aucun `npm install` requis) :

```sh
npm test            # Exécuter les 14 suites de tests unitaires
npm run build       # Reconstruire dist/栖光-实景住宅.html
./start.sh          # Reconstruire et démarrer Docker pour valider l’ensemble
```

</details>

---

## Confidentialité, licence et composants tiers

- **Confidentialité** : la reconnaissance vocale s’exécute exclusivement en mémoire dans le conteneur Docker local, sans envoi ni enregistrement sur disque. En ligne, la météo interroge uniquement [Open-Meteo](https://open-meteo.com/) et [BigDataCloud](https://www.bigdatacloud.com/) avec des coordonnées arrondies à deux décimales.
- **Licence** : distribué sous **Apache License 2.0** (voir [`LICENSE`](../LICENSE)). Les composants tiers (SenseVoice, sherpa-onnx, OpenCC, Vosk, icônes) restent soumis à leurs licences respectives présentes dans leurs dossiers et dans [`LICENSE-icons.txt`](../LICENSE-icons.txt).
- **Contribuer** : consultez [`CONTRIBUTING.md`](../CONTRIBUTING.md).
