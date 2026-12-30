"use strict";

const DATA_URL = "assets/penjualan-kopi-tuku-simulasi.json";
const BRANCH_COLORS = ["#70412e", "#c28a57", "#a77b5a"];
const numberFormatter = new Intl.NumberFormat("id-ID");
const currencyFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});
const fullDateFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const shortDateFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
});
const monthFormatter = new Intl.DateTimeFormat("id-ID", {
  month: "short",
  year: "2-digit",
});

const elements = {
  startDate: document.querySelector("#start-date"),
  endDate: document.querySelector("#end-date"),
  branchFilter: document.querySelector("#branch-filter"),
  categoryFilter: document.querySelector("#category-filter"),
  filterError: document.querySelector("#filter-error"),
  reportPeriod: document.querySelector("#report-period"),
  revenueValue: document.querySelector("#revenue-value"),
  unitsValue: document.querySelector("#units-value"),
  transactionsValue: document.querySelector("#transactions-value"),
  averageValue: document.querySelector("#average-value"),
  trendDescription: document.querySelector("#trend-description"),
  trendLegend: document.querySelector("#trend-legend"),
  trendChart: document.querySelector("#trend-chart"),
  productList: document.querySelector("#product-list"),
  catalogCount: document.querySelector("#catalog-count"),
  catalogRows: document.querySelector("#catalog-rows"),
  catalogEmptyState: document.querySelector("#catalog-empty-state"),
  branchChart: document.querySelector("#branch-chart"),
  branchTotal: document.querySelector("#branch-total"),
  branchLegend: document.querySelector("#branch-legend"),
  transactionRows: document.querySelector("#transaction-rows"),
  tableCount: document.querySelector("#table-count"),
  emptyState: document.querySelector("#empty-state"),
  paymentList: document.querySelector("#payment-list"),
  exportButton: document.querySelector("#export-button"),
  dataError: document.querySelector("#data-error"),
  dataErrorMessage: document.querySelector("#data-error-message"),
};

let allSales = [];
let activeMetric = "revenue";

function isValidSale(sale) {
  return (
    sale !== null &&
    typeof sale === "object" &&
    typeof sale.tanggal === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(sale.tanggal) &&
    Number.isFinite(Date.parse(`${sale.tanggal}T00:00:00`)) &&
    typeof sale.cabang === "string" &&
    typeof sale.produk === "string" &&
    typeof sale.kategori === "string" &&
    typeof sale.pembayaran === "string" &&
    Number.isFinite(sale.jumlah) &&
    sale.jumlah >= 0 &&
    Number.isFinite(sale.harga) &&
    sale.harga >= 0
  );
}

function formatCompactCurrency(value) {
  if (value >= 1000000) {
    return `Rp ${(value / 1000000).toLocaleString("id-ID", {
      maximumFractionDigits: 1,
    })} jt`;
  }

  if (value >= 1000) {
    return `Rp ${(value / 1000).toLocaleString("id-ID", {
      maximumFractionDigits: 0,
    })} rb`;
  }

  return currencyFormatter.format(value);
}

function getRevenue(sale) {
  return sale.jumlah * sale.harga;
}

function populateFilters(sales) {
  const branches = [...new Set(sales.map((sale) => sale.cabang))].sort(
    (first, second) => first.localeCompare(second, "id"),
  );
  const categories = [...new Set(sales.map((sale) => sale.kategori))].sort(
    (first, second) => first.localeCompare(second, "id"),
  );

  for (const branch of branches) {
    elements.branchFilter.add(new Option(branch, branch));
  }

  for (const category of categories) {
    elements.categoryFilter.add(new Option(category, category));
  }
}

function getFilteredSales() {
  const startDate = elements.startDate.value;
  const endDate = elements.endDate.value;
  const branch = elements.branchFilter.value;
  const category = elements.categoryFilter.value;

  if (startDate && endDate && startDate > endDate) {
    elements.filterError.textContent =
      "Tanggal mulai tidak boleh melewati tanggal akhir.";
    elements.filterError.hidden = false;
    return null;
  }

  elements.filterError.hidden = true;

  return allSales.filter(
    (sale) =>
      (!startDate || sale.tanggal >= startDate) &&
      (!endDate || sale.tanggal <= endDate) &&
      (branch === "all" || sale.cabang === branch) &&
      (category === "all" || sale.kategori === category),
  );
}

function getPeriodLabel(sales) {
  if (elements.startDate.value && elements.endDate.value) {
    const start = new Date(`${elements.startDate.value}T00:00:00`);
    const end = new Date(`${elements.endDate.value}T00:00:00`);
    return `${fullDateFormatter.format(start)} – ${fullDateFormatter.format(end)}`;
  }

  if (!sales.length) {
    return "Tidak ada data pada periode ini";
  }

  const dates = sales.map((sale) => sale.tanggal).sort();
  const start = new Date(`${dates[0]}T00:00:00`);
  const end = new Date(`${dates[dates.length - 1]}T00:00:00`);

  return `${fullDateFormatter.format(start)} – ${fullDateFormatter.format(end)}`;
}

function renderMetrics(sales) {
  const revenue = sales.reduce((sum, sale) => sum + getRevenue(sale), 0);
  const units = sales.reduce((sum, sale) => sum + sale.jumlah, 0);

  elements.revenueValue.textContent = currencyFormatter.format(revenue);
  elements.unitsValue.textContent = numberFormatter.format(units);
  elements.transactionsValue.textContent = numberFormatter.format(sales.length);
  elements.averageValue.textContent = currencyFormatter.format(
    sales.length ? Math.round(revenue / sales.length) : 0,
  );
}

function getBucket(sale, interval) {
  const date = new Date(`${sale.tanggal}T00:00:00`);

  if (interval === "month") {
    return {
      key: sale.tanggal.slice(0, 7),
      label: monthFormatter.format(date),
      date,
    };
  }

  if (interval === "week") {
    const weekStart = new Date(date);
    const daysSinceMonday = (weekStart.getDay() + 6) % 7;
    weekStart.setDate(weekStart.getDate() - daysSinceMonday);
    const key = weekStart.toISOString().slice(0, 10);

    return {
      key,
      label: shortDateFormatter.format(weekStart),
      date: weekStart,
    };
  }

  return {
    key: sale.tanggal,
    label: shortDateFormatter.format(date),
    date,
  };
}

function createSvgElement(name, attributes = {}) {
  const svgNamespace = "http://www.w3.org/2000/svg";
  const element = document.createElementNS(svgNamespace, name);

  for (const [attribute, value] of Object.entries(attributes)) {
    element.setAttribute(attribute, String(value));
  }

  return element;
}

function renderTrend(sales) {
  const dayCount =
    sales.length > 0
      ? (Date.parse(`${elements.endDate.value || sales.reduce((latest, sale) => sale.tanggal > latest ? sale.tanggal : latest, sales[0].tanggal)}T00:00:00`) -
          Date.parse(`${elements.startDate.value || sales.reduce((earliest, sale) => sale.tanggal < earliest ? sale.tanggal : earliest, sales[0].tanggal)}T00:00:00`)) /
        86400000
      : 0;
  const interval = dayCount > 75 ? "month" : dayCount > 21 ? "week" : "day";
  const buckets = new Map();

  for (const sale of sales) {
    const bucket = getBucket(sale, interval);
    const current = buckets.get(bucket.key) || {
      key: bucket.key,
      label: bucket.label,
      date: bucket.date,
      revenue: 0,
      units: 0,
    };
    current.revenue += getRevenue(sale);
    current.units += sale.jumlah;
    buckets.set(bucket.key, current);
  }

  const points = [...buckets.values()].sort((first, second) =>
    first.key.localeCompare(second.key),
  );
  const valueKey = activeMetric;
  const metricLabel = activeMetric === "revenue" ? "Pendapatan" : "Produk terjual";
  const metricColor = activeMetric === "revenue" ? "#70412e" : "#c28a57";
  document.querySelector(".chart-legend .legend-dot").style.background = metricColor;
  const intervalLabel =
    interval === "month" ? "bulan" : interval === "week" ? "minggu" : "hari";
  elements.trendLegend.textContent = metricLabel;
  elements.trendDescription.textContent = `${metricLabel} per ${intervalLabel} pada periode terpilih`;

  const width = Math.max(elements.trendChart.clientWidth, 320);
  const height = 212;
  const margin = { top: 12, right: 12, bottom: 32, left: 69 };
  const plotWidth = width - margin.left - margin.right;
  const plotHeight = height - margin.top - margin.bottom;
  const svg = createSvgElement("svg", {
    viewBox: `0 0 ${width} ${height}`,
    role: "presentation",
    "aria-hidden": "true",
  });

  const description = document.createElement("span");
  description.className = "visually-hidden";
  description.textContent = points.length
    ? `${metricLabel}: ${points.map((point) => `${point.label}, ${activeMetric === "revenue" ? currencyFormatter.format(point.revenue) : `${numberFormatter.format(point.units)} produk`}`).join("; ")}`
    : "Tidak ada penjualan untuk ditampilkan.";
  elements.trendChart.setAttribute(
    "aria-label",
    `${metricLabel} per ${interval === "month" ? "bulan" : interval === "week" ? "minggu" : "hari"}. ${description.textContent}`,
  );

  if (!points.length) {
    const emptyLabel = createSvgElement("text", {
      x: width / 2,
      y: height / 2,
      "text-anchor": "middle",
      class: "chart-empty-label",
    });
    emptyLabel.textContent = "Tidak ada penjualan pada periode ini";
    svg.append(emptyLabel);
    elements.trendChart.replaceChildren(svg);
    return;
  }

  const rawMax = Math.max(...points.map((point) => point[valueKey]));
  const magnitude = 10 ** Math.floor(Math.log10(rawMax || 1));
  const chartMax = Math.ceil((rawMax * 1.12) / magnitude) * magnitude || 1;
  const yTickCount = 4;
  const xPosition = (index) =>
    margin.left +
    (points.length === 1 ? plotWidth / 2 : (index / (points.length - 1)) * plotWidth);
  const yPosition = (value) =>
    margin.top + plotHeight - (value / chartMax) * plotHeight;

  for (let index = 0; index <= yTickCount; index += 1) {
    const value = (chartMax / yTickCount) * index;
    const y = yPosition(value);
    const gridLine = createSvgElement("line", {
      x1: margin.left,
      y1: y,
      x2: width - margin.right,
      y2: y,
      class: "chart-grid-line",
    });
    const tickLabel = createSvgElement("text", {
      x: margin.left - 9,
      y: y + 3,
      "text-anchor": "end",
      class: "chart-axis-label",
    });
    tickLabel.textContent =
      activeMetric === "revenue"
        ? formatCompactCurrency(value)
        : numberFormatter.format(Math.round(value));
    svg.append(gridLine, tickLabel);
  }

  const coordinates = points.map((point, index) => ({
    x: xPosition(index),
    y: yPosition(point[valueKey]),
    value: point[valueKey],
    label: point.label,
  }));
  const linePath = coordinates
    .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`)
    .join(" ");
  const firstPoint = coordinates[0];
  const lastPoint = coordinates[coordinates.length - 1];
  const area = createSvgElement("path", {
    d: `${linePath} L ${lastPoint.x} ${margin.top + plotHeight} L ${firstPoint.x} ${margin.top + plotHeight} Z`,
    class: "chart-area",
  });
  const gradient = createSvgElement("linearGradient", {
    id: "trend-gradient",
    x1: "0",
    x2: "0",
    y1: "0",
    y2: "1",
  });
  gradient.append(
    createSvgElement("stop", {
      offset: "0%",
      "stop-color": metricColor,
      "stop-opacity": "0.2",
    }),
    createSvgElement("stop", {
      offset: "100%",
      "stop-color": metricColor,
      "stop-opacity": "0.01",
    }),
  );
  const defs = createSvgElement("defs");
  defs.append(gradient);
  svg.append(defs, area);
  svg.lastElementChild.setAttribute("stroke", metricColor);

  const line = createSvgElement("path", {
    d: linePath,
    class: "chart-line",
  });
  line.setAttribute("stroke", metricColor);
  svg.append(line);

  const labelStep = Math.max(1, Math.ceil(points.length / 7));

  for (const [index, point] of coordinates.entries()) {
    const marker = createSvgElement("circle", {
      cx: point.x,
      cy: point.y,
      r: points.length < 9 ? 3.5 : 2.8,
      class: "chart-point",
    });
    marker.setAttribute("stroke", metricColor);
    const title = createSvgElement("title");
    title.textContent = `${point.label}: ${activeMetric === "revenue" ? currencyFormatter.format(point.value) : `${numberFormatter.format(point.value)} produk`}`;
    marker.append(title);
    svg.append(marker);

    if (index % labelStep === 0 || index === points.length - 1) {
      const label = createSvgElement("text", {
        x: point.x,
        y: height - 9,
        "text-anchor": "middle",
        class: "chart-axis-label",
      });
      label.textContent = point.label;
      svg.append(label);
    }
  }

  elements.trendChart.replaceChildren(svg);
}

function renderProducts(sales) {
  const products = new Map();

  for (const sale of sales) {
    products.set(sale.produk, (products.get(sale.produk) || 0) + sale.jumlah);
  }

  const rankedProducts = [...products.entries()]
    .sort((first, second) => second[1] - first[1])
    .slice(0, 5);
  const maximum = rankedProducts[0]?.[1] || 1;

  if (!rankedProducts.length) {
    elements.productList.innerHTML =
      '<p class="empty-state">Tidak ada produk untuk ditampilkan.</p>';
    return;
  }

  elements.productList.replaceChildren(
    ...rankedProducts.map(([name, count]) => {
      const row = document.createElement("div");
      row.className = "product-row";

      const label = document.createElement("span");
      label.className = "product-name";
      label.textContent = name;

      const track = document.createElement("div");
      track.className = "product-bar-track";
      track.setAttribute("aria-hidden", "true");
      const fill = document.createElement("div");
      fill.className = "product-bar-fill";
      fill.style.width = `${(count / maximum) * 100}%`;
      track.append(fill);

      const amount = document.createElement("span");
      amount.className = "product-count";
      amount.textContent = numberFormatter.format(count);
      row.append(label, track, amount);
      return row;
    }),
  );
}

function renderProductCatalog(sales) {
  const catalog = new Map();

  for (const sale of allSales) {
    if (!catalog.has(sale.produk)) {
      catalog.set(sale.produk, {
        name: sale.produk,
        category: sale.kategori,
        prices: new Set(),
      });
    }

    catalog.get(sale.produk).prices.add(sale.harga);
  }

  const salesByProduct = new Map();
  for (const sale of sales) {
    const productSales = salesByProduct.get(sale.produk) || {
      units: 0,
      revenue: 0,
    };
    productSales.units += sale.jumlah;
    productSales.revenue += getRevenue(sale);
    salesByProduct.set(sale.produk, productSales);
  }

  const products = [...catalog.values()].sort((first, second) =>
    first.name.localeCompare(second.name, "id"),
  );
  elements.catalogCount.textContent = `${numberFormatter.format(products.length)} produk`;
  elements.catalogEmptyState.hidden = products.length > 0;
  elements.catalogRows.replaceChildren(
    ...products.map((product) => {
      const productSales = salesByProduct.get(product.name) || {
        units: 0,
        revenue: 0,
      };
      const prices = [...product.prices].sort((first, second) => first - second);
      const priceLabel =
        prices.length > 1
          ? `${currencyFormatter.format(prices[0])} – ${currencyFormatter.format(prices[prices.length - 1])}`
          : currencyFormatter.format(prices[0]);
      const row = document.createElement("tr");
      const name = document.createElement("td");
      name.className = "product-cell";
      name.textContent = product.name;

      const category = document.createElement("td");
      const categoryPill = document.createElement("span");
      categoryPill.className = "category-pill";
      categoryPill.textContent = product.category;
      category.append(categoryPill);

      const price = document.createElement("td");
      price.className = "align-right";
      price.textContent = priceLabel;

      const units = document.createElement("td");
      units.className = "align-right";
      units.textContent = numberFormatter.format(productSales.units);

      const revenue = document.createElement("td");
      revenue.className = "align-right revenue-cell";
      revenue.textContent = currencyFormatter.format(productSales.revenue);

      row.append(name, category, price, units, revenue);
      return row;
    }),
  );
}

function renderBranches(sales) {
  const branchRevenue = new Map();

  for (const sale of sales) {
    branchRevenue.set(
      sale.cabang,
      (branchRevenue.get(sale.cabang) || 0) + getRevenue(sale),
    );
  }

  const branches = [...branchRevenue.entries()].sort(
    (first, second) => second[1] - first[1],
  );
  const total = branches.reduce((sum, [, revenue]) => sum + revenue, 0);
  let startAngle = 0;
  const gradients = branches.map(([, revenue], index) => {
    const endAngle = startAngle + (total ? (revenue / total) * 360 : 0);
    const gradient = `${BRANCH_COLORS[index % BRANCH_COLORS.length]} ${startAngle}deg ${endAngle}deg`;
    startAngle = endAngle;
    return gradient;
  });

  elements.branchChart.style.background =
    gradients.length && total
      ? `conic-gradient(${gradients.join(", ")})`
      : "#e8ede9";
  elements.branchTotal.textContent = formatCompactCurrency(total);
  elements.branchChart.setAttribute(
    "aria-label",
    branches.length
      ? `Kontribusi pendapatan cabang: ${branches.map(([name, revenue]) => `${name} ${Math.round((revenue / total) * 100)} persen`).join(", ")}`
      : "Tidak ada pendapatan per cabang",
  );

  elements.branchLegend.replaceChildren(
    ...branches.map(([name, revenue], index) => {
      const item = document.createElement("div");
      item.className = "branch-legend-item";
      const dot = document.createElement("span");
      dot.className = "branch-legend-dot";
      dot.style.background = BRANCH_COLORS[index % BRANCH_COLORS.length];

      const copy = document.createElement("div");
      copy.className = "branch-legend-copy";
      const label = document.createElement("span");
      label.textContent = name;
      const amount = document.createElement("strong");
      amount.textContent = `${formatCompactCurrency(revenue)} · ${
        total ? Math.round((revenue / total) * 100) : 0
      }%`;
      copy.append(label, amount);
      item.append(dot, copy);
      return item;
    }),
  );
}

function renderTransactions(sales) {
  const recentSales = [...sales]
    .sort((first, second) => second.tanggal.localeCompare(first.tanggal))
    .slice(0, 5);

  elements.tableCount.textContent = `${numberFormatter.format(sales.length)} transaksi`;
  elements.emptyState.hidden = recentSales.length > 0;
  elements.transactionRows.replaceChildren(
    ...recentSales.map((sale) => {
      const row = document.createElement("tr");
      const values = [
        {
          text: fullDateFormatter.format(new Date(`${sale.tanggal}T00:00:00`)),
        },
        { text: sale.produk, className: "product-cell" },
        { text: sale.cabang },
        { text: sale.pembayaran },
        {
          text: currencyFormatter.format(getRevenue(sale)),
          className: "align-right revenue-cell",
        },
      ];

      for (const value of values) {
        const cell = document.createElement("td");
        cell.textContent = value.text;
        if (value.className) {
          cell.className = value.className;
        }
        row.append(cell);
      }

      return row;
    }),
  );
}

function renderPayments(sales) {
  const paymentCounts = new Map();

  for (const sale of sales) {
    paymentCounts.set(
      sale.pembayaran,
      (paymentCounts.get(sale.pembayaran) || 0) + 1,
    );
  }

  const payments = [...paymentCounts.entries()].sort(
    (first, second) => second[1] - first[1],
  );
  const maximum = payments[0]?.[1] || 1;

  elements.paymentList.replaceChildren(
    ...payments.map(([name, count]) => {
      const row = document.createElement("div");
      row.className = "payment-row";
      const label = document.createElement("span");
      label.className = "payment-name";
      label.textContent = name;

      const track = document.createElement("div");
      track.className = "payment-bar-track";
      track.setAttribute("aria-hidden", "true");
      const fill = document.createElement("div");
      fill.className = "payment-bar-fill";
      fill.style.width = `${(count / maximum) * 100}%`;
      track.append(fill);

      const percentage = document.createElement("span");
      percentage.className = "payment-percent";
      percentage.textContent = `${Math.round((count / sales.length) * 100)}%`;
      row.append(label, track, percentage);
      return row;
    }),
  );
}

function renderDashboard(sales) {
  elements.reportPeriod.textContent = getPeriodLabel(sales);
  renderMetrics(sales);
  renderTrend(sales);
  renderProducts(sales);
  renderProductCatalog(sales);
  renderBranches(sales);
  renderTransactions(sales);
  renderPayments(sales);
}

function exportCsv() {
  const sales = getFilteredSales();

  if (sales === null) {
    return;
  }

  const headings = [
    "tanggal",
    "cabang",
    "produk",
    "kategori",
    "jumlah",
    "harga",
    "pendapatan",
    "pembayaran",
  ];
  const rows = sales.map((sale) => [
    sale.tanggal,
    sale.cabang,
    sale.produk,
    sale.kategori,
    sale.jumlah,
    sale.harga,
    getRevenue(sale),
    sale.pembayaran,
  ]);
  const escapeCsvValue = (value) => `"${String(value).replaceAll('"', '""')}"`;
  const csv = [headings, ...rows]
    .map((row) => row.map(escapeCsvValue).join(","))
    .join("\r\n");
  const blob = new Blob(["\uFEFF", csv], {
    type: "text/csv;charset=utf-8",
  });
  const downloadUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = downloadUrl;
  link.download = "laporan-penjualan-kopi-tuku.csv";
  link.click();
  URL.revokeObjectURL(downloadUrl);
}

async function loadDashboard() {
  try {
    const response = await fetch(DATA_URL);

    if (!response.ok) {
      throw new Error(`Permintaan data gagal (HTTP ${response.status}).`);
    }

    const data = await response.json();

    if (
      !Array.isArray(data) ||
      data.length === 0 ||
      !data.every(isValidSale)
    ) {
      throw new Error("Format file JSON tidak sesuai data penjualan.");
    }

    allSales = data;
    const sortedDates = allSales.map((sale) => sale.tanggal).sort();
    elements.startDate.min = sortedDates[0];
    elements.startDate.max = sortedDates[sortedDates.length - 1];
    elements.endDate.min = sortedDates[0];
    elements.endDate.max = sortedDates[sortedDates.length - 1];
    elements.startDate.value = sortedDates[0];
    elements.endDate.value = sortedDates[sortedDates.length - 1];

    populateFilters(allSales);
    renderDashboard(allSales);
  } catch (error) {
    console.error("Gagal memuat data penjualan.", error);
    elements.dataErrorMessage.textContent =
      error instanceof Error
        ? `${error.message} Pastikan halaman dibuka melalui server lokal agar file JSON dapat diakses.`
        : "Pastikan halaman dibuka melalui server lokal agar file JSON dapat diakses.";
    elements.dataError.hidden = false;
  }
}

for (const filter of [
  elements.startDate,
  elements.endDate,
  elements.branchFilter,
  elements.categoryFilter,
]) {
  filter.addEventListener("change", () => {
    const sales = getFilteredSales();
    if (sales !== null) {
      renderDashboard(sales);
    }
  });
}

document.querySelectorAll(".toggle-button").forEach((button) => {
  button.addEventListener("click", () => {
    activeMetric = button.dataset.metric;
    document.querySelectorAll(".toggle-button").forEach((toggle) => {
      const isSelected = toggle === button;
      toggle.classList.toggle("is-selected", isSelected);
      toggle.setAttribute("aria-pressed", String(isSelected));
    });

    const sales = getFilteredSales();
    if (sales !== null) {
      renderTrend(sales);
    }
  });
});

elements.exportButton.addEventListener("click", exportCsv);
window.addEventListener("resize", () => {
  const sales = getFilteredSales();
  if (sales !== null && allSales.length) {
    renderTrend(sales);
  }
});

loadDashboard();