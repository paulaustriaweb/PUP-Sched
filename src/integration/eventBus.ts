// Integration layer: in-process publish/subscribe between services.
// (A real system would use a message queue; cross-tab sync is handled by the data layer.)

export type AppEvent =
  | { type: "reservation.created"; reservationId: string }
  | { type: "reservation.decided"; reservationId: string }
  | { type: "reservation.cancelled"; reservationId: string }
  | { type: "reservation.ended_early"; reservationId: string }
  | { type: "reservation.bumped"; reservationId: string }
  | { type: "class.released"; exceptionId: string };

type Handler = (e: AppEvent) => void;
const handlers = new Set<Handler>();

export const eventBus = {
  on(fn: Handler) {
    handlers.add(fn);
    return () => handlers.delete(fn);
  },
  emit(e: AppEvent) {
    handlers.forEach((fn) => {
      try {
        fn(e);
      } catch (err) {
        console.error("[eventBus] handler failed", err);
      }
    });
  },
};
