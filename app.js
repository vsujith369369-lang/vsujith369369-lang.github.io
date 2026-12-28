import { credentials, credentialFilters } from "./credentials.js";
import {
  calculateBottleneck,
  calculateInventory,
  calculateLineBalance,
  calculateOee,
  calculatePareto,
} from "./engineering-calculations.js";

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

$("#year").textContent = new Date().getFullYear();
window.addEventListener("load", () => window.lucide?.createIcons(), { once: true });

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

const credentialGrid = $("#credential-grid");
const credentialFiltersRoot = $(".credential-filters");
let selectedCredentialFilter = "all";
function renderCredentialFilters() {
  credentialFiltersRoot.innerHTML = credentialFilters.map(({ id, label }) => `
    <button type="button" class="filter-chip${id === selectedCredentialFilter ? " active" : ""}" data-filter="${id}" aria-pressed="${id === selectedCredentialFilter}">${escapeHtml(label)}</button>
  `).join("");
  credentialFiltersRoot.querySelectorAll("button").forEach((button) => {
    button.addEventListener("click", () => {
      selectedCredentialFilter = button.dataset.filter;
      renderCredentialFilters();
      renderCredentials();
    });
  });
}
function renderCredentials() {
  const filtered = credentials.filter(({ category }) => selectedCredentialFilter === "all" || category === selectedCredentialFilter);
  $(".credential-count").textContent = `${filtered.length} RECORD${filtered.length === 1 ? "" : "S"} · CANDIDATE-SUPPLIED`;
  credentialGrid.innerHTML = filtered.map((credential) => {
    const duplicate = credential.duplicateId
      ? `<span class="credential-flag"><i data-lucide="triangle-alert"></i> DUPLICATE ID — VERIFY</span>`
      : "";
    const note = credential.verificationNote
      ? `<p class="credential-record-note">${escapeHtml(credential.verificationNote)}</p>`
      : "";
    return `<article class="credential-card">
      <div class="certificate-placeholder" aria-label="Certificate image not supplied"><i data-lucide="badge-check"></i><span class="mono">CERTIFICATE IMAGE<br>NOT PROVIDED</span></div>
      <div class="credential-card-body">
        <div class="credential-card-meta"><span class="credential-type">${escapeHtml(credential.type)}</span><span class="credential-pending">DOCUMENT CHECK PENDING</span></div>
        <h3>${escapeHtml(credential.title)}</h3>
        <p class="credential-org">${escapeHtml(credential.organization)}</p>
        <dl><div><dt>COMPLETED</dt><dd>${escapeHtml(credential.date || "Date not supplied")}</dd></div><div><dt>CREDENTIAL ID</dt><dd>${escapeHtml(credential.id || "Not supplied")}</dd></div></dl>
        ${credential.detail ? `<p class="credential-detail">${escapeHtml(credential.detail)}</p>` : ""}
        ${duplicate}${note}
        <div class="credential-actions"><span class="mono verify-placeholder">VERIFICATION URL NOT SUPPLIED</span><details class="credential-view-details"><summary class="credential-view">VIEW CERTIFICATE STATUS</summary><p>Certificate image and verification link were not supplied. Provide the original document or issuing-body URL to enable certificate viewing.</p></details></div>
      </div>
    </article>`;
  }).join("");
  window.lucide?.createIcons();
}
renderCredentialFilters();
renderCredentials();

const menuButton = $(".menu-toggle");
const nav = $("#primary-nav");
menuButton.addEventListener("click", () => {
  const isOpen = menuButton.getAttribute("aria-expanded") === "true";
  menuButton.setAttribute("aria-expanded", String(!isOpen));
  menuButton.setAttribute("aria-label", isOpen ? "Open navigation" : "Close navigation");
  nav.classList.toggle("open", !isOpen);
});
$$(".primary-nav a").forEach((link) => link.addEventListener("click", () => {
  nav.classList.remove("open");
  menuButton.setAttribute("aria-expanded", "false");
  menuButton.setAttribute("aria-label", "Open navigation");
}));

const header = $(".site-header");
const sections = $$("main section[id]");
const navLinks = $$(".primary-nav a");
const scrollObserver = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (!entry.isIntersecting) return;
    navLinks.forEach((link) => {
      const active = link.hash === `#${entry.target.id}`;
      link.classList.toggle("active", active);
      if (active) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
  });
}, { rootMargin: "-34% 0px -56% 0px" });
sections.forEach((section) => scrollObserver.observe(section));
window.addEventListener("scroll", () => header.classList.toggle("scrolled", window.scrollY > 24), { passive: true });

const inputs = {
  availability: $("#availability-input"),
  performance: $("#performance-input"),
  quality: $("#quality-input"),
};
function updateOee() {
  const values = Object.fromEntries(Object.entries(inputs).map(([key, input]) => [key, Number(input.value)]));
  Object.entries(values).forEach(([key, value]) => {
    $(`#${key}-output`).value = `${value}%`;
    $(`#mini-${key}`).textContent = `${value}%`;
  });
  const oee = calculateOee(values.availability, values.performance, values.quality);
  $("#oee-result").textContent = `${oee.toFixed(1)}%`;
  $("#oee-ring-value").textContent = `${oee.toFixed(1)}%`;
  const ring = $(".oee-ring");
  ring.style.background = `conic-gradient(from -90deg, rgba(0,217,255,.14) ${oee * 3.6}deg, transparent ${oee * 3.6}deg)`;
}
Object.values(inputs).forEach((input) => input.addEventListener("input", updateOee));
updateOee();

const paretoInputs = $$("[data-downtime]");
let paretoChart;
function updatePareto() {
  const inputValues = paretoInputs.map((input) => ({
    label: input.dataset.downtime,
    minutes: Number(input.value),
  }));
  let distribution;
  try {
    distribution = calculatePareto(inputValues);
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    $("#pareto-summary").textContent = error.message;
    return;
  }
  const { items: values, total } = distribution;
  $("#pareto-summary").innerHTML = total
    ? `<div class="pareto-summary-head"><span>LOSS CATEGORY</span><span>MIN</span><span>SHARE</span><span>CUMULATIVE</span></div>${values.map((item) => `<div class="pareto-summary-row"><span>${escapeHtml(item.label)}</span><strong>${item.minutes.toFixed(0)}</strong><span>${item.share.toFixed(1)}%</span><span>${item.cumulative.toFixed(1)}%</span></div>`).join("")}<p>Total illustrative downtime: <strong>${total.toFixed(0)} min</strong></p>`
    : "<p>Enter at least one downtime minute to calculate the Pareto distribution.</p>";
  if (paretoChart) {
    paretoChart.data.labels = values.map(({ label }) => label);
    paretoChart.data.datasets[0].data = values.map(({ minutes }) => minutes);
    paretoChart.data.datasets[1].data = values.map(({ cumulative }) => cumulative);
    paretoChart.update();
  }
}
paretoInputs.forEach((input) => input.addEventListener("input", updatePareto));
updatePareto();

const stationInputs = $$("[data-station]");
function updateBottleneck() {
  const result = $("#bottleneck-result");
  try {
    const bottleneck = calculateBottleneck(stationInputs.map((input) => ({ name: input.dataset.station, seconds: Number(input.value) })));
    result.innerHTML = `<span>LONGEST CYCLE</span><strong>${escapeHtml(bottleneck.name)} · ${bottleneck.seconds.toFixed(1)} sec</strong><span>THEORETICAL LINE RATE</span><strong>${bottleneck.unitsPerHour.toFixed(1)} units/hour</strong>`;
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    result.textContent = error.message;
  }
}
stationInputs.forEach((input) => input.addEventListener("input", updateBottleneck));
updateBottleneck();

const lineInputs = {
  time: $("#line-time"),
  demand: $("#line-demand"),
  tasks: $$("[data-task-time]"),
};
function updateLineBalance() {
  const availableMinutes = Number(lineInputs.time.value);
  const demand = Number(lineInputs.demand.value);
  const taskTimes = lineInputs.tasks.map((input) => Number(input.value));
  const result = $("#line-balance-result");
  try {
    const balance = calculateLineBalance(availableMinutes, demand, taskTimes);
    result.innerHTML = `<span>TAKT TIME</span><strong>${balance.taktSeconds.toFixed(2)} sec/unit</strong><span>TOTAL WORK CONTENT</span><strong>${balance.workContent.toFixed(1)} sec</strong><span>THEORETICAL MINIMUM STATIONS</span><strong>${balance.minimumStations}</strong><span>THEORETICAL BALANCE EFFICIENCY</span><strong>${balance.efficiency.toFixed(1)}%</strong>`;
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    result.textContent = error.message;
  }
}
[lineInputs.time, lineInputs.demand, ...lineInputs.tasks].forEach((input) => input.addEventListener("input", updateLineBalance));
updateLineBalance();

const eoqInputs = {
  demand: $("#eoq-demand"),
  orderCost: $("#eoq-order-cost"),
  holdingCost: $("#eoq-holding-cost"),
  leadTime: $("#eoq-lead-time"),
};
function updateEoq() {
  const demand = Number(eoqInputs.demand.value);
  const orderCost = Number(eoqInputs.orderCost.value);
  const holdingCost = Number(eoqInputs.holdingCost.value);
  const leadTime = Number(eoqInputs.leadTime.value);
  const result = $("#eoq-result");
  try {
    const inventory = calculateInventory(demand, orderCost, holdingCost, leadTime);
    result.innerHTML = `<span>ECONOMIC ORDER QUANTITY</span><strong>${inventory.quantity.toFixed(1)} units/order</strong><span>ORDERS / YEAR AT EOQ</span><strong>${inventory.ordersPerYear.toFixed(2)}</strong><span>REORDER POINT (365-DAY BASIS)</span><strong>${inventory.reorderPoint.toFixed(1)} units</strong>`;
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    result.textContent = error.message;
  }
}
Object.values(eoqInputs).forEach((input) => input.addEventListener("input", updateEoq));
updateEoq();

const dmaicChecks = $$(".dmaic-list input");
function updateDmaicProgress() {
  const checked = dmaicChecks.filter((input) => input.checked).length;
  $("#dmaic-progress").value = checked;
  $("#dmaic-progress-label").textContent = `${checked} / ${dmaicChecks.length} steps checked`;
}
dmaicChecks.forEach((input) => input.addEventListener("change", updateDmaicProgress));

const emailAddress = "vsujith369369@gmail.com";
$("#copy-email").addEventListener("click", async () => {
  const button = $("#copy-email");
  try {
    await navigator.clipboard.writeText(emailAddress);
    button.setAttribute("aria-label", "Email address copied");
    button.title = "Email copied";
  } catch (error) {
    const temporary = document.createElement("textarea");
    temporary.value = emailAddress;
    temporary.setAttribute("readonly", "");
    temporary.style.position = "fixed";
    temporary.style.opacity = "0";
    document.body.append(temporary);
    temporary.select();
    let copied = false;
    try {
      copied = document.execCommand("copy");
    } catch (fallbackError) {
      console.warn("Clipboard fallback was unavailable; email address remains visible for manual copying.", fallbackError);
    }
    temporary.remove();
    if (!copied) {
      button.title = "Copy unavailable — select the displayed email address";
      console.warn("Clipboard copy was unavailable; email address remains visible for manual copying.", error);
      return;
    }
    button.setAttribute("aria-label", "Email address copied");
    button.title = "Email copied";
  }
});

$("#contact-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const formData = new FormData(event.currentTarget);
  const name = String(formData.get("name") ?? "").trim();
  const sender = String(formData.get("email") ?? "").trim();
  const message = String(formData.get("message") ?? "").trim();
  const subject = `Portfolio inquiry from ${name}`;
  const body = `From: ${name}\nEmail: ${sender}\n\n${message}`;
  $("#contact-form-status").textContent = "Opening your email application. Review and send the draft there.";
  window.location.href = `mailto:${emailAddress}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
});

$("#resume-download").addEventListener("click", (event) => {
  event.preventDefault();
  const resume = [
    "SUJITH V.",
    "Industrial Engineering Undergraduate | Lean Six Sigma AI Yellow Belt | Process Optimization & Operations Analytics",
    "Chennai, Tamil Nadu, India",
    `Email: ${emailAddress}`,
    "Phone: +91 96795 73361",
    "LinkedIn: https://www.linkedin.com/in/sujith-v-4132aa291",
    "",
    "PROFILE",
    "Pursuing B.E. in Industrial Engineering at College of Engineering, Guindy (CEG), Anna University (July 2025 – Present), backed by a 3-year Diploma in Mechanical Engineering.",
    "Combines practical shop-floor machining and fabrication experience with operations research, statistical process control, and AI-driven manufacturing optimization.",
    "",
    "EDUCATION",
    "B.E. Industrial Engineering — College of Engineering, Guindy, Anna University | July 2025 – Present",
    "Diploma in Mechanical Engineering — candidate-supplied scores: 91% aggregate, 94% final semester (verification pending)",
    "",
    "EXPERIENCE & LEADERSHIP",
    "Co-Head, Hospitality Management — Society of Industrial Engineers (SIE), Chennai | July 2026 – Present",
    "Marketing and Media — CEG Tech Forum | January 2026 – Present",
    "Production Intern — FRIGATE Makerspace | dates not supplied; CNC machining, sheet-metal fabrication, welding, rapid prototyping, drawing interpretation, GD&T and dimensional inspection (candidate-supplied; details pending verification)",
    "Industrial Press Shop Analysis — Brakes India Pvt Ltd | dates and arrangement not supplied; workflow, safety and operational efficiency analysis (candidate-supplied; details pending verification)",
    "Elected Student Member — ASME India | Learner/Student Member since August 2025; elected April 2026",
    "",
    "TECHNICAL AREAS",
    "Lean Six Sigma, DMAIC, root-cause analysis, VSM, 5S, Kaizen, SPC, quality assurance, time and motion study.",
    "CNC machining, sheet-metal fabrication, welding, rapid prototyping, GD&T, dimensional inspection, Autodesk Fusion.",
    "Excel, Power BI, Minitab, Python (Pandas, Matplotlib), TORA, linear programming, scheduling, inventory optimization.",
    "AI in manufacturing, Industry 4.0, digital twins, IIoT, predictive maintenance and robotics integration.",
    "",
    "CREDENTIAL RECORDS",
    ...credentials.map(({ title, organization, date, id, type, duplicateId }) =>
      `${title} — ${organization}${date ? ` | ${date}` : ""}${id ? ` | ID: ${id}` : ""} | ${type}${duplicateId ? " | duplicate ID requires verification" : ""} | candidate-supplied; document verification pending`),
    "",
    "NOTE",
    "This resume snapshot is generated from details supplied by the candidate. Confirm all dates, scores, credentials, membership details, and experience descriptions against original records before external use.",
  ].join("\n");
  const blob = new Blob([resume], { type: "text/plain;charset=utf-8" });
  const downloadUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = downloadUrl;
  link.download = "Sujith-V-Industrial-Engineering-Resume.txt";
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
});

const moduleInfo = {
  factory: {
    title: "MODULE 01 / SMART FACTORY",
    kicker: "SYSTEM OVERVIEW",
    heading: "A connected view of production.",
    copy: "A conceptual manufacturing cell brings equipment, material flow, and information into one explorable scene. This is a learning visualization, not a plant digital twin.",
  },
  flow: {
    title: "MODULE 02 / PRODUCTION FLOW",
    kicker: "MATERIAL MOVEMENT",
    heading: "Follow the work, not just the machine.",
    copy: "Trace a simplified route from incoming material, through processing and inspection, to finished goods. Use the scene to consider flow, handoffs, and potential waiting—not to represent measured cycle times.",
  },
  oee: {
    title: "MODULE 03 / OEE SIMULATOR",
    kicker: "PERFORMANCE MODEL",
    heading: "Three factors. One conversation.",
    copy: "Change the illustrative availability, performance, and quality inputs below. OEE is their product; real operational interpretation depends on sound definitions and production data.",
  },
  robot: {
    title: "MODULE 04 / ROBOTICS",
    kicker: "AUTOMATION CELL",
    heading: "A first look at robotic work.",
    copy: "Explore a procedural robot and work cell as a visualization of pick-and-place concepts. Reach, cycle times, safety, and actual RoboDK simulation results are not modeled here.",
  },
};
$$(".lab-module").forEach((button) => button.addEventListener("click", () => {
  $$(".lab-module").forEach((item) => {
    const active = item === button;
    item.classList.toggle("active", active);
    item.setAttribute("aria-selected", String(active));
  });
  const module = moduleInfo[button.dataset.module];
  $("#lab-scene-title").textContent = module.title;
  $("#lab-kicker").textContent = module.kicker;
  $("#lab-copy-title").textContent = module.heading;
  $("#lab-copy").textContent = module.copy;
  document.dispatchEvent(new CustomEvent("lab-module-change", { detail: button.dataset.module }));
}));

const revealObserver = new IntersectionObserver((entries, observer) => {
  entries.forEach((entry) => {
    if (!entry.isIntersecting) return;
    entry.target.classList.add("is-visible");
    observer.unobserve(entry.target);
  });
}, { threshold: 0.12 });
$$(".section-heading,.about-copy,.section-topline,.profile-summary,.highlight-card,.timeline-entry,.capability-card,.competency-card,.project-feature,.project-card,.case-study,.credential-card,.lab-heading,.lab-workspace,.industry-concepts article,.analytics-tool,.roadmap-step,.contact-layout").forEach((element) => {
  element.classList.add("reveal");
  revealObserver.observe(element);
});
document.documentElement.classList.add("motion-ready");

async function loadMotion() {
  if (reducedMotion) return;
  try {
    const { gsap } = await import("https://cdn.jsdelivr.net/npm/gsap@3.12.5/+esm");
    gsap.from(".hero-eyebrow", { y: 12, opacity: 0, duration: 0.7, delay: 0.15, ease: "power2.out" });
    gsap.from(".hero h1", { y: 28, opacity: 0, duration: 1, delay: 0.3, ease: "power3.out" });
    gsap.from(".hero-copy, .hero-actions", { y: 14, opacity: 0, duration: 0.7, delay: 0.65, stagger: 0.12, ease: "power2.out" });
    const cursor = document.createElement("div");
    cursor.className = "cursor-reticle";
    cursor.setAttribute("aria-hidden", "true");
    document.body.append(cursor);
    if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
      document.addEventListener("pointermove", (event) => {
        cursor.style.transform = `translate3d(${event.clientX}px,${event.clientY}px,0)`;
      }, { passive: true });
      $$("a,button").forEach((element) => {
        element.addEventListener("pointerenter", () => cursor.classList.add("cursor-active"));
        element.addEventListener("pointerleave", () => cursor.classList.remove("cursor-active"));
      });
    } else {
      cursor.remove();
    }
  } catch (error) {
    console.warn("Optional GSAP motion enhancement could not load; core interactions remain available.", error);
  }
}
loadMotion();

async function loadCharts() {
  const canvas = $("#oee-chart");
  if (!canvas) return;
  try {
    const { default: Chart } = await import("https://cdn.jsdelivr.net/npm/chart.js@4.4.7/auto/+esm");
    new Chart(canvas, {
      type: "line",
      data: {
        labels: ["SHIFT 01", "SHIFT 02", "SHIFT 03", "SHIFT 04", "SHIFT 05", "SHIFT 06"],
        datasets: [{
          label: "Illustrative OEE",
          data: [58, 64, 61, 72, 68, 75],
          borderColor: "#00d9ff",
          backgroundColor: "rgba(0,217,255,.08)",
          fill: true,
          tension: 0.35,
          pointRadius: 2,
          pointHoverRadius: 4,
          borderWidth: 1.5,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: { backgroundColor: "#121923", titleFont: { family: "DM Mono" }, bodyFont: { family: "DM Mono" }, callbacks: { label: (context) => ` Illustrative OEE: ${context.parsed.y}%` } } },
        scales: {
          x: { grid: { display: false }, ticks: { color: "#71808e", font: { family: "DM Mono", size: 7 }, maxRotation: 0 } },
          y: { min: 0, max: 100, grid: { color: "rgba(139,152,169,.13)" }, ticks: { color: "#71808e", font: { family: "DM Mono", size: 7 }, callback: (value) => `${value}%`, stepSize: 50 } },
        },
      },
    });
    const paretoCanvas = $("#pareto-chart");
    if (paretoCanvas) {
      paretoChart = new Chart(paretoCanvas, {
        type: "bar",
        data: {
          labels: [],
          datasets: [
            {
              type: "bar",
              label: "Downtime (min)",
              data: [],
              backgroundColor: "rgba(37,149,255,.62)",
              borderColor: "#2595ff",
              borderWidth: 1,
              yAxisID: "y",
              order: 2,
            },
            {
              type: "line",
              label: "Cumulative share",
              data: [],
              borderColor: "#f0b354",
              backgroundColor: "#f0b354",
              pointRadius: 3,
              tension: 0.18,
              yAxisID: "y1",
              order: 1,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: "index", intersect: false },
          plugins: {
            legend: { labels: { color: "#b9c5d0", font: { family: "DM Mono", size: 9 } } },
            tooltip: { backgroundColor: "#121923", titleFont: { family: "DM Mono" }, bodyFont: { family: "DM Mono" } },
          },
          scales: {
            x: { grid: { display: false }, ticks: { color: "#8b98a9", font: { family: "DM Mono", size: 8 } } },
            y: { beginAtZero: true, title: { display: true, text: "Minutes", color: "#8b98a9" }, grid: { color: "rgba(139,152,169,.13)" }, ticks: { color: "#8b98a9" } },
            y1: { beginAtZero: true, max: 100, position: "right", title: { display: true, text: "Cumulative %", color: "#f0b354" }, grid: { drawOnChartArea: false }, ticks: { color: "#f0b354", callback: (value) => `${value}%` } },
          },
        },
      });
      updatePareto();
    }
  } catch (error) {
    console.warn("Optional Chart.js visualization could not load; the illustrative OEE calculator is still available.", error);
    canvas.setAttribute("aria-label", "Illustrative trend chart could not be loaded. The live OEE simulator remains available.");
  }
}
loadCharts();

async function loadThree() {
  const canvases = [$("#factory-canvas"), $("#lab-canvas")].filter(Boolean);
  if (!canvases.length) return;
  try {
    const THREE = await import("three");
    const { OrbitControls } = await import("three/addons/controls/OrbitControls.js");
    const lab = createFactoryScene(THREE, canvases[1], { interactive: true, OrbitControls });
    const hero = createFactoryScene(THREE, canvases[0], { interactive: false });
    $("#lab-zoom-in").addEventListener("click", () => lab.zoom(0.82));
    $("#lab-zoom-out").addEventListener("click", () => lab.zoom(1.2));
    $("#lab-reset").addEventListener("click", () => lab.reset());
    document.addEventListener("lab-module-change", (event) => lab.setModule(event.detail));
    window.addEventListener("pagehide", () => { lab.dispose(); hero.dispose(); }, { once: true });
  } catch (error) {
    console.warn("Optional Three.js scenes could not load. The site content and OEE calculator remain available.", error);
    canvases.forEach((canvas) => {
      const context = canvas.getContext("2d");
      if (!context) return;
      context.fillStyle = "#0b151c";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = "#00d9ff";
      context.font = "12px monospace";
      context.fillText("3D SCENE UNAVAILABLE · ENGINEERING CONTENT BELOW", 18, 30);
    });
  }
}

function createFactoryScene(THREE, canvas, { interactive, OrbitControls }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(interactive ? 0x0b141a : 0x0a1118);
  scene.fog = new THREE.Fog(0x0a1118, 12, 31);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  camera.position.set(interactive ? 8.2 : 8.8, 6.1, 9.2);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !matchMedia("(max-width: 700px)").matches, alpha: false, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, matchMedia("(max-width: 700px)").matches ? 1.4 : 1.8));
  renderer.shadowMap.enabled = !matchMedia("(max-width: 700px)").matches;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const ambient = new THREE.HemisphereLight(0x9ec8d4, 0x131920, 2.1);
  scene.add(ambient);
  const keyLight = new THREE.DirectionalLight(0xd8f3ff, 3.2);
  keyLight.position.set(6, 11, 5);
  keyLight.castShadow = renderer.shadowMap.enabled;
  keyLight.shadow.mapSize.set(1024, 1024);
  scene.add(keyLight);
  const cyanLight = new THREE.PointLight(0x00bcd8, 32, 13);
  cyanLight.position.set(-5, 3.5, 2);
  scene.add(cyanLight);
  const group = new THREE.Group();
  scene.add(group);

  const materials = {
    floor: new THREE.MeshStandardMaterial({ color: 0x121a20, metalness: 0.42, roughness: 0.62 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x26343b, metalness: 0.72, roughness: 0.38 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x8c9ba1, metalness: 0.76, roughness: 0.3 }),
    cyan: new THREE.MeshStandardMaterial({ color: 0x00b8d5, emissive: 0x003a48, metalness: 0.4, roughness: 0.32 }),
    amber: new THREE.MeshStandardMaterial({ color: 0xe7a34f, emissive: 0x41220a, metalness: 0.25, roughness: 0.45 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x255261, metalness: 0.4, roughness: 0.2, transparent: true, opacity: 0.42 }),
  };
  const box = (parent, dimensions, material, position, cast = true) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...dimensions), material);
    mesh.position.set(...position);
    mesh.castShadow = cast && renderer.shadowMap.enabled;
    mesh.receiveShadow = renderer.shadowMap.enabled;
    parent.add(mesh);
    return mesh;
  };
  const cylinder = (parent, radiusTop, radiusBottom, height, material, position, rotation = [0, 0, 0]) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, 20), material);
    mesh.position.set(...position);
    mesh.rotation.set(...rotation);
    mesh.castShadow = renderer.shadowMap.enabled;
    parent.add(mesh);
    return mesh;
  };
  const line = (parent, points, color = 0x00d9ff, opacity = 0.42) => {
    const geometry = new THREE.BufferGeometry().setFromPoints(points.map((point) => new THREE.Vector3(...point)));
    const material = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
    const object = new THREE.Line(geometry, material);
    parent.add(object);
    return object;
  };

  box(group, [11, 0.25, 8], materials.floor, [0, -0.3, 0]);
  const floorGrid = new THREE.GridHelper(11, 22, 0x266071, 0x263c45);
  floorGrid.position.y = -0.16;
  floorGrid.material.transparent = true;
  floorGrid.material.opacity = 0.34;
  group.add(floorGrid);
  for (let x = -4; x <= 4; x += 2) {
    line(group, [[x, -0.14, -3.55], [x, -0.14, 3.55]], 0x728a92, 0.18);
  }

  // Two belt rails and evenly spaced rollers form the material conveyor.
  box(group, [7, 0.18, 1.35], materials.dark, [0, 0.35, 0]);
  box(group, [7, 0.12, 0.1], materials.cyan, [0, 0.48, -0.62], false);
  box(group, [7, 0.12, 0.1], materials.cyan, [0, 0.48, 0.62], false);
  for (let i = 0; i < 17; i += 1) {
    cylinder(group, 0.075, 0.075, 1.08, materials.steel, [-3.2 + i * 0.4, 0.3, 0], [Math.PI / 2, 0, 0]);
  }
  for (const x of [-3, -1.5, 0, 1.5, 3]) {
    for (const z of [-0.48, 0.48]) {
      cylinder(group, 0.13, 0.13, 0.1, materials.dark, [x, 0.02, z], [Math.PI / 2, 0, 0]);
    }
  }

  const stations = [];
  for (const [x, color] of [[-2.45, materials.glass], [0.2, materials.dark], [2.8, materials.glass]]) {
    const station = new THREE.Group();
    station.position.set(x, 0, -2.35);
    group.add(station);
    box(station, [1.55, 1.15, 1.4], materials.dark, [0, 0.8, 0]);
    box(station, [1.25, 0.77, 1.12], color, [0, 0.94, 0]);
    box(station, [1.64, 0.11, 1.5], materials.steel, [0, 1.4, 0]);
    for (const dx of [-0.67, 0.67]) {
      box(station, [0.08, 1.55, 0.08], materials.steel, [dx, 0.8, 0.6]);
      box(station, [0.08, 1.55, 0.08], materials.steel, [dx, 0.8, -0.6]);
    }
    box(station, [1.35, 0.08, 0.08], materials.steel, [0, 1.54, 0.6]);
    box(station, [1.35, 0.08, 0.08], materials.steel, [0, 1.54, -0.6]);
    box(station, [0.48, 0.09, 0.12], color === materials.glass ? materials.cyan : materials.amber, [0.62, 1.43, 0.7], false);
    stations.push(station);
  }
  box(group, [1.3, 0.55, 1.05], materials.amber, [-1.25, 0.86, 0]);
  box(group, [1.0, 0.58, 0.92], materials.cyan, [1.2, 0.88, 0]);
  box(group, [0.74, 0.06, 0.74], materials.dark, [1.2, 1.2, 0.02]);
  box(group, [0.15, 0.11, 0.15], materials.steel, [1.2, 1.3, 0.02]);

  const robot = new THREE.Group();
  robot.position.set(1.75, 0, 1.8);
  group.add(robot);
  cylinder(robot, 0.55, 0.62, 0.22, materials.dark, [0, 0.1, 0]);
  cylinder(robot, 0.36, 0.42, 0.35, materials.cyan, [0, 0.37, 0]);
  cylinder(robot, 0.2, 0.27, 0.32, materials.steel, [0, 0.69, 0]);
  const shoulder = new THREE.Group();
  shoulder.position.set(0, 0.84, 0);
  robot.add(shoulder);
  cylinder(shoulder, 0.24, 0.24, 0.28, materials.dark, [0, 0, 0], [0, 0, Math.PI / 2]);
  const arm1 = box(shoulder, [0.2, 1.48, 0.25], materials.amber, [0, 0.67, 0]);
  arm1.rotation.z = -0.48;
  const elbow = new THREE.Group();
  elbow.position.set(0, 1.33, 0);
  shoulder.add(elbow);
  cylinder(elbow, 0.2, 0.2, 0.28, materials.dark, [0, 0, 0], [0, 0, Math.PI / 2]);
  const arm2 = box(elbow, [0.15, 1.15, 0.19], materials.steel, [0, 0.53, 0]);
  arm2.rotation.z = 0.36;
  const wrist = new THREE.Group();
  wrist.position.set(0, 1.05, 0);
  elbow.add(wrist);
  cylinder(wrist, 0.15, 0.16, 0.25, materials.cyan, [0, 0, 0]);
  box(wrist, [0.44, 0.08, 0.08], materials.steel, [0, -0.19, 0]);
  box(wrist, [0.07, 0.32, 0.08], materials.dark, [-0.17, -0.37, 0]);
  box(wrist, [0.07, 0.32, 0.08], materials.dark, [0.17, -0.37, 0]);

  const particleCount = matchMedia("(max-width: 700px)").matches ? 8 : 18;
  const particles = [];
  for (let i = 0; i < particleCount; i += 1) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.17, 0.2), i % 3 === 0 ? materials.amber : materials.cyan);
    mesh.position.set(-3.3 + i * (6.6 / particleCount), 0.64, i % 2 === 0 ? 0 : 0.15);
    mesh.castShadow = renderer.shadowMap.enabled;
    group.add(mesh);
    particles.push(mesh);
  }
  const sparks = [];
  for (let i = 0; i < (matchMedia("(max-width: 700px)").matches ? 18 : 42); i += 1) {
    const point = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), new THREE.MeshBasicMaterial({ color: 0x62eaff, transparent: true, opacity: 0.26 }));
    point.position.set((Math.random() - 0.5) * 9, Math.random() * 3.2 + 0.2, (Math.random() - 0.5) * 6);
    group.add(point);
    sparks.push(point);
  }

  let controls = null;
  if (interactive && OrbitControls) {
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 7;
    controls.maxDistance = 18;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.target.set(0, 0.65, 0);
    controls.update();
  } else {
    camera.lookAt(0, 0.6, 0);
  }
  const initialPosition = camera.position.clone();
  let width = 0;
  let height = 0;
  let frame = 0;
  let elapsed = 0;
  let activeModule = "factory";
  let disposed = false;
  let running = false;
  let inViewport = false;
  const clock = new THREE.Clock();

  const resizeObserver = new ResizeObserver(() => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    width = Math.floor(rect.width);
    height = Math.floor(rect.height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    if (reducedMotion) renderer.render(scene, camera);
  });
  resizeObserver.observe(canvas.parentElement);
  function renderFrame() {
    if (disposed) return;
    const delta = Math.min(clock.getDelta(), 0.05);
    elapsed += delta;
    if (!reducedMotion) {
      if (interactive) {
        robot.rotation.y = Math.sin(elapsed * 0.28) * 0.12;
        elbow.rotation.z = Math.sin(elapsed * 0.55) * 0.16;
        wrist.rotation.y = Math.sin(elapsed * 0.36) * 0.23;
        particles.forEach((particle, index) => {
          particle.position.x = ((-3.3 + elapsed * 0.5 + index * 0.61 + 3.3) % 6.6) - 3.3;
        });
      } else {
        camera.position.x = initialPosition.x + Math.sin(elapsed * 0.12) * 0.28;
        camera.position.y = initialPosition.y + Math.sin(elapsed * 0.17) * 0.09;
        camera.lookAt(0, 0.6, 0);
        robot.rotation.y = Math.sin(elapsed * 0.2) * 0.08;
        elbow.rotation.z = Math.sin(elapsed * 0.45) * 0.13;
        particles.forEach((particle, index) => {
          particle.position.x = ((-3.3 + elapsed * 0.32 + index * 0.61 + 3.3) % 6.6) - 3.3;
        });
      }
      sparks.forEach((spark, index) => {
        spark.position.y += Math.sin(elapsed * 0.45 + index) * 0.0007;
      });
    }
    if (controls) controls.update();
    renderer.render(scene, camera);
  }
  function animate() {
    if (disposed || !running || reducedMotion) return;
    renderFrame();
    frame = requestAnimationFrame(animate);
  }
  function updateActivity() {
    const shouldRun = inViewport && !document.hidden && !reducedMotion;
    if (shouldRun && !running) {
      running = true;
      clock.start();
      animate();
    } else if (!shouldRun && running) {
      running = false;
      cancelAnimationFrame(frame);
      if (inViewport && reducedMotion) renderFrame();
    }
  }
  const visibilityObserver = new IntersectionObserver(([entry]) => {
    inViewport = entry.isIntersecting;
    updateActivity();
  });
  visibilityObserver.observe(canvas.parentElement);
  const visibilityChange = () => updateActivity();
  document.addEventListener("visibilitychange", visibilityChange);
  controls?.addEventListener("change", () => {
    if (reducedMotion) renderer.render(scene, camera);
  });
  renderFrame();

  const moduleFocus = {
    factory: [8.2, 6.1, 9.2],
    flow: [10.5, 4.5, 5.2],
    oee: [7.6, 7.7, 8.1],
    robot: [6.8, 5, 7.5],
  };
  return {
    zoom(factor) {
      const direction = camera.position.clone().sub(controls?.target ?? new THREE.Vector3(0, 0.65, 0));
      camera.position.copy((controls?.target ?? new THREE.Vector3(0, 0.65, 0)).clone().add(direction.multiplyScalar(factor)));
      controls?.update();
    },
    reset() {
      camera.position.copy(initialPosition);
      if (controls) {
        controls.target.set(0, 0.65, 0);
        controls.update();
      }
    },
    setModule(module) {
      if (module === activeModule || !controls) return;
      activeModule = module;
      const position = moduleFocus[module];
      camera.position.set(...position);
      controls.target.set(module === "robot" ? 1.1 : 0, module === "robot" ? 0.85 : 0.65, module === "robot" ? 0.8 : 0);
      controls.update();
    },
    dispose() {
      disposed = true;
      running = false;
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      visibilityObserver.disconnect();
      document.removeEventListener("visibilitychange", visibilityChange);
      controls?.dispose();
      scene.traverse((object) => {
        object.geometry?.dispose();
        if (Array.isArray(object.material)) object.material.forEach((material) => material.dispose());
        else object.material?.dispose();
      });
      renderer.dispose();
    },
  };
}

loadThree();
