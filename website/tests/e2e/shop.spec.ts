import { expect, test } from "@playwright/test";

test.describe("cart", () => {
  test("add, change quantity, remove, and persist across reloads", async ({ page }) => {
    await page.goto("/menu/");
    const menuGrid = page.getByTestId("menu-explorer");
    await menuGrid.locator('[data-add="all-day-breakfast--chilli-eggs"]').click(); // $25.19
    await menuGrid.locator('[data-add="iced--iced-matcha"]').click(); // $11.39
    await menuGrid.locator('[data-add="iced--iced-matcha"]').click();
    await menuGrid.locator('[data-add="coffee--espresso"]').click(); // $4.37
    await expect(page.getByTestId("cart-count")).toHaveText("4");

    await page.getByTestId("cart-button").click();
    const drawer = page.getByTestId("cart-drawer");
    await expect(drawer).toBeVisible();
    await expect(drawer.getByTestId("cart-lines").locator("li")).toHaveCount(3);
    await expect(drawer.getByTestId("qty-iced--iced-matcha")).toHaveText("2");
    await expect(drawer.getByTestId("cart-total")).toHaveText("$52.34"); // 25.19 + 2 x 11.39 + 4.37

    await drawer.getByTestId("qty-plus-coffee--espresso").click();
    await expect(drawer.getByTestId("cart-total")).toHaveText("$56.71");
    await drawer.getByTestId("qty-minus-iced--iced-matcha").click();
    await expect(drawer.getByTestId("cart-total")).toHaveText("$45.32");
    await drawer.getByTestId("remove-all-day-breakfast--chilli-eggs").click();
    await expect(drawer.getByTestId("cart-lines").locator("li")).toHaveCount(2);
    await expect(drawer.getByTestId("cart-total")).toHaveText("$20.13"); // 11.39 + 2 x 4.37

    // persists
    await page.reload();
    await expect(page.getByTestId("cart-count")).toHaveText("3");
    await page.getByTestId("cart-button").click();
    await expect(page.getByTestId("cart-total")).toHaveText("$20.13");

    // taking the last one of a line removes it
    await page.getByTestId("qty-minus-iced--iced-matcha").click();
    await expect(page.getByTestId("cart-lines").locator("li")).toHaveCount(1);

    // Escape closes, and the cart follows you to other pages
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("cart-drawer")).toBeHidden();
    await page.goto("/about/");
    await expect(page.getByTestId("cart-count")).toHaveText("2");
  });

  test("a demo order clears the cart, says it is a demo, and stamps the Passport", async ({ page }) => {
    await page.goto("/menu/");
    await page.locator('[data-add="coffee--flat-white"]').click();
    await page.getByTestId("cart-button").click();
    await expect(page.getByTestId("cart-drawer")).toContainText("nothing is ordered or charged");
    await page.getByTestId("place-order").click();
    await expect(page.getByTestId("order-placed")).toContainText("no order reached the café");
    await expect(page.getByTestId("order-placed")).toContainText("1 of 8");
    await page.getByTestId("cart-close").click();
    await expect(page.getByTestId("cart-count")).toHaveCount(0);

    await page.goto("/passport/");
    await expect(page.getByTestId("passport-card").getByTestId("stamps")).toHaveAttribute("data-stamps", "1");
  });
});
