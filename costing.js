const lineItems = [
  ["Hosted application setup", "Prepared the application for hosted deployment.", "Platform", 3],
  ["PostgreSQL schema", "Added application tables, relationships, indexes, and initial row-level security settings.", "Platform", 8],
  ["PostgreSQL backend support", "Adapted database access and queries for the hosted database.", "Platform", 16],
  ["Hosted-only runtime", "Prevented production use of local SQLite; retained SQLite for automated tests.", "Platform", 3],
  ["Deployment configuration", "Added the application entrypoint, runtime dependencies, host/origin handling, and connection guidance.", "Platform", 6],
  ["Private workbook storage", "Added temporary private cloud storage for uploaded workbooks.", "Platform", 8],
  ["Resumable browser uploads", "Implemented direct, resumable workbook uploads.", "Imports", 12],
  ["Signed upload token handling", "Corrected token extraction and added compact-token validation.", "Imports", 3],
  ["Storage-key compatibility", "Supported newer opaque secret keys and legacy JWT service keys.", "Imports", 2],
  ["Durable import jobs", "Persisted import jobs and their status in the database.", "Imports", 14],
  ["Background import processing", "Added worker leases and recovery for interrupted processing.", "Imports", 10],
  ["Import progress polling", "Kept progress reporting resilient to temporary tracking failures.", "Imports", 4],
  ["Temporary-file cleanup", "Added source-file deletion, cleanup retries, and abandoned-upload handling.", "Imports", 6],
  ["Batched database inserts", "Reduced database round trips when importing records.", "Imports", 3],
  ["Upload size limits", "Aligned application and storage limits to 15 MiB and documented the project-wide limit.", "Imports", 2],
  ["Upload error diagnostics", "Surfaced server and storage response details in the interface.", "Imports", 4],
  ["Stuck-import controls", "Added safer import cancellation and history-clearing behavior.", "Imports", 4],
  ["Missing temporary-file handling", "Handled missing uploaded objects and corrected a capture-script syntax issue.", "Imports", 2],
  ["Workbook field mapping", "Mapped the requested spreadsheet fields into application records.", "Imports", 6],
  ["South African date parsing", "Corrected day-first spreadsheet date interpretation.", "Imports", 2],
  ["Import progress/database fixes", "Corrected import progress updates and data-capturer dashboard queries.", "Imports", 4],
  ["AI upload assistance", "Added AI guidance for workbook uploads and field mapping.", "AI", 10],
  ["AI request compatibility", "Improved compatibility handling for AI-assisted import requests.", "AI", 3],
  ["Administrator account creation", "Added administrator-managed account provisioning.", "Accounts", 8],
  ["Account profile settings", "Added profile and password-management options.", "Accounts", 6],
  ["Profile image uploads", "Added administrator profile-image handling.", "Accounts", 4],
  ["Dataset assignment", "Improved assignment of data capturers to one or more datasets.", "Accounts", 6],
  ["Capturer access rules", "Refined record ownership, draft editing, and submitted-record restrictions.", "Accounts", 8],
  ["Dataset selector updates", "Added refresh behavior and loading progress for available datasets.", "Accounts", 3],
  ["Destructive-action safeguards", "Improved dataset deletion confirmation and record-cleanup previews.", "Accounts", 4],
  ["Cognitive-gain reporting", "Added cognitive-gain values to assessment reports.", "Reporting", 6],
  ["Cognitive-gain visuals", "Added dashboard and report visualizations and hid unused default data.", "Reporting", 8],
  ["Report numeric alignment", "Aligned cognitive-gain values with report numeric columns.", "Reporting", 2],
  ["Performance action feedback", "Added clearer feedback for performance-related actions.", "Reporting", 3],
  ["Import dialog behavior", "Fixed dialog layout and prevented accidental dismissal while interacting with it.", "Interface", 3],
  ["Navigation cleanup", "Removed the empty navigation tab and refined related navigation controls.", "Interface", 2],
  ["Warning visibility", "Fixed warnings being obscured by other interface elements.", "Interface", 2],
  ["Loading and action feedback", "Added progress and loading feedback to actions and Excel downloads.", "Interface", 4],
  ["Workspace layout refinements", "Adjusted header scrolling and removed duplicate or unnecessary controls.", "Interface", 3],
  ["Sign-in page styling", "Refined sign-in link styling, underline behavior, and text color.", "Interface", 1],
  ["Text encoding cleanup", "Corrected corrupted or garbled text.", "Interface", 1],
  ["Row-level access hardening", "Added a migration that revokes direct client table privileges and installs deny policies for the ten application tables.", "Security", 4],
  ["RLS audit script", "Added checks for table security settings, client grants, policies, and private storage status.", "Security", 3],
  ["Privacy access-control explanation", "Explained RLS, backend authorization, and the limits of database policies in the privacy notice.", "Privacy", 2],
  ["Cookie policy", "Documented the sign-in cookie and browser-local storage behavior.", "Privacy", 1.5],
  ["Privacy contact guidance", "Replaced unavailable privacy-officer references with administrator and operating-organization contacts.", "Privacy", 1],
  ["Generic public hosting copy", "Changed public pages to describe hosting and storage without naming service providers.", "Privacy", 1],
  ["Self-hosted font", "Bundled the font and removed reliance on external font requests.", "Typography", 4],
  ["Font-loading stability", "Prevented late font swaps across the pages.", "Typography", 2],
  ["Testing and release", "Ran automated and browser checks, then committed and pushed the work.", "Delivery", 6],
  ["Initial administrator setup", "Provision and validate the first administrator account.", "Accounts", 4],
  ["Sign-in flow", "Authenticate users and handle invalid credentials.", "Accounts", 8],
  ["Session lifecycle", "Create, expire, and remove sign-in sessions.", "Accounts", 5],
  ["Authentication status", "Return the current user, role, and sign-in state to the app.", "Accounts", 3],
  ["Administrator account management", "List and create administrator accounts.", "Accounts", 6],
  ["Data-capturer account management", "Create and manage data-capturer accounts.", "Accounts", 6],
  ["Profile and password updates", "Allow users to update their account details and password.", "Accounts", 5],
  ["Profile image handling", "Upload and save profile images.", "Accounts", 3],
  ["Dataset listing and creation", "Retrieve and create workspace datasets.", "Datasets", 6],
  ["Dataset assignments", "Assign and remove users from datasets.", "Datasets", 5],
  ["Dataset deletion safeguards", "Confirm destructive actions and handle dataset removal safely.", "Datasets", 4],
  ["Capturer dashboard summary", "Show a capturer’s record totals and status.", "Data capture", 5],
  ["Captured-record details", "Retrieve records associated with a specific capturer.", "Data capture", 4],
  ["Manual record management", "Create, edit, and delete records.", "Data capture", 10],
  ["Form-response submission", "Accept and store responses from data-entry forms.", "Data capture", 6],
  ["Draft submission and locking", "Save drafts, submit them, and prevent further capturer edits when submitted.", "Data capture", 5],
  ["Workbook template download", "Provide the spreadsheet template for imports.", "Imports", 2],
  ["Upload capability checks", "Check upload requirements before starting a transfer.", "Imports", 3],
  ["Signed upload link creation", "Create a temporary upload authorization for the selected workbook.", "Imports", 4],
  ["Resumable transfer support", "Transfer workbooks in resumable chunks.", "Imports", 8],
  ["Workbook preview and mapping", "Preview headers and associate spreadsheet columns with application fields.", "Imports", 8],
  ["Durable progress tracking", "Save and return import status and row progress.", "Imports", 5],
  ["Background worker recovery", "Claim jobs safely and recover interrupted processing.", "Imports", 6],
  ["Import cancellation", "Cancel the current or most recent import.", "Imports", 3],
  ["Import history management", "List import history and clear eligible entries.", "Imports", 4],
  ["Import error review and download", "Display row-level errors and provide error-file downloads.", "Data quality", 5],
  ["Record browsing and search", "Retrieve and search workspace records.", "Records", 10],
  ["Dashboard statistics and charts", "Calculate and display dataset summary metrics.", "Analytics", 8],
  ["Report and data exports", "Generate reports and downloadable data in supported formats.", "Reporting", 8],
  ["Recycle-bin recovery", "Retain eligible deleted records temporarily and restore them.", "Recovery", 6]
];

const featureGroups = [
  {
    title: "Accounts and access",
    features: [
      "Sign in, sign out, and session management.",
      "Administrator and data-capturer account management.",
      "Profile and password updates, including profile images.",
      "Role-based access and dataset assignments."
    ]
  },
  {
    title: "Datasets and record capture",
    features: [
      "Create and manage datasets, switch between them, and refresh available data.",
      "Manually create, view, update, and delete learner records.",
      "Capture form responses, save drafts, and submit records.",
      "Capturer dashboards, record ownership, and submitted-record locking."
    ]
  },
  {
    title: "Workbook imports",
    features: [
      "Download an import template and check workbook upload requirements.",
      "Upload workbooks using resumable transfers and temporary private storage.",
      "Preview headers, map fields, and use optional AI upload guidance.",
      "Track durable progress, cancel jobs, review history, and recover interrupted work.",
      "Review validation errors and download error details."
    ]
  },
  {
    title: "Data quality tools",
    features: [
      "Review validation issues and duplicate records.",
      "Preview and apply supported record-cleanup operations.",
      "Check identity numbers and split combined names.",
      "Use location data and inspect import-level validation errors."
    ]
  },
  {
    title: "Analytics and performance",
    features: [
      "View dataset summaries, dashboard metrics, and activity charts.",
      "Review assessment and cognitive-gain measures.",
      "Manage performance plans and produce performance reports.",
      "Review action feedback and report figures before sharing."
    ]
  },
  {
    title: "Reports and exports",
    features: [
      "Export record data to spreadsheet and CSV formats.",
      "Use compatible record-data endpoints for external analysis tools.",
      "Generate printable HTML and PDF reports.",
      "Download import error details for follow-up."
    ]
  },
  {
    title: "Recovery and operations",
    features: [
      "Restore eligible records from the recycle bin.",
      "Cancel stuck imports and clear eligible import history.",
      "Retry temporary-file cleanup and recover abandoned import jobs.",
      "Check application health and upload/import capabilities."
    ]
  },
  {
    title: "Security and privacy",
    features: [
      "Use a secure sign-in session cookie and private file handling.",
      "Enforce application-level roles, dataset permissions, and record ownership.",
      "Provide database row-level security hardening and an audit script.",
      "Document privacy requests, browser storage, and retention guidance."
    ]
  },
  {
    title: "Interface and usability",
    features: [
      "Use responsive dashboard, record, import, and account screens.",
      "Get loading states, progress feedback, warnings, and action status messages.",
      "Use data-entry dialogs, navigation, search, and report views.",
      "Use locally bundled typography without late font swapping."
    ]
  }
];

const itemsBody = document.querySelector("#lineItems");
const rateInput = document.querySelector("#hourlyRate");
const currencySelect = document.querySelector("#currency");
const currencyTrigger = document.querySelector("#currencyTrigger");
const currencyValue = document.querySelector("#currencyValue");
const currencyPicker = document.querySelector(".currency-picker");
const currencyMenu = document.querySelector("#currencyOptions");
const currencyOptions = [...currencyMenu.querySelectorAll(".currency-option")];
const hoursOutput = document.querySelector("#hoursTotal");
const daysOutput = document.querySelector("#daysTotal");
const costOutput = document.querySelector("#costTotal");
const filterInput = document.querySelector("#filterItems");
const workdayHours = 16;

function renderLineItems() {
  const fragment = document.createDocumentFragment();
  lineItems.forEach(([title, scope, category, estimatedHours], index) => {
    const itemNumber = index + 1;
    const row = document.createElement("tr");
    row.dataset.search = `${title} ${scope} ${category}`.toLocaleLowerCase();

    const numberCell = document.createElement("td");
    numberCell.className = "number-cell";
    numberCell.textContent = String(itemNumber).padStart(2, "0");

    const titleCell = document.createElement("td");
    titleCell.className = "title-cell";
    titleCell.textContent = title;

    const categoryCell = document.createElement("td");
    categoryCell.className = "category-cell";
    categoryCell.textContent = category;

    const scopeCell = document.createElement("td");
    scopeCell.className = "scope-cell";
    scopeCell.textContent = scope;

    const hoursCell = document.createElement("td");
    hoursCell.className = "hours-cell";
    const hoursInput = document.createElement("input");
    hoursInput.className = "hours-input item-hours";
    hoursInput.type = "number";
    hoursInput.min = "0";
    hoursInput.step = "0.25";
    hoursInput.inputMode = "decimal";
    hoursInput.value = String(estimatedHours);
    hoursInput.setAttribute("aria-label", `Hours for item ${itemNumber}: ${title}`);
    hoursCell.append(hoursInput);

    const amountCell = document.createElement("td");
    amountCell.className = "amount-cell";
    const amount = document.createElement("output");
    amount.className = "line-amount";
    amount.textContent = "—";
    amountCell.append(amount);

    row.append(numberCell, titleCell, categoryCell, scopeCell, hoursCell, amountCell);
    fragment.append(row);
  });
  itemsBody.append(fragment);
}

function parseNumber(value) {
  if (value.trim() === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function formatCurrency(value) {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: currencySelect.value,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(value);
}

function closeCurrencyMenu(returnFocus = false) {
  currencyMenu.hidden = true;
  currencyTrigger.setAttribute("aria-expanded", "false");
  currencyPicker.classList.remove("is-open");
  if (returnFocus) currencyTrigger.focus();
}

function openCurrencyMenu() {
  currencyMenu.hidden = false;
  currencyTrigger.setAttribute("aria-expanded", "true");
  currencyPicker.classList.add("is-open");
  currencyOptions.find(option => option.dataset.value === currencySelect.value)?.focus();
}

function chooseCurrency(option) {
  currencySelect.value = option.dataset.value;
  currencyValue.textContent = option.dataset.value;
  currencyOptions.forEach(item => {
    item.setAttribute("aria-selected", String(item === option));
  });
  closeCurrencyMenu(true);
  currencySelect.dispatchEvent(new Event("change", { bubbles: true }));
}

function updateTotals() {
  const rate = parseNumber(rateInput.value);
  const inputs = [...document.querySelectorAll(".item-hours")];
  const hours = inputs.map(input => parseNumber(input.value));
  const hasHours = hours.some(value => value !== null);
  const totalHours = hours.reduce((sum, value) => sum + (value ?? 0), 0);
  let totalCost = 0;
  let hasPricedItems = false;

  inputs.forEach((input, index) => {
    const amount = input.closest("tr").querySelector(".line-amount");
    if (hours[index] === null || rate === null) {
      amount.textContent = "—";
      return;
    }
    const lineCost = hours[index] * rate;
    totalCost += lineCost;
    hasPricedItems = true;
    amount.textContent = formatCurrency(lineCost);
  });

  hoursOutput.textContent = hasHours ? `${totalHours.toLocaleString(undefined, { maximumFractionDigits: 2 })} h` : "—";
  daysOutput.textContent = hasHours
    ? `${(totalHours / workdayHours).toLocaleString(undefined, { maximumFractionDigits: 2 })} days`
    : "—";
  costOutput.textContent = hasPricedItems ? formatCurrency(totalCost) : "—";
}

function exportCsv() {
  const rate = parseNumber(rateInput.value);
  const rows = [["No.", "Line item", "Category", "Scope", "Hours", "Hourly rate", "Line amount", "Currency"]];
  lineItems.forEach(([title, scope, category], index) => {
    const input = document.querySelectorAll(".item-hours")[index];
    const hours = parseNumber(input.value);
    const amount = hours !== null && rate !== null ? (hours * rate).toFixed(2) : "";
    rows.push([
      String(index + 1),
      title,
      category,
      scope,
      hours === null ? "" : String(hours),
      rate === null ? "" : String(rate),
      amount,
      currencySelect.value
    ]);
  });
  const csv = rows.map(row => row.map(value => `"${String(value).replaceAll('"', '""')}"`).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "eruditio-project-costing.csv";
  link.click();
  URL.revokeObjectURL(url);
}

function renderFeatureGroups() {
  const container = document.querySelector("#featureGroups");
  const fragment = document.createDocumentFragment();
  featureGroups.forEach(group => {
    const card = document.createElement("article");
    card.className = "feature-card";
    const heading = document.createElement("h3");
    heading.textContent = group.title;
    const list = document.createElement("ul");
    group.features.forEach(feature => {
      const item = document.createElement("li");
      item.textContent = feature;
      list.append(item);
    });
    card.append(heading, list);
    fragment.append(card);
  });
  container.append(fragment);
}

renderLineItems();
renderFeatureGroups();
itemsBody.addEventListener("input", updateTotals);
rateInput.addEventListener("input", updateTotals);
currencySelect.addEventListener("change", updateTotals);
currencyTrigger.addEventListener("click", () => {
  if (currencyMenu.hidden) openCurrencyMenu();
  else closeCurrencyMenu();
});
currencyTrigger.addEventListener("keydown", event => {
  if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
    event.preventDefault();
    openCurrencyMenu();
  } else if (event.key === "Escape") {
    closeCurrencyMenu();
  }
});
currencyMenu.addEventListener("keydown", event => {
  const activeIndex = currencyOptions.indexOf(document.activeElement);
  if (event.key === "Escape") {
    event.preventDefault();
    closeCurrencyMenu(true);
  } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    const direction = event.key === "ArrowDown" ? 1 : -1;
    currencyOptions[Math.max(0, Math.min(currencyOptions.length - 1, activeIndex + direction))]?.focus();
  } else if (event.key === "Home") {
    event.preventDefault();
    currencyOptions[0]?.focus();
  } else if (event.key === "End") {
    event.preventDefault();
    currencyOptions.at(-1)?.focus();
  }
});
currencyOptions.forEach(option => {
  option.addEventListener("click", () => chooseCurrency(option));
});
updateTotals();
currencyPicker.addEventListener("focusout", () => {
  setTimeout(() => {
    if (!currencyPicker.contains(document.activeElement)) closeCurrencyMenu();
  }, 0);
});
document.addEventListener("click", event => {
  if (!currencyPicker.contains(event.target)) closeCurrencyMenu();
});
filterInput.addEventListener("input", () => {
  const query = filterInput.value.trim().toLocaleLowerCase();
  itemsBody.querySelectorAll("tr").forEach(row => {
    row.hidden = query !== "" && !row.dataset.search.includes(query);
  });
});
document.querySelector("#printPage").addEventListener("click", () => window.print());
document.querySelector("#exportCsv").addEventListener("click", exportCsv);
document.querySelector("#clearInputs").addEventListener("click", () => {
  if (!window.confirm("Clear all estimated hours and the hourly rate?")) return;
  rateInput.value = "";
  document.querySelectorAll(".item-hours").forEach(input => { input.value = ""; });
  updateTotals();
});
updateTotals();
