# ARCHITECTURE — Air-drag simulator (Vật lí 10, KNTT Bài 10 & 19)

Vanilla ES modules, no build. Serve over HTTP (GitHub Pages); `file://` blocks modules. All paths relative.

| File | Responsibility | Main exports / notes |
|---|---|---|
| `index.html` | DOM skeleton only (sidebar, stage canvas `#cv`, graph card `#gc`, fullscreen button/dialog) | loads `./css/styles.css`, `./js/main.js` |
| `css/styles.css` | All styles: 3-column grid, glass cards, `@media (max-height:500px)` drawer for Android landscape, `color-scheme: light only` | CSS vars at top (`--sbw`, `--gw`, colors) |
| `js/config.js` | **Every number, color, default, label threshold.** Edit here first. | `G RHO DT TAU_OPEN CD_CANOPY CDA_CRATE SPEED SLOW WIND C OBJ DEFAULTS LAND`, helpers `fmt fmtV fmtF clamp hash vghOf` |
| `js/physics.js` | Drag model `m dv/dt = mg − ½ρC_DA(t)v²`, piecewise analytic step (tanh/log), parachute opening `u³`, ground hit by bisection, Float64Array recording | `build() step() forces() cdaAt() deploy()` |
| `js/renderer.js` | Canvas 2D stage: sky, clouds, camera follow, crate + canopy (3-phase open, fold on landing), 4 mode-2 objects, landing squash + dust, force vectors (1:1 up to 1.5P, log-compressed above), altitude ruler, pause notes, rich text with vector arrows | `drawStage() animating() fit() rich() richW()` |
| `js/graph.js` | v(t)/F(t)/a(t) chart, idle range per mode, reference lines (gt, v_gh, P, g), pins (max 2), zoom | `drawGraph() legendHTML() pin() setBig()` |
| `js/audio.js` | Optional SFX (off by default): wind noise ∝ v, parachute pop. No music. | `sfxInit() sfxWind() sfxPop()` |
| `js/main.js` | State `S` (= `DEFAULTS` + runtime), UI sync `ui()`, event binding, keys (Space, B, Esc), fullscreen, fixed-step rAF loop | `export const S` |

Data flow: UI event → mutate `S` → `build()`/`ui()` → loop: `step()` × n (DT = 1/120 s, frameDt ≤ 0.05 s) → `drawStage()` + `drawGraph()` when `S.dirty || animating()`.

Lane object (physics.js `mkLane`): `{kind, m, cda1, cda2|null, autoH?, h0, h, v, Fc, a, deployT, deployH, landed, tLand, vLand, landWall, color, title, legend, rec{n,t,v,f,a}}`.

Rules that must survive edits:
- Vietnamese decimal comma via `fmt*`; vector symbols via `rich()` tokens `@P @Fc @Fhl @a` (arrow) and `#Fc #vgh…` (subscript only).
- Every canvas region is drawn inside `ctx.save(); ctx.rect(); ctx.clip()` — never cover overflow with white rectangles (Cốc Cốc Force Dark).
- No grids on the sky, no gamification, no background music, no long help popups.
- Modules import `S` from `main.js` (circular import, safe because `S` is only read inside functions).
- Deploy: push to `main` → `.github/workflows/pages.yml` publishes the repo root.
