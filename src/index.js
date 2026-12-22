// Coordinates are decimal degrees. Times are Unix milliseconds.
function number(value, min, max, name) {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(`${name} must be a finite number in [${min}, ${max}]`);
  }
  return value;
}

function coordinates({ lat, lon }) {
  return {
    lat: number(lat, -90, 90, "lat"),
    lon: number(lon, -180, 180, "lon")
  };
}

function sample(input) {
  const point = coordinates(input);
  const { timeMs, accuracyM } = input;
  if (!Number.isSafeInteger(timeMs) || timeMs < 0) {
    throw new RangeError("timeMs must be a non-negative integer");
  }
  point.timeMs = timeMs;
  if (accuracyM !== undefined) {
    point.accuracyM = number(accuracyM, 0, Number.MAX_VALUE, "accuracyM");
  }
  return point;
}

/** Great-circle distance on a mean-radius sphere, in metres. */
export function distanceMeters(start, end) {
  const a = coordinates(start);
  const b = coordinates(end);
  const rad = Math.PI / 180;
  const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) *
    Math.sin((b.lon - a.lon) * rad / 2) ** 2;
  return 12742017.6 * Math.asin(Math.sqrt(Math.min(1, h)));
}

export class RouteRecorder {
  #points = [];
  #length = 0;
  #options;

  constructor({ maxAccuracyM = 50, minStepM = 5, maxSpeedMps = 55 } = {}) {
    this.#options = {
      maxAccuracyM: number(maxAccuracyM, 0, Number.MAX_VALUE, "maxAccuracyM"),
      minStepM: number(minStepM, 0, Number.MAX_VALUE, "minStepM"),
      maxSpeedMps: number(maxSpeedMps, 0, Number.MAX_VALUE, "maxSpeedMps")
    };
  }

  /** A rejected fix never moves the reference point for the next fix. */
  add(input) {
    const point = sample(input);
    const last = this.#points.at(-1);
    const { maxAccuracyM, minStepM, maxSpeedMps } = this.#options;
    if (point.accuracyM !== undefined && point.accuracyM > maxAccuracyM) {
      return { accepted: false, reason: "accuracy" };
    }
    if (last) {
      const elapsed = (point.timeMs - last.timeMs) / 1000;
      if (elapsed <= 0) return { accepted: false, reason: "time" };
      const step = distanceMeters(last, point);
      if (step < minStepM) return { accepted: false, reason: "jitter" };
      if (step / elapsed > maxSpeedMps) return { accepted: false, reason: "speed" };
      this.#length += step;
    }
    this.#points.push(point);
    return { accepted: true };
  }

  summary() {
    const points = this.#points;
    return {
      pointCount: points.length,
      distanceM: this.#length,
      durationMs: points.length ? points.at(-1).timeMs - points[0].timeMs : 0
    };
  }

  /** Contains exact coordinates and times. Store only in a trusted location. */
  snapshot() {
    return {
      version: 1,
      options: { ...this.#options },
      points: this.#points.map(point => ({ ...point }))
    };
  }

  static restore(data) {
    if (data?.version !== 1 || !Array.isArray(data.points) ||
        !data.options || !["maxAccuracyM", "minStepM", "maxSpeedMps"]
          .every(key => Number.isFinite(data.options[key]))) {
      throw new TypeError("Invalid route snapshot");
    }
    const recorder = new RouteRecorder(data.options);
    for (const point of data.points) {
      const result = recorder.add(point);
      if (!result.accepted) throw new RangeError("Invalid recorded point: " + result.reason);
    }
    return recorder;
  }

  /** Explicit export of precise locations in GeoJSON longitude/latitude order. */
  toGeoJSON() {
    if (this.#points.length < 2) throw new RangeError("A route needs at least two fixes");
    return {
      type: "Feature",
      geometry: {
        type: "LineString",
        coordinates: this.#points.map(p => [p.lon, p.lat])
      },
      properties: this.summary()
    };
  }
}

function label(value, key) {
  if (typeof value !== "string" || !value.trim()) {
    throw new TypeError(`${key} must be a nonempty string`);
  }
  return value.normalize("NFC").trim().replace(/\s+/gu, " ").toLowerCase();
}

/** All amounts are whole Nigerian naira. A fare is an observation, never a quote. */
export function summarizeFares(reports, { minReports = 3 } = {}) {
  if (!Number.isSafeInteger(minReports) || minReports < 1) {
    throw new RangeError("minReports must be a positive integer");
  }
  const groups = new Map();
  for (const report of reports) {
    const route = {};
    for (const key of ["city", "from", "to", "mode", "basis"]) {
      route[key] = label(report[key], key);
    }
    if (!["vehicle", "seat"].includes(route.basis)) {
      throw new RangeError("basis must be vehicle or seat");
    }
    if (["okada", "keke"].includes(route.mode) && route.basis !== "vehicle") {
      throw new RangeError("Record the whole vehicle fare for okada and keke");
    }
    const amount = report.fareNGN;
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      throw new RangeError("fareNGN must be a positive whole naira amount");
    }
    const id = JSON.stringify(route);
    if (!groups.has(id)) groups.set(id, { route, fares: [] });
    groups.get(id).fares.push(amount);
  }
  const result = [];
  for (const { route, fares } of groups.values()) {
    if (fares.length < minReports) continue;
    fares.sort((a, b) => a - b);
    const count = fares.length;
    const low = fares[Math.floor((count - 1) / 2)];
    const high = fares[Math.floor(count / 2)];
    result.push({ ...route, count, medianNGN: low + (high - low) / 2 });
  }
  return result;
}

/** Languages the transport words below are written in. */
export const LANGUAGES = Object.freeze({ en: "English", yo: "Yorùbá", ha: "Hausa", ig: "Igbo" });

// Everyday transport words: English, Yoruba, Hausa, Igbo. Okada and keke are
// the same word everywhere. Corrections from native speakers are welcome.
const TERMS = {
  okada: ["Okada", "Okada", "Okada", "Okada"],
  keke: ["Keke", "Keke", "Keke", "Keke"],
  car: ["Car", "Mọ́tò", "Mota", "Ụgbọ ala"],
  bus: ["Bus", "Bọ́ọ̀sì", "Bas", "Bọs"],
  vehicle: ["The whole vehicle", "Gbogbo ọkọ̀", "Duka abin hawan", "Ụgbọ ahụ dum"],
  seat: ["One seat", "Ìjókòó kan", "Kujera ɗaya", "Otu oche"],
  "motor park": ["Motor park", "Gáréèjì ọkọ̀", "Tashar mota", "Ọdụ ụgbọ ala"],
  market: ["Market", "Ọjà", "Kasuwa", "Ahịa"],
  junction: ["Junction", "Oríta", "Mahaɗa", "Nkwụsị ụzọ"],
  "bus stop": ["Bus stop", "Ibùdókọ̀", "Wurin tsayawar bas", "Ebe bọs na-akwụsị"],
  fare: ["Fare", "Owó ọkọ̀", "Kuɗin mota", "Ego njem"],
  driver: ["Driver", "Awakọ̀", "Direba", "Onye ọkwọ ụgbọ"],
  passenger: ["Passenger", "Èrò", "Fasinja", "Onye njem"]
};

/** Words that transportTerm knows, as summarizeFares spells modes and bases. */
export const TRANSPORT_TERMS = Object.freeze(Object.keys(TERMS));

/**
 * A label for a mode, a fare basis or a kind of place, for showing to people.
 * A word it does not know comes back as it was given, so local modes still show.
 */
export function transportTerm(term, language = "en") {
  const at = Object.keys(LANGUAGES).indexOf(language);
  if (at < 0) throw new RangeError("language must be en, yo, ha or ig");
  const known = TERMS[label(term, "term")];
  return known ? known[at].normalize("NFC") : term;
}
