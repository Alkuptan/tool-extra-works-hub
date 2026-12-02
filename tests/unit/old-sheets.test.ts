import { describe, expect, it } from "vitest";
import {
  OLD_BOOKS,
  cleanHeading,
  oldContractor,
  oldNotes,
  oldSheetStatus,
  tidyEmails,
  toNoteRow,
  toOldRow,
} from "../../scripts/old-sheet-rows";

const zones = new Map([
  ["ancient sands", "Ancient Sands"],
  ["phases", "Phases"],
  ["golf", "Golf"],
]);
const day = (iso: string) => new Date(`${iso}T00:00:00`);

describe("old planning sheets", () => {
  it("only closes cases: a running status from years ago is not taken", () => {
    expect(oldSheetStatus("Completed")).toBe("completed");
    expect(oldSheetStatus("Deemed to handed over")).toBe("completed");
    expect(oldSheetStatus("delivered")).toBe("completed");
    expect(oldSheetStatus("No Need To Deliver")).toBe("completed");
    expect(oldSheetStatus("VOID")).toBe("void");
    expect(oldSheetStatus("cancelled")).toBe("cancelled");
    for (const open of ["In Progress", "Not Started'", "Hold", "On Track", "Fees", null]) {
      expect(oldSheetStatus(open)).toBe("");
    }
  });
  it("cleans headings that carry line breaks", () => {
    expect(cleanHeading("Planned\nStart Date ")).toBe("Planned Start Date");
  });
  it("dates a finished row by its finish, and the others by the workbook", () => {
    const done = toOldRow(
      {
        "Invoice #": 7790,
        EW: "After Delivery",
        Zone: "Golf",
        "Scope of work": "Unit Extension",
        "Assigned PM": "Mostafa Essam",
        "Project Status": "Completed",
        "Progress % Current ": 1,
        "Actual Start": day("2023-09-23"),
        "Actual Finish Date": day("2024-04-08"),
        Duration: 90,
      },
      OLD_BOOKS["2025"],
      zones,
    );
    expect(done).toMatchObject({ invoice_id: "7790", poc: "1", as_of: "2024-04-08" });
    expect(done?.fields).toMatchObject({
      status: "completed",
      zone: "Golf",
      actual_finish: "2024-04-08",
      duration_days: "90",
    });
    const running = toOldRow(
      { "Invoice #": 1, "Project Status": "In Progress", "Progress % Current": 0.4 },
      OLD_BOOKS["2024"],
      zones,
    );
    expect(running).toMatchObject({ poc: "0.4", as_of: "2024-12-31" });
    expect(running?.fields.status).toBe("");
  });
  it("does not take a finish date later than the workbook itself", () => {
    const row = toOldRow(
      { "Invoice #": 2, "Actual Finish Date": day("2026-02-01"), "Project Status": "Completed" },
      OLD_BOOKS["2025"],
      zones,
    );
    expect(row?.fields.actual_finish).toBe("");
    expect(row?.as_of).toBe("2025-12-31");
  });
  it("reads the March 2024 layout: its own headings, older names of zones and PMs", () => {
    const row = toOldRow(
      {
        "Invoice #": 2459,
        Zone: "Ancient Sand",
        "Paid on": day("2019-10-20"),
        "Assigned Project Manager": "Omar Abdelhai",
        "Scope Of Works": "Swimming Pool",
        "Project Status": "Deemed to handed over",
        "Progress % Current ": 1,
        "Actual Finish": day("2022-01-25"),
      },
      OLD_BOOKS["2024-03"],
      zones,
    );
    expect(row).toMatchObject({ pm_name: "Omar Abd El Hai", poc: "1", as_of: "2022-01-25" });
    expect(row?.fields).toMatchObject({
      stream: "after_delivery",
      zone: "Ancient Sands",
      scope_of_work: "Swimming Pool",
      invoice_paid_on: "2019-10-20",
      actual_finish: "2022-01-25",
      status: "completed",
    });
    const phase = toOldRow({ "Invoice #": 3, Zone: "Phase 4" }, OLD_BOOKS["2024-03"], zones);
    expect(phase?.fields.zone).toBe("Phases");
    const unknown = toOldRow({ "Invoice #": 4, Zone: "Bostan" }, OLD_BOOKS["2024-03"], zones);
    expect(unknown?.fields.zone).toBe("");
  });
  it("carries the notes, the client emails and the contractor", () => {
    expect(oldNotes({ Notes: " Client\n delay ", "Hold Reason": "Waiting design" })).toBe(
      "Client delay\nHold reason: Waiting design",
    );
    expect(oldNotes({ Notes: 52599.75 })).toBe("");
    expect(tidyEmails("A@x.com; b@y.com,  not-an-email ;a@x.com;")).toBe("a@x.com; b@y.com");
    expect(oldContractor({ Contractor: "RSC Golf", "Contractor Serial (Agreement)": 1455 })).toBe(
      "RSC Golf (agreement 1455)",
    );
    expect(oldContractor({ Contractor: "Pending Agreement" })).toBe("");
    const row = toOldRow(
      {
        "Invoice #": 5,
        Contractor: "Maintenance",
        "Serial (Agreement)": 668,
        "E-mails": "d@medmark.eg;k@gmail.com",
        Notes: "Client to supply material",
      },
      OLD_BOOKS["2024-03"],
      zones,
    );
    expect(row?.contractor).toBe("Maintenance (agreement 668)");
    expect(row?.fields).toMatchObject({ client_email: "d@medmark.eg; k@gmail.com" });
    // notes are kept by their own pass, from every sheet
    expect(row?.fields.notes).toBeUndefined();
    expect(toNoteRow({ "Invoice # ": 5, Notes: "Client to supply material" })).toEqual({
      invoice_id: "5",
      note: "Client to supply material",
    });
    expect(toNoteRow({ "Invoice #": 5, Notes: null })).toBeNull();
    expect(toNoteRow({ "Invoice #": 9, "Contractor's Note": "Waiting memo" })?.note).toBe(
      "Contractor's note: Waiting memo",
    );
  });
});
