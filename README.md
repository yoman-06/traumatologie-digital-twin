# Traumatologie Digital Twin

Digital twin 3D du projet **ORTHOALIGN AI** : salle d'intervention, maquette hexapode, caméra/YOLO et couplage avec les workflows de mesure et de correction.

## Aperçu

- Vue d'ensemble : la salle opératoire 3D est affichée dans les deux modes.
- **Simulation** : `Focus écran` bascule sur la maquette 3D ; les os et le mécanisme s'alignent pendant la session.
- **Démo** : `Focus écran` ouvre la caméra et la segmentation sur l'écran mural.
- L'écran mural affiche l'image de la maquette en vue d'ensemble.
- Le pied de page expose les statuts `SESSION STATUS`, `ACQUISITION STATUS` et `PLAN DE RÉALIGNEMENT` reçus des workflows.

![Vue d'ensemble de la salle](docs/screenshots/simulation-overview-room.png)

![Focus maquette](docs/screenshots/simulation-focus-maquette.png)

## Stack

- React 19, Vite 7, TypeScript, Three.js, roslib
- Serveur caméra Python/Flask : `server.py`
- Modèle YOLO : `best.pt`
- Modèles 3D : `public/models/`
- Image de l'écran mural : `public/images/maquette-screen.png`

## Prérequis

- Node.js 20+ (22 recommandé)
- Python 3.11 pour le serveur caméra de démonstration
- ROS 2 Jazzy + le workspace backend [orthoalign-ai](https://github.com/yoman-06/orthoalign-ai) pour le gateway, les mesures et les workflows

Le twin se connecte par défaut à :
- Rosbridge : `ws://localhost:9090`
- Gateway HTTP : `http://localhost:8000`
- Serveur caméra : `http://localhost:5000`

## Lancer le twin

```bash
npm install
npm run dev
```

Pour le mode production, construire puis servir `dist/` :

```bash
npm run build
python3 -m http.server 8080 --directory dist
```

Le twin est alors disponible sur http://localhost:8080/.

## Mode Démo (caméra + segmentation)

Démarrer le serveur caméra sur le poste disposant de la webcam :

```bash
python server.py
```

Dépendances Python : `flask`, `flask-cors`, `opencv-python`, `numpy`, `ultralytics`, `torch`, `psutil`.

## Backend et workflows

Ce dépôt contient l'interface du digital twin. Le gateway ROS 2, les calculs M3/M3T/M4, les services d'acquisition et les webhooks F-Automation sont dans le dépôt backend [orthoalign-ai](https://github.com/yoman-06/orthoalign-ai). Sans ce backend, la salle et la maquette s'affichent mais les sessions et les statuts workflow ne sont pas alimentés.

## Validation

```bash
npm run build
```

Le serveur caméra nécessite une webcam accessible sur le poste Windows.
