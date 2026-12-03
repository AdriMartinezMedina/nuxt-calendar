import { expect, test, type APIRequestContext } from '@playwright/test'
import { PASSWORD, uniqueEmail } from './helpers'

async function signUp(request: APIRequestContext, name: string) {
  const response = await request.post('/api/auth/register', {
    data: { name, email: uniqueEmail('user'), password: PASSWORD },
  })
  expect(response.status()).toBe(201)
}

test.describe('API: seguridad y permisos', () => {
  test('las rutas protegidas exigen sesión', async ({ request }) => {
    for (const path of ['/api/calendars', '/api/calendars/00000000-0000-4000-8000-000000000000']) {
      expect((await request.get(path)).status()).toBe(401)
    }
    expect((await request.post('/api/calendars', { data: { name: 'x' } })).status()).toBe(401)
  })

  test('bloquea peticiones de escritura de otro origen (CSRF)', async ({ request }) => {
    const response = await request.post('/api/auth/login', {
      data: { email: 'a@example.com', password: 'x' },
      headers: { Origin: 'http://evil.example' },
    })
    expect(response.status()).toBe(403)
    expect((await response.json()).data.code).toBe('forbidden_origin')
  })

  test('valida el cuerpo con 422 y no filtra detalles internos', async ({ request }) => {
    await signUp(request, 'Valida')
    const response = await request.post('/api/calendars', { data: { name: '' } })
    expect(response.status()).toBe(422)
    const body = await response.json()
    expect(body.data.code).toBe('validation_error')
    expect(JSON.stringify(body)).not.toContain('stack')
  })

  test('un usuario no accede a calendarios ajenos ni gestiona sus miembros', async ({
    request,
    playwright,
    baseURL,
  }) => {
    await signUp(request, 'Dueña')
    const created = await request.post('/api/calendars', { data: { name: 'Secreto' } })
    expect(created.status()).toBe(201)
    const calendarId = (await created.json()).data.id as string

    const stranger = await playwright.request.newContext({ baseURL })
    await signUp(stranger, 'Extraño')
    for (const [method, path] of [
      ['get', `/api/calendars/${calendarId}`],
      ['get', `/api/calendars/${calendarId}/members`],
      ['get', `/api/calendars/${calendarId}/invitations`],
      ['delete', `/api/calendars/${calendarId}`],
    ] as const) {
      expect((await stranger[method](path)).status(), `${method} ${path}`).toBe(404)
    }
    expect((await stranger.get('/api/calendars')).status()).toBe(200)
    expect((await (await stranger.get('/api/calendars')).json()).data).toEqual([])

    // Un lector puede ver, pero no invitar ni cambiar roles.
    const invitation = await request.post(`/api/calendars/${calendarId}/invitations`, {
      data: { role: 'viewer' },
    })
    expect(invitation.status()).toBe(201)
    const token = (await invitation.json()).data.token as string
    expect((await stranger.post(`/api/invitations/${token}/accept`)).status()).toBe(200)

    expect((await stranger.get(`/api/calendars/${calendarId}/members`)).status()).toBe(200)
    expect(
      (
        await stranger.post(`/api/calendars/${calendarId}/invitations`, {
          data: { role: 'editor' },
        })
      ).status(),
    ).toBe(403)
    expect(
      (await stranger.patch(`/api/calendars/${calendarId}`, { data: { name: 'Hack' } })).status(),
    ).toBe(403)
    await stranger.dispose()
  })

  test('los identificadores mal formados devuelven 404, no 500', async ({ request }) => {
    await signUp(request, 'Ids')
    expect((await request.get('/api/calendars/no-es-uuid')).status()).toBe(404)
    expect((await request.get('/api/invitations/token-inexistente')).status()).toBe(404)
  })

  test('eventos: sesión, pertenencia, rol y validación', async ({
    request,
    playwright,
    baseURL,
  }) => {
    const base = '/api/calendars/00000000-0000-4000-8000-000000000000/events'
    expect((await request.get(`${base}?from=2030-01-01&to=2030-02-01`)).status()).toBe(401)

    await signUp(request, 'Dueña')
    const calendarId = (
      await (await request.post('/api/calendars', { data: { name: 'Eventos' } })).json()
    ).data.id as string
    const url = `/api/calendars/${calendarId}/events`
    const body = {
      title: 'Cena',
      allDay: false,
      start: '2030-06-15T21:00',
      end: '2030-06-15T23:00',
      timezone: 'Europe/Madrid',
    }

    const created = await request.post(url, { data: body })
    expect(created.status()).toBe(201)
    const eventId = (await created.json()).data.id as string

    const invalid = await request.post(url, { data: { ...body, end: '2030-06-15T20:00' } })
    expect(invalid.status()).toBe(422)
    const badRange = await request.get(`${url}?from=2030-01-01T00:00:00Z&to=2031-01-01T00:00:00Z`)
    expect(badRange.status()).toBe(422)
    expect((await badRange.json()).data.code).toBe('invalid_range')

    const stranger = await playwright.request.newContext({ baseURL })
    await signUp(stranger, 'Extraño')
    expect((await stranger.get(`${url}?from=2030-06-01&to=2030-07-01`)).status()).toBe(404)
    expect((await stranger.post(url, { data: body })).status()).toBe(404)
    expect((await stranger.delete(`${url}/${eventId}`)).status()).toBe(404)

    const token = (
      await (
        await request.post(`/api/calendars/${calendarId}/invitations`, { data: { role: 'viewer' } })
      ).json()
    ).data.token as string
    await stranger.post(`/api/invitations/${token}/accept`)

    expect((await stranger.get(`${url}?from=2030-06-01&to=2030-07-01`)).status()).toBe(200)
    expect((await stranger.post(url, { data: body })).status()).toBe(403)
    expect(
      (await stranger.patch(`${url}/${eventId}`, { data: { ...body, title: 'x' } })).status(),
    ).toBe(403)
    expect((await stranger.delete(`${url}/${eventId}`)).status()).toBe(403)
    const rsvp = await stranger.put(`${url}/${eventId}/attendance`, { data: { status: 'going' } })
    expect(rsvp.status()).toBe(200)
    await stranger.dispose()

    const series = await request.post(url, {
      data: { ...body, recurrence: { freq: 'daily', interval: 1, count: 3 } },
    })
    expect(series.status()).toBe(201)
    const seriesId = ((await series.json()).data.id as string).split('@')[0]!
    expect((await request.delete(`${url}/${seriesId}?scope=nope`)).status()).toBe(422)
    const badOccurrence = await request.delete(
      `${url}/${encodeURIComponent(`${seriesId}@2030-06-20T19:00:00.000Z`)}?scope=single`,
    )
    expect(badOccurrence.status()).toBe(422)
    expect((await badOccurrence.json()).data.code).toBe('invalid_occurrence')
    const bothEnds = await request.post(url, {
      data: { ...body, recurrence: { freq: 'daily', interval: 1, count: 3, until: '2030-07-01' } },
    })
    expect(bothEnds.status()).toBe(422)
  })
})
