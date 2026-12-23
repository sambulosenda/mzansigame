# Cape Town life game (working title)

Milestone 1 of the PRD: a walkable Long Street in the browser, built from real map data at true scale.

## Run it

```sh
npm install
npm run dev      # http://localhost:5173
npm test
npm run build    # static files in dist/, works from any folder
```

WASD or arrows to walk, Shift to run, drag to look. On a phone, use the thumb joystick.
`#view-1` to `#view-10` open the fixed viewpoints with no controls, for screenshots and the recognition test (`src/viewpoints.ts`).

## How the city is made

| Step | Command | What it does |
| --- | --- | --- |
| Fetch | `npm run city:fetch` | Downloads the area's raw map data to `data/raw` (about 600 MB, not committed) |
| Build | `npm run city:build` | Turns it into the small files in `public/city` (committed) |

The area is set in `pipeline/area.ts`. Behind a proxy, run fetch with `NODE_USE_ENV_PROXY=1`.

`pipeline/buildings.ts` is the only file that knows where building shapes and heights come from. To use the City of Cape Town's own footprints, return the same `SourceBuilding` list from their data.

## How accurate it is

- Streets and building outlines are OpenStreetMap's, placed to within a few centimetres of their mapped position.
- **Most building heights are estimates.** Of the 1,849 buildings in the walkable area, about 250 have mapped heights or floor counts. The rest come from 4 m satellite data, corrected against those 250, and a single building can be off by a third or more.
- The ground is a 30 m satellite model with buildings filtered out, so street slopes are approximate.
- Shopfronts, colours and landmark details are designed by rule, not copied from the real buildings.

## Map data licences

Files in `public/city` are data, not code, and carry their sources' terms.

| File | Source | Licence |
| --- | --- | --- |
| `buildings.json`, `streets.json`, `props.json` | OpenStreetMap contributors via Overture Maps; some outlines from Google and Microsoft; heights from Google Open Buildings 2.5D Temporal | ODbL 1.0 |
| `ground.json`, `mountain.json` | Copernicus GLO-30, © DLR e.V. and Airbus Defence and Space GmbH, provided under COPERNICUS by the EU and ESA | Copernicus DEM licence |

The credits screen is in the game's menu and must stay reachable.
