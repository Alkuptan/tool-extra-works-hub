import { describe, expect, it } from "vitest";
import { handoverPageView } from "@/features/client-emails/handover-page";
import {
  buildEml,
  dlpEnd,
  emailDate,
  renderBody,
  renderSubject,
} from "@/features/client-emails/render";

const template = `Dear {{client_name}},

This is {{pm_name}}, for unit **{{unit}}** Quotation No.**{{quotation}}**.

**Before commencement:**

{{key_points}}

Survey: {{survey_link}}`;

const fields = {
  client_name: "Mr. Yasser & Ms. Nadine",
  pm_name: "Omar Zaky",
  unit: "Y-72",
  quotation: "20276",
  key_points: ["Remove belongings.", "  ", "Restoration within scope."],
  survey_link: "https://api.whatsapp.com/send/?phone=20216650&text=PM",
};

describe("renderBody", () => {
  const { html, text } = renderBody(template, fields);
  it("fills fields, keeps bold, and escapes what the client typed", () => {
    expect(html).toContain("Dear Mr. Yasser &amp; Ms. Nadine,");
    expect(html).toContain("<b>Y-72</b>");
    expect(html).not.toContain("**");
  });
  it("turns the key points into a list, skipping blank ones", () => {
    expect(html).toContain(
      "<ul><li>Remove belongings.</li><li>Restoration within scope.</li></ul>",
    );
    expect(text).toContain("• Remove belongings.\n• Restoration within scope.");
  });
  it("makes the survey a link", () => {
    expect(html).toContain('<a href="https://api.whatsapp.com/send/?phone=20216650&amp;text=PM">');
  });
});

describe("renderSubject", () => {
  it("fills fields and drops markup", () => {
    expect(
      renderSubject("{{unit}} – **{{scope}}** – Welcome Mail", {
        unit: "Y-72",
        scope: "Painting works",
      }),
    ).toBe("Y-72 – Painting works – Welcome Mail");
  });
});

describe("buildEml", () => {
  const eml = buildEml({
    to: "client@example.com",
    cc: "a@elgouna.com; b@elgouna.com",
    subject: "Y-72 – Welcome",
    html: "<p>Hi</p>",
    text: "Hi",
    attachment: { name: "CY-291B-SOG.zip", type: "application/zip", base64: "UEsDBA==" },
  });
  it("opens in Outlook as an unsent message from the user's own mailbox", () => {
    expect(eml.startsWith("X-Unsent: 1\r\n")).toBe(true);
    expect(eml).not.toMatch(/^From:/m);
    expect(eml).toContain("To: client@example.com");
    expect(eml).toContain("Cc: a@elgouna.com; b@elgouna.com");
  });
  it("encodes a non-ASCII subject and carries the attachment", () => {
    expect(eml).toMatch(/^Subject: =\?UTF-8\?B\?/m);
    expect(eml).toContain('filename="CY-291B-SOG.zip"');
    expect(eml).toContain("UEsDBA==");
  });
});

describe("dates", () => {
  it("writes dd-mm-yyyy and adds twelve months for the DLP", () => {
    expect(emailDate("2026-11-10")).toBe("10-11-2026");
    expect(dlpEnd("2026-11-10")).toBe("2027-11-10");
    expect(dlpEnd("2028-02-29")).toBe("2029-02-28");
  });
});

describe("the handover page in the email (plan 064 step 3)", () => {
  it("puts the picture in the body and keeps every attachment", () => {
    const eml = buildEml({
      to: "client@example.com",
      cc: "",
      subject: "Handover",
      html: "<p>Dear client</p>",
      text: "Dear client",
      attachment: { name: "photos.zip", type: "application/zip", base64: "QUJD" },
      attachments: [{ name: "page.pdf", type: "application/pdf", base64: "REVG" }],
      picture: { name: "page.jpg", base64: "R0hJ", widthPx: 600 },
    });
    expect(eml).toContain("multipart/related");
    expect(eml).toContain("Content-ID: <handover-page>");
    expect(eml).toContain('Content-Disposition: inline; filename="page.jpg"');
    expect(eml).toContain('filename="photos.zip"');
    expect(eml).toContain('filename="page.pdf"');
    // the related part closes before the attachments begin
    expect(eml.indexOf("page.jpg")).toBeLessThan(eml.indexOf("photos.zip"));
  });

  it("an email without the page is built as before", () => {
    const eml = buildEml({
      to: "a@example.com",
      cc: "",
      subject: "S",
      html: "<p>x</p>",
      text: "x",
    });
    expect(eml).not.toContain("multipart/related");
    expect(eml).not.toContain("cid:");
  });

  it("the page shows the handed-over cases as completed on the completion date", () => {
    const view = handoverPageView({
      unit: "AH-34",
      clientLine: "Mr. Mohamed Idris",
      pmName: "A PM",
      cases: [
        { quotation: "3151", scope: "Unit Extension", amountEgp: 1000, start: "2026-06-01" },
        { quotation: "2925", scope: "Outdoor room", amountEgp: 500, start: "2026-05-01" },
      ],
      completion: "2026-12-10",
      photos: Array.from({ length: 8 }, (_, i) => ({ url: `blob:${i}`, description: "p" })),
      notes: ["", " snag list closed "],
    });
    expect(view.verdict).toBe("COMPLETED");
    expect(view.progressPercent).toBe(100);
    expect(view.stage).toBe("handover");
    expect(view.quotationAmount).toBe(1500);
    expect(view.quoteReferences).toContain("3151");
    expect(view.startDate?.getMonth()).toBe(4);
    expect(view.finishDate?.getDate()).toBe(10);
    expect(view.photos).toHaveLength(6);
    expect(view.concerns).toEqual(["Snag list closed"]);
    expect(view.footerLabel).toBe("Work Handover");
    expect(view.ganttRows).toHaveLength(0);
  });
});
