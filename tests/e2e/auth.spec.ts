import { expect, test } from '@playwright/test'
import { PASSWORD, open, register, registerAndLand, uniqueEmail } from './helpers'

test.describe('autenticación', () => {
  test('la portada ofrece registro e inicio de sesión', async ({ page }) => {
    await open(page, '/')
    await expect(page.getByRole('heading', { name: 'Tu calendario, compartido' })).toBeVisible()
    await page.getByRole('main').getByRole('link', { name: 'Iniciar sesión' }).click()
    await expect(page).toHaveURL(/\/login$/)
  })

  test('registro, cierre de sesión e inicio de sesión', async ({ page }) => {
    const email = await registerAndLand(page, 'Ana')
    await expect(page.getByText('Aún no tienes calendarios')).toBeVisible()

    await page.getByTestId('user-menu').click()
    await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click()
    await expect(page).toHaveURL(/\/login$/)

    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Contraseña').fill(PASSWORD)
    await page.getByRole('button', { name: 'Entrar' }).click()
    await expect(page).toHaveURL(/\/calendars$/)
  })

  test('muestra errores de validación sin llamar al servidor', async ({ page }) => {
    await open(page, '/register')
    await page.getByLabel('Nombre').fill('Ana')
    await page.getByLabel('Email').fill('no-es-un-email')
    await page.getByLabel('Contraseña').fill('corta')
    await page.getByRole('button', { name: 'Crear cuenta' }).click()
    await expect(page.getByText('Introduce un email válido')).toBeVisible()
    await expect(page.getByText('al menos 8 caracteres')).toBeVisible()
    await expect(page).toHaveURL(/\/register$/)
  })

  test('rechaza credenciales incorrectas con un mensaje claro', async ({ page }) => {
    await open(page, '/login')
    await page.getByLabel('Email').fill(uniqueEmail('nadie'))
    await page.getByLabel('Contraseña').fill('whatever-123')
    await page.getByRole('button', { name: 'Entrar' }).click()
    await expect(page.getByRole('alert')).toContainText('Email o contraseña incorrectos')
  })

  test('no permite registrar dos veces el mismo email', async ({ page, browser }) => {
    const email = await registerAndLand(page, 'Ana')
    const other = await browser.newContext({ locale: 'es-ES' })
    const page2 = await other.newPage()
    await register(page2, 'Otra', email)
    await expect(page2.getByRole('alert')).toContainText('Ya existe una cuenta con ese email')
    await other.close()
  })

  test('las rutas protegidas redirigen al login y vuelven tras autenticarse', async ({ page }) => {
    await page.goto('/calendars')
    await expect(page).toHaveURL(/\/login\?redirect=(%2F|\/)calendars$/)

    await page.getByRole('link', { name: 'Crear cuenta' }).click()
    await expect(page).toHaveURL(/\/register\?redirect=(%2F|\/)calendars$/)
    await page.getByLabel('Nombre').fill('Ana')
    await page.getByLabel('Email').fill(uniqueEmail())
    await page.getByLabel('Contraseña').fill(PASSWORD)
    await page.getByRole('button', { name: 'Crear cuenta' }).click()
    await expect(page).toHaveURL(/\/calendars$/)
  })

  test('un usuario autenticado no ve login ni registro', async ({ page }) => {
    await registerAndLand(page)
    await page.goto('/login')
    await expect(page).toHaveURL(/\/calendars$/)
  })

  test('el idioma se puede cambiar a inglés', async ({ page }) => {
    await registerAndLand(page)
    await page.getByTestId('user-menu').click()
    await page.getByRole('menuitem', { name: 'English' }).click()
    await expect(page.getByRole('heading', { name: 'My calendars' })).toBeVisible()
  })

  test('el login con Google no se muestra si no está configurado', async ({ page }) => {
    await open(page, '/login')
    await expect(page.getByRole('link', { name: 'Continuar con Google' })).toHaveCount(0)
  })
})
