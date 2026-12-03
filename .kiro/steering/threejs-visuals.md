# Vivisect Visual & 3D Scene Steering Rules

1. **Brand & Typography:** No extra icon logo. The uppercase `VIVISECT` wordmark (`Not Beast` / condensed display face) IS the logo.

2. **Colors come from the theme system (`src/themes.ts`).** Never hardcode hex values in components or scene code. Read them from `useSettings().theme`.
   - 4 themes (`ThemeId`): `midnight` (Midnight Lab, default), `bloodmoon`, `graveyard`, `toxic`.
   - Semantic roles on `Theme`: `healthy`, `healed`, `warning`, `error`, `accent`, plus scene colors (`sky`, `fog`, `fogDensity`, `ground`, `grid`, `skyline`, `ambient`, `keyLight`, `rimLight`, `moon`, `moonGlow`, `fireflies`).
   - Use roles by meaning: `healthy`/`healed` for intact or passing, `warning` for risk and active pulses, `error` for crashes and fracture veins, `accent` for CTAs and playhead. The CSS variable `--vv-accent` mirrors `accent`.
   - To add a theme, extend `ThemeId` and `THEMES` with every field of `Theme`.
   - `midnight` keeps the original Pantone palette (Tap Shoe `#171819`, Sage `#8B956E`, Firecracker `#FF6B42`, Pureed Pumpkin `#D64218`). Other themes may deviate, but must keep healthy, warning and error clearly distinguishable.

3. **Building styles (`BuildingStyle` in `src/themes.ts`, listed in `BUILDING_STYLES`):** `cyber` (Cyber Tower), `gothic` (Gothic Spire), `manor` (Haunted Manor). The user's choice applies to all buildings in the Code Lab and the Race case. A new building feature must render correctly in all 3 styles.

4. **Meaningful 3D metaphors:**
   - Each function or file is a building. Height and illumination reflect traffic and health. Crashes fracture and collapse it.
   - Flowing conduit particles are active requests (`req_A`, `req_B`).
   - `Kiro-Lantern` pumpkin plus volumetric fuel trail shows execution continuity. Fuel drains on divergence. The pumpkin winks and sleeps once test-verified healing completes.

5. **Settings (`src/settings.tsx`, `useSettings()`, persisted in localStorage key `vivisect.settings.v1`):** `themeId`, `buildingStyle`, `sound`, `spiders`, `reducedMotion`, `lang`. Every visual and audio feature must respect them:
   - `sound` off: no audio. Play sounds only through `audio/sfx.ts`, which unlocks after a user gesture.
   - `spiders` off: hide the spider cursor and spider decorations (`SpiderCursor.tsx`).
   - `reducedMotion` on: disable camera shake, rapid tremor, and continuous particle motion.
   - `lang`: all text goes through `t()` (see `i18n.md`).

6. **Accessibility:** Always expose a Legend overlay and the Reduced Motion setting. Do not rely on color alone to tell healthy, risky and collapsed states apart.
