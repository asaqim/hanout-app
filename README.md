# Hanout Dyal Dar

Application de gestion de stock maison (approvisionnement, consommation, dictée vocale,
scan OCR/IA de tickets). Tout est réuni dans **un seul projet** : l'application et le
serveur qui garde la clé API Groq en sécurité.

## Déploiement sur Railway (un seul projet)

1. Créez un dépôt GitHub et poussez-y tous ces fichiers (dossier `public/` inclus).
2. Sur [railway.app](https://railway.app) : **New Project → Deploy from GitHub repo**
   → sélectionnez ce dépôt.
3. Railway détecte Node.js et installe tout automatiquement.
4. Onglet **Variables** du service → ajoutez :
   - `GROQ_API_KEY` = votre clé (gratuite sur [console.groq.com](https://console.groq.com))
   - (optionnel) `GROQ_VISION_MODEL`, `GROQ_WHISPER_MODEL`
5. Onglet **Settings → Networking → Generate Domain** pour obtenir votre adresse publique,
   par exemple `https://hanout-dyal-dar-production.up.railway.app`.
6. Ouvrez cette adresse : l'application complète s'affiche directement, prête à l'emploi —
   plus besoin de coller d'URL nulle part, tout est sur le même serveur.

## Test en local (optionnel)

```bash
npm install
cp .env.example .env   # puis éditez .env avec votre vraie clé
npm start
```

Ouvrez `http://localhost:3000`.

## Structure

- `server.js` — sert l'application et relaie les appels IA (Groq) en gardant la clé secrète
- `public/` — l'application elle-même (HTML, manifest PWA, icônes)
- `package.json` — dépendances
