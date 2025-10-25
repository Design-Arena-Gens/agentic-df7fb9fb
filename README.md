# UGC Mode AI — Agentic

- Amélioration d’images (upscale, débruitage, lumière, couleurs naturelles)
- Identification basique des vêtements et accessoires (COCO-SSD)
- Génération d’une courte vidéo UGC (MP4) côté client via ffmpeg.wasm

Contraintes respectées: pas de génération ni modification de visages/corps; respect du style et des couleurs d’origine.

Déploiement: `vercel deploy --prod --yes --token $VERCEL_TOKEN --name agentic-df7fb9fb`
