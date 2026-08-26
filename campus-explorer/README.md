# LPU Campus Explorer

A single-player 3D walk of **Lovely Professional University**, Phagwara, built in React so new students can learn the campus before they arrive.

Scale is **1 world unit = 1 metre**. The walkable outline is OpenStreetMap way `422435593` (~1.7 km north–south, ~1.1 km east–west). Named landmarks sit on mapped footprints where OSM has them (Uni-Mall, Central Library, the original institutes) and on published LPU gate / block / hostel descriptions elsewhere.

## Run

```bash
cd campus-explorer
npm install
npm run dev
```

Open the printed local URL. Click **Main Gate 1-A** (or another spawn), then click the canvas to look around.

| Control | Action |
| --- | --- |
| WASD / arrows | Walk |
| Shift | Sprint |
| B | Cycle (faster campus hop) |
| Q / E | Turn if mouse is not locked |
| Mouse | Look (click canvas) |
| Space | Jump |
| M | Map and teleport list |
| Esc | Pause |

This is **not multiplayer**. There is no chat, no other players, and no server.

## What you will see

- Main Gate 1-A / 1-B on NH-1 (G.T. Road), reception, Eastern Gate, Western Gate
- Uni-Mall, Mall Roundabout, Gyan Jyoti, Uni-Polis, food kiosks
- Blocks 13–15, 18, 20, 25, 32–34
- Shanti Devi Mittal Auditorium, Open Air Theatre
- Uni-Hospital, Central Library
- Girls hostels GH-1+, boys hostels BH-1–6
- Indoor sports / pool precinct, polytechnic 55–58, agriculture south campus

Finish the **orientation quest** by walking up to the stamped landmarks (or teleport from the map).

## Licence notes

Campus geometry comes from OpenStreetMap and is used under ODbL. LPU names and wayfinding copy are for student orientation, not an official university product.
