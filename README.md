# ZǒuBa 走吧: learn Mandarin by walking real Chinatown, Singapore

**Play it live: https://zouba-xgmag6kwqa-as.a.run.app**

A third-person 3D open world of **real Chinatown, Singapore**. The district itself is built in code: shophouses, streets, Maxwell Food Centre and the landmarks are modelled on OpenStreetMap footprints, measurements and reference photos. Google Photorealistic 3D Tiles fill in the wider city around it. You walk, drive, and order food from hawkers at Maxwell Food Centre, and you do it **out loud, in Mandarin**. Gemini listens and scores your pronunciation, and the people you talk to answer out loud in a Gemini TTS voice.

Built for **JustBuildLah with Gemini 4** (Prompt Builders track).

## How it plays

- **WASD** to walk, **Shift** to run, **F** to get into or out of a car, **E** to talk to someone or order at a stall, **H** to shake hands, **Tab** for the phone (fast travel, your words, 黄老师), **V** to change the camera, **N** for day and night, **?** for all the controls.
- **Hold Space and speak.** Your recording goes to Gemini, which scores it syllable by syllable, with a pitch check for the tones. The score shows on a meter on the word card above your character; 70% passes. At a hawker counter you hold **T** to say your order.
- **Teach before test.** Every word moves through *unseen → taught → practiced → mastered*. You are never quizzed on a word you haven't been taught.
- No text boxes and no webcam: the game uses only voice, the mouse and the keyboard.

### Your Mandarin is your controller

- You start frozen. 黄老师 (Mdm Ng, your teacher) calls, says 走, and asks you to say it: hold Space and say **走 zǒu** to walk. The first time you hold Shift, **跑 pǎo** unlocks running the same way. If there is no microphone, the voice check is offline or rate-limited, or you miss three times, the card offers "Press Enter to walk anyway" (or run). Returning players who already learned 走 start free.
- 黄老师 gives short lessons (上课) in person at her Maxwell table or by phone, plus a walking tour and errands.
- The first stranger you talk to teaches you **你好**; every stranger after that tests you on it.
- To get into a car for the first time, pick **车** out of 车 / 马 / 东 / 本.
- Bump a pedestrian and they shout **小心!**, and you get a police-alert star. If the police catch you, a **对不起** question decides between a warning with a small fine and an impounded car.
- Wrong answers cost **面子** (face) and get you teased, in kid-friendly Singlish. Right answers earn XP, from *Ang Moh Tourist* up to *Mandarin Boss*, and each level brings faster running, a faster car and cash.
- The HUD is kept small: a round minimap drawn from OpenStreetMap, the clock, police-alert stars, the current objective, and banners for results.

## How it uses Gemini

| Feature | Model | Endpoint |
|---|---|---|
| Pronunciation scoring from recorded audio | `gemini-3.8-flash`, thinking off (then `gemini-4-hydrogen`, `gemini-2.5-flash`) | `POST /api/evaluate-speech` |
| In-character hawker and NPC replies | `gemini-3.8-flash`, thinking off (then `gemini-4-hydrogen`, `gemini-2.5-flash`) | `POST /api/npc-chat` |
| The game's voice (text to speech) | `gemini-3.8-flash-tts` (then `gemini-3.8-flash-lite-tts`, `gemini-2.5-flash-preview-tts`) | `POST /api/tts` |
| Real-time voice sessions | `gemini-4-live` | `POST /api/live-token` (ephemeral token; the key never reaches the browser) |

Gemini TTS is the game's voice. It speaks by itself, one line at a time: 黄老师's opening and 走, each new word as it is taught, the model line before you are asked to repeat it, and every character's reply (strangers, hawkers taking your order, people in lessons). Ambient shouts, toasts and quiz options stay silent; you can replay any of them with a click or L. Clips are cached on the server and on the device, so a line is generated once. Setting audio to off silences all of it.

When Gemini is unavailable (out of credit, rate-limited, no key or a rejected key), the game keeps working. The server trips a five-minute circuit breaker, and every Gemini route answers `{ "unavailable": true }` at once. `/api/status` reports `aiAvailable: false`, rechecked with one tiny call at most every five minutes. In the game:

- **Voice:** lines play from the server or device cache if they were voiced before; otherwise they stay silent behind the subtitle. There is never a browser speech-synthesis voice.
- **Speaking:** an attempt is accepted and counts, with a small "Voice check offline" note. No mission waits on the voice check. The 走 and 跑 cards offer "Press Enter to walk anyway" instead.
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
