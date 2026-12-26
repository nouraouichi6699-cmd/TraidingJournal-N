# Landing page mockups

Pictures for planning the public landing page. Not part of the app build.

- `index.html`: all mockups in one page. Open `index.html?v=N` from a local server started at the repo root (it loads images from `../../public/`):
  - `v=8`: hero, the MIZAN black hole (approved).
  - `v=10&k=1..4`: stacked feature cards, version 2 (Challenges, Advisor, News, Calendar), one picture per scroll step.
  - `v=1..7`, `v=9`: earlier ideas, kept for reference.
- `shots/`: the latest pictures sent to Nour.
- `zoom-*.jpg`, `real-*.jpg`: screenshots of the real app pages with invented data, cropped for the cards.
- `tools/page-shots.py`: takes those screenshots (dev server on 127.0.0.1:5199, invented account from `data.json`, demo news and calendar from `demo.json`, written by `demo-data.py`).

No real account data. The news headlines are invented and marked "MIZAN demo".
