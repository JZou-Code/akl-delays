export const MODES = ['bus', 'train', 'ferry'] as const;
export type Mode = (typeof MODES)[number];

export const DELAY_STATUSES = [
  'early',
  'on_time',
  'late',
  'very_late',
  'cancelled',
  'unknown',
] as const;
export type DelayStatus = (typeof DELAY_STATUSES)[number];

// The columns GET /api/delays can sort by.
export const SORT_KEYS = ['route', 'mode', 'status', 'delay', 'stop'] as const;
export type SortKey = (typeof SORT_KEYS)[number];

export const SORT_ORDERS = ['asc', 'desc'] as const;
export type SortOrder = (typeof SORT_ORDERS)[number];

export type FeedSourceName = 'fixture' | 'at';

// Every time field is an ISO 8601 string in UTC.

export interface ServiceDelay {
  tripId: string;
  routeId: string;
  routeName: string | null;
  mode: Mode | null;
  delaySeconds: number | null;
  status: DelayStatus;
  stopId: string | null;
  stopName: string | null;
  vehicleId: string | null;
  updatedAt: string | null;
}

export interface ModeSummary extends Record<DelayStatus, number> {
  total: number;
}

export interface Summary {
  feedTimestamp: string;
  fetchedAt: string;
  stale: boolean;
  modes: Record<Mode, ModeSummary>;
}

// total counts every service that matches the query; services holds at most limit of them.
export interface DelaysPage {
  total: number;
  services: ServiceDelay[];
}

export interface LineStop {
  stopId: string;
  name: string | null;
  // Timetable minutes from the first stop of the line.
  minutes: number;
}

export interface LineService {
  tripId: string;
  // The place in the line's stops of the stop the service last reported at.
  stopIndex: number;
  delaySeconds: number | null;
  status: DelayStatus;
}

// The stops of a route in one direction, with the services running on it now, furthest along first.
export interface RouteLine {
  headsign: string | null;
  stops: LineStop[];
  services: LineService[];
}

export interface RouteDetail {
  routeId: string;
  routeName: string | null;
  mode: Mode | null;
  services: ServiceDelay[];
  // Empty when no timetable is loaded, and when no running service says where it is.
  lines: RouteLine[];
}

export interface Health {
  ok: boolean;
  feedSource: FeedSourceName;
  lastFetchedAt: string | null;
  // True when POST /api/ask can answer. It needs an Anthropic key on the server.
  assistant: boolean;
  // True when the API has a timetable and can answer the stop routes.
  timetable: boolean;
}

export interface StopSummary {
  stopId: string;
  // The number on the stop's pole, such as 7136.
  code: string | null;
  name: string | null;
}

export interface StopsPage {
  stops: StopSummary[];
}

// One service that is due to call at a stop.
export interface Departure {
  tripId: string;
  routeId: string;
  routeName: string | null;
  mode: Mode | null;
  headsign: string | null;
  scheduledAt: string;
  // The scheduled time moved by the trip's current delay. null with no live data or when cancelled.
  expectedAt: string | null;
  delaySeconds: number | null;
  status: DelayStatus;
  // False when the trip is in the timetable but the feed has not reported it.
  live: boolean;
  // Seconds after the service before this one on the same route to the same place, cancelled ones skipped.
  // null for a cancelled service, for the first one listed, and when the timetable is not used.
  gapSeconds: number | null;
  // How far apart the timetable has the same two services.
  scheduledGapSeconds: number | null;
  // The cancelled services the timetable has between the two.
  cancelledInGap: number;
}

export interface StopDepartures {
  stop: StopSummary;
  feedTimestamp: string;
  departures: Departure[];
}

export const QUESTION_MAX_LENGTH = 300;

export interface AskRequest {
  question: string;
}

// One tool call the model made on the way to its answer.
export interface AskStep {
  tool: string;
  input: Record<string, unknown>;
  summary: string;
}

export interface AskUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface AskResponse {
  answer: string;
  steps: AskStep[];
  model: string;
  usage: AskUsage;
  feedSource: FeedSourceName;
  feedTimestamp: string;
}

export interface ApiError {
  error: string;
}
