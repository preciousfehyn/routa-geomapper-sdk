# Routa GeoMapper SDK

Record a route without a network connection, resume a journey from a saved
checkpoint and compare like-for-like fares. Built for community transport
mapping in Nigerian cities, the JavaScript library works in modern browsers
and Node.js. It ships with TypeScript declarations and no runtime dependencies.

A journey from the market to the motor park can have a different price on the
return trip. A seat on a bus and a whole vehicle are also different purchases.
The SDK preserves those distinctions when summarizing observations.

**Version 0.2.0** · MIT · Experimental · All examples use synthetic data.

## Try it locally

From the project directory, use Node.js 22 or newer. No install or API key is needed.

```sh
npm test
npm run example
```

The example resumes a three-point route of about 313 metres and prints a
median of ₦600 for three fictional reports. These are illustrative amounts.

To use the downloaded project from a separate JavaScript application, run
`npm install ../routa-geomapper-sdk` with the path to this directory. Import
from `"routa-geomapper-sdk"` in that application. The examples below use
relative imports from this repository's root.

## Record a route

```js
import { RouteRecorder } from "./src/index.js";

const trip = new RouteRecorder({ maxAccuracyM: 40 });
trip.add({ lat: 8.660, lon: 3.390, timeMs: 0, accuracyM: 10 });
const saved = JSON.stringify(trip.snapshot());

// After interruption, read the checkpoint from your own storage.
const resumed = RouteRecorder.restore(JSON.parse(saved));
const result = resumed.add({ lat: 8.661, lon: 3.391, timeMs: 20000, accuracyM: 12 });
if (result.accepted) console.log(resumed.summary());
if (resumed.summary().pointCount >= 2) console.log(resumed.toGeoJSON());
```

Pass decimal latitude and longitude, a Unix timestamp in milliseconds and
optional accuracy in metres. For a browser position obtained with permission,
use `position.coords.latitude`, `position.coords.longitude`,
`Math.floor(position.timestamp)` and `position.coords.accuracy`.

| Option | Default | What it filters |
| --- | ---: | --- |
| maxAccuracyM | 50 | Fixes with a reported uncertainty above this many metres |
| minStepM | 5 | Movement below this many metres from the last accepted fix |
| maxSpeedMps | 55 | Implied speed above this many metres per second |

- `add(fix)` returns `{ accepted: true }` or `{ accepted: false, reason }`.
  Reasons are `accuracy`, `time`, `jitter` and `speed`. Times must increase.
  Missing accuracy bypasses only the accuracy filter. Invalid input throws.
- `summary()` returns point count, cumulative metres and elapsed milliseconds
  between the first and last accepted points. A stationary period at the end
  may be excluded. `distanceMeters(a, b)` computes a single great-circle leg.
- `snapshot()` copies the accepted fixes and settings. `RouteRecorder.restore(data)`
  validates and replays the saved version. The app controls persistence.
- `toGeoJSON()` returns a LineString feature with [longitude, latitude] pairs.
  It requires two accepted fixes. Straight segments can underestimate curved
  roads and bridge gaps. Start a new recording after a long gap.

## Compare reported fares

```js
import { summarizeFares } from "./src/index.js";

const route = { city: "Saki", from: "Market", to: "Park", mode: "keke", basis: "vehicle" };
const reports = [900, 800, 1100].map(fareNGN => ({ ...route, fareNGN }));
console.log(summarizeFares(reports));
// [{ city: 'saki', from: 'market', to: 'park', mode: 'keke',
//    basis: 'vehicle', count: 3, medianNGN: 900 }]
```

Amounts must be positive whole naira. Use `vehicle` for okada and keke.
For other modes, choose `vehicle` or `seat`. The function groups by city,
direction, mode and basis, normalizing case and whitespace. It returns the
count and median for groups with at least three observations by default.
Pass `{ minReports: 5 }` as a second argument to change that minimum.

Choose a time window, align local place names and remove duplicates before
aggregation. Counts represent reports, which can come from the same person.
These medians describe observations and do not set prices or guarantee anonymity.

## Show transport words in local languages

```js
import { transportTerm, LANGUAGES } from "./src/index.js";

transportTerm("car", "yo");        // 'Mọ́tò'
transportTerm("motor park", "ha"); // 'Tashar mota'
transportTerm("seat", "ig");       // 'Otu oche'
Object.keys(LANGUAGES);            // ['en', 'yo', 'ha', 'ig']
```

`transportTerm(term, language)` gives a display label in English, Yoruba,
Hausa or Igbo for the modes, fare bases and kinds of place listed in
`TRANSPORT_TERMS`. A word it does not know comes back unchanged, so a local
mode such as a danfo still shows. Keep storing and grouping the plain English
keys (`car`, `seat`); translate only what people read. The words were not
all reviewed by native speakers. Corrections are welcome.

## Privacy and scope

The SDK makes no network requests, collects no device location on its own and
stores nothing persistently. Snapshots contain precise locations and times.
GeoJSON contains the route. Obtain consent, minimize retention, protect local
storage and keep these files private. Prefer coarse, aggregated summaries for
public sharing. Even place labels can identify individuals on uncommon routes.

This standalone implementation includes no production data, account access,
pricing engine or connection to Routa services. See [CONTRIBUTING.md](CONTRIBUTING.md)
for the contribution process and [LICENSE](LICENSE) for reuse terms.
