import { DEFAULT_EVENT_COLOR } from '../constants'
import type { EventDTO } from '../types/api'

/** Solo el creador de un evento privado puede verlo y gestionarlo; ni siquiera los propietarios. */
export function isHiddenFrom(
  event: { private: boolean; createdBy: { id: string } },
  userId: string,
) {
  return event.private && event.createdBy.id !== userId
}

/**
 * Único punto de redacción de eventos privados. Conserva solo lo necesario para la
 * disponibilidad (horario); todo lo demás se vacía en servidor para que no viaje por la API.
 */
export function redactEvent(event: EventDTO, userId: string): EventDTO {
  if (!isHiddenFrom(event, userId)) return event
  return {
    id: event.id,
    calendarId: event.calendarId,
    title: '',
    description: null,
    location: null,
    allDay: event.allDay,
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    timezone: event.timezone,
    category: 'other',
    color: DEFAULT_EVENT_COLOR,
    customColor: null,
    memberColor: DEFAULT_EVENT_COLOR,
    createdBy: { id: '', name: '' },
    attendees: [],
    myStatus: null,
    recurrence: null,
    seriesId: null,
    occurrenceStart: null,
    private: true,
    masked: true,
  }
}
