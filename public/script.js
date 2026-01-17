// FULL UPDATED script.js
// Supports: d_rth_jc_kw (D) + t_rth_jc_kw (T)

/* ===============================
   GLOBAL ELEMENTS & STATE
================================ */

const voltageSelect = document.getElementById("voltageSelect");
const mainSection = document.getElementById("mainSection");
const tableWrap = document.getElementById("tableWrap");
const selectorCounter = document.getElementById("selectorCounter");

const modal = document.getElementById("choiceModal");
const uploadPanel = document.getElementById("upload-panel");
const manualFormPanel = document.getElementById("manualEntryForm");
const uploadStatus = document.getElementById("uploadStatus");

let products = [];
let selectors = [];

let chart1 = null;
let chart2 = null;
let chart3 = null;

/* ===============================
   UI HELPERS
================================ */

function hideAllPanels() {
  modal.classList.remove("show");
  uploadPanel.classList.remove("show");
  manualFormPanel.classList.remove("show");
}

function updateSelectorCounter() {
  selectorCounter.textContent = `${selectors.length} / 4 selected`;
}

/* ===============================
   LOAD PRODUCTS
================================ */

voltageSelect.addEventListener("change", async () => {
  await loadProducts();

  if (!voltageSelect.value) {
    mainSection.classList.add("hidden");
    return;
  }

  mainSection.classList.remove("hidden");
  document.getElementById("selectors").innerHTML = "";
  selectors = [];
  clearComparison();
  addSelector();
});

async function loadProducts() {
  try {
    const voltage = voltageSelect.value || "1200";
    const res = await fetch(`/api/products?voltage=${voltage}`);
    products = await res.json();
  } catch (err) {
    console.error("Error loading products:", err);
    products = [];
  }
}

/* ===============================
   SELECTORS
================================ */

function addSelector(selectedId = null) {
  if (selectors.length >= 4) {
    alert("Maximum 4 products allowed.");
    return;
  }

  const container = document.getElementById("selectors");
  const div = document.createElement("div");
  div.className = "selector";

  const select = document.createElement("select");

  const defaultOption = document.createElement("option");
  defaultOption.value = "";
  defaultOption.textContent = "-- Select Product --";
  select.appendChild(defaultOption);

  products.forEach(p => {
    const opt = document.createElement("option");
    opt.value = p.id;
    opt.textContent = `${p.product_code} (${p.manufacturer})`;
    select.appendChild(opt);
  });

  if (selectedId) select.value = selectedId;

  const removeBtn = document.createElement("button");
  removeBtn.textContent = "×";
  removeBtn.classList.add("removeBtn");

  removeBtn.onclick = () => {
    div.remove();
    selectors = selectors.filter(s => s !== select);
    clearComparison();
    updateSelectorCounter();
  };

  div.appendChild(select);
  div.appendChild(removeBtn);
  container.appendChild(div);

  selectors.push(select);
  updateSelectorCounter();
}

/* ===============================
   CLEAR COMPARISON
================================ */

function clearComparison() {
  tableWrap.innerHTML = "";

  if (chart1) { chart1.destroy(); chart1 = null; }
  if (chart2) { chart2.destroy(); chart2 = null; }
  if (chart3) { chart3.destroy(); chart3 = null; }
}

/* ===============================
   BUTTON HANDLERS
================================ */

document.getElementById("addBtn").addEventListener("click", addSelector);

document.getElementById("chooseActionBtn").addEventListener("click", () => {
  hideAllPanels();
  modal.classList.add("show");
});

document.getElementById("closeModal").addEventListener("click", hideAllPanels);

document.getElementById("chooseUpload").addEventListener("click", () => {
  hideAllPanels();
  uploadPanel.classList.add("show");
});

document.getElementById("chooseManual").addEventListener("click", () => {
  hideAllPanels();
  manualFormPanel.classList.add("show");
});

/* ===============================
   FILE UPLOAD
================================ */

document.getElementById("uploadBtn").addEventListener("click", async () => {
  const fileInput = document.getElementById("fileUpload");
  const file = fileInput.files[0];
  if (!file) return alert("Select a file first.");

  uploadStatus.textContent = "Uploading...";

  const formData = new FormData();
  formData.append("file", file);

  const voltage = voltageSelect.value || "1200";

  try {
    const res = await fetch(`/api/upload?voltage=${voltage}&persist=true`, {
      method: "POST",
      body: formData
    });

    const data = await res.json();

    if (data.success) {
      uploadStatus.textContent = "Upload successful!";
      await loadProducts();

      document.getElementById("selectors").innerHTML = "";
      selectors = [];

      const last = products[products.length - 1];
      if (last) addSelector(last.id);
      if (selectors.length < 4) addSelector();

      hideAllPanels();
    } else {
      uploadStatus.textContent = "Error: " + data.error;
    }
  } catch (err) {
    uploadStatus.textContent = "Error: " + err.message;
  }
});

/* ===============================
   MANUAL ENTRY
================================ */

manualFormPanel.addEventListener("submit", (e) => {
  e.preventDefault();

  if (selectors.length >= 4) {
    alert("Max 4 selectors allowed.");
    return;
  }

  const fd = new FormData(e.target);

  const product = {
    id: `temp-${Date.now()}`,
    product_code: fd.get("product_code"),
    manufacturer: fd.get("manufacturer"),
    vces_v: +fd.get("vces_v") || 0,
    ic_dc_a: +fd.get("ic_dc_a") || 0,
    icrm_a: +fd.get("icrm_a") || 0,
    pkg_mm: +fd.get("pkg_mm") || 0,
    vcesat_typ_v: +fd.get("vcesat_typ_v") || 0,
    vf_v: +fd.get("vf_v") || 0,
    err_mj: +fd.get("err_mj") || 0,
    eon_mj: +fd.get("eon_mj") || 0,
    eoff_mj: +fd.get("eoff_mj") || 0,
    d_rth_jc_kw: +fd.get("d_rth_jc_kw") || 0,
    t_rth_jc_kw: +fd.get("t_rth_jc_kw") || 0,
    weight_g: +fd.get("weight_g") || 0
  };

  products.push(product);
  addSelector(product.id);

  hideAllPanels();
  e.target.reset();
});

/* ===============================
   COMPARE BUTTON
================================ */

document.getElementById("compareBtn").addEventListener("click", async () => {
  const ids = selectors.map(s => s.value).filter(Boolean);
  if (ids.length < 2) return alert("Select at least 2 products.");

  const voltage = voltageSelect.value || "1200";
  const realIds = ids.filter(id => /^[0-9]+$/.test(id));
  const tempIds = ids.filter(id => !/^[0-9]+$/.test(id));

  let realData = [];
  if (realIds.length) {
    const res = await fetch(`/api/compare?ids=${realIds.join(",")}&voltage=${voltage}`);
    realData = await res.json();
  }

  const tempData = products.filter(p => tempIds.includes(p.id));
  drawComparison([...realData, ...tempData]);
});

/* ===============================
   DRAW COMPARISON (TABLE + CHARTS)
================================ */

function drawComparison(data) {

  clearComparison();

  /* ---- TABLE ---- */
  const metrics = [
    { label: "VCES (V)", key: "vces_v" },
    { label: "IC (A)", key: "ic_dc_a" },
    { label: "ICRM (A)", key: "icrm_a" },
    { label: "PKG (mm)", key: "pkg_mm" },
    { label: "VCE(sat) (V)", key: "vcesat_typ_v" },
    { label: "Vf (V)", key: "vf_v" },
    { label: "Err (mJ)", key: "err_mj" },
    { label: "Eon (mJ)", key: "eon_mj" },
    { label: "Eoff (mJ)", key: "eoff_mj" },
    { label: "Rth (K/W) (D)", key: "d_rth_jc_kw" },
    { label: "Rth (K/W) (T)", key: "t_rth_jc_kw" },
    { label: "Weight (g)", key: "weight_g" }
  ];

  let html = `<table class="comparison-table">
    <tr>
      <th>Parameter</th>
      ${data.map(p => `<th>${p.product_code}<br><small>${p.manufacturer}</small></th>`).join("")}
    </tr>`;

  metrics.forEach(m => {
    html += `<tr>
      <td>${m.label}</td>
      ${data.map(p => `<td>${p[m.key] ?? "-"}</td>`).join("")}
    </tr>`;
  });

  html += `</table>`;
  tableWrap.innerHTML = html;

  /* ---- RESET CANVAS ---- */
  ["chart_group1", "chart_group2", "chart_group3"].forEach(id => {
    const old = document.getElementById(id);
    if (!old) return;
    const c = document.createElement("canvas");
    c.id = id;
    old.parentNode.replaceChild(c, old);
  });

  const labels = data.map(p => p.product_code);

  /* ---- CHARTS ---- */
  chart1 = new Chart(document.getElementById("chart_group1"), {
    type: "bar",
    data: {
      labels,
      datasets: [
        { label: "Vf (V)", data: data.map(d => d.vf_v) },
        { label: "VCE(sat) (V)", data: data.map(d => d.vcesat_typ_v) }
      ]
    },
    options: { responsive: true, maintainAspectRatio: false }
  });

  chart2 = new Chart(document.getElementById("chart_group2"), {
    type: "bar",
    data: {
      labels,
      datasets: [
        { label: "Eon (mJ)", data: data.map(d => d.eon_mj) },
        { label: "Eoff (mJ)", data: data.map(d => d.eoff_mj) },
        { label: "Err (mJ)", data: data.map(d => d.err_mj) }
      ]
    },
    options: { responsive: true, maintainAspectRatio: false }
  });

  chart3 = new Chart(document.getElementById("chart_group3"), {
    type: "bar",
    data: {
      labels,
      datasets: [
        { label: "Rth T (K/W)", data: data.map(d => d.t_rth_jc_kw) },
        { label: "Rth D (K/W)", data: data.map(d => d.d_rth_jc_kw) }
      ]
    },
    options: { responsive: true, maintainAspectRatio: false }
  });
}

/* ===============================
   UI ANIMATION CONTROLS
================================ */

function hideAllPanelsAnimated() {
  modal.classList.remove("show");
  uploadPanel.classList.remove("show");
  manualFormPanel.classList.remove("show");
}

/* Replace existing hideAllPanels logic */
hideAllPanels = hideAllPanelsAnimated;

/* Animate modal open */
document.getElementById("chooseActionBtn").addEventListener("click", () => {
  hideAllPanelsAnimated();
  modal.classList.add("show");
});

/* Upload panel animation */
document.getElementById("chooseUpload").addEventListener("click", () => {
  hideAllPanelsAnimated();
  uploadPanel.classList.add("show");
});

/* Manual panel animation */
document.getElementById("chooseManual").addEventListener("click", () => {
  hideAllPanelsAnimated();
  manualFormPanel.classList.add("show");
});

/* Selector counter pulse */
const originalUpdateCounter = updateSelectorCounter;
updateSelectorCounter = function () {
  originalUpdateCounter();
  selectorCounter.classList.add("counter-pulse");
  setTimeout(() => selectorCounter.classList.remove("counter-pulse"), 300);
};