# ZǒuBa 走吧: 3-minute demo script

Record at 1280×800 or larger. Open the live URL and wait about 10 seconds for the 3D city to stream in before you start recording.

---

**0:00–0:12 · Hook (who it's for, what they get)**
*On screen:* you're standing on South Bridge Road with real Chinatown behind you. Start walking.
> "If you live in Singapore and want to speak Mandarin with your hawker auntie, ZǒuBa drops you into the real Chinatown, built from Google's 3D map, and you learn by talking out loud."

**0:12–0:30 · Your Mandarin is your controller**
*On screen:* the game opens frozen. Press W and nothing happens. Hold **Space** and say **走**. The meter fills past 70%, **SUCCESS** appears, and you can walk.
> "You can't even move until you speak. Gemini scores my 走, and I need 70% or better. Below that, I say it again."

**0:12–0:35 · It's the real place**
*On screen:* walk past the shophouses and turn toward the Buddha Tooth Relic Temple. Press **Tab** → Fast travel → **Maxwell Food Centre Front Steps**, then walk up the steps into the hall.
> "These are the real streets, from Google Photorealistic 3D Tiles. Maxwell Food Centre is hand-built so you can walk inside: the queue at Tian Xian, uncles at the tables, the fans."

**0:35–1:35 · The core loop (where Gemini does the work)**
*On screen:* walk up to **Tian Xian Hainanese Chicken Rice** and press **E**. The top-left card teaches 鸡饭 *jī fàn*. Click the speaker to hear it (Gemini TTS).
> "First it teaches me the word, with tones. Gemini text-to-speech says it."

*Hold **Space** and say "鸡饭". The LED meter fills.*
> "I hold Space and say it. Gemini 4 listens to my actual audio and scores my pronunciation. Over 70% passes."

*Say "我要鸡饭" (wǒ yào jī fàn). The auntie answers.*
> "Then I order. The hawker is Gemini 4 in character: she answers in Singapore-style Mandarin, 'Hǎo la! 鸡饭马上来!', and it's spoken back to me."

**1:35–2:10 · Teach before test**
*On screen:* open the phone (**Tab**) and show the words moving from *taught* to *practiced* to *mastered*.
> "It never quizzes you on a word it hasn't taught you. Every word you practise here comes back later, in a different place, with different people."

**2:10–2:40 · Wow moment: GTA Chinatown**
*On screen:* walk out, press **F** at a car, and drive down South Bridge Road past the shophouses and the temple.
> "And because it's a game, you can just go: drive through Chinatown, stop anywhere, and talk to anyone."

**2:40–3:00 · Close**
*On screen:* pull up at another stall or NPC and press **E**.
> "ZǒuBa: real Singapore, real conversations, Gemini scoring every word you say. It's live on Cloud Run now. 走吧, let's go."

---

**What to say if a judge asks where Gemini helps:**
- Gemini 4 scores pronunciation from your raw audio (`/api/evaluate-speech`).
- Gemini 4 plays every hawker and local, in character (`/api/npc-chat`).
- Gemini TTS speaks every word and reply (`/api/tts`).
- Gemini Live handles real-time voice sessions, using ephemeral tokens so the API key never reaches the browser (`/api/live-token`).

**A hard part that works:** Google's 3D Tiles are a single photogrammetry mesh, so the roads come out melted, the parked cars are blobs, and Maxwell's roof is sealed shut. A world-space mask built from OpenStreetMap is sampled in the tile shader to cut those parts out, so clean game roads and a walk-in Maxwell show through while the real buildings stay.
