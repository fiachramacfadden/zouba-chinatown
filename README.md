# ZǒuBa 走吧: learn Mandarin by walking real Chinatown, Singapore

**Play it live: https://zouba-xgmag6kwqa-as.a.run.app**

A third-person 3D open world of **real Chinatown, Singapore**. The district itself is built in code: shophouses, streets, Maxwell Food Centre and the landmarks are modelled on OpenStreetMap footprints, measurements and reference photos. Google Photorealistic 3D Tiles fill in the wider city around it. You walk, drive, and order food from hawkers at Maxwell Food Centre, and you do it **out loud, in Mandarin**. Gemini listens, scores your pronunciation, and the hawker answers in character with a spoken reply.

Built for **JustBuildLah with Gemini 4** (Prompt Builders track).

## How it plays

- **WASD** to walk, **Shift** to run, **F** to get into a car, **E** to talk to an NPC or stall, **Tab** for the phone (fast travel, vocab), **C / V / N** for camera, view and map.
- **Hold Space and speak.** Your audio goes to Gemini, which scores pronunciation per word. A 16-LED meter in the top-left card shows the score; 70% passes.
- **Teach before test.** Every word moves through *unseen → taught → practiced → mastered*. You are never quizzed on a word you haven't been taught.
- No text boxes and no webcam: the game uses only voice and the keyboard.

### Your Mandarin is your controller

- You start frozen. Say **走 zǒu** to walk; **跑 pǎo** unlocks running.
- The first stranger teaches you **你好**; every stranger after that tests you on it.
- To get into a car, pick **车** out of 车 / 马 / 东 / 本.
- Bump a pedestrian and they shout **小心!**. You earn a wanted star, and the 警察 stops you until you say **对不起**.
- Wrong answers cost **面子** (face) and get you teased, in kid-friendly Singlish. Right answers earn XP, from *Ang Moh Tourist* up to *Mandarin Boss*, and each level brings faster running, a faster car and cash.
- GTA Vice City-style HUD: a circular map drawn from OpenStreetMap, face/energy/listening bars, a proficiency level, wanted stars, and SUCCESS banners.

### Next
- Gemini 3.5 Transcribe Live, for live captions of what you're saying while you hold Space, biased toward the target word.

## How it uses Gemini

| Feature | Model | Endpoint |
|---|---|---|
| Pronunciation scoring from recorded audio | `gemini-3.8-flash`, thinking off (then `gemini-4-hydrogen`, `gemini-2.5-flash`) | `POST /api/evaluate-speech` |
| In-character hawker and NPC replies | `gemini-3.8-flash`, thinking off (then `gemini-4-hydrogen`, `gemini-2.5-flash`) | `POST /api/npc-chat` |
| Spoken replies (text to speech) | `gemini-3.8-flash-tts` | `POST /api/tts` |
| Real-time voice sessions | `gemini-4-live` | `POST /api/live-token` (ephemeral token; the key never reaches the browser) |

When Gemini is unavailable (out of credit, rate-limited, no key or a rejected key), the game keeps working. The server trips a five-minute circuit breaker, and every Gemini route answers `{ "unavailable": true }` at once. `/api/status` reports `aiAvailable: false`, rechecked with one tiny call at most every five minutes. In the game:

- **Voice:** lines play from the server or device cache if they were voiced before; otherwise they stay silent behind the subtitle. There is never a browser speech-synthesis voice.
- **Speaking:** an attempt is accepted and counts, with a small "Voice check offline" note. No mission waits on the voice check.
- **NPC replies:** people say one friendly line.
- **Live Call:** the phone app is hidden.
- **Postcard and imagine-word:** these routes answer `unavailable`.

`tests/ai_offline_check.mjs` covers all of this against a server started with `GEMINI_API_KEY=invalid`.

The world also uses the Google Maps Platform when a Maps key is set: Photorealistic 3D Tiles for the city beyond the rebuilt district (a world-space mask removes them wherever the game's own streets and buildings stand), plus Static Maps and Street View for the minimap. Without a key the game draws a plain massing skyline instead.

## Architecture

```
browser (Vite + React + three.js)
 ├─ GameEngine.ts      renderer, camera, player, cars, NPCs, input, update loop
 ├─ singaporeWorld.ts  street layer from OSM, a walkable Maxwell Food Centre,
 │                     and a world-space mask that clips the 3D Tiles wherever
 │                     the game's own streets and buildings stand
 ├─ maxwellHall.ts     Maxwell Food Centre rebuilt from reference photos: orange
 │                     steel trusses, zinc roof with skylights, ~80 stalls with
 │                     lightbox signs, tables, queues, cooks and seated diners
 ├─ shophouses.ts      Chinatown shophouses modelled on real OSM footprints and
 │                     reference photos (the district's buildings are not tiles)
 ├─ progression.ts    XP, levels, face, wanted stars, quizzes → gameEvents bus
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
- Surrounding city: Google Photorealistic 3D Tiles (only beyond the rebuilt district).
- PBR textures: Poly Haven (CC0).
- Characters and animations: Microsoft Rocketbox (MIT).

## License

Copyright (c) 2026 Fiachra Ross. All rights reserved. The source is published for viewing only; see [LICENSE](LICENSE). Third-party assets and libraries keep their own licences (see [CREDITS.md](CREDITS.md)).
