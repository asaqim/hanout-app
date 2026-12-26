// Hanout Dyal Dar — application de gestion de stock maison.
// Ce serveur sert l'application (dossier public/) ET les routes IA (Groq),
// le tout dans un seul projet déployé sur Railway. La clé API Groq reste
// côté serveur (variable d'environnement), jamais dans le navigateur.

const express = require('express');
const multer = require('multer');
const FormData = require('form-data');
const path = require('path');
// node-fetch (plutôt que le "fetch" global) pour fonctionner quelle que soit
// la version de Node choisie par Railway.
const fetch = require('node-fetch');

const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });

const PORT = process.env.PORT || 3000;
const GROQ_API_KEY = process.env.GROQ_API_KEY || '';
// llama-3.2-11b-vision-preview a été retiré par Groq (décembre 2026) ;
// qwen/qwen3.8-27b est le modèle de vision confirmé disponible pour cette clé API
// (vérifié via /api/models ci-dessous).
const GROQ_VISION_MODEL = process.env.GROQ_VISION_MODEL || 'qwen/qwen3.8-27b';
const GROQ_WHISPER_MODEL = process.env.GROQ_WHISPER_MODEL || 'whisper-large-v3';

app.use(express.json({ limit: '15mb' }));

/* ===== Analyse d'image (ticket / liste manuscrite) via Groq Vision ===== */
app.post('/api/vision', async (req, res) => {
  try {
    if (!GROQ_API_KEY) {
      return res.status(500).json({ error: "GROQ_API_KEY n'est pas configurée sur le serveur (variable Railway)." });
    }
    const { dataUrl, prompt } = req.body || {};
    if (!dataUrl) return res.status(400).json({ error: 'dataUrl manquant' });

    const groqResp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + GROQ_API_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: GROQ_VISION_MODEL,
        temperature: 0.1,
        max_tokens: 1024,
        messages: [{
          role: 'user',
          content: [
            { type: 'text', text: prompt || "Décris le contenu de cette image." },
            { type: 'image_url', image_url: { url: dataUrl } }
          ]
        }]
      })
    });

    const data = await groqResp.json();
    if (!groqResp.ok) return res.status(groqResp.status).json(data);
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

/* ===== Transcription audio (dictée vocale) via Groq Whisper ===== */
app.post('/api/transcribe', upload.single('file'), async (req, res) => {
  try {
    if (!GROQ_API_KEY) {
      return res.status(500).json({ error: "GROQ_API_KEY n'est pas configurée sur le serveur (variable Railway)." });
    }
    if (!req.file) return res.status(400).json({ error: 'Fichier audio manquant' });

    const form = new FormData();
    form.append('file', req.file.buffer, { filename: 'dictee.webm', contentType: req.file.mimetype });
    form.append('model', GROQ_WHISPER_MODEL);
    form.append('response_format', 'json');

    const groqResp = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + GROQ_API_KEY,
        ...form.getHeaders()
      },
      body: form
    });

    const data = await groqResp.json();
    if (!groqResp.ok) return res.status(groqResp.status).json(data);
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

/* ===== Statut (utile pour vérifier que la clé est bien configurée) ===== */
app.get('/api/status', (req, res) => {
  res.json({ status: 'ok', groq_key_configured: Boolean(GROQ_API_KEY) });
});

/* ===== Diagnostic : liste les modèles réellement disponibles pour cette clé API Groq =====
   Ouvrez https://<votre-app-railway>/api/models dans le navigateur pour voir la liste exacte
   (utile car les noms de modèles Groq changent souvent). */
app.get('/api/models', async (req, res) => {
  try {
    if (!GROQ_API_KEY) {
      return res.status(500).json({ error: "GROQ_API_KEY n'est pas configurée sur le serveur (variable Railway)." });
    }
    const groqResp = await fetch('https://api.groq.com/openai/v1/models', {
      headers: { Authorization: 'Bearer ' + GROQ_API_KEY }
    });
    const data = await groqResp.json();
    if (!groqResp.ok) return res.status(groqResp.status).json(data);
    const ids = (data.data || []).map(m => m.id).sort();
    res.json({ count: ids.length, model_ids: ids });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

/* ===== Sert la page principale =====
   Si public/index.html existe (cas du zip fourni directement), on le sert tel quel.
   Sinon (cas du dépôt GitHub), la page a été scindée en deux fragments
   (public/index.part1.html + part2.html) pour contourner une limite de taille
   par fichier lors du dépôt via l'API GitHub ; on les recolle bout à bout,
   octet pour octet, avant l'envoi. */
const fs = require('fs');
app.get(['/', '/index.html'], (req, res) => {
  try {
    const fullPath = path.join(__dirname, 'public', 'index.html');
    if (fs.existsSync(fullPath)) {
      res.set('Content-Type', 'text/html; charset=utf-8');
      return res.send(fs.readFileSync(fullPath));
    }
    const p1 = fs.readFileSync(path.join(__dirname, 'public', 'index.part1.html'));
    const p2 = fs.readFileSync(path.join(__dirname, 'public', 'index.part2.html'));
    res.set('Content-Type', 'text/html; charset=utf-8');
    res.send(Buffer.concat([p1, p2]));
  } catch (err) {
    console.error(err);
    res.status(500).send('Erreur de chargement de la page.');
  }
});

/* ===== Sert les autres fichiers statiques du dossier public/ (manifest, sw.js, icônes) ===== */
app.use(express.static(path.join(__dirname, 'public')));

app.listen(PORT, () => {
  console.log(`Hanout Dyal Dar démarré sur le port ${PORT}`);
  console.log(`Clé GROQ_API_KEY configurée : ${GROQ_API_KEY ? 'oui' : 'NON — à définir dans les variables Railway'}`);
});
