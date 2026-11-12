/**
 * Stands in, on the server, for libraries that only ever run in the browser
 * (spreadsheet reading, PDF, PowerPoint, page capture, zip). They are loaded
 * when someone clicks Export / Import / Download, never while a page is
 * rendered on the server, so the server package does not need to carry them.
 * See next.config.ts and DECISIONS 0029.
 */
const browserOnly = new Proxy(
  {},
  {
    get() {
      throw new Error("This library runs in the browser only.");
    },
  },
);
export default browserOnly;
