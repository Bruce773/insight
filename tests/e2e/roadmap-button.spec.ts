import { expect, test } from "@playwright/test";

// Synthetic plans for navigation tests.
const plan = {
  version: 1, aspiration: "Explore a subject", horizon: "", occupation: null, ratings: {}, action: "",
  duration: { amount: 6, unit: "months" },
  roadmap: { skills: [], steps: [{ id: "step-1", text: "Explore a course", at: 2, source: "user" }] },
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("local-model-download-preference", "declined"));
});

test("guests can return to their browser roadmap, download it and create a share link", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.route("**/api/auth/session", (route) => route.fulfill({ json: {} }));
  await page.goto("/");
  const shortcut = page.getByRole("button", { name: "See Your Roadmap" });
  await expect(page.getByText("Guest progress is stored on this device.")).toBeVisible();
  await expect(shortcut).toHaveCount(0);

  await page.getByRole("button", { name: "Your plan" }).click();
  await page.getByRole("button", { name: /Manually Build My Plan/i }).click();
  await page.getByText("Add a step manually").click();
  await page.getByLabel("Add your own step").fill("Explore a course");
  await page.getByRole("button", { name: "Add step", exact: true }).click();
  await expect(shortcut).toBeVisible();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("insight-guest-plan") || "{}").roadmap?.steps?.length)).toBe(1);
  await page.reload();
  await shortcut.click();

  await expect(page.getByRole("heading", { name: "Your roadmap is ready" })).toBeVisible();
  await expect(page.locator(".roadmap-final-view")).toContainText("Explore a course");
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download as JSON" }).click();
  expect((await downloadPromise).suggestedFilename()).toMatch(/^roadmap-.*\.json$/);
  await page.getByRole("button", { name: "Generate share link" }).click();
  const link = await page.getByLabel("Roadmap share link").inputValue();
  await page.goto(link);
  await expect(page.getByRole("heading", { name: "Shared Roadmap" })).toBeVisible();
  await expect(page.getByText("Explore a course")).toBeVisible();
});

test("an empty browser roadmap does not show the shortcut", async ({ page }) => {
  await page.route("**/api/auth/session", (route) => route.fulfill({ json: {} }));
  await page.addInitScript((draft) => localStorage.setItem("insight-guest-plan", JSON.stringify(draft)), {
    ...plan, roadmap: { skills: [], steps: [] },
  });
  await page.goto("/");
  await expect(page.getByText("Your guest draft was restored from this browser.")).toBeVisible();
  await expect(page.getByRole("button", { name: "See Your Roadmap" })).toHaveCount(0);
});

test("signed-in users can open an older saved roadmap when the newest plan has none", async ({ page }) => {
  await page.route("**/api/auth/session", (route) => route.fulfill({ json: { user: { id: "test-user" } } }));
  await page.route("**/api/assessment/results", (route) => route.fulfill({ json: {
    items: [
      { id: "new", createdAt: "2025-01-02", payload: { ...plan, roadmap: undefined } },
      { id: "old", createdAt: "2025-01-01", payload: plan },
    ],
  } }));
  await page.goto("/");
  await page.getByRole("button", { name: "See Your Roadmap" }).click();
  await expect(page.getByRole("heading", { name: "Your roadmap is ready" })).toBeVisible();
  await expect(page.locator(".roadmap-final-view")).toContainText("Explore a course");
  await expect(page.getByRole("button", { name: "Generate share link" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Download as JSON" })).toBeVisible();
});

test("signed-in users can open and save a roadmap from their browser draft", async ({ page }) => {
  await page.route("**/api/auth/session", (route) => route.fulfill({ json: { user: { id: "test-user" } } }));
  await page.route("**/api/assessment/results", (route) => route.request().method() === "POST"
    ? route.fulfill({ status: 201, json: { id: "saved" } })
    : route.fulfill({ json: { items: [] } }));
  await page.addInitScript((draft) => localStorage.setItem("insight-guest-plan", JSON.stringify(draft)), plan);
  await page.goto("/");
  await page.getByRole("button", { name: "See Your Roadmap" }).click();
  await expect(page.locator(".roadmap-final-view")).toContainText("Explore a course");
  await page.getByRole("button", { name: "Save my plan" }).click();
  await expect(page.getByText("Plan saved to your account.")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("insight-guest-plan"))).toBeNull();
});

test("opening a saved roadmap asks before replacing the current work", async ({ page }) => {
  await page.route("**/api/auth/session", (route) => route.fulfill({ json: { user: { id: "test-user" } } }));
  await page.route("**/api/assessment/results", (route) => route.fulfill({ json: {
    items: [{ id: "saved", createdAt: "2025-01-01", payload: plan }],
  } }));
  await page.goto("/");
  const shortcut = page.getByRole("button", { name: "See Your Roadmap" });
  await expect(shortcut).toBeVisible();
  await page.getByRole("button", { name: "Aspirations" }).click();
  await page.getByLabel("Your aspiration").fill("Unsaved work");
  page.once("dialog", (dialog) => dialog.dismiss());
  await shortcut.click();
  await expect(page.getByLabel("Your aspiration")).toHaveValue("Unsaved work");
  page.once("dialog", (dialog) => dialog.accept());
  await shortcut.click();
  await expect(page.locator(".roadmap-final-view")).toContainText("Explore a course");
});
