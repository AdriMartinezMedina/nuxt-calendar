import type { MemberDTO, ShiftAssignmentDTO, ShiftTemplateDTO } from '../types/api'
import { addDaysIso } from './shifts'

export interface ShiftBand {
  key: string
  userId: string
  memberName: string
  memberColor: string
  templateName: string
  code: string
  color: string
  /** Minutos desde las 00:00 del día pintado. Un turno sin horario ocupa el día entero. */
  startMinute: number
  endMinute: number
  fullDay: boolean
  /** Parte de un turno nocturno que empezó el día anterior. */
  continuation: boolean
}

const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

/** Franjas de turno de un día concreto (`YYYY-MM-DD`), incluida la continuación de los nocturnos del día anterior. */
export function shiftBandsOnDay(
  date: string,
  assignments: ShiftAssignmentDTO[],
  templates: ShiftTemplateDTO[],
  members: Pick<MemberDTO, 'userId' | 'name' | 'color'>[],
): ShiftBand[] {
  const templateById = new Map(templates.map((tpl) => [tpl.id, tpl]))
  const bands: ShiftBand[] = []
  const previousDate = addDaysIso(date, -1)

  for (const assignment of assignments) {
    const isToday = assignment.date === date
    if (!isToday && assignment.date !== previousDate) continue
    const template = templateById.get(assignment.templateId)
    const member = members.find((m) => m.userId === assignment.userId)
    if (!template || !member) continue
    if (!isToday && !template.crossesMidnight) continue

    const timed = template.startTime && template.endTime
    let startMinute = 0
    let endMinute = 1440
    if (timed && isToday) {
      startMinute = toMinutes(template.startTime!)
      endMinute = template.crossesMidnight ? 1440 : toMinutes(template.endTime!)
    } else if (timed) {
      endMinute = toMinutes(template.endTime!)
    }

    bands.push({
      key: `${assignment.userId}-${isToday ? 's' : 'c'}`,
      userId: assignment.userId,
      memberName: member.name,
      memberColor: member.color,
      templateName: template.name,
      code: template.code,
      color: template.color,
      startMinute,
      endMinute,
      fullDay: !timed,
      continuation: !isToday,
    })
  }

  const order = new Map(members.map((m, index) => [m.userId, index]))
  return bands.sort(
    (a, b) =>
      (order.get(a.userId) ?? 0) - (order.get(b.userId) ?? 0) ||
      Number(a.continuation) - Number(b.continuation),
  )
}
