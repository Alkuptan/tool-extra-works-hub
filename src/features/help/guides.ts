/**
 * The short guides shown on the Help page, one per role. Plain data, so the
 * wording is easy to keep in step with the screens: when a screen changes,
 * its lines here change in the same commit.
 */

export type GuideSection = {
  title: string;
  /** Where in the menu this happens. */
  where?: { label: string; href: string };
  steps: string[];
};

export type Guide = {
  role: "project_manager" | "admin" | "member";
  intro: string;
  sections: GuideSection[];
};

export const GUIDES: Record<Guide["role"], Guide> = {
  project_manager: {
    role: "project_manager",
    intro:
      "You see only the cases you hold. Three things are yours each week: the progress of every case, the newsletter of every unit, and the client emails.",
    sections: [
      {
        title: "Update the progress, every week",
        where: { label: "My cases", href: "/cases" },
        steps: [
          "My cases is your one list: it opens on your open cases. Each row is one case. Type the current total progress in the box at the end of the row and press Save, or press Enter, or just click somewhere else: a changed figure is saved when you leave the box (a lower figure waits for its reason). Type the total (for example 60), not what was added this week.",
          "The row shows the saved figure at once; the rest of the list (schedule, achieved this month, the totals) follows a few seconds after your last figure, so you can go down the list without waiting. If the tool is busy the button says Trying again… and the save is repeated by itself; your figure stays in the box. Only if you are told it is not saved yet, press Save again a moment later.",
          "The red count at the top says how many open cases you have not updated this week.",
          "A figure typed too high can be lowered: type the right one and give the reason. Below what the case started the month with, the box offers Send for approval: the figure waits for the admin on Requests and takes effect when approved.",
          "When many people use the tool in the same minute, a screen may say it is waiting for its turn: leave it, it opens by itself within a minute. Reloading the page or clicking again only makes the wait longer for everyone.",
          'A screen you had open in the last three minutes comes back at once, as you left it. What you save yourself always shows straight away; a change made by someone else can take up to three minutes to appear. When a screen is more than a minute old, the top of the page says so ("As of 2 minutes ago"): press Refresh beside it to bring it up to date.',
          "Achieved this month is the progress each case gained since the 1st, in % and EGP (green when it has reached its target, red when not). The grey row under the headings totals all your open cases, whatever you have filtered.",
          "Above the list are the filters the admin has: stream, status, schedule, dates and a search by case, unit or client. Press Every status to see your finished cases too (they have no progress box); Open brings you back. Click a heading to sort by it. The list grows as you scroll down.",
          "The Columns button lets you choose which columns you see and in what order (the arrows). The box you type progress in is listed there too, as Current progress (the box you type in): move it where you want it; it cannot be hidden or put first. The list changes once, when you close the menu, not at each tick or arrow. Standard view puts everything back.",
          "The Schedule buttons narrow the list: Behind schedule, Delayed and the others. A list of late cases opens with the most delayed days first; click a heading to sort another way (every column sorts). The first click on Invoice paid on lists the latest paid date first: today, then yesterday and back. A third click on the same heading puts the cases with nothing in that column on top (the heading then says: empty first), so you can fill them in; one more click goes back to A to Z. On every other list in the tool (Targets, Due actions, Units, Finance, the tables on a case page and the rest) a click on a heading sorts by that column too, and a second click turns it round; blanks stay at the bottom. Enlarge puts the list over the whole screen, with the same boxes to type in; Close large view or the Esc key brings the page back. The Contractor list narrows it to one contractor. The Project list narrows it to one project (the zone); No project gives the cases with no zone, to fill in. Export gives the cases the filters show at that moment.",
          "Latest note is the last column: click it to read a case's notes and add one without opening the case. The note goes on top with today's date and your name, and is kept in the case's history.",
          "A hold reason is written there too: when a case goes on hold, or its hold reason is changed, the reason becomes the latest note by itself.",
          "Actual finish, the day the works were finished: press Columns and tick Actual finish to see it in the list (click its heading for the latest first), tick it in Export to have it in the sheet, and find it on top of the case page. It is set by itself on the day 100% is saved.",
          "Export (top right) downloads every case the filters give as an Excel sheet, however many there are; a long list takes a few seconds and the button counts the cases as they arrive. Tick the columns you want, for example Unit, Status, Schedule and Latest note for a review meeting; your choice is remembered on this computer.",
          "Hold: on a case's page, click the Status card (or use the Status, notes and hold box), type the reason and press Put on hold. It takes effect at once, under your name, with no approval. Press Take off hold when work resumes: the planned and contractual finish move forward by the days it was on hold. A new finish date is still asked of the admin there.",
          "If you lead a team, the list is My team's cases: yours and your team's, with a PM filter. You can do on a team mate's case what they can: record progress, put it on hold or take it off, ask for a new finish date, prepare the client emails and the unit's newsletter. Whatever you do is recorded under your name. Targets and Due actions cover the team too.",
          "On Due actions, a row opens where the action is done: an email to send opens the case's Client emails, old progress opens My cases on that case.",
          "Newsletter to send, on Due actions, lists the units whose newsletter is due (14 days after the last one sent, a month for a Before Delivery unit, or never sent), with the last one sent and the days waiting. A row opens the unit's newsletter page. Its number shows a moment after the screen opens.",
        ],
      },
      {
        title: "See your targets for the month",
        where: { label: "Targets", href: "/targets" },
        steps: [
          "Once the admin issues the month, My targets lists each of your cases: progress at the start of the month, what to add, the target, the progress now and the difference (green when you are at or above the target, red when below), then the same in EGP.",
          "The list opens on its first 50 cases and adds more as you scroll down; Show all under the list draws every case at once. The cards, the totals row, sorting by a heading and Download Excel always cover every case.",
          'The cards on top total your target, what you achieved so far and the difference: one card for After and Before Delivery together, then one for each. Progress on a case that has no target this month (marked "no target", for example one given to you mid-month) counts as achieved too, so it can make up for a case that fell short. An open case with no PM in the zones of your team is on your cases list to pick up, but it is not on your targets and its progress is not counted as yours. A case with no stream (After / Before Delivery) is listed with Stream not set and counted in the totals under the list; ask the admin to set its stream.',
          "Contractor target and Contractor now show the contractor's own target on the same case and their progress from their invoices; hover to see each agreement. Contractor targets in the menu has the full list.",
          "The grey row under the headings totals your cases. Change the month at the top to look back.",
          "Each case is named by its quotation number here (for example GS-12345); a case with no quotation shows its invoice number. Click it to open the case.",
          "Delivery narrows the list to After Delivery or Before Delivery. Each is listed late and nearest finish first; a deadline already passed is marked late.",
          "Download Excel gives you the same list as a spreadsheet, with a total row, to work the figures in.",
        ],
      },
      {
        title: "See everything that is due",
        where: { label: "Due actions", href: "/attention" },
        steps: [
          "My actions are yours: cases with old progress, past their contractual finish, and the welcome and handover emails waiting to be sent.",
          "Cases with No PM on your list are the open cases of your team's zones that nobody holds yet. Anyone in the team can work on them; your team leader gives each one to a PM, and then it is only that PM's.",
          "Waiting on the admin shows what your cases need from the admin: a request to decide, a missing duration, client email and so on.",
          "Click a box to see its cases, and the unit to open one.",
          "A long list opens on its first 50 cases and adds more as you scroll down; Show all under the list draws every case. Sorting by a heading always covers the whole list.",
        ],
      },
      {
        title: "Use the tool on your phone",
        steps: [
          "The bar at the bottom holds your four main screens; More opens the whole menu.",
          "Rows of choices (stream, status, schedule) and the buttons at the top of a screen are one line each: slide them sideways with your finger.",
          "The cases list shows each case as a card: press the unit at the top of a card to open the case, type the progress in the box at the bottom of the card. Sort by, above the cards, slides sideways: press a heading to sort by it.",
          "Every other list (Targets, Due actions, Emails, Requests, Newsletters, Units, and the lists inside a case page) is drawn as cards the same way: each line of the list is one card, with every figure under its heading.",
          "To open the tool like an app, without the browser's bars: on an iPhone open it in Safari, press Share, then Add to Home Screen. On Android open it in Chrome, press the three dots, then Add to Home screen (or Install app).",
          "It is the same tool and the same sign-in; it needs the internet, nothing works offline.",
        ],
      },
      {
        title: "See the newly added cases",
        steps: [
          "The bell at the top right of every screen lists the cases added to the register in the last two weeks: the last 7 days, then the 7 days before. A project manager sees their own cases, everyone else all of them.",
          "The red number is how many were added since you last opened the bell; they carry a red dot in the list. Closing the bell marks them as seen, on this browser.",
          "The list opens as a small window under the bell and the screen behind stays usable. Click a case to open it.",
          "With the tool installed as an app, its icon carries the same number. On a computer: open the tool in Chrome or Edge and choose Install (the small screen-and-arrow sign in the address bar, or the three dots, then Save and share / Apps). On an iPhone: Add to Home Screen, then press the bell once and allow notifications when asked. The number is brought up to date when you open or use the tool, not while it is closed.",
        ],
      },
      {
        title: "Open a case",
        steps: [
          "The cards on top are the case at a glance: status with its schedule colour, progress with the target for today (green when you are at or above it, red when below), and the target for this month.",
          "Blue is ahead, cyan on schedule, orange behind, red delayed, black hold or cancelled, green completed.",
          "Under the title are the unit's other cases: click one to open it without going back to the list. Back to the list opens the list as you left it, with the same filters and sort; so does the menu. Clear every filter, under the filters, gives the full list again.",
          "The page opens on Status and schedule: one box with your notes, the hold and the finish date, then the dates. Details and money has the case's own figures and its agreements. History has every progress entry and assignment.",
          "The status follows the progress: 0% is Not started, above 0% In progress, 100% Completed. Nobody chooses these. Click the Status card to put the case on hold or take it off hold; when a hold ends the case goes back to the status its progress gives.",
          "Record progress is the line above the tabs. When you save 100% the case becomes Completed and today is its actual finish; the handover email stays due until you mark it sent.",
          "To ask for a new finish date, use the Status, notes and hold box on the Status and schedule tab. The admin approves it.",
          "A progress figure sent for approval (below what the case started the month with) waits in the same box; you can withdraw it there until the admin decides.",
        ],
      },
      {
        title: "Send the client emails",
        steps: [
          "On the case, open Client emails. The welcome email is due when a case gets its first PM (not when a case is handed over to you from another PM); the handover email when it reaches 100%.",
          "No client email yet? Type it in the Client email box and press Save for this client: it is kept for every case of the unit and its newsletter.",
          "The email's text is shown under each email; Hide the email text folds it away. Change the title and the name after Dear in The email greets.",
          "Press Open in Outlook, check the message, add your signature and send it from your own mailbox. Your team leader is copied by itself.",
          "For a handover email you can tick Add a handover page: the page opens with the photos chosen on the unit's newsletter; to use others, choose up to six from your computer (Use the newsletter's photos goes back). Add notes if you wish, and check the page shown. Open in Outlook then puts it in the email as a picture and attaches it as a PDF. The picture is as wide as the newsletter is in its email. The photos are not kept by the tool.",
          "To hand over several quotations of the same unit in one email: open any one of them that is at 100%. The box Hand over several quotations of this unit in one email lists the unit's other quotations at 100%: tick them (or Tick all). The email, the handover page and Mark as sent then cover them all. A quotation of the unit that is still running is named under the box with its progress: bring it to 100% first and it shows to tick.",
          "Then press Mark as sent. Marking the handover email sent is what completes the case.",
        ],
      },
      {
        title: "Prepare a unit's newsletter",
        where: { label: "Newsletters", href: "/newsletters/units" },
        steps: [
          "On the Units list, Progress narrows it to units above 0% (work has started) or at 0%.",
          "Open the unit. The left side has the controls in sections you can fold: click a section's title to close or open it; the line beside the title says where it stands (for example 2 of 3 on the newsletter, or 4 in use of 7). The small buttons at the top jump straight to a section. The right side shows the newsletter as the client will see it, as of today.",
          "Client: the name in grey is what the cases say. Press Tab in the empty box to take it, then change it if you need to, or just type another name.",
          "Several clients on one unit: separate the names with ; , / \\ or a dash that has a space on each side. A hyphenated name such as Abdel-Rahman stays one name.",
          "Tick the quotations to include. Add photos with Add photos, or connect the site photos folder once and pick from the unit's folder.",
          "The newsletter on the right always fits its side of the screen; use − / Fit / + above it to zoom in for a closer look.",
          "A quotation whose case is on hold shows an on hold mark in the list of quotations, and the Hold box tells you when cases are on hold but the newsletter does not say so.",
          "Time schedules: Add a hold puts a hold (or any stoppage) into the bars from one day to another and moves every later activity by its length. An activity the hold cuts through is split in two: the part before the hold stays, and the rest (marked cont.) starts the day after the hold ends. A hold during mobilization makes mobilization start again after it. Check the dates and save.",
          "Time schedules from a template: open the quotation's schedule and press Use a template. Pick the template (the ones for that kind of work come first; building works have a full build and a core and shell only version), the day work starts and the contractual duration, then Fill the schedule. Mobilization is the 30 days before the start and is not counted in the duration; the activities share the duration, and Handing Over takes its last 7 days (14 when the duration is 150 days or more). Change any bar you like, then save. The Templates tab lists them all; the admin changes them there.",
          "Layout: when a quotation has a time schedule you can still send photos only. Open Layout and choose Photos only; the schedule is kept and comes back when you choose With the timeline.",
          "One photo on its own fills the whole photo area, also under a time schedule.",
          "Two photos without a time schedule: in Photos choose One above the other or Side by side.",
          "A newsletter on hold: Take off hold is beside the On hold mark on the Units list, and in the Hold section on the unit's page.",
          "Area of Concern: each line is one point and is printed starting with a capital letter.",
          "Site photos folder: click its title to fold it away; its pictures scroll inside their own short window.",
          "Photos: tick Use on the ones for the newsletter, move one earlier or later with the arrows, and remove one with the bin on its corner. To clear out several, press Remove several, click the photos to go (or Mark the … not in use), then Remove … marked and confirm.",
          "Download the JPG, PDF or PowerPoint, or open the prepared email in Outlook and send it.",
          "When you prepare the email for a unit whose PM is someone else, that PM is copied on it as well as their team leader; a PM preparing their own email is not copied on it.",
          "Tick Sent on the Units list when it has gone. That is recorded on the case as an update sent.",
        ],
      },
      {
        title: "Put a unit's newsletter on hold",
        where: { label: "Newsletters", href: "/newsletters/units" },
        steps: [
          "On the unit's page, under the progress, type the reason and press Put the newsletter on hold. The Status on the newsletter the client gets then reads ON HOLD, and the Units list shows On hold and stops asking for it to be sent (you can still send it and tick Sent).",
          "It changes the newsletter only. The cases, their dates and their targets stay as they are; the reason is for the team and is not printed. To put a case itself on hold, use Put on hold on the case page.",
          "Press Take off hold when work is back to normal.",
        ],
      },
      {
        title: "When a newsletter is due",
        where: { label: "Newsletters", href: "/newsletters/units" },
        steps: [
          "An After Delivery newsletter is bi-weekly: the next one is due 14 days after the last one you ticked as sent. A Before Delivery newsletter is monthly: due on the same day of the next month. A unit that never had one is due now.",
          "A Before Delivery unit has its own page: the time schedule with a dashed line at the unit's delivery date, the delivery date, the amount in dollars, EW Status, one Planned Finish card (the unit's delivery date) and EW Actual Progress. Its footer reads Monthly Newsletter. Build its time schedule under Schedules as for any unit; without one the page shows photos only.",
          "On the Units list, under Last sent, a unit says due now or the date of the next one. The line at the top right counts the newsletters due.",
        ],
      },
      {
        title: "If you lead a team: give cases to your PMs",
        where: { label: "My cases", href: "/cases" },
        steps: [
          "Your list also holds the running cases nobody has yet in your team's zones: their PM reads Unassigned · your team. The PM filter's No PM (open cases) lists them alone.",
          "Click the PM of a row, or the PM box on the case page, and choose one of your team's PMs (yourself included). You can also move a case between your PMs, share it between two of them, or take it off a PM with a note.",
          "A case held by another team, or shared with one, is the admin's to move. So is a case in a zone that is not your team's.",
        ],
      },
    ],
  },
  admin: {
    role: "admin",
    intro:
      "You keep the register complete: bring the invoices in, give each case to a PM, fill what iGouna does not know, and set the month's targets and figures.",
    sections: [
      {
        title: "Bring in the latest invoices and agreements",
        where: { label: "Import", href: "/import" },
        steps: [
          "Download the Invoice Summary (or Invoice Detail) and the Agreement Report from iGouna, for each finance system.",
          "Choose the file, press Check the file, then Import. Existing invoices change only where iGouna's figures changed. Anything typed in the tool is kept.",
          "A new invoice on a unit that already has a running case goes to the PMs of that case by itself; the result says how many. Any other new invoice arrives as Unassigned and shows the team of its zone.",
        ],
      },
      {
        title: "Give cases to PMs",
        where: { label: "All cases", href: "/cases" },
        steps: [
          "Current progress, at the end of each open case's row, is where you type its progress without opening the case (lowering it asks for the reason). To have it elsewhere in the row, press Columns and use the arrows beside Current progress (the box you type in); Standard view puts it back at the end.",
          "Click the PM of a row to assign, share or unassign one case. The PM filter has No PM (open cases) for the running cases nobody holds.",
          "For many at once: Edit in bulk, tick the rows, choose the PM, Apply to ticked rows, then Save with a note.",
          "A new invoice needs its stream (After or Before Delivery) before it can be assigned.",
        ],
      },
      {
        title: "A case that is a fee, not works",
        steps: [
          "Set its scope to the fee: Land Utilization, Storage fees, Violation, Admin fees or Design fees. If no progress is recorded on it, the case becomes a fees case by itself: it leaves All cases and Due actions and no longer shows Unassigned.",
          "For any other case, open Details and money and change the Category box to Fees. The same box puts a case back to Works.",
        ],
      },
      {
        title: "Add the contractual durations",
        where: { label: "All cases", href: "/cases" },
        steps: [
          "iGouna's file has no durations. For one case at a time: press Columns, tick Contractual days, then type the days in the row and press Save days. Only you can type there; PMs and viewers read the figure.",
          "For many at once: Edit in bulk, then Durations for a list (paste quotation numbers with their days, Check, then Apply with a note), or tick rows and use Set days on ticked rows.",
        ],
      },
      {
        title: "Give each zone to a team",
        where: { label: "Project managers", href: "/project-managers" },
        steps: [
          "Under Zones, choose the team of each zone. It saves as you choose. The list is every zone and iGouna sector the cases carry, the busiest first.",
          "A running case with no PM in that zone then shows Unassigned · the team's name. The team's leader sees it on their own list and gives it to one of their PMs.",
          "A zone left on No team stays with you. Cases that already have a PM are not changed.",
        ],
      },
      {
        title: "Work from the due actions",
        where: { label: "Due actions", href: "/attention" },
        steps: [
          "My actions are yours: cases with no PM, no durations, no client email, no paid date, and requests to decide. The PMs' actions are theirs: old progress, late cases, and the welcome and handover emails to send. Pick a PM at the top to see one person's list.",
          "A long list opens on its first 50 cases and adds more as you scroll down; Show all under the list draws every case (it used to stop at 200). Sorting by a heading always covers the whole list.",
          "Durations, scope, stream and paid date are quickest in All cases → Edit in bulk: type into the cells, then Save once with a note. It saves everything or nothing.",
          'Contractual days for many cases at once (iGouna\'s report has none): on Edit in bulk tick the rows, type the days beside "or set their contractual days", press Set days on ticked rows, then Save with a note. Or press Durations for a list, paste the quotation numbers one a line (with their days after them, as two columns copied from Excel, or with one number of days for all), press Check to see what will change, add a note and Apply.',
          "On a case page, click any card or box with a pencil to change that one value, with a note.",
          "A case that is not in iGouna yet: All cases → Add a case.",
        ],
      },
      {
        title: "Client names and emails",
        where: { label: "Units", href: "/units" },
        steps: [
          "Units → Client names and emails: download the template, fill it in Excel, upload it, check the preview and apply.",
          "The quick way for one unit: open any of its cases, or its newsletter page, and press Add client email (Client email once it has one). Type the name and the emails, separated by a semicolon, and save.",
          "What you set on a unit is used on all its cases, the emails and the newsletter, and imports never replace it. Clear it on the unit's page to follow iGouna again.",
        ],
      },
      {
        title: "Teams and who is copied on emails",
        where: { label: "Project managers", href: "/project-managers" },
        steps: [
          "Each team has a leader with an email. Every email the tool prepares copies the PM's team leader and the list copied on everything.",
          "Set a PM's team in the PM's own row. Link each PM to their sign-in there too: without it they cannot see their cases.",
        ],
      },
      {
        title: "Each month",
        steps: [
          "Finance: type the month's figures from finance, and upload the two deferred files when finance closes the month.",
          "Targets: enter the revenue requirement, generate, adjust and issue. PMs see their targets once issued.",
          "Every target starts from the progress the case had before the 1st of the month; what a PM types during the month is counted as achieved, it does not move the target.",
          "After Delivery: a straight line from the start to the planned finish. Before Delivery, unit extension, outdoor room and interiors: no target until a first progress is in, then what is left in equal monthly parts up to the planned finish. Before Delivery, pools, landscape, SOG and the rest: in the six months before the unit's delivery, what is left in equal monthly parts, started or not; earlier only once the case has progress. A case past its end owes all that is left. A case on hold, or with no PM, gets no target. The RE team's Before Delivery cases get a target only once they have progress: what is left, in equal monthly parts up to the unit's delivery.",
          "The requirement is what each stream adds up to. When the dates give less, the extra is spread over every started case in proportion to what its dates already ask, none past 100%. When the dates give more, every case is brought down in the same proportion, so the PMs' targets total the requirement. Enter the requirement before you generate or reset.",
          "Reset and recalculate works the month out again, for every PM or only the ones you tick (the others keep their targets). You can do it after issuing too, until the month ends: the PMs see the new targets at once.",
          "External furniture cases are left out of Targets: no target, and not counted in the totals or the achieved figures. They stay on the cases list as normal. This applies from the next time a month is generated or reset.",
          "Hold target, in the Change column, keeps one case out of the targets until you press Release target; the note says why. Override types a case's target by hand.",
          'The filters are on top (delivery, PM, contractor); the cards under them follow the filters and show the target, what was achieved so far and the difference: Overall (After + Before Delivery, the same figures as the totals row of the list), then one card per stream. The overall gap to the requirement is the gap of each stream added: a stream over its requirement does not cover the other one. A case marked "no target" gained progress this month without having a target (added mid-month): what it gained counts in the achieved figures. A case with no stream is listed with Stream not set and counted in the list totals, in neither card: set its stream on the case. A new case on a handed-over unit with no dates takes After Delivery by itself. Download Excel gives the list in view with a sub-total per stream above the total. Gap to the requirement is the requirement minus what was achieved so far, every case with progress counted. The progress of every case on the 1st is kept as its start for the month.',
          "The Targets list shows, per case, the progress at the start of the month, the target, the progress now and the difference, the contractor's target and progress on the same case, then the target, achieved and difference in EGP. Each PM sees the same list for their own cases.",
          "The Targets list opens on its first 50 cases and adds more as you scroll; Show all under the list draws them all (do that before using the browser's find on page). The cards, the totals row, sorting and Download Excel always cover every case.",
          "Download Excel on Targets gives one workbook for the cases listed: a summary by PM, every case on one sheet, and a sheet per PM. Filter first to export one PM or one contractor.",
          "Contractor targets: upload the contractor progress template, then generate after the PM targets. Its figures are the contractor's own progress from their invoices; the PM's figure is shown beside it to compare. The same PM and contractor filters and totals apply. Enlarge above a table lays it over the whole screen; Close large view or Esc puts it back.",
          "Contractor review sheet (top of Contractor targets) downloads an Excel list for checking the contractors invoices: a line for each contractor agreement with the quotation, the contractor, the contractor serial, GS or OD, the unit, the stream, the PM and the progress the PM has recorded now. After Delivery and Before Delivery are both in it, whatever month or filter is on the screen. The first column joins the system and the serial (GS-209) to use in a VLOOKUP.",
          "Review contractor invoices (top of Contractor targets, admin only): choose the Excel files the Red Sea contractors sent for the month (Golf and Marina, Gouna Services and OD Real Estate) and press Review. Each line of an invoice is set against the PM progress: the contractor before, this month and total, the PM at the start and the end of the month, and a check (same, contractor ahead of PM, PM ahead of contractor). Revenue is the case invoice before VAT, times the agreement divided by the dry cost of the case, times the PM progress; the same on the contractor figures is beside it. A row is one agreement (one contractor serial), so a quotation with two agreements shows on two rows. Invoice value is the value in the file times what the contractor added this month (total minus before), next to what the file claims. Where a statement has the value with its tax (the Marina files), that is the value read, so the total is the one at the bottom of the contractor's file. Difference is the contractor total minus the PM progress at the month end, as a percentage and in EGP of the agreement; PM now is beside it. To try a figure, type in Approved total on a line (it starts as the contractor total): the approved invoice value and the revenue follow at once, and the boxes above the list show the invoice as claimed against as approved. Approve at the PM progress brings every line where the contractor is ahead down to the PM figure; Back to the invoice clears what you typed. What you type is kept when you press Save for the month (below); Download Excel carries it too, and in the workbook the APPROVED TOTAL column can be changed and the figures recalculate. Lines at 100% that did not move are left out. Not found in the tool lists the serials the tool does not hold. Download Excel gives a summary and a tab per file. The files are read on your computer and are not kept.",
          "Save for the month (beside Download Excel, after a review) keeps the approved invoice: each line of the contractor files that moved or is not at 100%, with the total you approved, one invoice per contractor and system for the month. Saving the same month again replaces it, after asking. Two files from the same contractor and system with different cases: review them together and save once, they are kept as one invoice (saved one after the other, the second would replace the first). Saved months at the bottom of the screen lists what is kept with the invoice claimed and approved and the revenue of the day it was saved. Open brings the month back without the files, with your approved totals, set against the tool as it is today, so you can go on, download or save again. The bin removes a month, after asking. Only admins see it. Saved invoices are in Download a full copy (sheets Saved invoices and Saved invoice lines).",
        ],
      },
      {
        title: "People and sign-ins",
        where: { label: "Users", href: "/admin/users" },
        steps: [
          "Invite a colleague and send them the one-time link it shows. New sign-in link does the same for someone who forgot their password.",
        ],
      },
      {
        title: "Emails and newsletters: due and sent",
        where: { label: "Emails", href: "/emails" },
        steps: [
          "Due lists the welcome and handover emails waiting, and every unit whose newsletter is due: 14 days after its last one sent (a month for Before Delivery), or never sent. Waiting is how many days past the due day; Last newsletter is the date of the last one sent.",
          "Sent lists what went out: each welcome and handover email, and every newsletter ticked as sent, with its date.",
          "All, Welcome, Work handover and Newsletter narrow the list. Type in Search to find a case, unit, client or PM; click a heading to sort by it, and again to reverse.",
          "Click a line to open the case's emails, or the unit's newsletter page.",
          "The number beside Emails in the menu is everything due: welcome and handover emails plus newsletters. The newsletter part appears a moment after the page.",
        ],
      },
      {
        title: "Unit dates in one sheet, and legacy units",
        where: { label: "Units", href: "/units" },
        steps: [
          "Units, then Unit dates sheet. Download the sheet: every unit with its contractual delivery date, readiness date, handover date, whether it is a legacy unit, and how many cases it has.",
          "Change or add dates in Excel, add rows for new units, and upload it back. You see what would change before anything is saved, then give one note and apply. An empty date cell clears that date. Dates you set here are kept: the source files do not replace them.",
          "A unit that has cases and is not in the sheet you upload becomes a legacy unit: already delivered, no dates. The preview names them; untick the box if you uploaded only part of the list. Writing Yes in the Legacy unit column does the same, and clearing it removes the tag.",
          "A new case with no After / Before Delivery takes it from these dates: paid from 6 months before the delivery date onwards, after the handover, or on a legacy unit is After Delivery; paid earlier is Before Delivery. Cases that already have it set are never changed.",
          "A case with no paid date takes its invoice date (the invoice files have no paid-on column), and a case with no zone takes its sector; when the file has no sector, the zone of the unit's other cases or of the neighbouring units (same letters in front of the code) when they agree. A paid date or zone you typed is never replaced. A case with no client name takes the name of the unit's other cases when they all carry the same one.",
        ],
      },
      {
        title: "Filter the cases like a spreadsheet",
        where: { label: "All cases", href: "/cases" },
        steps: [
          "Status, Schedule, Project, Contractor and PM each open a list of every value with a tick box. Untick the ones you do not want, or press Select all to clear the ticks and tick only the few you want, then OK.",
          "Type in the search box of a long list to find a value; Select all then ticks or unticks only what was found.",
          "The box shows what is chosen: all, one name, 3 of 12, or all but 2. Clear in the list removes that filter; Clear every filter under the boxes removes them all.",
          "(No project), (No contractor) and No PM are the cases with nothing there: untick them to leave those cases out, or tick only them to find the cases to complete.",
          "The rows of buttons above still work for one click on one value. The filters also rule the totals, Edit in bulk and the Export.",
          "Targets, Contractor targets and Due actions have the same tick lists: PM and Contractor on the two targets screens, PM on Due actions. The cards, the totals and the Excel download follow them.",
        ],
      },
      {
        title: "Two quotations that are a sequence of works",
        where: { label: "All cases", href: "/cases" },
        steps: [
          "Open the case that comes second. Under Schedule, press Follow another case and choose the case of the same unit it follows.",
          "Choose how: finish to start (it starts the day after the other finishes), start to start, finish to finish, or start to finish. Add a gap in days if there is one (minus for an overlap) and a short reason.",
          "Its planned start and finish now follow the other case's planned dates as they stand (after a hold or a revised date), not its contractual finish, and no 30 days of mobilization are added. When the first case moves, the second moves by itself.",
          "A date you set by hand on the case still wins: the Sequence of works line then says in amber which date is set by hand and does not follow. Clear that date to let it follow. Change or Remove the sequence from the same place; both are kept in the history.",
          "Contract finish: on a case's Status and schedule tab, click the Contract finish box, type the date and a note. It replaces the worked-out date, earlier or later; Max contractual and the schedule follow. Empty the date to go back to the worked-out one.",
        ],
      },
      {
        title: "Legacy cases",
        where: { label: "All cases", href: "/cases" },
        steps: [
          "Old, closed cases carry a Legacy tag and are kept for the record with their dates, progress, PM and notes. Only you can change a legacy case; its PM can still see it.",
          "Which cases are legacy follows two dates you set with the Legacy button at the top of All cases: a closed case is legacy when it finished before the first date; if it has no finish date, when it was paid before the second. Move the dates on at the end of each year and press Apply. It tells you how many cases changed.",
          "Open cases are never tagged by the rule, so a Before Delivery case without a PM that is still running stays current.",
          "On a case page, Mark as legacy or Remove legacy tag sets one case by hand, with a note. The rule then leaves that case as you set it.",
          "In the filters: Legacy shown, Without legacy, or Only legacy. Only legacy also lists the historic invoices, which the list otherwise leaves out.",
        ],
      },
      {
        title: "See who did what, and put a change back",
        where: { label: "Activity log", href: "/activity" },
        steps: [
          "The list holds everything recorded, newest first: fields changed, settings, progress entries, assignments, requests, files brought in, client emails and newsletters. Filter by case or unit, kind, person and date.",
          "Revert puts one changed field back to what it was, with your note. It does this only if nothing changed that field since; otherwise it tells you, and you revert the later change first or correct the field by hand.",
          "The same Revert button is on a case's History tab. Assignments, holds and requests are undone on their own screens.",
          "Saved case figures, at the top: the tool keeps a worked-out copy of each case's dates, target and schedule status so lists can open faster. The card says when every case was last worked out, how many wait, and what the last check against the live calculation found. Work out again asks for every case to be redone within 10 minutes; use it only if the card shows a warning.",
        ],
      },
      {
        title: "The weekly update",
        where: { label: "Due actions", href: "/attention" },
        steps: [
          "At the top of your Due actions, Weekly update lists the files to upload each week and the day each was last uploaded. The week starts on Sunday; the box is amber until every file of the week is in.",
          "Units → Update from source files takes All Sales, the Inventory sheet and Ready Units, one at a time: you see what would change, then apply.",
          "Import takes the iGouna reports: the quotations (Invoice Summary or Invoice Detail) and the Agreement Report, once for Gouna Services (After Delivery) and once for OD Real Estate (Before Delivery).",
          "The Inventory sheet adds the units being built that are not in the unit list yet and fills an empty project or area. It never replaces a value, so the order of the uploads does not matter.",
        ],
      },
      {
        title: "Keep a copy",
        where: { label: "Data feeds", href: "/data-feeds" },
        steps: [
          "The tool has no automatic backup. Press Download a full copy every week and keep the file in a safe shared folder. It holds every table and the full history, and the contractor invoices saved for each month (sheets Saved invoices and Saved invoice lines).",
          "Data feeds shows when the last full copy was downloaded and by whom. After seven days your Due actions shows a reminder at the top until a new one is downloaded.",
          "Newsletters → Storage shows the space used by photos, and can remove old ones.",
        ],
      },
    ],
  },
  member: {
    role: "member",
    intro: "You can see everything except margin and dry cost, and change nothing.",
    sections: [
      {
        title: "The overall picture",
        where: { label: "Dashboard", href: "/dashboard" },
        steps: [
          "Choose After Delivery or Before Delivery, then narrow by year, month, zone, product, contractor, PM, status or unit.",
          "The table at the bottom lists the cases behind the numbers; the quote number opens the case.",
        ],
      },
      {
        title: "Find a case",
        where: { label: "All cases", href: "/cases" },
        steps: [
          "Use the stream and status buttons and the search box. The Columns button changes which columns you see.",
          "The Schedule buttons narrow the list: Behind schedule, Delayed and the others. A list of late cases opens with the most delayed days first; click a heading to sort another way (every column sorts). A third click on the same heading puts the cases with nothing in that column on top (the heading then says: empty first), so you can fill them in; one more click goes back to A to Z. On every other list in the tool (Targets, Due actions, Units, Finance, the tables on a case page and the rest) a click on a heading sorts by that column too, and a second click turns it round; blanks stay at the bottom. Enlarge puts the list over the whole screen, with the same boxes to type in; Close large view or the Esc key brings the page back. The Contractor list narrows it to one contractor. The Project list narrows it to one project (the zone); No project gives the cases with no zone, to fill in. Export gives the cases the filters show at that moment.",
          "Latest note is the last column: click it to read a case's notes and add one without opening the case. The note goes on top with today's date and your name, and is kept in the case's history.",
          "A hold reason is written there too: when a case goes on hold, or its hold reason is changed, the reason becomes the latest note by itself.",
          "Actual finish, the day the works were finished: press Columns and tick Actual finish to see it in the list (click its heading for the latest first), tick it in Export to have it in the sheet, and find it on top of the case page. It is set by itself on the day 100% is saved.",
          "Export (top right) downloads every case the filters give as an Excel sheet, however many there are; a long list takes a few seconds and the button counts the cases as they arrive. Tick the columns you want, for example Unit, Status, Schedule and Latest note for a review meeting; your choice is remembered on this computer.",
          "Status colours: blue ahead, cyan on schedule, orange behind, red delayed, black hold or cancelled, green completed.",
        ],
      },
      {
        title: "See what is due",
        where: { label: "Due actions", href: "/attention" },
        steps: [
          "The boxes count the open cases with something missing, late or waiting, by whose move it is: the admin's or the PMs'. Click one to list them.",
        ],
      },
      {
        title: "Newsletters",
        where: { label: "Newsletters", href: "/newsletters/units" },
        steps: ["Open a unit to see its newsletter as of today and download it."],
      },
    ],
  },
};
