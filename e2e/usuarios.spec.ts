import { type Page, expect, test } from "@playwright/test";
import { CUENTAS, PASSWORD_DEMO, cerrarSesion, iniciarSesion, toast } from "./helpers";

// Cuentas semilla que no usan los otros specs: se pueden modificar sin efectos cruzados.
const DESACTIVABLE = "talento@agrolibertad.pe";
const PROMOVIBLE = "jobs@nubenorte.io";

/** Acepta el diálogo de confirmación de la aplicación. */
async function confirmar(page: Page, boton: string) {
  await page.getByRole("dialog").getByRole("button", { name: boton, exact: true }).click();
}

/** La tabla está paginada: se filtra por correo para que la fila sea visible. */
async function buscar(page: Page, email: string) {
  await page.getByLabel("Buscar usuario").fill(email);
  await expect(page.getByRole("row", { name: new RegExp(email) })).toBeVisible();
}

test.describe.serial("Admin > Usuarios", () => {
  test.beforeEach(async ({ page }) => {
    await iniciarSesion(page, CUENTAS.admin);
    await page.goto("/admin/usuarios");
    await expect(page.getByRole("heading", { name: "Usuarios" })).toBeVisible();
  });

  test("el admin no puede cambiar su propio rol ni desactivarse", async ({ page }) => {
    await buscar(page, CUENTAS.admin);
    const fila = page.getByRole("row", { name: new RegExp(CUENTAS.admin) });

    await expect(fila.getByText("Tú", { exact: true })).toBeVisible();
    await expect(fila.getByLabel(`Rol de ${CUENTAS.admin}`)).toBeDisabled();
    await expect(fila.getByRole("button", { name: /Desactivar/ })).toHaveCount(0);
  });

  test("cambia el rol de otra cuenta", async ({ page }) => {
    await buscar(page, PROMOVIBLE);
    await page.getByLabel(`Rol de ${PROMOVIBLE}`).selectOption("ADMIN");
    await confirmar(page, "Cambiar rol");

    await expect(toast(page, `${PROMOVIBLE} ahora es Administrador`)).toBeVisible();
    await expect(page.getByLabel(`Rol de ${PROMOVIBLE}`)).toHaveValue("ADMIN");
  });

  test("desactiva una cuenta, que ya no puede entrar, y la reactiva", async ({ page }) => {
    const fila = page.getByRole("row", { name: new RegExp(DESACTIVABLE) });
    await buscar(page, DESACTIVABLE);
    await fila.getByRole("button", { name: `Desactivar ${DESACTIVABLE}` }).click();
    await confirmar(page, "Desactivar");
    await expect(toast(page, `${DESACTIVABLE} fue desactivada`)).toBeVisible();
    await expect(fila.getByText("Desactivada")).toBeVisible();

    await cerrarSesion(page);
    await page.getByLabel("Correo electrónico").fill(DESACTIVABLE);
    await page.getByLabel("Contraseña", { exact: true }).fill(PASSWORD_DEMO);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(toast(page, "Tu cuenta está desactivada")).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);

    await iniciarSesion(page, CUENTAS.admin);
    await page.goto("/admin/usuarios");
    await buscar(page, DESACTIVABLE);
    await fila.getByRole("button", { name: `Reactivar ${DESACTIVABLE}` }).click();
    await expect(toast(page, `${DESACTIVABLE} fue reactivada`)).toBeVisible();

    await cerrarSesion(page);
    await iniciarSesion(page, DESACTIVABLE);
  });
});
