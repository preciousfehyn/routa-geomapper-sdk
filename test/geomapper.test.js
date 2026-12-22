import test from "node:test";
import assert from "node:assert/strict";
import { RouteRecorder, summarizeFares, distanceMeters } from "../src/index.js";

const start = { lat: 0, lon: 0, timeMs: 0 };
const end = { lat: 0, lon: 0.001, timeMs: 10000 };
const fare = { city: "Saki", from: "Bus  Park", to: "Market", mode: "okada", basis: "vehicle", fareNGN: 500 };
const reports = (...values) => values.map(fareNGN => ({ ...fare, fareNGN }));

test("one degree at the equator and antipodal distance", () => {
  assert.ok(Math.abs(distanceMeters(start, { lat: 0, lon: 1 }) - 111195.08) < 0.01);
  assert.ok(Number.isFinite(distanceMeters(start, { lat: 0, lon: 180 })));
  assert.equal(distanceMeters(start, start), 0);
});

test("crosses the antimeridian using the short arc", () => {
  const d = distanceMeters({ lat: 0, lon: 179.999 }, { lat: 0, lon: -179.999 });
  assert.ok(Math.abs(d - 222.39) < 0.01);
});

test("empty and one-point routes cannot produce a line", () => {
  const trip = new RouteRecorder();
  assert.deepEqual(trip.summary(), { pointCount: 0, distanceM: 0, durationMs: 0 });
  assert.throws(() => trip.toGeoJSON(), RangeError);
  trip.add(start);
  assert.throws(() => trip.toGeoJSON(), RangeError);
});

test("rejects malformed coordinates, timestamps, accuracy and settings", () => {
  const trip = new RouteRecorder();
  for (const bad of [{ lat: 91 }, { lon: -181 }, { lon: NaN }, { lat: "0" },
    { timeMs: -1 }, { timeMs: 1.2 }, { accuracyM: -1 }, { accuracyM: Infinity }]) {
    assert.throws(() => trip.add({ ...start, ...bad }), RangeError);
  }
  assert.throws(() => new RouteRecorder({ minStepM: -1 }), RangeError);
  assert.equal(trip.summary().pointCount, 0);
});

test("filters bad fixes without shifting the last accepted location or time", () => {
  const trip = new RouteRecorder();
  assert.equal(trip.add({ ...start, accuracyM: 51 }).reason, "accuracy");
  assert.equal(trip.add({ ...start, accuracyM: 50 }).accepted, true);
  assert.equal(trip.add({ ...end, timeMs: 0 }).reason, "time");
  assert.equal(trip.add({ ...end, lon: 0.00001 }).reason, "jitter");
  assert.equal(trip.add({ ...end, timeMs: 1000 }).reason, "speed");
  assert.equal(trip.add(end).accepted, true);
  assert.equal(trip.summary().durationMs, 10000);
  assert.equal(trip.summary().pointCount, 2);
});

test("snapshot replays custom options and resumes without duplicating distance", () => {
  const trip = new RouteRecorder({ minStepM: 0 });
  trip.add(start);
  trip.add(end);
  const resumed = RouteRecorder.restore(JSON.parse(JSON.stringify(trip.snapshot())));
  assert.deepEqual(resumed.summary(), trip.summary());
  assert.ok(resumed.add({ ...end, timeMs: 11000 }).accepted);
  assert.ok(resumed.add({ ...start, timeMs: 21000 }).accepted);
  assert.equal(resumed.summary().distanceM, 2 * distanceMeters(start, end));
});

test("rejects invalid checkpoints", () => {
  const data = new RouteRecorder().snapshot();
  for (const bad of [null, {}, { ...data, version: 2 }, { ...data, options: {} },
    { ...data, points: [end, start] }]) {
    assert.throws(() => RouteRecorder.restore(bad));
  }
});

test("does not retain identifiers or expose mutable internal points", () => {
  const trip = new RouteRecorder();
  const fix = { ...start, passenger: "fictional" };
  trip.add(fix);
  fix.lon = 9;
  trip.add(end);
  const data = trip.snapshot();
  assert.deepEqual(data.points[0], start);
  data.points[0].lat = 9;
  const feature = trip.toGeoJSON();
  assert.deepEqual(feature.geometry.coordinates, [[0, 0], [0.001, 0]]);
  feature.geometry.coordinates[0][0] = 8;
  assert.deepEqual(trip.snapshot().points[0], start);
  assert.deepEqual(Object.keys(feature.properties).sort(), ["distanceM", "durationMs", "pointCount"]);
});

test("normalizes route labels and computes median despite a large outlier", () => {
  const rows = reports(500, 600, 10000);
  rows[0].from = " bus park ";
  rows[1].city = "SAKI";
  rows[2].name = "fictional";
  assert.deepEqual(summarizeFares(rows), [
    { city: "saki", from: "bus park", to: "market", mode: "okada", basis: "vehicle", count: 3, medianNGN: 600 }
  ]);
});

test("suppresses small groups by default and supports even medians", () => {
  assert.deepEqual(summarizeFares(reports(401, 500)), []);
  assert.equal(summarizeFares(reports(401, 500), { minReports: 2 })[0].medianNGN, 450.5);
  assert.throws(() => summarizeFares([], { minReports: 0 }));
});

test("separates cities, direction, modes and fare basis", () => {
  const rows = [fare, { ...fare, city: "Oyo" }, { ...fare, from: fare.to, to: fare.from },
    { ...fare, mode: "bus" }, { ...fare, mode: "bus", basis: "seat" }];
  assert.equal(summarizeFares(rows, { minReports: 1 }).length, 5);
  assert.deepEqual(summarizeFares(rows), []);
});

test("rejects ambiguous or invalid fares instead of mixing them into reports", () => {
  for (const bad of [{ mode: "Keke", basis: "seat" }, { basis: "seat" }, { basis: "unknown" },
    { fareNGN: 0 }, { fareNGN: 1.1 }, { fareNGN: NaN }, { city: " " }]) {
    assert.throws(() => summarizeFares([{ ...fare, ...bad }]));
  }
});

test("transport words in four languages", async () => {
  const { LANGUAGES, TRANSPORT_TERMS, transportTerm } = await import("../src/index.js");
  assert.deepEqual(Object.keys(LANGUAGES), ["en", "yo", "ha", "ig"]);
  assert.equal(transportTerm("car"), "Car");
  assert.equal(transportTerm(" Motor  Park ", "ha"), "Tashar mota");
  assert.equal(transportTerm("seat", "ig"), "Otu oche");
  assert.equal(transportTerm("keke", "yo"), "Keke");
  assert.equal(transportTerm("Danfo", "yo"), "Danfo");
  assert.throws(() => transportTerm("car", "fr"), RangeError);
  assert.throws(() => transportTerm("", "yo"), TypeError);
  for (const term of TRANSPORT_TERMS) {
    for (const language of Object.keys(LANGUAGES)) {
      const word = transportTerm(term, language);
      assert.ok(word.trim() && word === word.normalize("NFC"), `${term} in ${language}`);
    }
  }
});
