export interface TripProgress {
  tripId: string;
  cancelled: boolean;
  stopSequence: number | null;
}

// The place of a trip's last stop in the timetable. undefined for a trip the timetable does not hold.
export type LastSequence = (tripId: string) => number | undefined;

// A trip that has reported at its last stop is over. The feed keeps it for some minutes after that.
export function hasFinished(trip: TripProgress, lastSequence: LastSequence): boolean {
  if (trip.cancelled || trip.stopSequence === null) return false;
  const last = lastSequence(trip.tripId);
  return last !== undefined && trip.stopSequence >= last;
}
