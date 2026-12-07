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

// How many of the trips in the feed the timetable on the server knows.
export interface TimetableCoverage {
  // Trips in the feed on routes the timetable files cover. School buses are not in them and are not counted.
  services: number;
  // Those the timetable does not have. Many of them means the timetable is older than the one the feed runs on.
  missing: number;
}

export interface Health {
  ok: boolean;
  feedSource: FeedSourceName;
  lastFetchedAt: string | null;
  // True when POST /api/ask can answer. It needs an Anthropic key on the server.
  assistant: boolean;
  // True when the API has a timetable and can answer the stop routes.
  timetable: boolean;
  // null with no timetable, before the first poll, and for a recording.
  timetableCoverage: TimetableCoverage | null;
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

// The first service of one route to one place that a rider can change to.
export interface OnwardService {
  routeId: string;
  routeName: string | null;
  headsign: string | null;
  // Where it is boarded: the stop the rider gets off at, or one a short walk away.
  stop: StopSummary;
  // Estimated from the straight line between the two stops.
  walkSeconds: number;
  // False when the stop is only close by and AT does not file it under the same station.
  sameStation: boolean;
  // null when nothing listed leaves late enough to be caught.
  next: {
    tripId: string;
    scheduledAt: string;
    expectedAt: string | null;
    live: boolean;
    // Seconds left over once the rider has walked to the stop.
    spareSeconds: number;
  } | null;
  // The service the timetable has the rider change to, when it can no longer be caught.
  missed: { scheduledAt: string; cancelled: boolean } | null;
}

export interface Connection {
  arrival: Departure;
  onward: OnwardService[];
}

export interface StopConnections {
  stop: StopSummary;
  feedTimestamp: string;
  connections: Connection[];
}

// How long a rider waits on one frequent route, in one direction.
// Every wait here is an average over riders who turn up at a random moment. It is not what any one rider waits.
export interface RouteWait {
  routeId: string;
  routeName: string | null;
  mode: Mode | null;
  headsign: string | null;
  // With the gaps between services as they are now.
  waitSeconds: number;
  // With the gaps the timetable has between the same services.
  scheduledWaitSeconds: number;
  // The first less the second. Under zero when services are spread more evenly than the timetable has them.
  excessSeconds: number;
  longestGapSeconds: number;
  // The running services the gaps were measured between.
  services: number;
  // Cancelled services inside those gaps.
  cancelled: number;
}

export interface Waits {
  feedTimestamp: string;
  // Sorted by excessSeconds, largest first.
  routes: RouteWait[];
}

// One stop a cancelled service was still due at.
export interface CancelledStop {
  stop: StopSummary;
  // When the cancelled service was due here.
  scheduledAt: string;
  // The next service of the same route going the same way that a rider can board here.
  // null when the route has no later one that day.
  next: {
    tripId: string;
    scheduledAt: string;
    // null when the feed has not reported the service, so only the timetable's time is known.
    expectedAt: string | null;
  } | null;
  // From the time the cancelled service was due to the time the next one comes. null with no next one.
  waitSeconds: number | null;
}

// A cancelled service and what it leaves behind at the stops where a rider can still be waiting for it.
export interface Cancellation {
  tripId: string;
  routeId: string;
  routeName: string | null;
  mode: Mode | null;
  headsign: string | null;
  // When it was due at its first stop.
  startsAt: string;
  // The longest waitSeconds among the stops. null when no stop has a later service.
  longestWaitSeconds: number | null;
  // The stops with no later service that day.
  stranded: number;
  // In the order the service calls at them. Stops where the next service has already come are left out.
  stops: CancelledStop[];
}

export interface Cancellations {
  feedTimestamp: string;
  // Every cancelled service in the feed. Those with no stop still affected are not in the list.
  total: number;
  // Stops with no later service first, then the longest wait first.
  cancellations: Cancellation[];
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
