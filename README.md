# Hunter — Version Two

**[Play live on Cloudflare Workers](https://hunter.aashrithganesh-yammanoori.workers.dev)**

Based on the original **Hunter**, created by [Jcube101](https://github.com/Jcube101/hunter). [Play the original game](https://hunter.job-joseph.com).

In this edition, hunt a school of fish through a fractured seabed or enable Boat pursuit to dodge nets, spear lanes, and bait traps. Fish remember where they were caught, and the boat learns recurring routes. Learning is saved every five seconds during play, when leaving the page, and at the end of a round. Use the same browser and game address to keep your history. Clearing site data resets it.

---

## Features

- 🎯 Emergent Boids AI — the school flees, regroups, and corners itself; no scripted difficulty
- 📱 Mobile + desktop — virtual joystick and mouse, with fullscreen + landscape lock; installable PWA
- 🔊 Audio — underwater ambience plus catch, game-over, and new-best cues, with a sound toggle
- 🏆 Global leaderboards — Easy / Normal / Hardcore × desktop / mobile, opt-in top-10 submit (FastAPI + SQLite)
- ⏱️ 60-second runs with a locally-saved personal best per difficulty

---

## Docs

| File | What's in it |
|---|---|
| [GDD.md](GDD.md) | Game design: rules, mechanics, tuning parameters |
| [SPEC.md](SPEC.md) | Tech stack, architecture, API contracts, data model, infra |
| [DESIGN.md](DESIGN.md) | Visual design system: tokens, layout, sprites, motion, copy voice |
| [LEARNINGS.md](LEARNINGS.md) | Hard problems hit while building it, root causes, and fixes |
| [ROADMAP.md](ROADMAP.md) | Shipped, planned, and the open mobile backlog |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Coding conventions |

---

## Tech Stack

- **Frontend** — React 18 + Vite 6 for the UI shells (start, end, pause, HUD), with the entire game simulation running on a raw HTML Canvas at 60fps. React renders the canvas once and hands it off; the game loop never triggers a re-render. Tailwind CSS 4 styles the UI screens.
- **Backend** — FastAPI (Python 3.11) serving both the static frontend build and a small leaderboard API, backed by SQLite. Hosted on a Raspberry Pi behind a Cloudflare Tunnel — no Nginx, no external host.
- **AI** — There is no model and no scripting. The "opponent" is the [Boids](https://en.wikipedia.org/wiki/Boids) flocking algorithm: each fish follows four simple local rules (separation, alignment, cohesion, and flee), and intelligent group behavior emerges on its own.

---

## Running Locally

### Frontend (dev server)

```bash
cd frontend
npm install
npm run dev        # Vite dev server at localhost:5173
```

The Vite dev server proxies `/api` → `localhost:8013`, so run the backend alongside it.

### Backend (API + static serving)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8013
```

In production the frontend is served from the same origin as the API, so no `VITE_API_URL` is needed.

---

## Deploying to the Pi

Hunter runs as a `systemd` service (`hunter`) on the Pi, with FastAPI serving the built frontend as static files. A Cloudflare Tunnel routes `hunter.job-joseph.com` → `localhost:8013`.

**First deploy only:**

```bash
cd ~/projects/hunter/backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
sudo cp /home/jcube/projects/hunter/backend/hunter.service /etc/systemd/system/hunter.service
sudo systemctl daemon-reload
sudo systemctl enable hunter
sudo systemctl start hunter
```

**After a frontend change:**

```bash
cd ~/projects/hunter/frontend
npm run build
sudo systemctl restart hunter
```

**After a backend change:**

```bash
sudo systemctl restart hunter
```

**Verify:**

```bash
sudo systemctl status hunter
curl https://hunter.job-joseph.com/api/leaderboard
curl -s https://hunter.job-joseph.com | grep "<title>"
```

---

## License

MIT
