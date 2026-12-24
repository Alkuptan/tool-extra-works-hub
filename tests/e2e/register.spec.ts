import { test, expect, type Page } from "@playwright/test";

/**
 * The register's main screens, end to end, one role at a time.
 *
 * Prerequisites as for auth.spec.ts: the local database with the seeded dev
 * users (admin@, member@, pm@dev.local). The admin tests add their own case
 * (unit E2E-<time>) and work on that, so nothing depends on which cases the
 * database already holds.
 */

const PASSWORD = "devpassword123";
const UNIT = `E2E-${Date.now().toString(36).toUpperCase()}`;
// the test case's own quotation number: nine digits from the clock, so two runs never share one
const QUOTATION = String(900000000 + (Date.now() % 99999999));

async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/^password$/i).fill(PASSWORD);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

const STANDARD = [
  "Unit",
  "Stream",
  "Quotation",
  "Invoice paid on",
  "Invoice amount",
  "Scope",
  "Status",
  "PM",
  "Contractor",
  "Progress",
  "Max contractual",
  "Latest note",
];
/** The admin's list ends with the box to type the progress in. */
const ADMIN_STANDARD = [...STANDARD, "Current progress"];

async function headings(page: Page): Promise<string[]> {
  return page
    .locator("thead tr:first-child th")
    .evaluateAll((cells) => cells.map((c) => (c.textContent ?? "").replace(/[▲▼↕]/g, "").trim()));
}

test.describe.configure({ mode: "serial" });

test.describe("admin", () => {
  test.beforeEach(async ({ page }) => {
    await login(page, "admin@dev.local");
  });

  test("All cases shows the standard columns under every filter", async ({ page }) => {
    await page.goto("/cases");
    expect(await headings(page)).toEqual(ADMIN_STANDARD);
    await page.getByRole("link", { name: "After Delivery", exact: true }).click();
    await page.waitForURL(/stream=after_delivery/);
    expect(await headings(page)).toEqual(ADMIN_STANDARD);
    await page.getByRole("link", { name: "In progress", exact: true }).click();
    await page.waitForURL(/status=in_progress/);
    expect(await headings(page)).toEqual(ADMIN_STANDARD);
  });

  test("the list grows by the next rows only, and keeps its length", async ({ page }) => {
    await page.goto("/cases");
    await expect(page.locator("tbody tr").first()).toBeVisible();
    const more = page.getByRole("button", { name: "Show more" });
    // needs a register longer than the first screenful (the seeded one is short)
    test.skip(!(await more.isVisible().catch(() => false)), "fewer cases than one screenful");
    const before = await page.locator("tbody tr").count();
    const reads: string[] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.pathname === "/cases") reads.push(request.method());
    });
    await more.click();
    await expect.poll(() => page.locator("tbody tr").count()).toBeGreaterThan(before);
    const after = await page.locator("tbody tr").count();
    // one request for the new rows; the page itself is not read again
    expect(reads).toEqual(["POST"]);
    await expect(page.getByText(new RegExp(`^Showing ${after} of`))).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`show=${after}`));
    // no case twice
    const links = await page
      .locator("tbody tr td:first-child a")
      .evaluateAll((all) => all.map((a) => a.getAttribute("href")));
    expect(new Set(links).size).toBe(links.length);
    // a reload comes back as long
    await page.reload();
    await expect(page.locator("tbody tr")).toHaveCount(after);
  });

  test("the meeting list: late cases, a note from the row, and the export", async ({ page }) => {
    await page.goto("/cases");
    const schedule = page.getByRole("group", { name: "Schedule" });
    // behind and delayed are two buttons, not one (plan 049)
    await expect(schedule.getByRole("link", { name: /Behind or delayed/ })).toHaveCount(0);
    await schedule.getByRole("link", { name: "Delayed", exact: true }).click();
    await page.waitForURL(/sched=delayed/);
    await expect(schedule.getByRole("link", { name: "Delayed", exact: true })).toHaveAttribute(
      "aria-current",
      "true",
    );
    await expect(page.getByLabel("Contractor")).toBeVisible();
    // the list is narrowed to a project (the zone), the address carries it
    // by a tick list, as in a spreadsheet (plan 088): one project left out
    await page.goto("/cases");
    await page.getByRole("button", { name: "Project: all" }).click();
    await page.locator("[data-pick] label", { hasText: "Demo Bay" }).click();
    await page.locator("[data-pick]").getByRole("button", { name: "OK" }).click();
    // written as "all but Demo Bay", or as the others by name where they are fewer
    await page.waitForURL(/zone=/);
    const zone = new URL(page.url()).searchParams.get("zone") ?? "";
    expect(zone.startsWith("!")).toBe(/Demo Bay/i.test(zone));
    await expect(page.getByRole("button", { name: "Project: all" })).toHaveCount(0);
    // an address saved before, with one value, still opens on it
    await page.goto("/cases?zone=demo%20bay");
    await expect(page.getByRole("button", { name: "Project: Demo Bay" })).toBeVisible();
    await expect(page.locator("tbody tr").first()).toBeVisible();
    // a note is added without opening the case, and shows as the latest
    await page.goto("/cases?status=in_progress");
    const cell = page.getByRole("button", { name: /^Notes of/ }).first();
    await cell.click();
    const note = `Meeting note ${Date.now()}`;
    await page.getByRole("dialog").getByLabel("New note").fill(note);
    await page.getByRole("dialog").getByRole("button", { name: "Add note" }).click();
    await expect(cell).toContainText(note);
    // the list over the whole screen: the same boxes, and Esc brings the page back
    await page.getByRole("button", { name: "Enlarge" }).click();
    await expect(page.getByRole("button", { name: "Close large view" })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Notes of/ }).first()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Enlarge" })).toBeVisible();
    // No PM lists the running cases nobody holds, never a finished one
    await page.goto("/cases?pm=none");
    await expect(page.getByText(/^Showing /)).toBeVisible();
    await expect(page.locator("tbody").getByText("Completed", { exact: true })).toHaveCount(0);
    await page.goto("/cases?status=in_progress");
    // the export offers the columns and downloads a workbook
    await page.getByRole("button", { name: "Export" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Latest note")).toBeVisible();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      dialog.getByRole("button", { name: "Download Excel" }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^Cases \d{4}-\d{2}-\d{2}\.xlsx$/);
  });

  test("a click on a heading sorts a list, here and on the cases list", async ({ page }) => {
    // a short list sorted in the browser: Units by its first column, both ways
    await page.goto("/units");
    const head = page.locator("thead th[data-sortable]").first();
    await expect(head).toBeVisible();
    const firstColumn = () =>
      page
        .locator("tbody tr[data-sort-key] td:first-child")
        .evaluateAll((cells) => cells.map((cell) => (cell.textContent ?? "").trim()));
    const natural = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });
    await head.click({ position: { x: 3, y: 3 } });
    await expect(head).toHaveAttribute("aria-sort", "ascending");
    const up = await firstColumn();
    expect(up).toEqual([...up].sort(natural));
    await head.click({ position: { x: 3, y: 3 } });
    await expect(head).toHaveAttribute("aria-sort", "descending");
    const down = await firstColumn();
    expect(down).toEqual([...down].sort(natural).reverse());
    // the cases list sorts in the database: a column that had no sort before
    await page.goto("/cases");
    await page.locator("thead").getByRole("link", { name: /^Unit/ }).first().click();
    await page.waitForURL(/sort=unit_code/);
    await expect(page.locator("thead th[aria-sort]").first()).toContainText("Unit");
    // a second click turns it round, a third puts the empty ones on top
    await page.locator("thead").getByRole("link", { name: /^Unit/ }).first().click();
    await page.waitForURL(/dir=desc/);
    await page.locator("thead").getByRole("link", { name: /^Unit/ }).first().click();
    await page.waitForURL(/dir=blank/);
    await expect(page.locator("thead th[data-empty-first]")).toContainText("empty first");
    await page.locator("thead").getByRole("link", { name: /^Unit/ }).first().click();
    await page.waitForURL(/dir=asc/);
    // the paid date starts with the latest: today, then yesterday and back (plan 073)
    await page
      .locator("thead")
      .getByRole("link", { name: /^Invoice paid on/ })
      .click();
    await page.waitForURL(/sort=invoice_paid_on&dir=desc/);
    await expect(page.locator("thead th[aria-sort=descending]")).toContainText("Invoice paid on");
  });

  test("adds a case by hand and lands on its page", async ({ page }) => {
    await page.goto("/cases");
    await page.getByRole("link", { name: "Add a case" }).click();
    await page.getByLabel("Unit", { exact: true }).fill(UNIT);
    await page.getByLabel("To be constructed").selectOption("after_delivery");
    await page.getByLabel("Scope of work").fill("Pergola");
    await page.getByLabel("Quotation number").fill(QUOTATION);
    await page.getByLabel("Invoice amount before VAT (EGP)").fill("150000");
    await page.getByLabel("Contractual duration (days)").fill("60");
    await page.getByLabel(/Why is it added by hand/).fill("End-to-end test case");
    await page.getByRole("button", { name: "Add case" }).click();
    await page.waitForURL(/\/cases\/[0-9a-f-]{36}$/);
    await expect(page.getByText("Placeholder number")).toBeVisible();
    await expect(page.getByRole("button", { name: /^Unit/ })).toContainText(UNIT);
    // the tabs of the case page
    for (const tab of [
      "Status and schedule",
      "Details and money",
      "Client emails",
      "Updates and newsletter",
      "History",
    ]) {
      await expect(page.getByRole("link", { name: tab, exact: true })).toBeVisible();
    }
    // each tab opens its own content (Details and money once opened nothing)
    await page.getByRole("link", { name: "Details and money", exact: true }).click();
    await page.waitForURL(/tab=details/);
    await expect(page.getByText("Agreements").first()).toBeVisible();
    await page.getByRole("link", { name: "Status and schedule", exact: true }).click();
    await page.waitForURL(/\/cases\/[0-9a-f-]{36}$/);
  });

  test("changes a value from its card, with a note, and History keeps it", async ({ page }) => {
    await page.goto(`/cases?q=${UNIT}`);
    await page.locator("tbody tr td a").first().click();
    await page.waitForURL(/\/cases\/[0-9a-f-]{36}$/);
    await page.getByRole("button", { name: /Durations/ }).click();
    await page.getByLabel("New value").fill("75");
    // no note, no save
    await expect(page.getByRole("button", { name: "Save change" })).toBeDisabled();
    // the admin's hold card has a note box too (it now shows on every case): take the dialog's
    await page.getByRole("dialog").getByLabel("Note (required)").fill("Agreed with the client");
    await page.getByRole("button", { name: "Save change" }).click();
    await expect(page.getByRole("button", { name: /Durations/ })).toContainText("75 days");
    await page.getByRole("link", { name: "History", exact: true }).click();
    await page.waitForURL(/tab=history/);
    await expect(page.getByText("Agreed with the client")).toBeVisible();
  });

  test("gives the case to a PM and takes it back, from All cases", async ({ page }) => {
    await page.goto(`/cases?q=${UNIT}`);
    const row = page.locator("tbody tr").first();
    await row.getByRole("button", { name: "Unassigned" }).click();
    const select = page.getByLabel("Give it to");
    const pmName = await select.locator("option").nth(1).textContent();
    await select.selectOption({ index: 1 });
    await page.getByRole("button", { name: "Assign", exact: true }).click();
    await expect(row.getByRole("button", { name: pmName ?? "" })).toBeVisible();
    await expect(row).toContainText("Not started");

    await row.getByRole("button", { name: pmName ?? "" }).click();
    await page.getByLabel("Give it to").selectOption("none");
    // unassigning needs a note
    await expect(page.getByRole("button", { name: "Unassign", exact: true })).toBeDisabled();
    await page.getByRole("dialog").getByLabel(/^Note/).fill("Back to the pool");
    await page.getByRole("button", { name: "Unassign", exact: true }).click();
    await expect(row.getByRole("button", { name: "Unassigned" })).toBeVisible();
    await page.goto(`/cases?pm=none&q=${UNIT}`);
    await expect(page.locator("tbody tr")).toHaveCount(1);
  });

  test("Project managers has the Zones card: a team for each zone", async ({ page }) => {
    await page.goto("/project-managers");
    await expect(page.getByText("Zones", { exact: true })).toBeVisible();
    // the seeded cases name a zone; with no team yet the card says to add one first
    await expect(
      page.getByLabel("Team for Demo Bay").or(page.getByText("Add a team above first.")),
    ).toBeVisible();
  });

  test("a case page steps to the unit's other cases, and the list comes back as it was left", async ({
    page,
  }) => {
    await page.goto("/cases?q=DEMO-02&dir=asc");
    await page.locator("tbody tr a").first().click();
    await page.waitForURL(/\/cases\/[0-9a-f-]{36}/);
    const strip = page.getByRole("navigation", { name: "Cases of DEMO-02" });
    const opened = page.url();
    await strip.locator("a:not([aria-current])").first().click();
    await page.waitForURL((url) => url.href !== opened && /\/cases\/[0-9a-f-]{36}/.test(url.href));
    await expect(strip.locator("a[aria-current=page]")).toHaveCount(1);
    await page.getByRole("link", { name: /Back to the list, as you left it/ }).click();
    await page.waitForURL(/\/cases\?q=DEMO-02&dir=asc/);
    // the menu too, from another screen; Clear gives the full list back
    await page.goto("/holidays");
    await expect(page.locator("nav a", { hasText: "All cases" }).first()).toHaveAttribute(
      "href",
      /q=DEMO-02/,
    );
    await page.goto("/cases?q=DEMO-02&dir=asc");
    await page.getByRole("link", { name: "Clear every filter" }).click();
    await page.waitForURL((url) => url.pathname === "/cases" && url.search === "");
  });

  test("the admin shows Contractual days from Columns and types the days in the row", async ({
    page,
  }) => {
    await page.goto(`/cases?q=${UNIT}`);
    await page.getByRole("button", { name: /^Columns/ }).click();
    await page.locator("#col-contractual_days").click();
    // the list changes when the menu closes, not at each tick (plan 071)
    await expect(page.locator("thead")).not.toContainText("Contractual days");
    await page.keyboard.press("Escape");
    await expect(page.locator("thead")).toContainText("Contractual days");
    const box = page.getByLabel(`Contractual days of ${UNIT}`);
    await box.fill("64");
    await page.getByRole("button", { name: "Save days" }).click();
    await expect(page.getByText(`${UNIT}: 64 contractual days.`)).toBeVisible();
    await page.reload();
    await expect(page.getByLabel(`Contractual days of ${UNIT}`)).toHaveValue("64");
    // back to the standard view for the tests that follow
    await page.getByRole("button", { name: /^Columns/ }).click();
    await page.getByRole("button", { name: "Standard view" }).click();
    await expect(page.locator("thead")).not.toContainText("Contractual days");
  });

  test("the admin moves the progress box among the columns", async ({ page }) => {
    await page.goto(`/cases?q=${UNIT}`);
    expect(await headings(page)).toEqual(ADMIN_STANDARD);
    await page.getByRole("button", { name: /^Columns/ }).click();
    // it is always shown: its tick is off
    await expect(page.locator("#col-entry")).toBeDisabled();
    await page
      .getByRole("button", { name: "Move Current progress (the box you type in) earlier" })
      .click();
    const moved = [...STANDARD.slice(0, -1), "Current progress", "Latest note"];
    // not at each arrow: once, when the menu closes (plan 071)
    expect(await headings(page)).toEqual(ADMIN_STANDARD);
    await page.keyboard.press("Escape");
    await expect.poll(() => headings(page)).toEqual(moved);
    await page.reload();
    expect(await headings(page)).toEqual(moved);
    // back to the standard view for the tests that follow
    await page.getByRole("button", { name: /^Columns/ }).click();
    await page.getByRole("button", { name: "Standard view" }).click();
    await expect.poll(() => headings(page)).toEqual(ADMIN_STANDARD);
  });

  test("the bulk sheet saves typed cells with one note, or nothing", async ({ page }) => {
    await page.goto(`/cases/bulk?q=${UNIT}`);
    await page.getByLabel(`${UNIT}: scope`).fill("Pergola and deck");
    await page.getByLabel(`${UNIT}: planned days`).fill("40");
    await expect(page.getByText("2 changes not saved")).toBeVisible();
    await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
    await page.getByLabel("Note for these changes").fill("End-to-end bulk edit");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("No changes yet")).toBeVisible();
    await page.goto(`/cases?q=${UNIT}`);
    await expect(page.locator("tbody tr").first()).toContainText("Pergola and deck");

    // a new row without a unit refuses the whole save
    await page.goto(`/cases/bulk?q=${UNIT}`);
    await page.getByLabel(`${UNIT}: scope`).fill("Must not be saved");
    await page.getByRole("button", { name: "Add a case" }).click();
    await page.getByLabel("New case: invoice amount").fill("5");
    await page.getByLabel("Note for these changes").fill("Missing unit on purpose");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("A new case needs a unit.")).toBeVisible();
    await page.reload();
    await expect(page.getByLabel(`${UNIT}: scope`)).toHaveValue("Pergola and deck");
  });

  test("contractual days for a pasted list of quotations: checked, then applied", async ({
    page,
  }) => {
    await page.goto(`/cases/bulk?q=${UNIT}`);
    const quotation = QUOTATION;
    await page.getByRole("button", { name: "Durations for a list" }).click();
    const dialog = page.getByRole("dialog");
    // a line that is not a number is reported and nothing can be checked
    await dialog.getByLabel("Quotations").fill(`${quotation}\t88\nnot-a-number 5`);
    await expect(dialog.getByText(/not a quotation number/)).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Check" })).toBeDisabled();
    await dialog.getByLabel("Quotations").fill(`${quotation}\t88\n999999999`);
    await dialog.getByLabel(/Days for the lines/).fill("30");
    await dialog.getByRole("button", { name: "Check" }).click();
    await expect(dialog.getByText("1 case will change.")).toBeVisible();
    await expect(dialog.getByText("Not in the register: 999999999")).toBeVisible();
    // no note, no save
    await expect(dialog.getByRole("button", { name: "Apply to 1 case" })).toBeDisabled();
    await dialog.getByLabel(/^Note/).fill("Durations from the contract");
    await dialog.getByRole("button", { name: "Apply to 1 case" }).click();
    await expect(page.getByText("Contractual days set on 1 case.")).toBeVisible();
    await expect(page.getByLabel(`${UNIT}: contractual days`)).toHaveValue("88");
  });

  test("the activity log shows the saved case figures and asks for them again", async ({
    page,
  }) => {
    await page.goto("/activity");
    const card = page.getByRole("region", { name: "Saved case figures" });
    await expect(card).toContainText("Every case last worked out:");
    await expect(card).toContainText("Waiting now:");
    const again = card.getByRole("button", { name: "Work out again" });
    // asked already in the last 10 minutes (a second run on the same database)
    if ((await again.count()) === 1) {
      await again.click();
      await expect(
        page.getByText("Every case will be worked out again within 10 minutes."),
      ).toBeVisible();
    }
    await expect(card.getByRole("button", { name: "Asked: within 10 minutes" })).toBeDisabled();
  });

  test("the activity log shows a change and reverts it once", async ({ page }) => {
    await page.goto(`/activity?q=${UNIT}&kind=change`);
    await expect(page.getByRole("heading", { name: "Activity log" })).toBeVisible();
    await page.waitForLoadState("networkidle");
    const row = page.locator("tbody tr").filter({ hasText: "Pergola and deck" });
    await expect(row).toHaveCount(1);
    await expect(row).toContainText("scope");
    await row.getByRole("button", { name: "Revert" }).click();
    // a revert needs a note
    await expect(page.getByRole("button", { name: "Revert", exact: true }).last()).toBeDisabled();
    await page.getByLabel(/^Why/).fill("End-to-end revert");
    await page.getByRole("button", { name: "Revert", exact: true }).last().click();
    await expect(row.first()).toContainText("Reverted");
    await expect(page.locator("tbody")).toContainText("Reverted: End-to-end revert");
    await page.goto(`/cases?q=${UNIT}`);
    await expect(page.locator("tbody tr").first()).not.toContainText("Pergola and deck");
  });

  test("an admin tags a case as legacy, filters by it, and removes the tag", async ({ page }) => {
    await page.goto(`/cases?q=${UNIT}`);
    await page.locator("tbody tr").first().getByRole("link").first().click();
    await page.waitForURL(/\/cases\/[0-9a-f-]{36}/);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Mark as legacy" }).click();
    // the tag needs a note
    await expect(page.getByRole("button", { name: "Mark as legacy" }).last()).toBeDisabled();
    await page.getByLabel(/^Why/).fill("End-to-end legacy tag");
    await page.getByRole("button", { name: "Mark as legacy" }).last().click();
    await expect(page.getByRole("button", { name: "Remove legacy tag" })).toBeVisible();
    await expect(page.getByText("Legacy", { exact: true }).first()).toBeVisible();

    await page.goto(`/cases?q=${UNIT}&legacy=only`);
    await expect(page.locator("tbody tr")).toHaveCount(1);
    await expect(page.locator("tbody tr").first()).toContainText("Legacy");
    await page.goto(`/cases?q=${UNIT}&legacy=hide`);
    await expect(page.locator("tbody")).not.toContainText(UNIT);
    await expect(page.getByLabel("Legacy cases")).toHaveValue("hide");

    // back to a normal case for the tests that follow
    await page.goto(`/cases?q=${UNIT}`);
    await page.locator("tbody tr").first().getByRole("link").first().click();
    await page.waitForURL(/\/cases\/[0-9a-f-]{36}/);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Remove legacy tag" }).click();
    await page.getByLabel(/^Why/).fill("End-to-end: tag removed");
    await page.getByRole("button", { name: "Remove the tag" }).click();
    await expect(page.getByRole("button", { name: "Mark as legacy" })).toBeVisible();
  });

  test("an admin moves the legacy rule's dates and is told how many cases changed", async ({
    page,
  }) => {
    await page.goto("/cases");
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: /^Legacy: finished before/ }).click();
    await expect(page.getByLabel("Finished before")).toHaveValue("2026-01-01");
    await expect(page.getByLabel("No finish date: paid before")).toHaveValue("2025-01-01");
    // a note is needed
    await expect(page.getByRole("button", { name: "Apply", exact: true })).toBeDisabled();
    await page.getByLabel(/^Why/).fill("End-to-end: same dates again");
    await page.getByRole("button", { name: "Apply", exact: true }).click();
    await expect(page.getByText(/Legacy rule applied: \d/)).toBeVisible();
  });

  test("Targets and Contractor targets have the PM and contractor filters", async ({ page }) => {
    for (const path of ["/targets", "/contractor-targets"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      if (path === "/targets") {
        // the admin starts a month, or resets and recalculates one (plan 040)
        await expect(
          page.getByRole("button", { name: /Generate targets|Reset and recalculate/ }),
        ).toBeVisible();
        // tick lists, as on the cases list (plan 090)
        await expect(page.getByRole("button", { name: "PM: all" })).toBeVisible();
        await expect(page.getByRole("button", { name: "Contractor: all" })).toBeVisible();
        await expect(page.locator("thead").first()).toContainText("Achieved EGP");
        // After + Before together in one card, gone once one stream is chosen (plan 092)
        await expect(page.locator("[data-overall]")).toContainText("Overall");
        // After / Before Delivery narrows the list and stays chosen
        await page.locator("#filter-stream").selectOption("before_delivery");
        await expect(page).toHaveURL(/stream=before_delivery/);
        await expect(page.locator("#filter-stream")).toHaveValue("before_delivery");
        await expect(page.locator("[data-overall]")).toHaveCount(0);
      } else {
        await expect(page.locator("#filter-stream")).toHaveCount(0);
      }
    }
  });

  test("an admin links two cases of a unit as a sequence of works, and removes it", async ({
    page,
  }) => {
    // the seeded unit DEMO-02 has two cases: the second follows the first
    await page.goto("/cases/33333333-0000-4000-8000-000000000002");
    await page.getByRole("button", { name: "Follow another case" }).click();
    await page.getByLabel("Follows").selectOption("33333333-0000-4000-8000-000000000001");
    await page.getByLabel("How").selectOption("FS");
    await page.getByLabel(/^Why/).fill("e2e: second works after the first");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText(/Sequence saved/)).toBeVisible();
    await expect(
      page.getByText(/finish to start, no gap\. No mobilization is added\./),
    ).toBeVisible();
    await expect(page.getByText("follows GS-900001", { exact: true })).toHaveCount(2);
    // no date of this case was set by hand: nothing to warn about
    await expect(page.locator("[data-sequence-warning]")).toHaveCount(0);
    await page.goto("/cases/33333333-0000-4000-8000-000000000001");
    await expect(page.getByText(/Followed by/)).toContainText("GS-900002");
    await page.goto("/cases/33333333-0000-4000-8000-000000000002");
    await page.getByRole("button", { name: "Change", exact: true }).click();
    await page.getByRole("button", { name: "Remove the sequence" }).click();
    await expect(page.getByText(/Sequence removed/)).toBeVisible();
    await expect(page.getByText("follows GS-900001", { exact: true })).toHaveCount(0);
  });

  test("Due actions lists the new case under what it is missing", async ({ page }) => {
    await page.goto("/attention?check=no_pm");
    await expect(page.getByRole("heading", { name: /^No PM:/ })).toBeVisible();
    // a long list draws its first 50 cases: Show all draws the rest (plan 055)
    const showAll = page.getByRole("button", { name: "Show all" });
    // the list also grows by itself, which can move the button mid-click: try again
    const drawAll = async () => {
      for (let i = 0; i < 5 && (await showAll.isVisible()); i++) {
        await showAll.click({ timeout: 3000 }).catch(() => {});
      }
    };
    await drawAll();
    await expect(page.locator("tbody")).toContainText(UNIT);
    await expect(page.getByRole("heading", { name: /^The PMs' actions/ })).toBeVisible();
    await page.getByRole("link", { name: /No client email/ }).click();
    await page.waitForURL(/check=no_client_email/);
    await expect(page.getByRole("heading", { name: /^No client email:/ })).toBeVisible();
    await drawAll();
    await expect(page.locator("tbody")).toContainText(UNIT);
  });

  test("an admin adds the client email from a case page, and from the newsletter page", async ({
    page,
  }) => {
    // a case whose unit is in the Units list: saved on the unit
    await page.goto("/cases?q=DEMO-02");
    await page.locator("tbody tr").first().getByRole("link").first().click();
    await page.waitForURL(/\/cases\/[0-9a-f-]{36}/);
    await page.waitForLoadState("networkidle");
    await page
      .getByRole("button", { name: /client email/i })
      .first()
      .click();
    await expect(page.getByRole("heading", { name: "Client of unit DEMO-02" })).toBeVisible();
    await page.getByLabel("Client emails").fill("owner@example.test; second@example.test");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText(/Saved on unit DEMO-02 and its \d+ case/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Client email", exact: true })).toBeVisible();

    // the case made by hand has no unit record: saved on the case itself
    await page.goto(`/cases?q=${UNIT}`);
    await page.locator("tbody tr").first().getByRole("link").first().click();
    await page.waitForURL(/\/cases\/[0-9a-f-]{36}/);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Add client email" }).click();
    await page.getByLabel("Client emails").fill("byhand@example.test");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Client email saved on this case.")).toBeVisible();

    // the same button on the unit's newsletter page
    await page.goto("/newsletters/units");
    await page.locator('main a[href^="/newsletters/units/"]').first().click();
    await page.waitForURL(/\/newsletters\/units\/.+/);
    await expect(page.getByRole("button", { name: /client email/i }).first()).toBeVisible();
  });

  test("the timeline templates are listed and fill a quotation's schedule", async ({ page }) => {
    await page.goto("/newsletters/templates");
    await expect(
      page.getByRole("heading", { name: "Building works: core and shell only" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Add a template" })).toBeVisible();

    await page.goto("/newsletters/units");
    await page.locator('main a[href^="/newsletters/units/"]').first().click();
    await page.waitForURL(/\/newsletters\/units\/.+/);
    await page
      .getByRole("button", { name: /Build a time schedule for|Edit schedule/ })
      .first()
      .click();
    await page.getByRole("button", { name: "Use a template" }).first().click();
    await page
      .getByLabel("Template", { exact: true })
      .selectOption({ label: "Building works: core and shell only" });
    await page.getByLabel("Work starts on").fill("2027-01-01");
    await page.getByLabel("Contractual duration").selectOption("120");
    await page.getByRole("button", { name: "Fill the schedule" }).click();
    const names = page.getByPlaceholder("Activity, e.g. Concrete Works");
    await expect(names).toHaveCount(8);
    await expect(names.first()).toHaveValue("Mobilization");
    await expect(names.last()).toHaveValue("Handing Over");
    // mobilization is the 30 days before the start, outside the 120 days
    const dates = page.locator('main aside li input[type="date"]');
    await expect(dates.nth(0)).toHaveValue("2026-12-02");
    await expect(dates.nth(1)).toHaveValue("2026-12-31");
    await expect(dates.last()).toHaveValue("2027-05-01");
  });

  test("Emails lists newsletters too, and is searched and sorted", async ({ page }) => {
    await page.goto("/emails");
    await expect(page.getByRole("heading", { name: "Emails" })).toBeVisible();
    await page.getByRole("link", { name: "Newsletter", exact: true }).click();
    await expect(page).toHaveURL(/kind=newsletter/);
    // the seeded unit with work in progress never had a newsletter sent
    const row = page.locator("tbody tr").filter({ hasText: "DEMO-02" });
    await expect(row).toContainText("Newsletter");
    await expect(row).toContainText("never sent");
    await page.getByLabel("Search").fill("no such unit");
    await expect(page.getByText("Nothing matches the search.")).toBeVisible();
    await page.getByLabel("Search").fill("demo-02");
    await expect(row).toHaveCount(1);
    await page.getByRole("button", { name: "Sort by Unit" }).click();
    await expect(page.getByRole("button", { name: /^Sorted by Unit/ })).toBeVisible();
    await page.getByRole("link", { name: "Sent", exact: true }).click();
    await expect(page).toHaveURL(/state=sent/);
    await expect(page.getByRole("button", { name: /Sorted by Sent on/ })).toBeVisible();
  });

  test("the unit dates sheet downloads, and an untouched upload changes no dates", async ({
    page,
  }) => {
    await page.goto("/units");
    await page.getByRole("link", { name: "Unit dates sheet" }).click();
    await expect(page.getByRole("heading", { name: "Unit dates" })).toBeVisible();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: /Download the sheet/ }).click(),
    ]);
    expect(download.suggestedFilename()).toBe("unit-dates.xlsx");
    const path = await download.path();
    await page.locator('input[type="file"]').setInputFiles({
      name: "unit-dates.xlsx",
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: (await import("node:fs")).readFileSync(path),
    });
    await expect(page.getByText(/units read\. 0 would change, 0 would be added/)).toBeVisible();
    // units that cases carry and the list does not have would become legacy: not applied here
    await page.getByRole("button", { name: /Cancel|Close/ }).click();
  });

  test("downloads a full copy of the data as one workbook", async ({ page }) => {
    await page.goto("/data-feeds");
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Download a full copy" }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(
      /^Extra Works Hub full copy \d{4}-\d{2}-\d{2}\.xlsx$/,
    );
    await expect(page.getByText("Full copy downloaded")).toBeVisible();
    // the day is noted: Data feeds says so, and Due actions does not remind
    await expect(page.locator("[data-full-copy]")).toContainText(/Last full copy: .* \(today\)/);
    await page.goto("/attention");
    await expect(page.getByRole("heading", { name: "Due actions" })).toBeVisible();
    await expect(page.locator("[data-full-copy-due]")).toHaveCount(0);
  });

  test("the removed pages are gone and Help shows the admin's guide", async ({ page }) => {
    for (const path of ["/assignments", "/monthly-figures", "/newsletters/export"]) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBe(404);
    }
    await page.goto("/help");
    await expect(page.getByText("Bring in the latest invoices and agreements")).toBeVisible();
    await page.getByRole("link", { name: "Project manager's guide" }).click();
    await expect(page.getByText("Update the progress, every week")).toBeVisible();
  });
});

test.describe("viewer", () => {
  test("sees the register but cannot add, edit or bulk-edit", async ({ page }) => {
    await login(page, "member@dev.local");
    await page.goto("/cases");
    expect(await headings(page)).toEqual(STANDARD);
    await expect(page.getByRole("link", { name: "Add a case" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Edit in bulk" })).toHaveCount(0);
    // reads a case's notes from the list, cannot add one or type progress
    await page
      .getByRole("button", { name: /^Notes of/ })
      .first()
      .click();
    await expect(page.getByRole("dialog").getByLabel("New note")).toHaveCount(0);
    await page.getByRole("dialog").getByRole("button", { name: "Close" }).first().click();
    await expect(page.getByLabel("Current cumulative progress, percent")).toHaveCount(0);
    // the bounce lands on the register a moment after the skeleton (plan 036)
    await page.goto("/cases/bulk");
    await page.waitForURL((url) => url.pathname === "/cases");
    await page.goto("/cases/new");
    await page.waitForURL((url) => url.pathname === "/cases");
    // a case page has no editable boxes for a viewer
    await page.goto(`/cases?q=${UNIT}`);
    await page.locator("tbody tr td a").first().click();
    await page.waitForURL(/\/cases\/[0-9a-f-]{36}$/);
    await expect(page.locator('main button[title^="Change"]')).toHaveCount(0);
    // nor the sequence of works control
    await page.goto("/cases/33333333-0000-4000-8000-000000000002");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("button", { name: "Follow another case" })).toHaveCount(0);
    // the unit dates sheet is the admin's
    await page.goto("/units");
    await expect(page.getByRole("link", { name: "Unit dates sheet" })).toHaveCount(0);
    await page.goto("/units/dates");
    await page.waitForURL((url) => url.pathname === "/cases");
    await page.goto("/help");
    await expect(page.getByText("You can see everything except margin and dry cost")).toBeVisible();
  });
});

test.describe("project manager", () => {
  test("a screen the hosting plan refuses waits for its turn and opens by itself", async ({
    page,
  }) => {
    test.slow();
    await login(page, "pm@dev.local");
    await page.goto("/cases");
    await expect(page.getByRole("heading", { name: "My cases" })).toBeVisible();
    // the host refuses the first request for the Help screen, as it does in a busy minute
    let refusals = 1;
    await page.route("**/help**", (route) =>
      route.request().method() === "GET" && route.request().headers()["rsc"] && refusals-- > 0
        ? route.fulfill({ status: 503, contentType: "text/plain", body: "error code: 1102" })
        : route.continue(),
    );
    await page.getByRole("link", { name: "Help" }).first().click();
    await expect(page.getByText(/this screen is waiting for its turn/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Help" }).first()).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByText(/this screen is waiting for its turn/)).toHaveCount(0);
  });

  test("a screen left open says how old it is, and Refresh brings it up to date", async ({
    page,
  }) => {
    await page.clock.install();
    await login(page, "pm@dev.local");
    await page.goto("/help");
    await expect(page.getByRole("heading", { name: "Help" }).first()).toBeVisible();
    // a screen that has just arrived says nothing
    await expect(page.locator("[data-screen-age]")).toHaveCount(0);
    await page.clock.runFor("02:10");
    await expect(page.locator("[data-screen-age]")).toContainText("2 minutes ago");
    await page.locator("[data-screen-age]").getByRole("button", { name: "Refresh" }).click();
    await expect(page.locator("[data-screen-age]")).toHaveCount(0);
  });

  test("a progress figure saved in the list is tried again by itself when its answer is lost", async ({
    page,
  }) => {
    await login(page, "pm@dev.local");
    await page.goto("/cases?q=DEMO-02");
    const row = page
      .locator("tbody tr")
      .filter({ has: page.getByLabel("Current cumulative progress, percent") })
      .first();
    const box = row.getByLabel("Current cumulative progress, percent");
    const next = Math.round((Number(await box.inputValue()) + 0.01) * 100) / 100;
    // the first try never gets an answer, as when the hosting plan refuses it
    let lost = 1;
    await page.route("**/cases**", (route) =>
      route.request().method() === "POST" && lost-- > 0 ? route.abort() : route.continue(),
    );
    await box.fill(String(next));
    await row.getByRole("button", { name: "Save" }).click();
    await expect(row.getByRole("button", { name: "Trying again…" })).toBeVisible();
    await expect(page.getByText(`Saved ${next}%`).first()).toBeVisible({ timeout: 15_000 });
    // the row has taken the figure: the box keeps it and there is nothing left to save
    await expect(box).toHaveValue(String(next));
    await expect(row.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  test("a figure typed in the list is saved by Enter and by clicking out of the box", async ({
    page,
  }) => {
    await login(page, "pm@dev.local");
    await page.goto("/cases?q=DEMO-02");
    const row = page
      .locator("tbody tr")
      .filter({ has: page.getByLabel("Current cumulative progress, percent") })
      .first();
    const box = row.getByLabel("Current cumulative progress, percent");
    const start = Number(await box.inputValue());
    const first = Math.round((start + 0.01) * 100) / 100;
    const second = Math.round((start + 0.02) * 100) / 100;
    await box.fill(String(first));
    await box.press("Enter");
    await expect(page.getByText(`Saved ${first}%`).first()).toBeVisible({ timeout: 15_000 });
    await box.fill(String(second));
    await page.getByRole("heading", { name: "My cases" }).click();
    await expect(page.getByText(`Saved ${second}%`).first()).toBeVisible({ timeout: 15_000 });
    // a lower figure with no reason yet is not saved by leaving the box
    await box.fill(String(first));
    await page.getByRole("heading", { name: "My cases" }).click();
    await expect(row.getByLabel("Reason for lowering the progress")).toBeVisible();
    await expect(row.getByRole("button", { name: "Save" })).toBeEnabled();
    await page.reload();
    await expect(box).toHaveValue(String(second));
  });

  test("works from one cases list: the admin's filters plus the progress columns", async ({
    page,
  }) => {
    // nine screens in one test: on a full local register it needs more than
    // the usual half minute
    test.slow();
    await login(page, "pm@dev.local");
    // the first screen, and the old My cases address, are the one list
    await page.goto("/");
    await page.waitForURL((url) => url.pathname === "/cases");
    await page.goto("/my-cases?q=zzz");
    await page.waitForURL((url) => url.pathname === "/cases" && url.search === "?q=zzz");
    await page.goto("/cases");
    await expect(page.getByRole("heading", { name: "My cases" })).toBeVisible();
    // the standard columns, then the PM's four working columns (a totals row sits under them)
    expect(await headings(page)).toEqual([
      ...STANDARD,
      "Last progress",
      "Target this month",
      "Achieved this month",
      "Current progress",
    ]);
    await expect(page.getByText(/not updated this week/)).toBeVisible();
    // it opens on the open cases; Every status brings the finished ones back
    const status = page.getByRole("group", { name: "Status" });
    await expect(status.getByRole("link", { name: "Open" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    await status.getByRole("link", { name: "Every status" }).click();
    await page.waitForURL(/status=all/);
    await expect(status.getByRole("link", { name: "Every status" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    await expect(page.getByRole("link", { name: "Edit in bulk" })).toHaveCount(0);
    await page.goto("/cases/bulk");
    await page.waitForURL((url) => url.pathname === "/cases");
    await page.goto("/activity");
    await page.waitForURL((url) => url.pathname === "/cases");
    await page.goto("/attention");
    await expect(page.getByRole("heading", { name: "Due actions" })).toBeVisible();
    await expect(page.getByRole("heading", { name: /^My actions/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: /^Waiting on the admin/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Welcome email to send/ })).toBeVisible();
    // the newsletters due arrive after the screen: a number, then their list
    const newsletters = page.getByRole("link", { name: /Newsletter to send/ });
    await expect(newsletters).toHaveText(/Newsletter to send\s*[\d,]+$/);
    await newsletters.click();
    await expect(page.getByRole("heading", { name: /^Newsletter to send: [\d,]+$/ })).toBeVisible();
    // their own targets as a list, with the contractor's beside them
    await page.goto("/targets");
    await expect(page.getByRole("heading", { name: "My targets" })).toBeVisible();
    await expect(page.locator("thead").first()).toContainText("Contractor target");
    await expect(page.getByText("Enter the requirement")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Download Excel" })).toBeVisible();
    await page.goto("/help");
    await expect(page.getByText("Update the progress, every week")).toBeVisible();
  });
});
