# Beach Mafia

A 3D isometric beachfront business and crime-syndicate simulator. TypeScript, Vite and Three.js (WebGL2). All models, textures, shaders and sounds are generated in code.

    npm install
    npm run dev

`npm run build` type-checks and writes a static build to `dist/`.

| Control | Action |
| --- | --- |
| WASD or right-drag | Move the camera |
| Mouse wheel | Zoom |
| Q / E | Rotate the view |
| R | Rotate the building being placed |
| B | Take the wheel or dock the speedboat |
| Space, 1, 2 | Pause, normal speed, double speed |
| M, Esc | Mute, cancel |

## Expansion systems

Optional systems live in `src/features/` and are registered in `src/features/index.ts`: businesses, weather, beach events, boats, sea jobs, wildlife, crew, black market, gang war, missions, side jobs, skills and statistics.

Saves use the browser's local storage: three slots plus an autosave at 06:00 each game day.
