const SHEET_ID = "1oRaSlgGLjWnA-UsvlufGtO30ZSrxM7eh";
const GID = "106511202";
const CSV_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=csv&gid=${GID}`;

// Datos iniciales exactos tomados de tu hoja PORTAFOLIO
let portfolioData = [
  { concept: "Lubri", company: "GELADAPERFORMANCE", amount: 10000000.00, pct: 36.6 },
  { concept: "PFTRA", company: "REBANKING", amount: 6578716.71, pct: 24.0 },
  { concept: "CARTERA", company: "COCOS", amount: 3919944.95, pct: 14.3 },
  { concept: "CARTERA", company: "BANCO DEL SOL", amount: 4744150.91, pct: 17.3 },
  { concept: "CARTERA", company: "BALANZ", amount: 991865.00, pct: 3.6 },
  { concept: "CASH", company: "AFI", amount: 474463.32, pct: 1.7 },
  { concept: "A FAVOR", company: "ACTIVO", amount: 546873.28, pct: 2.0 },
  { concept: "CARTERA", company: "YPF", amount: 19980.00, pct: 0.1 },
  { concept: "CASH", company: "CASH", amount: 79403.24, pct: 0.3 }
];

let valUsd = 1662.32;
let valUva = 2263.41;
let donutChart = null;
let barChart = null;

const statusText = document.getElementById("statusText");
const statusDot = document.getElementById("statusDot");
const lastUpdate = document.getElementById("lastUpdate");

function setStatus(msg, color = "#d4af37") {
  statusText.textContent = msg;
  statusDot.style.background = color;
}

function formatArs(n) {
  return n.toLocaleString("es-AR", { style: "currency", currency: "ARS" });
}

function formatUsd(n) {
  return "U$D " + n.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function parseNumber(val) {
  if (!val) return 0;
  let s = String(val).replace(/[^0-9,.\-]/g, "");
  if (s.includes(",") && s.includes(".")) {
    s = s.lastIndexOf(",") > s.lastIndexOf(".")
      ? s.replace(/\./g, "").replace(",", ".")
      : s.replace(/,/g, "");
  } else if (s.includes(",")) {
    const parts = s.split(",");
    s = parts[1] && parts[1].length <= 2 ? s.replace(",", ".") : s.replace(/,/g, "");
  }
  const n = parseFloat(s);
  return isNaN(n) ? 0 : n;
}

function parseCSV(text) {
  const rows = [];
  let row = [], cell = "", inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i], next = text[i + 1];
    if (ch === '"' && inQuotes && next === '"') { cell += '"'; i++; }
    else if (ch === '"') { inQuotes = !inQuotes; }
    else if (ch === "," && !inQuotes) { row.push(cell.trim()); cell = ""; }
    else if ((ch === "\n" || ch === "\r") && !inQuotes) {
      if (ch === "\r" && next === "\n") i++;
      row.push(cell.trim());
      if (row.some(v => v !== "")) rows.push(row);
      row = []; cell = "";
    } else { cell += ch; }
  }
  row.push(cell.trim());
  if (row.some(v => v !== "")) rows.push(row);
  return rows;
}

function extractPortfolioFromCSV(rows) {
  const parsed = [];
  let inTable = false;

  for (const r of rows) {
    const line = r.join(" ").toUpperCase();
    if (line.includes("VAL UVA")) {
      const idx = r.findIndex(c => c.toUpperCase().includes("VAL UVA"));
      if (idx !== -1 && r[idx + 1]) valUva = parseNumber(r[idx + 1]) || valUva;
    }
    if (line.includes("VAL USD")) {
      const idx = r.findIndex(c => c.toUpperCase().includes("VAL USD"));
      if (idx !== -1 && r[idx + 1]) valUsd = parseNumber(r[idx + 1]) || valUsd;
    }
    if (r[0]?.toUpperCase() === "CONCEPT" && r[1]?.toUpperCase() === "COMPANY") {
      inTable = true;
      continue;
    }
    if (inTable) {
      if (!r[0] || line.includes("FLUJO FONDOS")) break;
      const amount = parseNumber(r[2]);
      const pct = parseNumber(r[3]);
      if (r[1] && amount > 0) {
        parsed.push({ concept: r[0], company: r[1], amount, pct });
      }
    }
  }
  return parsed;
}

function renderDashboard() {
  const totalArs = portfolioData.reduce((sum, item) => sum + item.amount, 0);
  const totalUsd = valUsd > 0 ? totalArs / valUsd : 0;
  const sorted = [...portfolioData].sort((a, b) => b.amount - a.amount);
  const top = sorted[0];

  document.getElementById("kpiTotalArs").textContent = formatArs(totalArs);
  document.getElementById("kpiTotalUsd").textContent = formatUsd(totalUsd);
  document.getElementById("kpiUsdRef").textContent = `TC ref: ${formatArs(valUsd)}`;
  document.getElementById("kpiUva").textContent = formatArs(valUva);
  document.getElementById("kpiCount").textContent = `${portfolioData.length} posiciones activas`;
  if (top) {
    document.getElementById("kpiTopCompany").textContent = top.company;
    const pctTop = totalArs > 0 ? (top.amount / totalArs) * 100 : top.pct;
    document.getElementById("kpiTopPct").textContent = `${pctTop.toFixed(1)}% del portafolio`;
  }

  // Poblar filtro de conceptos
  const select = document.getElementById("conceptFilter");
  const current = select.value;
  const concepts = [...new Set(portfolioData.map(i => i.concept))];
  select.innerHTML = `<option value="ALL">Todos los conceptos</option>` +
    concepts.map(c => `<option value="${c}">${c}</option>`).join("");
  if (concepts.includes(current)) select.value = current;

  renderTable();
  renderCharts(sorted);
  lastUpdate.textContent = "Última actualización: " + new Date().toLocaleTimeString("es-AR");
}

function renderTable() {
  const q = document.getElementById("searchInput").value.toLowerCase();
  const concept = document.getElementById("conceptFilter").value;
  const totalArs = portfolioData.reduce((sum, item) => sum + item.amount, 0);

  const filtered = portfolioData.filter(item => {
    const matchQ = item.company.toLowerCase().includes(q) || item.concept.toLowerCase().includes(q);
    const matchC = concept === "ALL" || item.concept === concept;
    return matchQ && matchC;
  }).sort((a, b) => b.amount - a.amount);

  document.querySelector("#portfolioTable tbody").innerHTML = filtered.map(item => {
    const pct = totalArs > 0 ? (item.amount / totalArs) * 100 : item.pct;
    return `
      <tr>
        <td><span class="badge">${item.concept}</span></td>
        <td><strong>${item.company}</strong></td>
        <td class="num">${formatArs(item.amount)}</td>
        <td class="num">${pct.toFixed(1)}%</td>
      </tr>
    `;
  }).join("");
}

function renderCharts(sorted) {
  const goldPalette = ["#f3e5ab", "#d4af37", "#c5a028", "#aa820a", "#8a6d3b", "#e6c200", "#b8860b", "#6e5210"];

  // Agrupar por concepto
  const byConcept = {};
  sorted.forEach(item => {
    byConcept[item.concept] = (byConcept[item.concept] || 0) + item.amount;
  });

  if (donutChart) donutChart.destroy();
  donutChart = new Chart(document.getElementById("donutChart"), {
    type: "doughnut",
    data: {
      labels: Object.keys(byConcept),
      datasets: [{
        data: Object.values(byConcept),
        backgroundColor: goldPalette,
        borderColor: "#000",
        borderWidth: 2
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: "bottom", labels: { color: "#d8d8d8", boxWidth: 12 } } }
    }
  });

  if (barChart) barChart.destroy();
  barChart = new Chart(document.getElementById("barChart"), {
    type: "bar",
    data: {
      labels: sorted.map(i => i.company),
      datasets: [{
        label: "Monto (ARS)",
        data: sorted.map(i => i.amount),
        backgroundColor: "#d4af37",
        borderRadius: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: "#b0b0b0" }, grid: { display: false } },
        y: { ticks: { color: "#b0b0b0" }, grid: { color: "rgba(255,255,255,0.06)" } }
      }
    }
  });
}

async function syncGoogleSheet() {
  setStatus("Sincronizando en línea con PORTAFOLIO...", "#d4af37");
  try {
    const res = await fetch(CSV_URL);
    if (!res.ok) throw new Error("Acceso denegado o error de red.");
    const csv = await res.text();
    const rows = parseCSV(csv);
    const extracted = extractPortfolioFromCSV(rows);
    if (extracted.length === 0) throw new Error("No se encontraron filas de PORTAFOLIO.");
    portfolioData = extracted;
    renderDashboard();
    setStatus("Sincronizado en vivo con Google Sheets (PORTAFOLIO).", "#2ecc71");
  } catch (err) {
    setStatus("Sin acceso en vivo por permisos/CORS. Usá 'Cargar CSV Local' o verificá que la hoja sea pública de lectura.", "#e74c3c");
  }
}

document.getElementById("syncBtn").addEventListener("click", syncGoogleSheet);
document.getElementById("searchInput").addEventListener("input", renderTable);
document.getElementById("conceptFilter").addEventListener("change", renderTable);

document.getElementById("csvInput").addEventListener("change", e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    const rows = parseCSV(ev.target.result);
    const extracted = extractPortfolioFromCSV(rows);
    if (extracted.length > 0) {
      portfolioData = extracted;
      renderDashboard();
      setStatus(`Datos actualizados desde CSV local: ${file.name}`, "#2ecc71");
    }
  };
  reader.readAsText(file);
});

// Carga inicial inmediata
renderDashboard();
