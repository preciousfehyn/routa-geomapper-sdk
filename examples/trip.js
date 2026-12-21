import { RouteRecorder, summarizeFares } from "../src/index.js";

// Fictional observations. No device location, transport service or API key needed.
const trip = new RouteRecorder();
trip.add({ lat: 8.660, lon: 3.390, timeMs: 0, accuracyM: 12 });
trip.add({ lat: 8.661, lon: 3.391, timeMs: 20000, accuracyM: 15 });
const checkpoint = JSON.stringify(trip.snapshot());
const resumed = RouteRecorder.restore(JSON.parse(checkpoint));
resumed.add({ lat: 8.662, lon: 3.392, timeMs: 40000, accuracyM: 10 });
console.log(JSON.stringify(resumed.toGeoJSON(), null, 2));

const route = { city: "Saki", from: "Market", to: "Park", mode: "okada", basis: "vehicle" };
console.table(summarizeFares([600, 500, 700].map(fareNGN => ({ ...route, fareNGN }))));
