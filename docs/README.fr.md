<div align="center">

# Qiguang · 栖光

**Là où la lumière se pose, et où la maison prend vie.**
*Where light settles, and home comes alive.*

Réunissez un appartement WebGL 2 orientable, 10 circuits d’éclairage, 3 rideaux animés, la météo et le cycle jour/nuit en direct, le contrôle **LLM DeepSeek / compatible OpenAI**, la reconnaissance vocale locale **SenseVoice INT8**, la **synthèse vocale neuronale rapide en streaming dans 5 langues (ZH / EN / JA / KO / FR)**, un habitant autonome et son chat **Cancan** dans une seule fenêtre de navigateur.

[![License](https://img.shields.io/badge/License-Apache_2.0-7c6cf0?style=flat-square)](../LICENSE)
[![Docker](https://img.shields.io/badge/Docker-Full_Featured-2496ed?style=flat-square&logo=docker&logoColor=white)](#démarrage-en-un-clic-docker-complet)
[![WebGL 2](https://img.shields.io/badge/Render-WebGL_2-967afa?style=flat-square)](#expérience-principale)
[![ASR](https://img.shields.io/badge/ASR-SenseVoice_INT8-58b89a?style=flat-square)](#commandes-vocales-et-synthèse-en-streaming-5-langues)
[![TTS](https://img.shields.io/badge/TTS-5_Languages_VITS-e08a58?style=flat-square)](#commandes-vocales-et-synthèse-en-streaming-5-langues)

[简体中文](../README.md) · [English](README.en.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · **Français**

<br>

![Aperçu 3D de Qiguang](screenshots/overview.jpg)

</div>

> **Remarque** : Qiguang est un simulateur domotique local qui ne pilote aucun appareil physique par défaut. Les états des équipements, la routine de l’habitant et le comportement du chat sont simulés localement. Toutes les ressources 3D sont des créations originales de l’auteur et ne contiennent aucune donnée personnelle, photo, vidéo ou enregistrement audio réel.

---

## L’histoire de « Qiguang (栖光) »

- **Qi (栖)** évoque le refuge où l’on se pose en paix : un foyer vivant où les rideaux suivent le rythme du jour, où le chat **Cancan** somnole sur le canapé, les lits ou le meuble TV, et où **Miya (小栖)** vous accompagne d’une voix attentive.
- **Guang (光)** désigne à la fois la lumière naturelle en direct sur le balcon et la chaleur des dix circuits d’éclairage : une intelligence discrète qui s’efface derrière la lumière pour ne répondre qu’au bon moment.

> À l’aube, la lumière réelle du dehors effleure d’abord le sol du balcon. Les voilages s’ouvrent doucement, et Cancan saute du lit pour se blottir dans un rayon de soleil sur le canapé. Au crépuscule, quand la pluie s’invite, inutile de fouiller dans des menus froids : il suffit d’appeler *« Salut Miya »* ou *« Hi Miya »* comme on parle à une amie. La suspension du salon réchauffe l’atmosphère, *« Nuit à la fenêtre »* commence à jouer, l’habitant frappe poliment avant d’entrer dans la chambre de sa mère, et interrompt son quotidien pour venir jouer avec Cancan dès que vous le demandez.
>
> **Qiguang est une maison qui respire — là où la lumière se pose, et où la maison prend vie.**

---

## Démarrage en un clic (Docker complet)

Qiguang utilise **exclusivement Docker** afin que toutes les fonctionnalités soient opérationnelles immédiatement : scène WebGL 2 complète, éclairages et rideaux animés, vie autonome de l’habitant et de Cancan, synchronisation météo, **commandes LLM DeepSeek / compatibles OpenAI (stockées dans SQLite)**, reconnaissance vocale locale **SenseVoice INT8** préchauffée en conteneur, et **synthèse vocale neuronale VITS rapide en streaming pour 5 langues (français, chinois, anglais, japonais, coréen)** — sans cloud vocal.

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

Le script vérifie Docker, construit et démarre les trois conteneurs `web` (passerelle + SQLite + proxy SSE LLM), `asr` (SenseVoice INT8) et `tts` (synthèse VITS rapide 5 langues), attend que leurs contrôles de santé passent au vert, puis ouvre automatiquement **[http://127.0.0.1:8756/](http://127.0.0.1:8756/)**.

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

- **Première construction** : télécharge et vérifie par **SHA-256** le modèle ASR multilingue SenseVoice INT8 ainsi que les modèles TTS neuronaux 22,05 kHz pour 5 langues (ZH / EN / JA / KO / FR, environ **580 Mo** au total avec bascule miroir automatique), puis les met en cache dans les couches Docker.
- **Miroir personnalisé** :
  ```sh
  ./start.sh --mirror "https://votre-miroir.example/model.int8.onnx"
  ```
  ou via la variable d’environnement `SENSEVOICE_MODEL_URL` (l’empreinte SHA-256 doit correspondre à la version fixée).
- **Sécurité et inférence** : `asr` et `tts` préchauffent et exécutent l’inférence CPU sur un réseau Docker interne (`internal: true`, aucun port exposé). Les trois conteneurs fonctionnent en lecture seule (la base SQLite réside dans le volume persistant `qiguang-data`), et `web` écoute uniquement sur `127.0.0.1:8756`.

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

### 4. Commandes LLM en langage naturel et persistance SQLite

- Le bouton des paramètres ouvre un panneau latéral élargi avec une page « Configuration du modèle » permettant de connecter **DeepSeek** (ex. `https://api.deepseek.com`, envoi automatique de `thinking: { type: "disabled" }` pour désactiver le mode réflexion) ou toute API **Chat Completions compatible OpenAI**, avec test de connexion en un clic.
- Les préférences de l’habitant, les réglages TTS et la configuration du modèle sont enregistrés dans la base SQLite du conteneur `web` (`/app/data/qiguang.sqlite`, volume persistant `qiguang-data`) et survivent aux redémarrages comme aux mises à jour.
- Toutes les requêtes modèle transitent côté serveur en streaming SSE (aucune configuration CORS navigateur nécessaire, clé API jamais renvoyée au front-end). Les réponses restent strictement limitées aux actions domotiques simulées connues et passent par les contrôles de permissions et d’état existants.

### 5. Assistant « 小栖 / Miya », réveil vocal et synthèse en streaming 5 langues

- **Identité, réveil vocal mains libres et dialogue continu** : l’assistant s’appelle **小栖** en chinois et **Miya** dans toutes les autres langues. Le réveil vocal hors ligne est activé par défaut : dites **`你好 小栖`** ou **`嗨 小栖`** en chinois, et **`Hi Miya`** dans les autres langues (seul ou suivi d’une commande). Lors d’une question de clarification, l’écoute se rouvre automatiquement pour un dialogue continu.
- **Synthèse neuronale naturelle en streaming** : les réponses du modèle arrivent en streaming SSE, sont découpées par propositions naturelles, pré-synthétisées en parallèle et jouées sans coupure via Web Audio avec une latence d’environ 100–200 ms.
- Le conteneur local `tts` embarque des voix neuronales 22,05 kHz de haute qualité et détecte automatiquement **le chinois (Matcha-TTS + Vocos), l’anglais (Piper Amy), le japonais (Piper-Plus Miko + prosodie OpenJTalk), le coréen (Mimic3 KSS) et le français (Piper Siwis)** en inférence CPU 100 % locale.
- Expérience vocale soignée : **interruption instantanée (Barge-in)** par clic sur l’orbe ou touche `Esc`, **atténuation automatique de la musique (Audio Ducking)** pendant la parole, **animation de l’orbe synchronisée à la voix et anneau de veille**, plus écoute d’essai dans les 5 langues et réglages de vitesse/volume.

## Commandes vocales et synthèse en streaming 5 langues

Cliquez sur l’**orbe lumineux** en bas à droite pour parler (envoi automatique après une pause), ou utilisez le bouton clavier à côté pour saisir des commandes en français, chinois, anglais, japonais ou coréen et consulter l’historique.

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
│   ├── speech/                # Contrôleur vocal, adaptateurs ASR, réveil vocal (wake.js) et lecteur TTS (tts.js)
│   └── styles/                # Feuilles de style
├── assets/                    # Maillage 3D compressé (model.gz), icônes et textures
├── baker/                     # Chaîne C++17 hors ligne de géométrie et d’éclairage
├── server/                    # Passerelle locale Web / SQLite / proxy SSE LLM / voix
├── scripts/                   # Empaqueteur HTML mono-fichier (build.cjs)
├── dist/                      # Artefact compilé (栖光-实景住宅.html)
├── voice/                     # ASR SenseVoice (sensevoice/), TTS VITS 5 langues (tts/), OpenCC et routes
├── tests/                     # 16 suites unitaires + tests navigateur (browser/)
└── docs/                      # README multilingues et captures d’écran
```

Avec Node.js 18+ (aucun `npm install` requis) :

```sh
npm test            # Exécuter les 16 suites de tests unitaires
npm run build       # Reconstruire dist/栖光-实景住宅.html
./start.sh          # Reconstruire et démarrer Docker pour valider l’ensemble
```

</details>

---

## Confidentialité, licence et composants tiers

- **Confidentialité** : la reconnaissance vocale s’exécute exclusivement en mémoire dans le conteneur Docker local, sans envoi ni enregistrement sur disque. En ligne, la météo interroge uniquement [Open-Meteo](https://open-meteo.com/) et [BigDataCloud](https://www.bigdatacloud.com/) avec des coordonnées arrondies à deux décimales.
- **Licence** : distribué sous **Apache License 2.0** (voir [`LICENSE`](../LICENSE)). Les composants tiers (SenseVoice, sherpa-onnx, OpenCC, Vosk, icônes) restent soumis à leurs licences respectives présentes dans leurs dossiers et dans [`LICENSE-icons.txt`](../LICENSE-icons.txt).
- **Contribuer** : consultez [`CONTRIBUTING.md`](../CONTRIBUTING.md).
