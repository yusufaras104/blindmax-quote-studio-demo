"use strict";

// Public portfolio demo. No fetch, credentials, storage, AI requests or server endpoints.
const initialItems = [
  { name: "Cassette Honeycomb Blind", width: 930, height: 2200, qty: 5, price: 190 },
  { name: "Installation", width: 0, height: 0, qty: 1, price: 140 },
];
const sampleQuotes = [
  { no: "BM-DEMO-1042", customer: "Örnek Müşteri", project: "Konservatuvar · Honeycomb", date: "2026-11-24", status: "Revizyon", amount: "£981.00" },
  { no: "BM-DEMO-1041", customer: "Elif Örnek", project: "Salon · Kasetli Stor", date: "2026-11-21", status: "Gönderildi", amount: "£720.00" },
  { no: "BM-DEMO-1038", customer: "North Studio", project: "Ofis · Pleated Blind", date: "2026-11-18", status: "Onaylandı", amount: "£1,460.65" },
  { no: "BM-DEMO-1037", customer: "Ayşe Demo", project: "Mutfak · Fly Screen", date: "2026-11-14", status: "Taslak", amount: "£246.00" },
];
let items = structuredClone(initialItems);
const $ = (id) => document.getElementById(id);

function go(page) {
  if (!$(page)) return;
  document.querySelectorAll(".page").forEach((element) => element.classList.toggle("active", element.id === page));
  document.querySelectorAll("[data-go]").forEach((button) => button.classList.toggle("active", button.dataset.go === page && button.closest(".bottom-nav")));
  history.replaceState(null, "", `#view-${page}`);
  window.scrollTo(0, 0);
}
document.querySelectorAll("[data-go]").forEach((button) => button.addEventListener("click", () => go(button.dataset.go)));
window.addEventListener("hashchange", () => go(location.hash.replace(/^#view-/, "").replace(/^#/, "") || "dashboard"));

document.querySelectorAll("[data-layout]").forEach((button) => button.addEventListener("click", () => {
  document.querySelector(".workspace").dataset.layout = button.dataset.layout;
  document.querySelectorAll("[data-layout]").forEach((other) => other.classList.toggle("selected", other === button));
}));
document.querySelectorAll("[data-editor-tab]").forEach((button) => button.addEventListener("click", () => {
  document.querySelectorAll("[data-editor-tab]").forEach((other) => other.classList.toggle("selected", other === button));
  document.querySelectorAll("[data-section]").forEach((section) => section.classList.toggle("active", section.dataset.section === button.dataset.editorTab));
}));

function money(value) {
  const symbols = { GBP: "£", TRY: "₺", EUR: "€" };
  return `${symbols[$("currency").value] || "£"}${Number(value || 0).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
function number(value) { return Math.max(0, Number(value) || 0); }
function field(label, key, value) {
  const element = document.createElement("label");
  element.textContent = t(label);
  const input = document.createElement("input");
  input.type = "number"; input.min = "0"; input.step = key === "price" ? "0.01" : "1";
  input.value = String(value);
  input.dataset.key = key;
  element.append(input);
  return element;
}
function renderItems() {
  const container = $("items");
  container.replaceChildren();
  items.forEach((item, index) => {
    const card = document.createElement("div"); card.className = "item";
    const head = document.createElement("div"); head.className = "item-head";
    const name = document.createElement("input"); name.value = item.name; name.setAttribute("aria-label", uiLang === "en" ? `Item ${index + 1} name` : `Kalem ${index + 1} adı`);
    name.addEventListener("input", () => { item.name = name.value; updatePreview(); });
    const remove = document.createElement("button"); remove.type = "button"; remove.textContent = "×"; remove.title = t("Kalemi kaldır"); remove.setAttribute("aria-label", uiLang === "en" ? `Remove item ${index + 1}` : `${index + 1}. kalemi kaldır`);
    remove.addEventListener("click", () => { items.splice(index, 1); renderItems(); });
    head.append(name, remove);
    const fields = document.createElement("div"); fields.className = "item-fields";
    [["Genişlik (mm)", "width"], ["Yükseklik (mm)", "height"], ["Adet", "qty"], ["Birim fiyat", "price"]].forEach(([label, key]) => {
      const control = field(label, key, item[key]);
      control.querySelector("input").addEventListener("input", (event) => { item[key] = number(event.target.value); updatePreview(); });
      fields.append(control);
    });
    const total = document.createElement("strong"); total.className = "item-total"; total.dataset.itemTotal = String(index);
    card.append(head, fields, total); container.append(card);
  });
  updatePreview();
}
function appendCell(row, value) { const cell = document.createElement("td"); cell.textContent = value; row.append(cell); }
function updatePreview() {
  const lang = $("language").value;
  const tr = lang === "tr";
  $("paperCustomer").textContent = $("customer").value || (tr ? "Müşteri adı" : "Customer name");
  $("paperQuoteNo").textContent = $("quoteNo").value || "BM-DEMO";
  $("paperDate").textContent = new Date().toLocaleDateString(tr ? "tr-TR" : "en-GB", { year: "numeric", month: "long", day: "numeric" });
  $("paperValidity").textContent = tr ? `${$("validDays").value || 0} gün geçerli` : `Valid for ${$("validDays").value || 0} days`;
  $("dimensionHead").textContent = tr ? "Ölçü" : "Size";
  $("unitHead").textContent = tr ? "Birim" : "Unit";
  document.querySelector('.paper thead th:first-child').textContent = tr ? "Ürün" : "Product";
  document.querySelector('.paper thead th:nth-child(3)').textContent = tr ? "Adet" : "Qty";
  document.querySelector('.paper thead th:last-child').textContent = tr ? "Tutar" : "Amount";
  document.querySelector('.paper-totals > div:first-child span').textContent = tr ? "Ara toplam" : "Subtotal";
  document.querySelector('.paper-grand span').textContent = tr ? "TOPLAM" : "TOTAL";
  document.querySelector('.paper-note strong').textContent = tr ? "NOTLAR" : "NOTES";
  $("paperTerms").textContent = $("terms").value;
  document.querySelector(".paper").style.setProperty("--paper-accent", $("accent").value);
  $("dimensionHead").hidden = !$("showDimensions").checked;
  $("unitHead").hidden = !$("showUnitPrice").checked;
  const tbody = $("paperItems"); tbody.replaceChildren();
  let subtotal = 0;
  items.forEach((item, index) => {
    const line = number(item.qty) * number(item.price); subtotal += line;
    const row = document.createElement("tr");
    appendCell(row, item.name || (tr ? "Ürün" : "Product"));
    if ($("showDimensions").checked) appendCell(row, item.width && item.height ? `${item.width} × ${item.height} mm` : "—");
    appendCell(row, String(item.qty));
    if ($("showUnitPrice").checked) appendCell(row, money(item.price));
    appendCell(row, money(line)); tbody.append(row);
    const display = document.querySelector(`[data-item-total="${index}"]`); if (display) display.textContent = money(line);
  });
  const discount = Math.min(100, number($("discount").value));
  const saved = subtotal * discount / 100;
  $("subtotal").textContent = money(subtotal);
  $("discountLabel").textContent = tr ? `İndirim (%${discount})` : `Discount (${discount}%)`;
  $("discountAmount").textContent = `−${money(saved)}`;
  $("paperTotal").textContent = $("editorTotal").textContent = money(subtotal - saved);
}
$("addItem").addEventListener("click", () => { items.push({ name: t("Yeni ürün"), width: 1000, height: 1500, qty: 1, price: 0 }); renderItems(); });
$("applySample").addEventListener("click", () => { items = structuredClone(initialItems); $("customer").value = t("Örnek Müşteri"); $("quoteNo").value = "BM-DEMO-1042"; renderItems(); $("aiReply").textContent = t("Örnek bilgiler forma yerleştirildi. Fiyatı ve diğer alanları değiştirebilirsin."); });
$("resetDemo").addEventListener("click", () => { items = structuredClone(initialItems); [["customer", t("Örnek Müşteri")], ["quoteNo", "BM-DEMO-1042"], ["language", uiLang], ["currency", "GBP"], ["discount", "10"], ["validDays", "14"], ["accent", "#96bd49"], ["terms", t("Üretim süresi ölçü onayından sonra teyit edilir. Montaj ayrıca planlanır.")]].forEach(([id, value]) => { $(id).value = value; }); $("showDimensions").checked = $("showUnitPrice").checked = true; $("aiReply").textContent = ""; renderItems(); });
$("demoAsk").addEventListener("click", () => { $("aiReply").textContent = t("Bu portfolyo demosunda AI servisi kapalıdır. Gerçek uygulamada öneriler uygulanmadan önce kullanıcı onayına sunulur."); });
$("downloadDemo").addEventListener("click", () => window.print());
["customer", "quoteNo", "language", "currency", "discount", "validDays", "accent", "showDimensions", "showUnitPrice", "terms"].forEach((id) => { $(id).addEventListener("input", updatePreview); $(id).addEventListener("change", updatePreview); });

function quoteRow(quote) {
  const row = document.createElement("tr");
  const ref = document.createElement("td"); const strong = document.createElement("strong"); strong.textContent = quote.no; const small = document.createElement("small"); small.textContent = t(quote.project); ref.append(strong, small); row.append(ref);
  [t(quote.customer), quote.date, t(quote.status), quote.amount].forEach((value) => appendCell(row, value));
  const action = document.createElement("td"); const button = document.createElement("button"); button.className = "btn outline"; button.textContent = t("Aç ↗");
  button.addEventListener("click", () => {
    $("customer").value = t(quote.customer); $("quoteNo").value = quote.no;
    if (quote.no === "BM-DEMO-1042") { items = structuredClone(initialItems); $("discount").value = "10"; }
    else {
      const price = Number(quote.amount.replace(/[^0-9.]/g, ""));
      items = [{ name: quote.project.split(" · ").at(-1), width: 0, height: 0, qty: 1, price }];
      $("discount").value = "0";
    }
    renderItems(); go("studio");
  });
  action.append(button); row.append(action); return row;
}
function renderArchive(query = "") {
  const matches = sampleQuotes.filter((quote) => `${quote.no} ${quote.customer} ${quote.date} ${quote.project}`.toLocaleLowerCase("tr").includes(query.toLocaleLowerCase("tr")));
  $("archiveRows").replaceChildren(...matches.map(quoteRow)); $("archiveEmpty").hidden = matches.length > 0;
}
$("archiveSearch").addEventListener("input", (event) => renderArchive(event.target.value));
const latest = $("dashboardQuotes");
sampleQuotes.slice(0, 3).forEach((quote) => {
  const line = document.createElement("div"); line.className = "quote-mini";
  const icon = document.createElement("span"); icon.textContent = "▤";
  const detail = document.createElement("div"); const title = document.createElement("strong"); title.textContent = t(quote.customer);
  const caption = document.createElement("small"); caption.textContent = `${quote.no} · ${t(quote.project)}`;
  detail.append(title, caption); const amount = document.createElement("b"); amount.textContent = quote.amount;
  line.append(icon, detail, amount); latest.append(line);
});

const codeDialog = $("codeDialog");
$("openCode").addEventListener("click", () => {
  const lines = ["% Portfolio demo: simplified illustrative LaTeX source", "\\documentclass[a4paper]{article}", "\\begin{document}", `\\section*{${$("quoteNo").value.replaceAll(/[{}\\]/g, "")}}`, `Customer: ${$("customer").value.replaceAll(/[{}\\]/g, "")}\\\\`, ...items.map((item) => `${item.name.replaceAll(/[{}\\]/g, "")} -- ${item.qty} x ${money(item.price)}`), `Total: ${$("paperTotal").textContent}`, "\\end{document}"];
  $("codeSample").textContent = lines.join("\n"); codeDialog.showModal();
});
$("closeCode").addEventListener("click", () => codeDialog.close());
codeDialog.addEventListener("click", (event) => { if (event.target === codeDialog) codeDialog.close(); });

renderItems(); renderArchive();
window.refreshDemoLanguage = () => {
  const customer = $("customer");
  if (customer.value === "Örnek Müşteri" || customer.value === "Sample Customer") customer.value = t("Örnek Müşteri");
  const terms = $("terms");
  const originalTerms = "Üretim süresi ölçü onayından sonra teyit edilir. Montaj ayrıca planlanır.";
  if (terms.value === originalTerms || terms.value === uiCopy[originalTerms]) terms.value = t(originalTerms);
  $("language").value = uiLang;
  renderItems(); renderArchive($("archiveSearch").value);
  latest.replaceChildren();
  sampleQuotes.slice(0, 3).forEach(quote => {
    const line = document.createElement("div"); line.className = "quote-mini";
    const icon = document.createElement("span"); icon.textContent = "▤";
    const detail = document.createElement("div"); const title = document.createElement("strong"); title.textContent = t(quote.customer);
    const caption = document.createElement("small"); caption.textContent = `${quote.no} · ${t(quote.project)}`;
    detail.append(title, caption); const amount = document.createElement("b"); amount.textContent = quote.amount;
    line.append(icon, detail, amount); latest.append(line);
  });
};
setUiLanguage(new URL(location.href).searchParams.get("lang"));
const requestedPage = location.hash.replace(/^#view-/, "").replace(/^#/, "");
go(["dashboard", "studio", "quotes", "team"].includes(requestedPage) ? requestedPage : "dashboard");
window.addEventListener("load", () => window.scrollTo(0, 0));
