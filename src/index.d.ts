export interface Coordinates { lat: number; lon: number }
export interface Fix extends Coordinates { timeMs: number; accuracyM?: number }
export interface RecorderOptions { maxAccuracyM?: number; minStepM?: number; maxSpeedMps?: number }
export interface Summary { pointCount: number; distanceM: number; durationMs: number }
export interface Snapshot { version: 1; options: Required<RecorderOptions>; points: Fix[] }
export type AddResult = { accepted: true } |
  { accepted: false; reason: "accuracy" | "time" | "jitter" | "speed" };
export function distanceMeters(start: Coordinates, end: Coordinates): number;
export class RouteRecorder {
  constructor(options?: RecorderOptions);
  add(fix: Fix): AddResult;
  summary(): Summary;
  snapshot(): Snapshot;
  static restore(data: unknown): RouteRecorder;
  toGeoJSON(): {
    type: "Feature";
    geometry: { type: "LineString"; coordinates: [number, number][] };
    properties: Summary;
  };
}
export interface FareRoute {
  city: string; from: string; to: string; mode: string; basis: "vehicle" | "seat";
}
export interface FareReport extends FareRoute { fareNGN: number }
export interface FareSummary extends FareRoute { count: number; medianNGN: number }
export function summarizeFares(reports: Iterable<FareReport>, options?: { minReports?: number }): FareSummary[];
export type Language = "en" | "yo" | "ha" | "ig";
export const LANGUAGES: Readonly<Record<Language, string>>;
export const TRANSPORT_TERMS: readonly string[];
export function transportTerm(term: string, language?: Language): string;
