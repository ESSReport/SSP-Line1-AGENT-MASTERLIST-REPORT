
 // =========================================================
 // SHOP DASHBOARD - OPTIMIZED APPS SCRIPT JSONP VERSION
 // =========================================================

// ------------------------------
// Configuration
// ------------------------------
const SHEET_ID = "1w5PrRJ9DFTAt8UmkJKlCLwK0mbvxCtjFX7jcVFli0gA";

const GOOGLE_APPS_SCRIPT_URL =
  "https://script.google.com/macros/s/AKfycbxx2t8aXP7Wd_U6tlJFX85r-TOrpopFNgLzdDhIAihn889uoMvb1hrfybJOYOfvLe-hbQ/exec";

const GOOGLE_SHEETS = {
  SHOPS_BALANCE: 0,
  DEPOSIT: 1112310748,
  WITHDRAWAL: 6844274,
  STLM: 1081354915,
  COMM: 356365566,
  BRING_FORWARD_BALANCE: 1500960982,
  SDP: 715614979
};

const WALLET_SHEETS = {
  DP: "https://opensheet.elk.sh/19eCfiWh46hQUqyAwcpx4OD_3nPFDVK1p1BYbcncMT4M/DP",
  WD: "https://opensheet.elk.sh/19eCfiWh46hQUqyAwcpx4OD_3nPFDVK1p1BYbcncMT4M/WD"
};

// ------------------------------
// Page Elements
// ------------------------------
const shopName =
  new URLSearchParams(window.location.search).get("shopName") || "";

document.getElementById("shopTitle").textContent =
  shopName || "Shop Dashboard";

const tbody = document.getElementById("transactionTableBody");
const totalsRow = document.getElementById("totalsRow");
const loadingSpinner = document.getElementById("loadingSpinner");
const walletCards = document.getElementById("walletCards");

// ------------------------------
// Utilities
// ------------------------------
function parseNumber(v) {
  if (v === null || v === undefined || v === "") return 0;

  const s = String(v)
    .replace(/,/g, "")
    .replace(/\((.*)\)/, "-$1")
    .trim();

  const n = parseFloat(s);

  return Number.isFinite(n) ? n : 0;
}

function formatNumber(v) {
  const n = Number(v) || 0;

  return n.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function normalizeString(str) {
  return String(str || "")
    .trim()
    .replace(/\s+/g, " ")
    .toUpperCase();
}

function rTrim(v) {
  return String(v || "").trim();
}

// ---------------------------------------------------------
// NEW: SAFE COLUMN LOOKUP
// Handles extra spaces and different capitalization.
// ---------------------------------------------------------
function getField(row, fieldName) {
  if (!row) return "";

  const target = normalizeString(fieldName);

  const key = Object.keys(row).find(
    k => normalizeString(k) === target
  );

  return key !== undefined ? row[key] : "";
}

// ------------------------------
// JSONP Fetch - Apps Script
// ------------------------------
let jsonpCounter = 0;

function fetchGoogleSheet(sheetName) {
  const gid = GOOGLE_SHEETS[sheetName];

  if (gid === undefined) {
    return Promise.reject(
      new Error(`Google Sheet configuration not found: ${sheetName}`)
    );
  }

  return new Promise((resolve, reject) => {

    const callbackName =
      "sctShopCallback_" + (++jsonpCounter);

    const script = document.createElement("script");
    const url = new URL(GOOGLE_APPS_SCRIPT_URL);

    url.searchParams.set("gid", gid);
    url.searchParams.set("callback", callbackName);

    let finished = false;

    const cleanup = () => {
      delete window[callbackName];

      if (script.parentNode) {
        script.parentNode.removeChild(script);
      }
    };

    const timeout = setTimeout(() => {

      if (finished) return;

      finished = true;
      cleanup();

      reject(
        new Error(`Connection timeout while fetching ${sheetName}.`)
      );

    }, 30000);

    window[callbackName] = data => {

      if (finished) return;

      finished = true;
      clearTimeout(timeout);
      cleanup();

      if (data && data.error) {
        reject(
          new Error(`${sheetName}: ${data.error}`)
        );
        return;
      }

      if (!Array.isArray(data)) {
        reject(
          new Error(
            `${sheetName}: Invalid data returned from Apps Script.`
          )
        );
        return;
      }

      resolve(data);

    };

    script.onerror = () => {

      if (finished) return;

      finished = true;
      clearTimeout(timeout);
      cleanup();

      reject(
        new Error(
          `Unable to load ${sheetName} from Google Apps Script.`
        )
      );

    };

    script.src = url.toString();

    document.head.appendChild(script);

  });
}

// ------------------------------
// Fetch Wallet Sheets
// ------------------------------
async function fetchWalletSheet(url) {

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Wallet sheet HTTP ${response.status}`);
  }

  const data = await response.json();

  if (!Array.isArray(data)) {
    throw new Error("Invalid wallet sheet data.");
  }

  return data;

}

// ------------------------------
// Date Sorting
// ------------------------------
function compareDates(a, b) {

  const dateA = new Date(a).getTime();
  const dateB = new Date(b).getTime();

  if (!Number.isFinite(dateA) || !Number.isFinite(dateB)) {
    return String(a).localeCompare(String(b));
  }

  return dateA - dateB;

}

// =========================================================
// LOAD DATA
// =========================================================
async function loadData() {

  if (!shopName) {
    alert("❌ No shopName found in URL");
    return;
  }

  loadingSpinner.style.display = "block";

  try {

    const normalizedShop = normalizeString(shopName);

    // -----------------------------------------------------
    // FETCH ALL DATA IN PARALLEL
    // -----------------------------------------------------
    const [
      depositData,
      withdrawalData,
      stlmData,
      commData,
      shopBalanceData,
      walletDP,
      walletWD
    ] = await Promise.all([

      fetchGoogleSheet("DEPOSIT"),
      fetchGoogleSheet("WITHDRAWAL"),
      fetchGoogleSheet("STLM"),
      fetchGoogleSheet("COMM"),
      fetchGoogleSheet("SHOPS_BALANCE"),

      fetchWalletSheet(WALLET_SHEETS.DP),
      fetchWalletSheet(WALLET_SHEETS.WD)

    ]);

    // -----------------------------------------------------
    // SHOP INFORMATION
    // -----------------------------------------------------
    const shopRow = shopBalanceData.find(
      r => normalizeString(getField(r, "SHOP")) === normalizedShop
    );

    if (!shopRow) {
      throw new Error(`Shop not found: ${shopName}`);
    }

    // FIX: Read headers with or without extra spaces.
    const bringForwardBalance = parseNumber(
      getField(shopRow, "BRING FORWARD BALANCE")
    );

    const securityDeposit = parseNumber(
      getField(shopRow, "SECURITY DEPOSIT")
    );

    const teamLeader =
      rTrim(getField(shopRow, "TEAM LEADER")) || "-";

    // -----------------------------------------------------
    // ACCESS VALIDATION
    // -----------------------------------------------------
    if (typeof window.checkTLAccess !== "function") {
      throw new Error("auth.js not loaded");
    }

    await window.checkTLAccess(teamLeader);

    // -----------------------------------------------------
    // HEADER INFORMATION
    // -----------------------------------------------------
    document.getElementById("infoShopName").textContent = shopName;

    document.getElementById("infoBFBalance").textContent =
      formatNumber(bringForwardBalance);

    document.getElementById("infoSecDeposit").textContent =
      formatNumber(securityDeposit);

    document.getElementById("infoTeamLeader").textContent =
      teamLeader;

    // -----------------------------------------------------
    // COMM CONFIGURATION
    // -----------------------------------------------------
    const commRow = commData.find(
      r => normalizeString(getField(r, "SHOP")) === normalizedShop
    );

    const dpCommFigure = parseNumber(
      getField(commRow, "DP COMM")
    );

    const wdCommFigure = parseNumber(
      getField(commRow, "WD COMM")
    );

    // -----------------------------------------------------
    // FILTER SELECTED SHOP ONCE
    // -----------------------------------------------------
    const shopDeposits = depositData.filter(
      r => normalizeString(getField(r, "SHOP")) === normalizedShop
    );

    const shopWithdrawals = withdrawalData.filter(
      r => normalizeString(getField(r, "SHOP")) === normalizedShop
    );

    const shopSettlements = stlmData.filter(
      r => normalizeString(getField(r, "SHOP")) === normalizedShop
    );

    // -----------------------------------------------------
    // GROUP TRANSACTIONS BY DATE
    // -----------------------------------------------------
    const dailyData = new Map();

    function getDailyRecord(date) {

      if (!date) return null;

      if (!dailyData.has(date)) {

        dailyData.set(date, {
          date,
          deposit: 0,
          withdrawal: 0,
          inAmt: 0,
          outAmt: 0,
          settlement: 0,
          specialPay: 0,
          adjustment: 0,
          secDep: 0
        });

      }

      return dailyData.get(date);

    }

    // Deposit aggregation
    for (const r of shopDeposits) {

      const daily = getDailyRecord(getField(r, "DATE"));

      if (daily) {
        daily.deposit += parseNumber(getField(r, "AMOUNT"));
      }

    }

    // Withdrawal aggregation
    for (const r of shopWithdrawals) {

      const daily = getDailyRecord(getField(r, "DATE"));

      if (daily) {
        daily.withdrawal += parseNumber(getField(r, "AMOUNT"));
      }

    }

    // Settlement aggregation
    for (const r of shopSettlements) {

      const daily = getDailyRecord(getField(r, "DATE"));

      if (!daily) continue;

      const mode = normalizeString(getField(r, "MODE"));
      const amount = parseNumber(getField(r, "AMOUNT"));

      switch (mode) {

        case "IN":
          daily.inAmt += amount;
          break;

        case "OUT":
          daily.outAmt += amount;
          break;

        case "SETTLEMENT":
          daily.settlement += amount;
          break;

        case "SPECIAL PAYMENT":
          daily.specialPay += amount;
          break;

        case "ADJUSTMENT":
          daily.adjustment += amount;
          break;

        case "SECURITY DEPOSIT":
          daily.secDep += amount;
          break;

      }

    }

    // -----------------------------------------------------
    // SORT DATES
    // -----------------------------------------------------
    const sortedDates = Array.from(dailyData.keys())
      .sort(compareDates);

    // -----------------------------------------------------
    // INITIALIZE BALANCE
    // -----------------------------------------------------
    let runningBalance = bringForwardBalance;

    const totals = {
      depTotal: 0,
      wdTotal: 0,
      inAmt: 0,
      outAmt: 0,
      settlement: 0,
      specialPay: 0,
      adjustment: 0,
      secDep: 0,
      dpComm: 0,
      wdComm: 0,
      addComm: 0
    };

    const tableRows = [];

    // -----------------------------------------------------
    // BRING FORWARD BALANCE
    // -----------------------------------------------------
    if (bringForwardBalance) {

      tableRows.push(`
        <tr>
          <td>B/F Balance</td>
          ${"<td>0.00</td>".repeat(11)}
          <td>${formatNumber(runningBalance)}</td>
        </tr>
      `);

    }

    // -----------------------------------------------------
    // DAILY TRANSACTIONS
    // -----------------------------------------------------
    for (let i = 0; i < sortedDates.length; i++) {

      const date = sortedDates[i];
      const daily = dailyData.get(date);

      const depTotalRow = daily.deposit;
      const wdTotalRow = daily.withdrawal;

      const inAmtRow = daily.inAmt;
      const outAmtRow = daily.outAmt;
      const settlementRow = daily.settlement;
      const specialPayRow = daily.specialPay;
      const adjustmentRow = daily.adjustment;
      const secDepRow = daily.secDep;

      // COMM - LAST TRANSACTION DATE ONLY
      const isLastDate = i === sortedDates.length - 1;

      const dpCommRow = isLastDate ? dpCommFigure : 0;
      const wdCommRow = isLastDate ? wdCommFigure : 0;

      const addCommRow = 0;

      // RUNNING BALANCE
      runningBalance +=
        depTotalRow
        - wdTotalRow
        + inAmtRow
        - outAmtRow
        - settlementRow
        - specialPayRow
        + adjustmentRow
        - dpCommRow
        - wdCommRow
        - addCommRow;

      // UPDATE TOTALS
      totals.depTotal += depTotalRow;
      totals.wdTotal += wdTotalRow;
      totals.inAmt += inAmtRow;
      totals.outAmt += outAmtRow;
      totals.settlement += settlementRow;
      totals.specialPay += specialPayRow;
      totals.adjustment += adjustmentRow;
      totals.secDep += secDepRow;
      totals.dpComm += dpCommRow;
      totals.wdComm += wdCommRow;
      totals.addComm += addCommRow;

      // BUILD TABLE ROW
      tableRows.push(`
        <tr>
          <td>${date}</td>
          <td>${formatNumber(depTotalRow)}</td>
          <td>${formatNumber(wdTotalRow)}</td>
          <td>${formatNumber(inAmtRow)}</td>
          <td>${formatNumber(outAmtRow)}</td>
          <td>${formatNumber(settlementRow)}</td>
          <td>${formatNumber(specialPayRow)}</td>
          <td>${formatNumber(adjustmentRow)}</td>
          <td>${formatNumber(secDepRow)}</td>
          <td>${formatNumber(dpCommRow)}</td>
          <td>${formatNumber(wdCommRow)}</td>
          <td>${formatNumber(addCommRow)}</td>
          <td>${formatNumber(runningBalance)}</td>
        </tr>
      `);

    }

    // RENDER TABLE ONCE
    tbody.innerHTML = tableRows.join("");

    // -----------------------------------------------------
    // TOTAL ROW
    // -----------------------------------------------------
    totalsRow.innerHTML = `
      <td>TOTAL</td>
      <td>${formatNumber(totals.depTotal)}</td>
      <td>${formatNumber(totals.wdTotal)}</td>
      <td>${formatNumber(totals.inAmt)}</td>
      <td>${formatNumber(totals.outAmt)}</td>
      <td>${formatNumber(totals.settlement)}</td>
      <td>${formatNumber(totals.specialPay)}</td>
      <td>${formatNumber(totals.adjustment)}</td>
      <td>${formatNumber(totals.secDep)}</td>
      <td>${formatNumber(totals.dpComm)}</td>
      <td>${formatNumber(totals.wdComm)}</td>
      <td>${formatNumber(totals.addComm)}</td>
      <td>${formatNumber(runningBalance)}</td>
    `;

    // -----------------------------------------------------
    // CSV DOWNLOAD
    // -----------------------------------------------------
    document.getElementById("downloadCsvBtn").onclick = () => {

      downloadTableAsCSV(
        `${shopName || "daily_transactions"}.csv`
      );

    };

    // -----------------------------------------------------
    // WALLET SUMMARY
    // -----------------------------------------------------
    renderWalletSummary(
      walletDP,
      walletWD,
      normalizedShop
    );

  } catch (err) {

    console.error("Shop Dashboard Error:", err);

    alert("⚠️ Error loading data: " + err.message);

  } finally {

    loadingSpinner.style.display = "none";

  }

}

// =========================================================
// WALLET SUMMARY CARDS
// =========================================================
function renderWalletSummary(walletDP, walletWD, normalizedShop) {

  walletCards.innerHTML = "";

  // FILTER SELECTED SHOP ONCE
  const dpShop = walletDP.filter(
    r => normalizeString(getField(r, "Shop Name")) === normalizedShop
  );

  const wdShop = walletWD.filter(
    r => normalizeString(getField(r, "Shop Name")) === normalizedShop
  );

  const totals = {
    auto: 0,
    manual: 0,
    withdrawal: 0
  };

  const walletDateGroups = new Map();

  function getWalletGroup(type, date) {

    const key = `${type}|${date}`;

    if (!walletDateGroups.has(key)) {
      walletDateGroups.set(key, {});
    }

    return walletDateGroups.get(key);

  }

  // PROCESS DP RECORDS ONCE
  for (const r of dpShop) {

    const type = rTrim(getField(r, "Type")).toLowerCase();
    const date = rTrim(getField(r, "Date"));
    const wallet = rTrim(getField(r, "Wallet")) || "Unknown";
    const amount = parseNumber(getField(r, "Amount"));

    if (type === "auto") {
      totals.auto += amount;
    }

    if (type === "manual") {
      totals.manual += amount;
    }

    if (type === "auto" || type === "manual") {

      const group = getWalletGroup(
        type === "auto" ? "Auto" : "Manual",
        date
      );

      group[wallet] = (group[wallet] || 0) + amount;

    }

  }

  // PROCESS WD RECORDS ONCE
  for (const r of wdShop) {
    totals.withdrawal += parseNumber(getField(r, "Amount"));
  }

  // TOP-LEVEL CARDS
  const cardInfo = [
    {
      title: "Total Deposit (Auto)",
      amount: totals.auto
    },
    {
      title: "Total Deposit (Manual)",
      amount: totals.manual
    },
    {
      title: "Total Withdrawal",
      amount: totals.withdrawal
    }
  ];

  const cardElements = cardInfo.map(c => {

    const div = document.createElement("div");

    div.className = "wallet-card";

    div.innerHTML = `
      <h3>${c.title}</h3>
      <p>${formatNumber(c.amount)}</p>
    `;

    return div;

  });

  // DATE-WISE BREAKDOWN
  const dateGroups = Array.from(walletDateGroups.entries())
    .map(([key, wallets]) => {

      const separator = key.indexOf("|");

      return {
        type: key.substring(0, separator),
        date: key.substring(separator + 1),
        wallets
      };

    })
    .sort((a, b) => {

      const typeCompare = a.type.localeCompare(b.type);

      if (typeCompare !== 0) {
        return typeCompare;
      }

      return compareDates(a.date, b.date);

    });

  for (const group of dateGroups) {

    const div = document.createElement("div");

    div.className = "wallet-card";
    div.style.background = "#fefefe";

    const heading = document.createElement("h4");

    heading.textContent =
      `${group.type} Deposit - ${group.date}`;

    div.appendChild(heading);

    const ul = document.createElement("ul");

    for (const wallet of Object.keys(group.wallets)) {

      const li = document.createElement("li");

      li.textContent =
        `${wallet} : ${formatNumber(group.wallets[wallet])}`;

      ul.appendChild(li);

    }

    div.appendChild(ul);

    cardElements.push(div);

  }

  walletCards.replaceChildren(...cardElements);

  // -----------------------------------------------------
  // WALLET SUMMARY DOWNLOAD
  // -----------------------------------------------------
  document.getElementById("downloadWalletBtn").onclick = () => {

    const allData = [...dpShop, ...wdShop];

    // SHEET 1: WALLET DETAILS
    const rawData = allData.map(r => ({

      Wallet: getField(r, "Wallet") || "",
      Reference: getField(r, "Reference") || "",
      Amount: parseNumber(getField(r, "Amount")),
      Date: getField(r, "Date") || "",
      Type: getField(r, "Type") || "",
      ShopName: getField(r, "Shop Name") || ""

    }));

    // SHEET 2: DAILY SUMMARY
    const summary = new Map();

    for (const r of allData) {

      const date = rTrim(getField(r, "Date"));
      const wallet = rTrim(getField(r, "Wallet"));
      const type = normalizeString(getField(r, "Type"));
      const amount = parseNumber(getField(r, "Amount"));

      const key = `${date}|${wallet}`;

      if (!summary.has(key)) {

        summary.set(key, {

          Date: date,
          Wallet: wallet,
          AUTO_AMOUNT: 0,
          MANUAL_AMOUNT: 0,
          WITHDRAW_AMOUNT: 0

        });

      }

      const item = summary.get(key);

      if (type === "AUTO") {
        item.AUTO_AMOUNT += amount;
      }
      else if (type === "MANUAL") {
        item.MANUAL_AMOUNT += amount;
      }
      else if (
        type === "WITHDRAWAL" ||
        type === "WITHDRAW"
      ) {
        item.WITHDRAW_AMOUNT += amount;
      }

    }

    const summaryRows = Array.from(summary.values())
      .sort((a, b) => {

        const dateCompare = compareDates(a.Date, b.Date);

        if (dateCompare !== 0) {
          return dateCompare;
        }

        return a.Wallet.localeCompare(b.Wallet);

      });

    // CREATE EXCEL WORKBOOK
    const wb = XLSX.utils.book_new();

    const ws1 = XLSX.utils.json_to_sheet(rawData);

    XLSX.utils.book_append_sheet(
      wb,
      ws1,
      "Wallet Details"
    );

    const ws2 = XLSX.utils.json_to_sheet(summaryRows);

    XLSX.utils.book_append_sheet(
      wb,
      ws2,
      "Daily Summary"
    );

    XLSX.writeFile(
      wb,
      `${shopName}_wallet_summary.xlsx`
    );

  };

}

// =========================================================
// CSV DOWNLOAD FUNCTION
// =========================================================
function downloadTableAsCSV(
  filename = "daily_transactions.csv"
) {

  const rows = document.querySelectorAll(
    "#transactionTable tbody tr, #transactionTable tfoot tr"
  );

  const csv = [];

  const shopNameText =
    document.getElementById("infoShopName").textContent;

  const secDepositText =
    document.getElementById("infoSecDeposit").textContent;

  const bfBalanceText =
    document.getElementById("infoBFBalance").textContent;

  const teamLeaderText =
    document.getElementById("infoTeamLeader").textContent;

  csv.push(shopNameText);
  csv.push(`Shop Name: ${shopNameText}`);
  csv.push(`Security Deposit: ${secDepositText}`);
  csv.push(`Bring Forward Balance: ${bfBalanceText}`);
  csv.push(`Team Leader: ${teamLeaderText}`);

  const headerCols = document.querySelectorAll(
    "#transactionTable thead th"
  );

  const headerRow = Array.from(headerCols)
    .map(th =>
      `"${th.textContent.replace(/"/g, '""')}"`
    )
    .join(",");

  csv.push(headerRow);

  rows.forEach(row => {

    const cols = row.querySelectorAll("td, th");

    const rowData = [];

    cols.forEach(col => {

      rowData.push(
        `"${col.textContent.replace(/"/g, '""')}"`
      );

    });

    csv.push(rowData.join(","));

  });

  const csvString = csv.join("\n");

  const blob = new Blob(
    [csvString],
    { type: "text/csv;charset=utf-8;" }
  );

  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");

  a.href = url;
  a.download = filename;

  document.body.appendChild(a);

  a.click();

  document.body.removeChild(a);

  URL.revokeObjectURL(url);

}

// =========================================================
// INITIALIZE
// =========================================================
loadData();
