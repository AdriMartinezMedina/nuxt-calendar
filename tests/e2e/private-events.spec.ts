import { expect, test } from '@playwright/test'
import { createCalendar, createInvitation, open, openSettings, registerAndLand } from './helpers'

const TITLE = 'Dentista secreto'
const DESCRIPTION = 'Revision confidencial'
const PLACE = 'Clinica Norte'

test.describe('eventos privados', () => {
  test('los demás ven "Ocupado/a" y la API no filtra el contenido', async ({ page, browser }) => {
    await registerAndLand(page, 'Ana')
    await createCalendar(page, 'Privacidad')
    const link = await createInvitation(page, 'Editor')
    const id = /\/calendars\/([0-9a-f-]{36})/.exec(page.url())![1]!

    const guestContext = await browser.newContext({ locale: 'es-ES' })
    const guest = await guestContext.newPage()
    await registerAndLand(guest, 'Pau')
    await open(guest, link)
    await guest.getByRole('button', { name: 'Unirme al calendario' }).click()
    await expect(guest).toHaveURL(/\/calendars\/[0-9a-f-]{36}$/)

    // Ana crea un evento privado desde la interfaz.
    await open(page, `/calendars/${id}?view=day&date=2030-06-15`)
    await page.getByTestId('new-event').click()
    const form = page.getByRole('dialog')
    await form.getByLabel('Título').fill(TITLE)
    await form.getByLabel('Inicio').fill('2030-06-15T10:00')
    await form.getByLabel('Fin').fill('2030-06-15T11:00')
    await form.getByLabel('Lugar (opcional)').fill(PLACE)
    await form.getByLabel('Descripción (opcional)').fill(DESCRIPTION)
    await form.getByRole('switch', { name: 'Privado' }).click()
    await form.getByRole('button', { name: 'Crear', exact: true }).click()
    await expect(page.getByText('Evento creado', { exact: true })).toBeVisible()

    // La creadora lo ve todo y con candado.
    const own = page.getByTestId('event-chip').filter({ hasText: TITLE })
    await expect(own).toBeVisible()
    await expect(own.getByTestId('event-private-icon')).toBeVisible()
    await own.click()
    await expect(page.getByTestId('event-detail')).toContainText(PLACE)
    await expect(page.getByTestId('event-detail')).toContainText(DESCRIPTION)
    await expect(page.getByTestId('event-edit')).toBeVisible()
    await page.keyboard.press('Escape')

    // Pau solo ve "Ocupado/a" con el horario.
    for (const view of ['day', 'week', 'month', 'agenda']) {
      await open(guest, `/calendars/${id}?view=${view}&date=2030-06-15`)
      const busy =
        view === 'agenda' ? guest.getByTestId('agenda-event') : guest.getByTestId('event-chip')
      const busyChip = busy.filter({ hasText: 'Ocupado/a' }).first()
      // En móvil el mes pinta puntos y deja los chips ocultos.
      if (view === 'month') await expect(busyChip).toBeAttached()
      else await expect(busyChip).toBeVisible()
      await expect(guest.getByText(TITLE)).toHaveCount(0)
    }
    await open(guest, `/calendars/${id}?view=day&date=2030-06-15`)
    await guest.getByTestId('event-chip').filter({ hasText: 'Ocupado/a' }).click()
    const detail = guest.getByTestId('event-detail')
    await expect(detail).toBeVisible()
    await expect(detail).toContainText('2030')
    await expect(detail).not.toContainText(PLACE)
    await expect(detail).not.toContainText(DESCRIPTION)
    await expect(detail).not.toContainText('Ana')
    await expect(guest.getByTestId('event-edit')).toHaveCount(0)
    await expect(guest.getByTestId('event-delete')).toHaveCount(0)
    await expect(guest.getByTestId('rsvp-going')).toHaveCount(0)

    // La API no contiene ninguno de los datos privados, ni en el listado ni en el detalle.
    const listResponse = await guest.request.get(
      `/api/calendars/${id}/events?from=2030-06-01T00:00:00Z&to=2030-07-01T00:00:00Z`,
    )
    expect(listResponse.status()).toBe(200)
    const listText = await listResponse.text()
    const { data } = JSON.parse(listText) as { data: { id: string; masked: boolean }[] }
    expect(data).toHaveLength(1)
    expect(data[0]!.masked).toBe(true)
    const detailResponse = await guest.request.get(`/api/calendars/${id}/events/${data[0]!.id}`)
    expect(detailResponse.status()).toBe(200)
    for (const text of [listText, await detailResponse.text()]) {
      for (const secret of [TITLE, DESCRIPTION, PLACE, 'Ana', 'health']) {
        expect(text).not.toContain(secret)
      }
    }

    // Pau no puede editarlo, borrarlo ni responder.
    const eventUrl = `/api/calendars/${id}/events/${data[0]!.id}`
    const body = {
      title: 'Hack',
      start: '2030-06-15T10:00',
      end: '2030-06-15T11:00',
      timezone: 'Europe/Madrid',
    }
    expect((await guest.request.patch(eventUrl, { data: body })).status()).toBe(403)
    expect((await guest.request.delete(eventUrl)).status()).toBe(403)
    expect(
      (await guest.request.put(`${eventUrl}/attendance`, { data: { status: 'going' } })).status(),
    ).toBe(403)

    // Tampoco el propietario del calendario podría ver lo de otros; la creadora sigue viéndolo intacto.
    const ownDetail = await page.request.get(eventUrl)
    expect((await ownDetail.json()).data).toMatchObject({
      title: TITLE,
      location: PLACE,
      masked: false,
    })

    await openSettings(page)
    await guestContext.close()
  })

  test('un evento privado de un editor es opaco incluso para la propietaria', async ({
    page,
    browser,
  }) => {
    await registerAndLand(page, 'Ana')
    await createCalendar(page, 'Opaco')
    const link = await createInvitation(page, 'Editor')
    const id = /\/calendars\/([0-9a-f-]{36})/.exec(page.url())![1]!

    const guestContext = await browser.newContext({ locale: 'es-ES' })
    const guest = await guestContext.newPage()
    await registerAndLand(guest, 'Pau')
    await open(guest, link)
    await guest.getByRole('button', { name: 'Unirme al calendario' }).click()
    await expect(guest).toHaveURL(/\/calendars\/[0-9a-f-]{36}$/)
    const created = await guest.request.post(`/api/calendars/${id}/events`, {
      data: {
        title: TITLE,
        description: DESCRIPTION,
        start: '2030-06-15T10:00',
        end: '2030-06-15T11:00',
        timezone: 'Europe/Madrid',
        private: true,
      },
    })
    expect(created.status()).toBe(201)

    await open(page, `/calendars/${id}?view=agenda&date=2030-06-15`)
    await expect(page.getByTestId('agenda-event').filter({ hasText: 'Ocupado/a' })).toBeVisible()
    await expect(page.getByText(TITLE)).toHaveCount(0)
    await page.getByTestId('agenda-event').click()
    await expect(page.getByTestId('event-edit')).toHaveCount(0)
    await guestContext.close()
  })
})
