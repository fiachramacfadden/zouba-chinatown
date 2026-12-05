# ZǒuBa 走吧: learn Mandarin by walking real Chinatown, Singapore

A third-person 3D open world of **real Chinatown, Singapore**, built on Google Photorealistic 3D Tiles and OpenStreetMap data. You walk, drive, and order food from hawkers at Maxwell Food Centre, and you do it **out loud, in Mandarin**. Gemini listens, scores your pronunciation, and the hawker answers in character with a spoken reply.

Built for **JustBuildLah with Gemini 4** (Prompt Builders track).

## How it plays

- **WASD** to walk, **Shift** to run, **F** to get into a car, **E** to talk to an NPC or stall, **Tab** for the phone (fast travel, vocab), **C / V / N** for camera, view and map.
- **Hold Space and speak.** Your audio goes to Gemini, which scores pronunciation per word. A 16-LED meter in the top-left card shows the score; 65% passes.
- **Teach before test.** Every word moves through *unseen → taught → practiced → mastered*. You are never quizzed on a word you haven't been taught.
- No text boxes and no webcam: the game uses only voice and the keyboard.

## How it uses Gemini

| Feature | Model | Endpoint |
|---|---|---|
| Pronunciation scoring from recorded audio | `gemini-4-neon` | `POST /api/evaluate-speech` |
| In-character hawker and NPC replies | `gemini-4-neon` | `POST /api/npc-chat` |
| Spoken replies (text to speech) | `gemini-3.8-flash-tts` | `POST /api/tts` |
| Real-time voice sessions | `gemini-4-live` | `GET /api/live-token` (ephemeral token; the key never reaches the browser) |

The world also uses the Google Maps Platform: Photorealistic 3D Tiles for the buildings, plus Static Maps and Street View for the minimap.

## Architecture

```
browser (Vite + React + three.js)
 ├─ GameEngine.ts      renderer, camera, player, cars, NPCs, input, update loop
 ├─ singaporeWorld.ts  street layer from OSM, a walkable Maxwell Food Centre,
 │                     and a world-space mask that clips melted photogrammetry
 │                     roads and the sealed Maxwell roof out of the 3D Tiles
 ├─ maxwellHall.ts     Maxwell Food Centre rebuilt from reference photos: orange
 │                     steel trusses, zinc roof with skylights, ~80 stalls with
 │                     lightbox signs, tables, queues, cooks and seated diners
 ├─ shophouses.ts      GTA-style Chinatown shophouses drawn on real OSM
 │                     footprints, replacing the blurry photogrammetry up close
 ├─ chinatownGps.ts    GPS ↔ local metres (origin 1.28098, 103.84452)
 └─ App.tsx + components/  HUD: top-left card, radar, phone, speedometer
        │
        ▼
Express server (server/index.ts): serves dist/ and proxies every Gemini and Maps
call, so API keys stay on the server.
```

## Run it locally

```bash
cp .env.example .env    # add GEMINI_API_KEY and GOOGLE_MAPS_API_KEY
npm install
npm run build
npm start               # http://localhost:8080
```

For development with hot reload, use `npm run dev`.

## Deploy to Cloud Run

```bash
gcloud run deploy zouba --source . --region asia-southeast1 --allow-unauthenticated \
  --set-env-vars GEMINI_API_KEY=...,GOOGLE_MAPS_API_KEY=...
```

## Credits

- Map data © OpenStreetMap contributors (ODbL).
- 3D buildings: Google Photorealistic 3D Tiles.
- PBR textures: Poly Haven (CC0).
- Characters and animations: Ready Player Me.

## License

MIT. See [LICENSE](LICENSE).
