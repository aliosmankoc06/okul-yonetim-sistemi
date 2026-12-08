/* ============================================================
   ARAYÜZ (VIEWS) — Okul Yönetim Sistemi (Ders Programı)
   ------------------------------------------------------------
   Bu dosyanın büyük bölümü Ali Osman Koç'un "Makine ve Tasarım
   Teknolojisi Alanı Yönetim Sistemi"ndeki (ayrı repo) ders programı
   motoruyla BİREBİR AYNI mantığı taşır (tryPlaceAssignmentWithTeam,
   findBestTeamForAssignment, distributeAllBestAsync — scheduler.js,
   oradan DEĞİŞTİRİLMEDEN kopyalandı). Buradaki fark SADECE kapsam:
   Norm Kadro/Staj/Performans/Sınav/Yıllık-Günlük Plan YOK — sadece
   Ders Havuzu, Öğretmenler, Sınıflar ve Ders Atama, Derslikler,
   Koordinatörlük, Programlar, Ders Doluluk, Ders Dağılım Çizelgesi,
   Derslik Dağılım Çizelgesi. "Dal" kavramı da basitleştirildi: orijinal
   sistemdeki çok-dal yönetim alt sistemi yerine sadece serbest metin
   bir etiket (bkz. CLAUDE.md, madde 2).
   ============================================================ */

let activeModule = "ana";
let activeTab = "havuz";

const MODULES = [
  { id: "ana", label: "Ana Sayfa", icon: "home" },
  { id: "ders-programi", label: "Ders Programı", icon: "calendar" },
  { id: "ders-dagitim-cizelgesi", label: "Ders Dağılım Çizelgesi", icon: "report" },
  { id: "derslik-cizelgesi", label: "Derslik Dağılım Çizelgesi", icon: "report" },
  { id: "ayarlar", label: "Ayarlar", icon: "settings" }
];
const DERS_PROGRAMI_TABS = [
  { id: "havuz", label: "Ders Havuzu", icon: "book" },
  { id: "ogretmen", label: "Öğretmenler", icon: "users" },
  { id: "sinif", label: "Sınıflar ve Ders Atama", icon: "school" },
  { id: "derslikler", label: "Derslikler", icon: "building" },
  { id: "koordinatorluk", label: "Koordinatörlük", icon: "building" },
  { id: "programlar", label: "Programlar", icon: "grid" },
  { id: "doluluk", label: "Ders Doluluk", icon: "grid" }
];

/* ---- Alan seçici (sol menü üstü) ----
   8 alanın HER BİRİ tam izole (bkz. model.js) — burada sadece S
   değişkenini o alanın nesnesine yeniden ATIYORUZ, hiçbir kopyalama
   yok. Diğer tüm nav state'i (activeModule/activeTab vb.) alan
   değiştiğinde bilerek SIFIRLANMIYOR (hangi ekrandaysan orada kal,
   sadece verisi değişsin). */
function setAktifAlan(id) {
  if (!OKUL.alanVerileri[id]) return;
  OKUL.aktifAlanId = id;
  S = OKUL.alanVerileri[id];
  activeClassId = null;
  save();
  renderAlanWidget();
  renderSidebarBrand();
  renderTabbar();
  renderMain();
}
function renderAlanWidget() {
  const el = document.getElementById("alan-switcher");
  if (!el) return;
  const options = ALAN_TANIMLARI.map(a => `<option value="${a.id}" ${a.id === OKUL.aktifAlanId ? "selected" : ""}>${escHtml(alanAdi(a.id))}</option>`).join("");
  el.innerHTML = `<label>Aktif Alan</label><select onchange="setAktifAlan(this.value)">${options}</select>`;
}
function renderSidebarBrand() {
  const schoolLine = document.getElementById("sidebar-school-line");
  if (schoolLine) {
    const k = OKUL.kurumBilgileri;
    schoolLine.innerHTML = escHtml(k.okulAdi || "Okul adı henüz girilmedi") + (k.sehir ? "<br>" + escHtml(k.sehir) : "");
  }
}

/* ---- Geri Al / İleri Al çubuğu ----
   Hangi alanda/modülde/sekmede olunursa olsun (sol menü her ekranda sabit
   olduğu için) her zaman görünen, Word'deki gibi çok adımlı geri al/ileri
   al düğmeleri. Gerçek iş model.js'teki genelGeriAl()/genelIleriAl()'de;
   bu fonksiyon sadece düğmelerin etkin/pasif görünümünü günceller — her
   save() çağrısından sonra (model.js) otomatik tetiklenir. */
function renderUndoRedoBar() {
  const el = document.getElementById("undo-redo-bar");
  if (!el) return;
  const geriVar = typeof undoStack !== "undefined" && undoStack.length > 0;
  const ileriVar = typeof redoStack !== "undefined" && redoStack.length > 0;
  el.innerHTML = `
    <button class="undo-redo-btn" ${geriVar ? "" : "disabled"} onclick="genelGeriAl()" title="Geri Al${geriVar ? " (" + undoStack.length + ")" : ""}">${icon("undo")}<span>Geri</span></button>
    <button class="undo-redo-btn" ${ileriVar ? "" : "disabled"} onclick="genelIleriAl()" title="İleri Al${ileriVar ? " (" + redoStack.length + ")" : ""}">${icon("redo")}<span>İleri</span></button>`;
}
// Geri al/ileri al sonrası ekranı güncelleyen ortak adım — hangi alanda/
// modülde/sekmede olunursa olsun (sekmeler dahil) her şeyi yeniden çizer.
function undoRedoEkraniGuncelle() {
  renderAlanWidget();
  renderSidebarBrand();
  renderTabbar();
  renderMain();
  renderYilWidget();
}

/* ---- Yıl Arşivi / Öğretim Yılı widget'ı ----
   aliosmankoc06/alan'daki aynı desen: sidebar'da küçük bir "yıl çipi",
   tıklanınca güncel yıl + arşivlenmiş yılların listesini gösteren bir
   modal açar (Görüntüle = salt okunur gezinme, Canlıya Geri Yükle =
   kalıcı geri alma). Gerçek iş model.js'teki arsiv* fonksiyonlarında. */
function openYilSeciciModal() {
  const gercekOkul = arsivGoruntulemeId ? arsivGercekOkul : OKUL;
  const canliYil = gercekOkul.ogretimYili || "Öğretim Yılı Belirlenmedi";
  const arsivler = okulArsivListesiYukle().slice().sort((a, b) => b.tarih.localeCompare(a.tarih, "tr"));
  const satirlar = `
    <tr>
      <td>${!arsivGoruntulemeId ? "✓ " : ""}${escHtml(canliYil)}</td>
      <td class="small">Canlı</td>
      <td>${arsivGoruntulemeId ? `<button class="btn primary" onclick="arsivGoruntulemedenCik()">Canlıya Dön</button>` : `<span class="small">Şu an buradasınız</span>`}</td>
    </tr>
    ${arsivler.map(a => `
    <tr>
      <td>${arsivGoruntulemeId === a.id ? "✓ " : ""}📁 ${escHtml(a.etiket)}</td>
      <td class="small">${escHtml(a.tarih)}</td>
      <td>${arsivGoruntulemeId === a.id
        ? `<span class="small">Şu an görüntüleniyor</span>`
        : `<button class="btn" onclick="arsivGoruntulemeyeGir('${jsq(a.id)}')">Görüntüle</button> <button class="btn primary" onclick="closeModal(); arsivCanliyaGeriYukle('${jsq(a.id)}')" title="Bu arşivi, güncel/canlı çalışmanızın YERİNE kalıcı olarak geri yükler">Canlıya Geri Yükle</button> <button class="btn danger" onclick="donemArsiviSil('${jsq(a.id)}'); openYilSeciciModal();">Sil</button>`}</td>
    </tr>`).join("")}
  `;
  const root = document.getElementById("modal-root");
  root.innerHTML = `
    <div class="modal-bg" onclick="if(event.target===this) closeModal()">
      <div class="modal" style="width:560px;">
        <h3>Öğretim Yılları</h3>
        <p class="small">Geçmiş bir öğretim yılını seçip "Görüntüle" dediğinizde, sol menüdeki TÜM alanları/modülleri o yılın dondurulmuş haliyle gezebilirsiniz — salt okunur, orada yapacağınız hiçbir şey kaydedilmez. "Canlıya Dön" ile anında güncel çalışmanıza geri dönersiniz.</p>
        <table style="margin-top:10px;"><thead><tr><th>Öğretim Yılı</th><th>Tarih</th><th></th></tr></thead><tbody>${satirlar}</tbody></table>
        ${!arsivGoruntulemeId ? `<div class="row" style="margin-top:12px;"><button class="btn" onclick="closeModal(); yeniOgretimYilinaGec();">+ Yeni Öğretim Yılına Geç</button></div>` : ""}
        <div class="row" style="margin-top:10px;"><button class="btn" onclick="closeModal()">Kapat</button></div>
      </div>
    </div>`;
}
function renderYilWidget() {
  const el = document.getElementById("yil-widget");
  if (!el) return;
  const gercekOkul = arsivGoruntulemeId ? arsivGercekOkul : OKUL;
  const canliYil = gercekOkul.ogretimYili || "Öğretim Yılı Belirlenmedi";
  const arsivler = okulArsivListesiYukle();
  const aktifArsiv = arsivGoruntulemeId ? arsivler.find(a => a.id === arsivGoruntulemeId) : null;
  const gosterilenEtiket = aktifArsiv ? "📁 " + aktifArsiv.etiket : canliYil;
  el.innerHTML = `
    <button class="yil-chip" onclick="openYilSeciciModal()" title="Öğretim yılları arasında geçin ya da bir arşivi görüntüleyin">
      <span class="yil-chip-ad">${escHtml(gosterilenEtiket)}</span>
      ${icon("chevron")}
    </button>`;
}
function renderArsivBanner() {
  const el = document.getElementById("arsiv-banner");
  if (!el) return;
  if (!arsivGoruntulemeId) { el.innerHTML = ""; return; }
  const arsiv = okulArsivListesiYukle().find(a => a.id === arsivGoruntulemeId);
  el.innerHTML = `<div class="arsiv-banner no-print">
    <span>📁 <b>Arşiv Görüntüleme — Salt Okunur:</b> ${escHtml(arsiv ? arsiv.etiket : "")}${arsiv ? ` <span class="small">(${escHtml(arsiv.tarih)})</span>` : ""} — burada yaptığınız hiçbir değişiklik kaydedilmez.</span>
    <button class="btn" onclick="arsivGoruntulemedenCik()">Canlı Çalışmaya Dön</button>
  </div>`;
}
/* ---- Yeni Öğretim Yılına Geç ----
   Kasıtlı olarak sade: öğretim yılı etiketini değiştirir, geçiş öncesi
   TÜM okulun (8 alan) halini otomatik arşivler. Sınıflar/ders atamaları/
   programlar DOKUNULMADAN kalır — sınıfları bir üst seviyeye taşımak
   kullanıcının "Sınıflar ve Ders Atama"dan kendi yapacağı bir iştir. */
function yeniOgretimYiliOnerisi() {
  const simdiki = OKUL.ogretimYili || "";
  const m = simdiki.match(/(\d{4})-(\d{4})/);
  if (m) return (parseInt(m[1]) + 1) + "-" + (parseInt(m[2]) + 1);
  const yil = new Date().getFullYear();
  return yil + "-" + (yil + 1);
}
function yeniOgretimYilinaGec() {
  const simdikiYil = OKUL.ogretimYili || "";
  promptModal("Yeni öğretim yılını girin (örn. 2027-2028):", yeniOgretimYiliOnerisi(), (yeniYil) => {
    if (!yeniYil || !yeniYil.trim()) return;
    if (!confirm(
      `"${yeniYil.trim()}" öğretim yılına geçilecek. Şunlar olacak:\n\n` +
      `• Şu anki çalışmanızın TAMAMI (8 alanın hepsi) "${simdikiYil || "Önceki Yıl"} Eğitim-Öğretim Yılı" adıyla Yıl Arşivi'ne otomatik kaydedilecek (sidebar'daki yıl çipinden her zaman geri açıp görüntüleyebilirsiniz, hiçbir şey kaybolmaz).\n` +
      `• Öğretim yılı etiketi "${yeniYil.trim()}" olarak güncellenecek.\n` +
      `• BUNUN DIŞINDA HİÇBİR ŞEY değişmez: sınıflar, öğretmenler, ders atamaları, ders programı — hepsi her alanda AYNEN olduğu gibi kalır. Sınıfları bir üst seviyeye taşımak (9-A'yı 10-A yapmak vb.), mezun sınıfları çıkarmak gibi düzenlemeleri "Sınıflar ve Ders Atama"dan siz kendiniz yaparsınız.\n\n` +
      `Devam edilsin mi?`
    )) return;
    gerceklestirYeniOgretimYiliGecisi(yeniYil.trim());
  });
}
function gerceklestirYeniOgretimYiliGecisi(yeniYil) {
  const eskiYilAdi = (OKUL.ogretimYili || "Önceki Yıl") + " Eğitim-Öğretim Yılı";
  donemArsiviKaydet(eskiYilAdi);
  OKUL.ogretimYili = yeniYil;
  save();
  activeModule = "ana";
  renderTabbar();
  renderMain();
  renderYilWidget();
  alert(`"${yeniYil}" öğretim yılına geçildi. Öğretim yılı etiketi dışında hiçbir şey değiştirilmedi — sınıflar, ders atamaları ve ders programı olduğu gibi aktarıldı. Önceki yılınız Yıl Arşivi'nde "${eskiYilAdi}" adıyla ayrıca saklanıyor.`);
}

/* ---- Navigasyon ---- */
function renderTabbar() {
  const parts = MODULES.map(m => {
    const isActive = m.id === activeModule;
    const hasSubTabs = m.id === "ders-programi";
    if (isActive && hasSubTabs) {
      const subParts = DERS_PROGRAMI_TABS.map(t => `<button class="nav-btn sub ${t.id === activeTab ? 'active' : ''}" onclick="setTab('${t.id}')">${icon(t.icon)}<span>${t.label}</span></button>`).join("");
      return `<div class="nav-btn active" style="cursor:default;">${icon(m.icon)}<span>${m.label}</span></div>${subParts}`;
    }
    return `<button class="nav-btn ${isActive ? 'active' : ''}" onclick="setModule('${m.id}')">${icon(m.icon)}<span>${m.label}</span></button>`;
  });
  document.getElementById("tabbar").innerHTML = parts.join("");
}
function setModule(id) {
  activeModule = id;
  if (id === "ders-programi" && !DERS_PROGRAMI_TABS.some(t => t.id === activeTab)) activeTab = "havuz";
  selectedTeacherCells.clear();
  multiSelectMode = false;
  renderTabbar();
  renderMain();
}
function setTab(id) { activeTab = id; selectedTeacherCells.clear(); multiSelectMode = false; renderTabbar(); renderMain(); }

function yatayKaydirmaButonlariniGuncelle() {
  const main = document.getElementById("main");
  if (!main) return;
  let sayac = 0;
  main.querySelectorAll("div").forEach(el => {
    if (el.classList.contains("yatay-kaydir-bar")) return;
    if (el.scrollWidth <= el.clientWidth + 2) return;
    const stil = getComputedStyle(el);
    if (stil.overflowX !== "auto" && stil.overflowX !== "scroll") return;
    if (!el.id) el.id = "ykw-" + (++sayac) + "-" + Math.random().toString(36).slice(2, 7);
    const bar = document.createElement("div");
    bar.className = "yatay-kaydir-bar no-print";
    const hedefId = el.id;
    bar.innerHTML = `<button type="button" class="btn" onclick="document.getElementById('${hedefId}').scrollBy({left:-280,behavior:'smooth'})">◀ Sola Kaydır</button><button type="button" class="btn" onclick="document.getElementById('${hedefId}').scrollBy({left:280,behavior:'smooth'})">Sağa Kaydır ▶</button>`;
    el.parentNode.insertBefore(bar, el);
  });
}
function renderMain() {
  renderMainIcerik();
  yatayKaydirmaButonlariniGuncelle();
}
function renderMainIcerik() {
  const el = document.getElementById("main");
  if (activeModule === "ana") { el.innerHTML = viewAna(); return; }
  if (activeModule === "ders-dagitim-cizelgesi") { el.innerHTML = viewDersDagitimCizelgesi(); return; }
  if (activeModule === "derslik-cizelgesi") { el.innerHTML = viewDerslikCizelgesi(); return; }
  if (activeModule === "ayarlar") { el.innerHTML = viewAyarlar(); return; }
  const govde = activeTab === "havuz" ? viewHavuz()
    : activeTab === "ogretmen" ? viewOgretmen()
    : activeTab === "sinif" ? viewSinif()
    : activeTab === "derslikler" ? viewDerslikler()
    : activeTab === "koordinatorluk" ? viewKoordinatorluk()
    : activeTab === "programlar" ? viewProgramlar()
    : activeTab === "doluluk" ? viewDersDoluluk()
    : "";
  el.innerHTML = govde;
}

/* ---- Genel yardımcılar ---- */
function escHtml(s) { return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
function nlToBr(s) { return escHtml(s).replace(/\n/g, "<br>"); }
function jsq(s) { return String(s === null || s === undefined ? "" : s).replace(/\\/g, "\\\\").replace(/'/g, "\\'"); }

function promptModal(message, defaultValue, onSubmit) {
  const root = document.getElementById("modal-root");
  window._promptSubmit = () => {
    const el = document.getElementById("prompt-modal-input");
    const val = el ? el.value : "";
    closeModal();
    onSubmit(val);
  };
  root.innerHTML = `
    <div class="modal-bg" onclick="if(event.target===this) closeModal()">
      <div class="modal" style="width:400px;">
        <p class="small" style="white-space:pre-wrap;">${escHtml(message)}</p>
        <input type="text" id="prompt-modal-input" style="width:100%;margin-top:8px;" value="${escHtml(defaultValue || "")}" onkeydown="if(event.key==='Enter'){window._promptSubmit();}else if(event.key==='Escape'){closeModal();}">
        <div class="row" style="margin-top:14px;">
          <button class="btn" onclick="closeModal()">Vazgeç</button>
          <button class="btn primary" onclick="window._promptSubmit()">Tamam</button>
        </div>
      </div>
    </div>`;
  setTimeout(() => {
    const el = document.getElementById("prompt-modal-input");
    if (el) { el.focus(); el.select(); }
  }, 30);
}
function closeModal() { document.getElementById("modal-root").innerHTML = ""; }

document.addEventListener("click", (e) => {
  if (!e.target.closest(".indir-dropdown")) document.querySelectorAll(".indir-menu").forEach(m => { m.style.display = "none"; });
  if (!e.target.closest(".tab-dropdown")) document.querySelectorAll(".tab-dropdown-menu.show").forEach(m => m.classList.remove("show"));
});
function toggleTabDropdown(groupId) {
  const menu = document.getElementById("tabdd-" + groupId);
  if (!menu) return;
  const willOpen = !menu.classList.contains("show");
  document.querySelectorAll(".tab-dropdown-menu.show").forEach(m => m.classList.remove("show"));
  if (willOpen) menu.classList.add("show");
}
function sekmeDropdown(groupId, secenekler, aktifDeger, onSelectExprSablonu) {
  const aktif = secenekler.find(s => String(s.value) === String(aktifDeger));
  const items = secenekler.map(s => {
    const expr = onSelectExprSablonu.split("{v}").join(jsq(s.value));
    return `<div class="tab-dropdown-item ${String(s.value) === String(aktifDeger) ? 'active' : ''}" onclick="${expr}; toggleTabDropdown('${jsq(groupId)}');">${escHtml(s.label)}</div>`;
  }).join("");
  return `<div class="tab-dropdown no-print">
    <button class="btn primary" onclick="toggleTabDropdown('${jsq(groupId)}')">${escHtml(aktif ? aktif.label : "Seçiniz")} ▾</button>
    <div id="tabdd-${groupId}" class="tab-dropdown-menu">${items || '<div class="tab-dropdown-item small">Seçenek yok</div>'}</div>
  </div>`;
}

/* ---- Yazdırma / İndirme araç çubuğu — alan sisteminden birebir ---- */
function setPrintOrientationOverride(on) {
  let style = document.getElementById("print-orientation-override");
  if (!style) {
    style = document.createElement("style");
    style.id = "print-orientation-override";
    document.head.appendChild(style);
  }
  style.textContent = on ? "@page { size: 297mm 210mm; margin: 6mm; }" : "";
  return style;
}
function printCurrentView(landscape) {
  setPrintOrientationOverride(!!landscape);
  window.print();
}
function guvenliDosyaAdi(dosyaAdi) { return dosyaAdi.replace(/[\\/:*?"<>|]/g, "-"); }
function exportCurrentViewAsPdf(dosyaAdi, landscape) { printCurrentView(landscape); }
function cellPrintText(cell) {
  const printOnly = cell.querySelector(".print-only, .print-only-inline, .print-only-cell");
  if (printOnly) return printOnly.innerText.trim();
  const input = cell.querySelector("input, textarea, select");
  if (input) return input.value;
  return cell.innerText.trim();
}
function tableSheetName(table) {
  const page = table.closest(".sched-print-page");
  const title = page ? page.querySelector(".print-only") : null;
  if (title) {
    const text = title.innerText.trim().split("\n")[0].trim();
    if (text) return text;
  }
  return null;
}
function extractPrintTables() {
  const area = document.querySelector(".print-area");
  if (!area) return [];
  return Array.from(area.querySelectorAll("table")).map(table => ({
    name: tableSheetName(table),
    rows: Array.from(table.rows).map(row =>
      Array.from(row.cells).filter(cell => !cell.classList.contains("no-print")).map(cellPrintText)
    )
  }));
}
async function exportCurrentViewAsExcel(dosyaAdi) {
  if (typeof XLSX === "undefined") { alert("Excel kütüphanesi yüklenemedi — internet bağlantını kontrol et."); return; }
  const tables = extractPrintTables().filter(t => t.rows.length > 0);
  if (tables.length === 0) { alert("Bu sayfada indirilecek bir tablo bulunamadı."); return; }
  const wb = XLSX.utils.book_new();
  tables.forEach((t, i) => {
    const ws = XLSX.utils.aoa_to_sheet(t.rows);
    const name = (t.name || (tables.length > 1 ? "Tablo " + (i + 1) : "Sayfa1")).slice(0, 31).replace(/[\\/*?:[\]]/g, " ");
    XLSX.utils.book_append_sheet(wb, ws, name || ("Sayfa" + (i + 1)));
  });
  const buf = XLSX.write(wb, { bookType: "xlsx", type: "array" });
  webDosyaIndir(new Blob([buf], { type: "application/octet-stream" }), guvenliDosyaAdi(dosyaAdi) + ".xlsx");
}
async function exportCurrentViewAsWord(dosyaAdi, landscape) {
  const area = document.querySelector(".print-area");
  if (!area) { alert("Bu sayfada indirilecek bir belge içeriği bulunamadı."); return; }
  const clone = area.cloneNode(true);
  clone.querySelectorAll(".no-print").forEach(el => el.remove());
  const html = clone.innerHTML;
  if (!html.trim()) { alert("Bu sayfada indirilecek bir belge içeriği bulunamadı."); return; }
  const full = webBuildWordHtml(html, !!landscape);
  webDosyaIndir(new Blob([full], { type: "application/msword" }), guvenliDosyaAdi(dosyaAdi) + ".doc");
}
function extractProgramlarScheduleForExcel() {
  const secilenOgretmen = teacherById(activeProgramlarOgretmenId);
  const list = secilenOgretmen ? [secilenOgretmen] : S.teachers;
  return list.map(t => {
    const grid = teacherWeeklySchedule(t.id);
    const rows = [];
    for (let h = 0; h < S.hoursPerDay; h++) {
      const cells = DAYS.map((d, day) => {
        const cell = grid[day + "_" + h];
        const blocked = S.teacherBlockedSlots[teacherBlockKey(t.id, day, h)];
        if (cell) {
          const course = courseById(cell.courseId);
          const cls = classById(cell.classId);
          const isKoord = cell.courseId === KOORD_COURSE_ID;
          const gc = isKoord ? { bg: "EDE3F5", ink: "5B3A85" } : gradeColor(cls ? cls.grade : 0);
          const line1 = (isKoord ? "Koordinatörlük" : (course ? course.name : "?")) + (cell.locked ? " (kilitli)" : "");
          const line2 = isKoord ? (cell.isletme || "İşletme belirlenmedi") : (cls ? cls.name : "");
          const odaAdlari = (cell.roomIds || []).map(rid => { const r = roomById(rid); return r ? r.name : null; }).filter(Boolean);
          const line3 = odaAdlari.join(", ");
          return { text: line1 + (line2 ? "\n" + line2 : "") + (line3 ? "\n" + line3 : ""), bg: gc.bg.replace("#", ""), ink: gc.ink.replace("#", "") };
        } else if (blocked) {
          return { text: "Kilitli · Boş", bg: "E9EDF3", ink: "555555" };
        }
        return { text: "", bg: null, ink: null };
      });
      rows.push({ hour: String(h + 1), cells });
    }
    return { name: t.name, rows };
  });
}
async function indirProgramlarScheduleExcel(dosyaAdi) {
  if (typeof ExcelJS === "undefined") { alert("Excel kütüphanesi yüklenemedi — internet bağlantını kontrol et."); return; }
  const blocks = extractProgramlarScheduleForExcel();
  if (blocks.length === 0) { alert("Bu sayfada indirilecek bir tablo bulunamadı."); return; }
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Programlar");
  const dayHeaders = DAYS;
  const thin = { style: "thin", color: { argb: "FF999999" } };
  const borderAll = { top: thin, bottom: thin, left: thin, right: thin };
  ws.properties.defaultColWidth = 16;
  ws.getColumn(1).width = 3;
  const baseFontSize = 9;
  let r = 1;
  blocks.forEach((block, bi) => {
    if (bi > 0) r += 2;
    r += 1;
    const titleCell = ws.getRow(r).getCell(2);
    titleCell.value = block.name;
    titleCell.font = { bold: true, size: 12 };
    r += 1;
    const headerRow = ws.getRow(r);
    headerRow.getCell(2).value = "Saat";
    dayHeaders.forEach((d, i) => { headerRow.getCell(3 + i).value = d; });
    for (let c = 2; c <= 7; c++) {
      const cell = headerRow.getCell(c);
      cell.font = { bold: true, size: baseFontSize };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF4F6FA" } };
      cell.border = borderAll;
      cell.alignment = { vertical: "middle", horizontal: "left" };
    }
    headerRow.height = 16;
    r += 1;
    (block.rows || []).forEach(rowData => {
      const excelRow = ws.getRow(r);
      const hourCell = excelRow.getCell(2);
      hourCell.value = rowData.hour;
      hourCell.font = { size: baseFontSize };
      hourCell.alignment = { vertical: "middle", horizontal: "center" };
      hourCell.border = borderAll;
      (rowData.cells || []).forEach((cellData, i) => {
        const cell = excelRow.getCell(3 + i);
        cell.value = cellData.text || "";
        cell.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
        cell.border = borderAll;
        cell.font = { size: baseFontSize, color: cellData.ink ? { argb: "FF" + cellData.ink } : undefined };
        if (cellData.bg) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF" + cellData.bg } };
      });
      excelRow.height = 24;
      r += 1;
    });
  });
  const buf = await wb.xlsx.writeBuffer();
  webDosyaIndir(new Blob([buf], { type: "application/octet-stream" }), guvenliDosyaAdi(dosyaAdi) + ".xlsx");
}
let indirMenuDosyaAdi = "";
let indirMenuLandscape = false;
let indirMenuOzelExcelFn = null;
function toggleIndirMenu(dosyaAdi, landscape, ozelExcelFn) {
  indirMenuDosyaAdi = dosyaAdi;
  indirMenuLandscape = !!landscape;
  indirMenuOzelExcelFn = ozelExcelFn || null;
  const menu = document.getElementById("indir-menu");
  if (!menu) return;
  const willOpen = menu.style.display !== "block";
  document.querySelectorAll(".indir-menu").forEach(m => { m.style.display = "none"; });
  menu.style.display = willOpen ? "block" : "none";
}
function runIndirOption(format) {
  document.querySelectorAll(".indir-menu").forEach(m => { m.style.display = "none"; });
  if (format === "pdf") exportCurrentViewAsPdf(indirMenuDosyaAdi, indirMenuLandscape);
  else if (format === "excel") {
    if (indirMenuOzelExcelFn && typeof window[indirMenuOzelExcelFn] === "function") window[indirMenuOzelExcelFn](indirMenuDosyaAdi);
    else exportCurrentViewAsExcel(indirMenuDosyaAdi);
  } else if (format === "word") exportCurrentViewAsWord(indirMenuDosyaAdi, indirMenuLandscape);
}
function belgeAracCubugu(dosyaAdi, landscape, ozelExcelFn) {
  setPrintOrientationOverride(!!landscape);
  return `<div class="row no-print" style="margin-top:10px;">
    <button class="btn primary" onclick="printCurrentView(${landscape ? "true" : "false"})">Yazdır</button>
    <div class="indir-dropdown">
      <button class="btn" onclick="toggleIndirMenu('${jsq(dosyaAdi)}', ${landscape ? "true" : "false"}, ${ozelExcelFn ? `'${jsq(ozelExcelFn)}'` : "null"})">İndir ▾</button>
      <div id="indir-menu" class="indir-menu">
        <div onclick="runIndirOption('pdf')">PDF Olarak Kaydet</div>
        <div onclick="runIndirOption('excel')">Excel Olarak İndir</div>
        <div onclick="runIndirOption('word')">Word Olarak İndir</div>
      </div>
    </div>
  </div>`;
}
function belgeYazdirmaBasligi(altBaslik) {
  const k = OKUL.kurumBilgileri;
  return `<div class="print-doc-header print-only">
    ${k.logo ? `<img src="${k.logo}" class="logo">` : ""}
    <div class="okul">${escHtml(k.okulAdi || "")}</div>
    <div class="alan">${escHtml(alanAdi(OKUL.aktifAlanId))}</div>
    ${altBaslik ? `<div class="baslik">${escHtml(altBaslik)}</div>` : ""}
  </div>`;
}

/* ---- Ana Sayfa ---- */
function viewAna() {
  const doluluk = Object.keys(S.schedule).length;
  const toplamSaat = S.classes.reduce((s, c) => s + (c.assignments || []).reduce((s2, a) => { const course = courseById(a.courseId); return s2 + (course ? course.hours : 0); }, 0), 0);
  return `
  <div class="hero-card">
    <h2>${escHtml(alanAdi(OKUL.aktifAlanId))}</h2>
    <p class="small">Ders programı hazırlamak için soldan <b>Ders Programı</b>'na girin: önce Ders Havuzu/Öğretmenler/Sınıflar ve Ders Atama/Derslikler'i doldurun, sonra Programlar sekmesinden "Programı Yenile"ye basın.</p>
  </div>
  <div class="grid3">
    <div class="stat-card"><div class="dash-num">${S.teachers.length}</div><div class="dash-lbl">Öğretmen</div></div>
    <div class="stat-card"><div class="dash-num">${S.classes.filter(c => !c.id.startsWith("isletme-")).length}</div><div class="dash-lbl">Sınıf</div></div>
    <div class="stat-card"><div class="dash-num">${S.courses.length}</div><div class="dash-lbl">Ders</div></div>
    <div class="stat-card"><div class="dash-num">${S.rooms.length}</div><div class="dash-lbl">Derslik/Atölye</div></div>
    <div class="stat-card"><div class="dash-num">${toplamSaat}</div><div class="dash-lbl">Toplam Ders Saati (atanmış)</div></div>
    <div class="stat-card"><div class="dash-num">${doluluk}</div><div class="dash-lbl">Dağıtılmış Hücre</div></div>
  </div>
  <div class="card">
    <h2>Diğer Alanlar</h2>
    <p class="small">Her alan tamamen bağımsız bir çalışma alanı — birindeki hiçbir değişiklik diğerini etkilemez.</p>
    <div class="row">${ALAN_TANIMLARI.map(a => `<button class="btn ${a.id === OKUL.aktifAlanId ? 'primary' : ''}" onclick="setAktifAlan('${a.id}')">${escHtml(alanAdi(a.id))}</button>`).join("")}</div>
  </div>`;
}

/* ---- Ayarlar ---- */
function updateKurumBilgisi(field, value) { OKUL.kurumBilgileri[field] = value; save(); renderSidebarBrand(); }
function updateAlanAdi(alanId, value) {
  OKUL.alanAdlariOverride[alanId] = value;
  save(); renderAlanWidget(); renderMain();
}
function addImzaKisi() { S.imzaListesi.push({ id: uid("im"), ad: "", unvan: "" }); save(); renderMain(); }
function updateImzaKisi(id, field, value) { const e = S.imzaListesi.find(x => x.id === id); if (e) e[field] = value; save(); }
function deleteImzaKisi(id) { S.imzaListesi = S.imzaListesi.filter(x => x.id !== id); save(); renderMain(); }
function renderImzaListesiKarti() {
  const rows = S.imzaListesi.map(e => `
    <tr>
      <td><input type="text" value="${escHtml(e.ad)}" style="width:100%;" onchange="updateImzaKisi('${e.id}','ad',this.value)"></td>
      <td><input type="text" value="${escHtml(e.unvan)}" placeholder="örn. Alan Şefi" style="width:100%;" onchange="updateImzaKisi('${e.id}','unvan',this.value)"></td>
      <td><button class="btn danger" onclick="deleteImzaKisi('${e.id}')">Sil</button></td>
    </tr>`).join("");
  return `
  <div class="card">
    <h2>İmza Listesi (${escHtml(alanAdi(OKUL.aktifAlanId))})</h2>
    <p class="small">Ders Dağılım Çizelgesi ve Derslik Dağılım Çizelgesi'nin imza bloğunda "Alan Şefi" unvanlı ilk kişi kullanılır.</p>
    <table><thead><tr><th>Ad Soyad</th><th>Ünvan</th><th></th></tr></thead><tbody>${rows || `<tr><td colspan="3" class="small">Henüz kimse eklenmedi.</td></tr>`}</tbody></table>
    <div class="row"><button class="btn" onclick="addImzaKisi()">Kişi Ekle</button></div>
  </div>`;
}
function viewAyarlar() {
  const k = OKUL.kurumBilgileri;
  const alanRows = ALAN_TANIMLARI.map(a => `
    <tr>
      <td class="small">${escHtml(a.ad)}</td>
      <td><input type="text" value="${escHtml(alanAdi(a.id))}" style="width:100%;" onchange="updateAlanAdi('${a.id}',this.value)"></td>
    </tr>`).join("");
  return `
  <div class="card">
    <h2>Okul Bilgileri</h2>
    <p class="small">Bütün alanlarda, belge başlıklarında ortak kullanılır.</p>
    <div class="grid3">
      <div><label class="small">Okul Adı</label><input type="text" value="${escHtml(k.okulAdi)}" style="width:100%;" onchange="updateKurumBilgisi('okulAdi',this.value)"></div>
      <div><label class="small">Şehir</label><input type="text" value="${escHtml(k.sehir)}" style="width:100%;" onchange="updateKurumBilgisi('sehir',this.value)"></div>
      <div><label class="small">Okul Müdürü</label><input type="text" value="${escHtml(k.mudurAdi)}" style="width:100%;" onchange="updateKurumBilgisi('mudurAdi',this.value)"></div>
    </div>
  </div>
  <div class="card">
    <h2>Alan Adları</h2>
    <p class="small">8 alan sabittir (eklenip çıkarılamaz), ama adlarını buradan düzenleyebilirsiniz.</p>
    <table><thead><tr><th>Varsayılan Ad</th><th>Görünen Ad</th></tr></thead><tbody>${alanRows}</tbody></table>
  </div>
  <div class="card" id="yeni-ogretim-yili-karti">
    <h2>Öğretim Yılı / Yıl Arşivi</h2>
    <p class="small">Şu anki öğretim yılı: <b>${escHtml(OKUL.ogretimYili || "Belirlenmedi")}</b></p>
    <p class="small">Yeni öğretim yılına geçiş, öğretim yılı etiketini günceller ve geçiş öncesi TÜM okulun (8 alanın hepsi) hâlini otomatik olarak Yıl Arşivi'ne kaydeder. Sınıflar, öğretmenler, ders atamaları ve ders programı DOKUNULMADAN olduğu gibi kalır — sınıfları bir üst seviyeye taşımak gibi düzenlemeleri "Sınıflar ve Ders Atama"dan siz yaparsınız.</p>
    <div class="row">
      <button class="btn primary" onclick="yeniOgretimYilinaGec()">Yeni Öğretim Yılına Geç</button>
      <button class="btn" onclick="openYilSeciciModal()">Yıl Arşivini Görüntüle</button>
    </div>
  </div>
  ${renderImzaListesiKarti()}`;
}

/* ---- Ders Havuzu ---- */
function updateHoursPerDay(value) {
  const n = Math.max(1, Math.min(14, parseInt(value) || 10));
  S.hoursPerDay = n;
  save(); renderMain();
}
function viewHavuz() {
  const rows = S.courses.filter(c => c.id !== KOORD_COURSE_ID).map(c => `
    <tr>
      <td class="no-print"><input type="text" value="${escHtml(c.code)}" style="width:70px;" onchange="updateCourseCode('${c.id}', this.value)"></td>
      <td class="print-only-cell">${escHtml(c.code)}</td>
      <td>${escHtml(c.name)}</td>
      <td>${escHtml(c.dal || "—")}</td>
      <td>${c.grade || "—"}</td>
      <td>${c.hours}</td>
      <td>${(c.blocks || []).join("+")}</td>
      <td class="no-print"><div class="row" style="margin:0;"><button class="btn" onclick="editCourse('${c.id}')">Düzenle</button><button class="btn danger" onclick="deleteCourse('${c.id}')">Sil</button></div></td>
    </tr>`).join("");
  return `
  <div class="card no-print">
    <h2>Günlük Ders Saati Sayısı</h2>
    <p class="small">Bir günde kaç ders saati (periyot) olduğu — ders programı ızgarasının satır sayısını belirler.</p>
    <input type="number" min="1" max="14" value="${S.hoursPerDay}" style="width:80px;" onchange="updateHoursPerDay(this.value)">
  </div>
  <div class="card no-print">
    <h2>Ders Havuzu</h2>
    ${belgeAracCubugu("Ders Havuzu")}
  </div>
  <div class="print-area">
    ${belgeYazdirmaBasligi("Ders Havuzu")}
    <div class="card">
      <table><tr><th>Kod</th><th>Ders Adı</th><th>Dal/Etiket</th><th>Sınıf</th><th>Haftalık Saat</th><th>Bloklar</th><th class="no-print"></th></tr>${rows}</table>
    </div>
  </div>
  <div class="card no-print">
    <h2>Yeni Ders Ekle</h2>
    <div class="grid3">
      <div><label class="small">Kod</label><input type="text" id="nc-code" style="width:100%"></div>
      <div><label class="small">Ders Adı</label><input type="text" id="nc-name" style="width:100%"></div>
      <div><label class="small">Dal/Etiket (opsiyonel)</label><input type="text" id="nc-dal" placeholder="örn. Elektrik" style="width:100%"></div>
      <div><label class="small">Sınıf Seviyesi</label>
        <select id="nc-grade" style="width:100%"><option>9</option><option selected>10</option><option>11</option><option>12</option><option value="0">İdari/Diğer</option></select>
      </div>
      <div><label class="small">Haftalık Saat</label><input type="number" id="nc-hours" value="2" style="width:100%"></div>
      <div><label class="small">Bloklar (örn. 3,3)</label><input type="text" id="nc-blocks" placeholder="örn: 3,3" style="width:100%"></div>
    </div>
    <div class="row" style="max-width:200px"><button class="btn primary" onclick="addCourse()">Ekle</button></div>
  </div>`;
}
function addCourse() {
  const code = document.getElementById("nc-code").value.trim();
  const name = document.getElementById("nc-name").value.trim();
  const dal = document.getElementById("nc-dal").value.trim();
  const grade = parseInt(document.getElementById("nc-grade").value) || 0;
  const hours = parseInt(document.getElementById("nc-hours").value) || 1;
  const blocksRaw = document.getElementById("nc-blocks").value.trim();
  const blocks = blocksRaw ? blocksRaw.split(",").map(x => parseInt(x.trim())).filter(x => x > 0) : [hours];
  if (!name) { alert("Ders adı girin."); return; }
  S.courses.push({ id: uid("c"), code: code || name.slice(0, 3).toUpperCase(), name, dal, grade, hours, blocks });
  save(); renderMain();
}
function updateCourseCode(id, value) {
  const c = courseById(id);
  if (!c) return;
  c.code = value.trim();
  save();
}
function deleteCourse(id) {
  if (!confirm("Bu dersi ders havuzundan silmek istiyor musunuz? (Sınıflara yapılmış atamalar ve bu derse ait, programa zaten dağıtılmış saatler de kaldırılır)")) return;
  S.courses = S.courses.filter(c => c.id !== id);
  S.classes.forEach(cl => { cl.assignments = cl.assignments.filter(a => a.courseId !== id); });
  Object.keys(S.schedule).forEach(k => { if (S.schedule[k].courseId === id) delete S.schedule[k]; });
  save(); renderMain();
}
function editCourse(id) {
  const c = courseById(id);
  if (!c) return;
  const root = document.getElementById("modal-root");
  root.innerHTML = `
    <div class="modal-bg" onclick="if(event.target===this) closeModal()">
      <div class="modal" style="width:420px;">
        <h3>Dersi Düzenle</h3>
        <label class="small">Kod</label><input type="text" id="ec-code" value="${escHtml(c.code)}" style="width:100%">
        <label class="small">Ders Adı</label><input type="text" id="ec-name" value="${escHtml(c.name)}" style="width:100%">
        <label class="small">Dal/Etiket</label><input type="text" id="ec-dal" value="${escHtml(c.dal || "")}" style="width:100%">
        <label class="small">Sınıf Seviyesi</label>
        <select id="ec-grade" style="width:100%">${[9, 10, 11, 12, 0].map(g => `<option value="${g}" ${c.grade === g ? 'selected' : ''}>${g === 0 ? 'İdari/Diğer' : g}</option>`).join("")}</select>
        <label class="small">Haftalık Saat</label><input type="number" id="ec-hours" value="${c.hours}" style="width:100%">
        <label class="small">Bloklar (örn. 3,3)</label><input type="text" id="ec-blocks" value="${(c.blocks || []).join(",")}" style="width:100%">
        <div class="row">
          <button class="btn primary" onclick="saveCourseEdit('${id}')">Kaydet</button>
          <button class="btn" onclick="closeModal()">İptal</button>
        </div>
      </div>
    </div>`;
}
function saveCourseEdit(id) {
  const c = courseById(id);
  if (!c) return;
  const name = document.getElementById("ec-name").value.trim();
  if (!name) { alert("Ders adı girin."); return; }
  c.code = document.getElementById("ec-code").value.trim() || name.slice(0, 3).toUpperCase();
  c.name = name;
  c.dal = document.getElementById("ec-dal").value.trim();
  c.grade = parseInt(document.getElementById("ec-grade").value) || 0;
  c.hours = parseInt(document.getElementById("ec-hours").value) || 1;
  const blocksRaw = document.getElementById("ec-blocks").value.trim();
  c.blocks = blocksRaw ? blocksRaw.split(",").map(x => parseInt(x.trim())).filter(x => x > 0) : [c.hours];
  save(); closeModal(); renderMain();
}

/* ---- Öğretmenler ---- */
function viewOgretmen() {
  const rows = S.teachers.map(t => {
    const hrs = teacherTotalHours(t.id);
    const dersSaat = hrs - teacherCoordHours(t.id);
    const target = (typeof t.hoursTarget === "number") ? t.hoursTarget : "";
    const mode = t.hoursMode || "min";
    const modeLabel = mode === 'exact' ? 'Tam bu kadar (sabit)' : 'En az (asgari)';
    return `<tr>
      <td>${escHtml(t.name)} ${t.unvan ? `<span class="pill info">${escHtml(t.unvan)}</span>` : ''}</td>
      <td>${dersSaat}</td>
      <td class="no-print"><input type="number" min="0" placeholder="—" value="${target}" style="width:70px" onchange="setTeacherHoursTarget('${t.id}',this.value)"></td>
      <td class="print-only-cell">${target !== "" ? target : "—"}</td>
      <td class="no-print"><select onchange="setTeacherHoursMode('${t.id}',this.value)">
            <option value="min" ${mode === 'min' ? 'selected' : ''}>En az (asgari)</option>
            <option value="exact" ${mode === 'exact' ? 'selected' : ''}>Tam bu kadar (sabit)</option>
          </select></td>
      <td class="print-only-cell">${modeLabel}</td>
      <td class="no-print"><input type="number" min="0" placeholder="sınırsız" title="Otomatik dağıtımın bu öğretmene (koordinatörlük hariç) en fazla kaç ders saati verebileceği — boş bırakılırsa sınır yok" value="${typeof t.hoursMax === 'number' ? t.hoursMax : ''}" style="width:70px" onchange="setTeacherHoursMax('${t.id}',this.value)"></td>
      <td class="print-only-cell">${typeof t.hoursMax === 'number' ? t.hoursMax : '—'}</td>
      <td class="no-print"><input type="text" placeholder="örn. Alan Şefi" value="${escHtml(t.unvan || '')}" style="width:100%" onchange="setTeacherUnvan('${t.id}',this.value)"></td>
      <td class="print-only-cell">${escHtml(t.unvan || '—')}</td>
      <td class="no-print"><div class="row" style="margin:0;"><button class="btn" onclick="editTeacher('${t.id}')">Düzenle</button><button class="btn danger" onclick="deleteTeacher('${t.id}')">Sil</button></div></td>
    </tr>`;
  }).join("");
  return `
  <div class="card no-print">
    <div class="row" style="max-width:400px">
      <input type="text" id="new-teacher" placeholder="Yeni öğretmen adı">
      <button class="btn primary" onclick="addTeacher()">Ekle</button>
    </div>
    ${belgeAracCubugu("Öğretmenler")}
  </div>
  <div class="print-area">
    ${belgeYazdirmaBasligi("Öğretmenler")}
    <div class="card">
      <p class="small no-print">"Ünvan" sütunu belgelerin imza bloğunda kullanılır (ör. Alan Şefi, Atölye Şefi) — istediğiniz zaman değiştirebilirsiniz.</p>
      <table><tr><th>Ad Soyad</th><th>Ders Saati</th><th>Saat Hedefi</th><th>Tür</th><th title="Dağıtım algoritmasının uygulayacağı azami ders saati">Azami Saat</th><th>Ünvan</th><th class="no-print"></th></tr>${rows}</table>
    </div>
  </div>`;
}
function setTeacherUnvan(teacherId, value) { const t = teacherById(teacherId); t.unvan = value.trim(); save(); renderMain(); }
function setTeacherHoursTarget(teacherId, value) {
  const t = teacherById(teacherId);
  if (value === "") t.hoursTarget = null;
  else t.hoursTarget = Math.max(0, parseInt(value) || 0);
  save(); renderMain();
}
function setTeacherHoursMode(teacherId, mode) { const t = teacherById(teacherId); t.hoursMode = mode; save(); renderMain(); }
function setTeacherHoursMax(teacherId, value) {
  const t = teacherById(teacherId);
  t.hoursMax = value === "" ? null : Math.max(0, parseInt(value) || 0);
  save(); renderMain();
}
function findTeacherCell(teacherId, day, hour) {
  for (const key in S.schedule) {
    const cell = S.schedule[key];
    if (cell.day === day && cell.hour === hour && cell.teacherIds.includes(teacherId)) return cell;
  }
  return null;
}
function addTeacher() {
  const name = document.getElementById("new-teacher").value.trim();
  if (!name) return;
  S.teachers.push({ id: uid("t"), name });
  save(); renderMain();
}
function editTeacher(id) {
  const t = S.teachers.find(x => x.id === id);
  if (!t) return;
  const root = document.getElementById("modal-root");
  const digerOgretmenler = S.teachers.filter(x => x.id !== id);
  const kacinilacaklar = t.kacinilacakOgretmenler || [];
  const kacinmaChecks = digerOgretmenler.length ? digerOgretmenler.map(o => `
    <label style="display:block;margin:3px 0;font-size:12.5px;">
      <input type="checkbox" ${kacinilacaklar.includes(o.id) ? 'checked' : ''} onchange="toggleIncompatibleTeacher('${id}','${o.id}')"> ${escHtml(o.name)}
    </label>`).join("") : `<p class="small">Başka öğretmen yok.</p>`;
  root.innerHTML = `
    <div class="modal-bg" onclick="if(event.target===this) closeModal()">
      <div class="modal" style="width:360px;">
        <h3>Öğretmeni Düzenle</h3>
        <label class="small">Ad Soyad</label><input type="text" id="et-name" value="${escHtml(t.name)}" style="width:100%">
        <div class="row">
          <button class="btn primary" onclick="saveTeacherEdit('${id}')">Kaydet</button>
          <button class="btn" onclick="closeModal()">İptal</button>
        </div>
        <details style="margin-top:14px;" ${kacinilacaklar.length ? 'open' : ''}>
          <summary class="small" style="cursor:pointer;color:var(--ink-soft);">Birlikte aynı derse (takıma) girilmeyecek öğretmenler ${kacinilacaklar.length ? `<span class="pill warn">${kacinilacaklar.length}</span>` : ''}</summary>
          <p class="small" style="margin-top:6px;">İşaretlenen öğretmenlerle bu öğretmen, "Programı Yenile" sırasında ASLA aynı dersin takımına birlikte atanmaz.</p>
          <div style="margin-top:4px;">${kacinmaChecks}</div>
        </details>
      </div>
    </div>`;
}
function toggleIncompatibleTeacher(teacherId, otherId) {
  const t = S.teachers.find(x => x.id === teacherId);
  if (!t) return;
  if (!Array.isArray(t.kacinilacakOgretmenler)) t.kacinilacakOgretmenler = [];
  const idx = t.kacinilacakOgretmenler.indexOf(otherId);
  if (idx === -1) t.kacinilacakOgretmenler.push(otherId);
  else t.kacinilacakOgretmenler.splice(idx, 1);
  save(); editTeacher(teacherId);
}
function saveTeacherEdit(id) {
  const t = S.teachers.find(x => x.id === id);
  if (!t) return;
  const name = document.getElementById("et-name").value.trim();
  if (!name) { alert("Ad soyad girin."); return; }
  t.name = name;
  save(); closeModal(); renderMain();
}
function deleteTeacher(id) {
  if (!confirm("Bu öğretmeni silmek istiyor musunuz?")) return;
  const t = teacherById(id);
  const etkilenenDersler = [];
  S.classes.forEach(cl => cl.assignments.forEach(a => {
    if ((a.eligibleTeacherIds || []).length === 1 && a.eligibleTeacherIds[0] === id) {
      const course = courseById(a.courseId);
      etkilenenDersler.push(cl.name + " — " + (course ? course.name : "?"));
    }
  }));
  S.teachers = S.teachers.filter(x => x.id !== id);
  S.teachers.forEach(x => { if (Array.isArray(x.kacinilacakOgretmenler)) x.kacinilacakOgretmenler = x.kacinilacakOgretmenler.filter(y => y !== id); });
  S.classes.forEach(cl => cl.assignments.forEach(a => { if (a.eligibleTeacherIds) a.eligibleTeacherIds = a.eligibleTeacherIds.filter(x => x !== id); }));
  Object.keys(S.schedule).forEach(k => { S.schedule[k].teacherIds = S.schedule[k].teacherIds.filter(x => x !== id); });
  save(); renderMain();
  if (etkilenenDersler.length) {
    alert(`"${t ? t.name : 'Öğretmen'}" silindi.\n\nŞu ders(ler) bu öğretmene özel kilitliydi, artık hiçbir öğretmene atanmamış durumda — Sınıflar ve Ders Atama'dan yeniden öğretmen seçmeniz gerekiyor:\n\n` + etkilenenDersler.join("\n"));
  }
}

/* ---- Derslikler ---- */
function viewDerslikler() {
  const rows = S.rooms.map(r => `
    <tr>
      <td>${escHtml(r.name)}</td>
    </tr>`).join("");
  const editRows = S.rooms.map(r => `
    <tr>
      <td><input type="text" placeholder="örn. B3 - Elektrik Atölyesi" value="${escHtml(r.name)}" style="width:100%;min-width:260px;" onchange="updateOdaAdi('${r.id}',this.value)"></td>
      <td><button class="btn danger" onclick="deleteOda('${r.id}')">Sil</button></td>
    </tr>`).join("");
  return `
  <div class="card no-print">
    <h2>Derslikler / Atölyeler</h2>
    <p class="small">Ders programı, ders adında geçen anahtar kelimelere (ör. "atölyeleri bir derste ADI geçiyorsa aynı adlı derslik öncelikli denenir) göre otomatik derslik/atölye ataması yapar; ayrıca "Sınıflar ve Ders Atama" ekranından bir derse elle sabit bir mekan da seçebilirsiniz.</p>
    <table><thead><tr><th>Derslik / Atölye Adı</th><th></th></tr></thead>
    <tbody>${editRows || `<tr><td colspan="2" class="small">Henüz tanımlanmadı.</td></tr>`}</tbody></table>
    <div class="row"><button class="btn" onclick="addOda()">Derslik/Atölye Ekle</button></div>
    ${belgeAracCubugu("Derslikler")}
  </div>
  <div class="print-area">
    ${belgeYazdirmaBasligi("Derslikler / Atölyeler")}
    <div class="card">
      <table><thead><tr><th>Derslik / Atölye Adı</th></tr></thead>
      <tbody>${rows || `<tr><td class="small">Henüz tanımlanmadı.</td></tr>`}</tbody></table>
    </div>
  </div>`;
}
function addOda() { S.rooms.push({ id: uid("r"), name: "" }); save(); renderMain(); }
function updateOdaAdi(id, value) { const r = roomById(id); if (r) r.name = value.trim(); save(); renderMain(); }
function deleteOda(id) {
  if (!confirm("Bu derslik/atölye silinsin mi? Bir derse seçiliyse o seçim de kaldırılır.")) return;
  S.rooms = S.rooms.filter(x => x.id !== id);
  S.classes.forEach(cls => { (cls.assignments || []).forEach(a => { if (Array.isArray(a.roomIds)) a.roomIds = a.roomIds.filter(rid => rid !== id); }); });
  Object.values(S.schedule).forEach(cell => { if (Array.isArray(cell.roomIds)) cell.roomIds = cell.roomIds.filter(rid => rid !== id); });
  save(); renderMain();
}

/* ---- Sınıflar ve Ders Atama ----
   "cl-idari" (sabit id) özel bir sınıf: fiziksel bir mekan gerektirmez,
   birden fazla öğretmen aynı anda bu "sınıfa" (idari/şeflik görevine)
   atanabilir (bkz. scheduler.js isClassFree). Her alan isterse kendi
   idari görevler sınıfını bu sabit id'yle oluşturur (aşağıdaki
   "İdari Görevler Sınıfı Ekle" butonu). */
let activeClassId = null;
function sinifListesiGorunur() { return S.classes.filter(c => !c.id.startsWith("isletme-")); }
function sinifDersHavuzuDropdown(clsId, available) {
  const items = available.map(c => `
    <div class="tab-dropdown-item" onclick="addAssignment('${jsq(clsId)}','${jsq(c.id)}'); toggleTabDropdown('sinif-ders-havuzu');">${escHtml(c.name)} <span class="small">(${c.hours} sa)</span></div>`).join("")
    || `<div class="tab-dropdown-item small">Eklenebilecek başka ders yok.</div>`;
  return `<div class="tab-dropdown no-print">
    <button class="btn primary" onclick="toggleTabDropdown('sinif-ders-havuzu')">▴ Ders Havuzundan Ekle</button>
    <div id="tabdd-sinif-ders-havuzu" class="tab-dropdown-menu" style="top:auto;bottom:calc(100% + 4px);">${items}</div>
  </div>`;
}
function ensureIdariClass() {
  if (classById("cl-idari")) return;
  S.classes.push({ id: "cl-idari", name: "İdari Görevler (Alan/Atölye Şefliği)", grade: 0, excludeFromDistribution: true, assignments: [] });
  activeClassId = "cl-idari";
  save(); renderMain();
}
function viewSinif() {
  const gorunenSiniflar = sinifListesiGorunur();
  if (!gorunenSiniflar.some(c => c.id === activeClassId)) activeClassId = gorunenSiniflar[0] ? gorunenSiniflar[0].id : null;
  const listHtml = gorunenSiniflar.map(c => `
    <div class="list-item ${c.id === activeClassId ? 'active' : ''}" onclick="setActiveClass('${c.id}')">
      <span>${escHtml(c.name)} ${c.dal ? `<span class="small">(${escHtml(c.dal)})</span>` : ''} ${c.excludeFromDistribution ? '<span class="pill warn">Dahil değil</span>' : ''}</span>
      <span style="display:flex;gap:8px;flex-shrink:0;margin-left:6px;">
        <span onclick="event.stopPropagation(); editClass('${c.id}');" style="cursor:pointer;" title="Sınıfı düzenle">✎</span>
        <span onclick="event.stopPropagation(); deleteClass('${c.id}');" style="cursor:pointer;" title="Sınıfı sil">✕</span>
      </span>
    </div>`).join("");

  const cls = classById(activeClassId);
  let detail = `<p class="small">Soldan bir sınıf seçin.</p>`;
  if (cls) {
    const available = S.courses.filter(c => c.id !== KOORD_COURSE_ID && !cls.assignments.some(a => a.courseId === c.id));
    const assignedRows = cls.assignments.map(a => {
      const course = courseById(a.courseId);
      if (!course) return "";
      const isRestricted = (a.eligibleTeacherIds || []).length < S.teachers.length;
      const teacherChecks = S.teachers.map(t => `
        <label style="margin-right:10px;font-size:12px;">
          <input type="checkbox" ${(a.eligibleTeacherIds || []).includes(t.id) ? 'checked' : ''} onchange="toggleEligibleTeacher('${cls.id}','${a.id}','${t.id}')"> ${escHtml(t.name)}
        </label>`).join("");
      const locked = isAssignmentLocked(cls.id, a.id);
      const placement = assignmentPlacementSummary(cls.id, a.id);
      const seciliOdalar = S.rooms.filter(r => (a.roomIds || []).includes(r.id));
      const odaChecks = S.rooms.map(r => `
        <label style="margin-right:10px;font-size:12px;">
          <input type="checkbox" ${(a.roomIds || []).includes(r.id) ? 'checked' : ''} onchange="toggleAssignmentRoom('${cls.id}','${a.id}','${r.id}')"> ${escHtml(r.name)}
        </label>`).join("");
      const odaBlogu = S.rooms.length === 0
        ? `<summary class="small" style="color:var(--ink-soft);">Mekan/Atölye (henüz hiç derslik/atölye tanımlanmadı — Derslikler sekmesinden ekleyin)</summary>`
        : `<summary class="small" style="cursor:pointer;color:var(--ink-soft);">Mekan/Atölye (opsiyonel — seçerseniz aynı saatte aynı mekanı kullanan başka bir ders olup olmadığı kontrol edilir) ${seciliOdalar.length ? `<span class="pill info">${escHtml(seciliOdalar.map(r => r.name).join(", "))}</span>` : ''}</summary>
           <div style="margin-top:6px;">${odaChecks}</div>`;
      return `
        <div class="card" style="padding:10px 14px;margin-bottom:8px;${locked ? 'border-color:var(--teal);background:var(--teal-card-bg);' : ''}">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <span><strong>${escHtml(course.name)}</strong> <span class="small">— ${course.hours} saat/hafta · bloklar: ${(course.blocks || []).join("+")}</span></span>
            <div style="display:flex;align-items:center;gap:8px;">
              <label class="small">Öğretmen sayısı:</label>
              <input type="number" min="1" max="6" value="${a.teacherCount || 1}" style="width:60px" onchange="setAssignmentTeacherCount('${cls.id}','${a.id}',this.value)" ${locked ? 'disabled' : ''}>
              <button class="btn danger" onclick="removeAssignment('${cls.id}','${a.id}')">Kaldır</button>
            </div>
          </div>
          <div class="small" style="margin-top:6px;">
            <b>Yerleşim:</b> ${placement}
            ${locked
              ? `<span class="pill ok">Kilitli</span> <button class="btn" style="padding:3px 8px;font-size:11px;" onclick="unlockAssignment('${cls.id}','${a.id}')">Kilidi Kaldır</button>`
              : `<button class="btn" style="padding:3px 8px;font-size:11px;" onclick="lockAssignment('${cls.id}','${a.id}')" ${placement === 'Henüz dağıtılmadı' ? 'disabled' : ''}>Bu dersi burada kilitle</button>`}
          </div>
          <details style="margin-top:8px;" ${isRestricted ? 'open' : ''}>
            <summary class="small" style="cursor:pointer;color:var(--ink-soft);">Bu derse özel öğretmen kilitle (opsiyonel — açmazsanız herkes girebilir) ${isRestricted ? '<span class="pill info">Kısıtlı</span>' : ''}</summary>
            <div style="margin-top:6px;">
              <button class="btn" style="padding:4px 9px;font-size:11.5px;" onclick="setAllEligible('${cls.id}','${a.id}',true)">Herkese Aç</button>
              <button class="btn" style="padding:4px 9px;font-size:11.5px;" onclick="setAllEligible('${cls.id}','${a.id}',false)">Hepsini Kaldır (tek tek seç)</button>
              <div style="margin-top:6px;">${teacherChecks}</div>
            </div>
          </details>
          <details style="margin-top:6px;" ${seciliOdalar.length ? 'open' : ''}>
            ${odaBlogu}
          </details>
        </div>`;
    }).join("");

    const totalHours = cls.assignments.reduce((s, a) => { const c = courseById(a.courseId); return s + (c ? c.hours : 0); }, 0);
    const dagitilmis = Object.values(S.schedule).filter(x => x.classId === cls.id).length;
    const schoolDays = cls.schoolDays || [0, 1, 2, 3, 4];
    const dayChecks = DAYS.map((d, i) => `
      <label style="margin-right:10px;font-size:12.5px;">
        <input type="checkbox" ${schoolDays.includes(i) ? 'checked' : ''} onchange="toggleSchoolDay('${cls.id}',${i})"> ${d}
      </label>`).join("");
    const isIdari = cls.id === "cl-idari";
    const kapaliSaatSatirlari = (() => {
      let html = "";
      for (let h = 0; h < S.hoursPerDay; h++) {
        html += `<tr><td class="small" style="text-align:center;">${h + 1}</td>`;
        DAYS.forEach((d, day) => {
          const dolu = Object.values(S.schedule).some(c => c.classId === cls.id && c.day === day && c.hour === h);
          const kapali = !!S.blockedSlots[blockKey(cls.id, day, h)];
          html += `<td style="text-align:center;"><input type="checkbox" ${kapali ? 'checked' : ''} ${dolu && !kapali ? 'disabled title="Bu saatte zaten ders var"' : ''} onchange="sinifKapaliSaatToggle('${cls.id}',${day},${h},this.checked)"></td>`;
        });
        html += "</tr>";
      }
      return html;
    })();

    detail = `
      <div style="display:flex;gap:16px;margin-bottom:14px;align-items:center;flex-wrap:wrap;">
        <span class="pill info">Toplam: ${totalHours} sa</span>
        <span class="pill ${dagitilmis === totalHours && totalHours > 0 ? 'ok' : 'warn'}">Dağıtılmış: ${dagitilmis} sa</span>
        <label class="small" style="display:flex;align-items:center;gap:5px;">
          <input type="checkbox" ${cls.excludeFromDistribution ? 'checked' : ''} onchange="toggleClassExclude('${cls.id}')">
          Bu sınıfı programa dahil etme (Programı Yenile bu sınıfa dokunmasın, olduğu gibi kalsın)
        </label>
      </div>
      <div class="card" style="margin-bottom:16px;">
        <strong>Bu sınıf okula hangi gün(ler) geliyor?</strong>
        <p class="small">İşletmede mesleki eğitime giden (staj) sınıflar için sadece okula geldikleri günler işaretlenmeli — dağıtım motoru derslerini sadece bu günlere yerleştirir. Okula her gün gelen sınıflar için hepsini işaretli bırakın.</p>
        <div>${dayChecks}</div>
      </div>
      ${isIdari ? '' : `
      <details class="card" style="margin-bottom:16px;">
        <summary style="cursor:pointer;font-weight:600;">Kapalı Saatler (tören, gezi, ortak etkinlik — bu sınıfı o saatlerde programdan hariç tut)</summary>
        <p class="small" style="margin-top:8px;">İşaretlediğiniz saatlere dağıtım motoru ("Programı Dağıt/Yenile") hiçbir ders yerleştirmez. Zaten ders olan bir saat önce o dersi kaldırmadan kapatılamaz.</p>
        <div style="overflow-x:auto;"><table style="font-size:11px;"><thead><tr><th></th>${DAYS.map(d => `<th>${d}</th>`).join("")}</tr></thead><tbody>${kapaliSaatSatirlari}</tbody></table></div>
      </details>`}
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
        <h2 style="margin:0;">${escHtml(cls.name)} — Atanmış Dersler</h2>
        ${cls.assignments.length ? `<button class="btn" onclick="resetAllEligibleForClass('${cls.id}')" title="Bu sınıftaki TÜM derslerin öğretmen kısıtlamasını kaldırıp herkese açar">Tüm Öğretmen Kısıtlarını Kaldır</button>` : ''}
      </div>
      ${assignedRows || '<p class="small">Henüz ders atanmadı.</p>'}
      <div style="margin-top:20px;">${sinifDersHavuzuDropdown(cls.id, available)}</div>
    `;
  }

  const ozetSatirlari = gorunenSiniflar.map(c => {
    const dersler = c.assignments.map(a => {
      const course = courseById(a.courseId);
      if (!course) return "";
      return `${escHtml(course.name)} (${course.hours} sa${a.teacherCount && a.teacherCount > 1 ? ", " + a.teacherCount + " öğretmen" : ""})`;
    }).filter(Boolean).join(", ") || "—";
    const toplam = c.assignments.reduce((s, a) => { const cc = courseById(a.courseId); return s + (cc ? cc.hours : 0); }, 0);
    return `<tr><td>${escHtml(c.name)}</td><td>${escHtml(c.dal || "")}</td><td>${dersler}</td><td style="text-align:center;">${toplam}</td></tr>`;
  }).join("");

  return `
  <div class="card no-print" style="margin-bottom:0;">
    ${classById("cl-idari") ? "" : `<button class="btn" onclick="ensureIdariClass()" title="Fiziksel mekan gerektirmeyen, birden fazla öğretmenin aynı anda görev alabileceği bir 'sınıf' (ör. Alan/Atölye Şefliği) oluşturur">+ İdari Görevler Sınıfı Ekle</button>`}
    ${belgeAracCubugu("Sınıflar ve Ders Atama", true)}
  </div>
  <div class="two-col no-print">
    <div class="card">
      <h2>Sınıflar</h2>
      ${listHtml}
      <div class="row">
        <input type="text" id="new-class-name" placeholder="Sınıf adı (örn. 10-A)" style="width:100%">
      </div>
      <div class="row">
        <input type="text" id="new-class-dal" placeholder="Dal/Etiket (opsiyonel)" style="width:100%">
      </div>
      <div class="row"><button class="btn primary" onclick="addClass()">Sınıf Ekle</button></div>
    </div>
    <div class="card">${detail}</div>
  </div>
  <div class="print-area">
    ${belgeYazdirmaBasligi("Sınıflar ve Ders Atama")}
    <div class="card">
      <table><thead><tr><th>Sınıf</th><th>Dal/Etiket</th><th>Atanmış Dersler</th><th>Toplam Saat</th></tr></thead>
      <tbody>${ozetSatirlari || `<tr><td colspan="4" class="small">Henüz sınıf tanımlanmadı.</td></tr>`}</tbody></table>
    </div>
  </div>`;
}
function setActiveClass(id) { activeClassId = id; renderMain(); }
function toggleClassExclude(classId) { const cls = classById(classId); cls.excludeFromDistribution = !cls.excludeFromDistribution; save(); renderMain(); }
function lockAssignment(classId, assignmentId) {
  Object.values(S.schedule).forEach(cell => { if (cell.classId === classId && cell.assignmentId === assignmentId) cell.locked = true; });
  save(); renderMain();
}
function unlockAssignment(classId, assignmentId) {
  Object.values(S.schedule).forEach(cell => { if (cell.classId === classId && cell.assignmentId === assignmentId) cell.locked = false; });
  save(); renderMain();
}
function isAssignmentLocked(classId, assignmentId) {
  const cells = Object.values(S.schedule).filter(c => c.classId === classId && c.assignmentId === assignmentId);
  return cells.length > 0 && cells.every(c => c.locked);
}
function assignmentPlacementSummary(classId, assignmentId) {
  const cells = Object.values(S.schedule).filter(c => c.classId === classId && c.assignmentId === assignmentId);
  if (cells.length === 0) return "Henüz dağıtılmadı";
  const byDay = {};
  cells.forEach(c => { if (!byDay[c.day]) byDay[c.day] = []; byDay[c.day].push(c.hour + 1); });
  return Object.keys(byDay).map(d => {
    const hrs = byDay[d].sort((a, b) => a - b);
    return DAYS[d] + " " + hrs.join("-") + ". saat";
  }).join(", ");
}
function toggleSchoolDay(classId, day) {
  const cls = classById(classId);
  if (!cls.schoolDays) cls.schoolDays = [0, 1, 2, 3, 4];
  if (cls.schoolDays.includes(day)) cls.schoolDays = cls.schoolDays.filter(d => d !== day);
  else { cls.schoolDays.push(day); cls.schoolDays.sort(); }
  save(); renderMain();
}
function sinifKapaliSaatToggle(classId, day, hour, checked) {
  if (checked) {
    const dolu = Object.values(S.schedule).some(c => c.classId === classId && c.day === day && c.hour === hour);
    if (dolu) { alert("Bu saatte sınıfın zaten bir dersi var — önce o dersi kaldırın ya da başka bir saate taşıyın."); renderMain(); return; }
    S.blockedSlots[blockKey(classId, day, hour)] = true;
  } else {
    delete S.blockedSlots[blockKey(classId, day, hour)];
  }
  save(); renderMain();
}
function gradeFromClassName(name) { const m = /\d+/.exec(name || ""); return m ? parseInt(m[0]) : 0; }
function addClass() {
  const name = document.getElementById("new-class-name").value.trim();
  const dal = document.getElementById("new-class-dal").value.trim();
  if (!name) { alert("Sınıf adı girin."); return; }
  const id = uid("cl");
  S.classes.push({ id, name, grade: gradeFromClassName(name), dal, assignments: [] });
  activeClassId = id;
  save(); renderMain();
}
function deleteClass(id) {
  if (!confirm("Bu sınıfı silmek istiyor musunuz?")) return;
  S.classes = S.classes.filter(c => c.id !== id);
  clearClassSchedule(id);
  activeClassId = S.classes[0] ? S.classes[0].id : null;
  save(); renderMain();
}
function editClass(id) {
  const cls = classById(id);
  if (!cls) return;
  const root = document.getElementById("modal-root");
  root.innerHTML = `
    <div class="modal-bg" onclick="if(event.target===this) closeModal()">
      <div class="modal" style="width:360px;">
        <h3>Sınıfı Düzenle</h3>
        <label class="small">Sınıf Adı</label><input type="text" id="ecl-name" value="${escHtml(cls.name)}" style="width:100%">
        <label class="small">Dal/Etiket</label><input type="text" id="ecl-dal" value="${escHtml(cls.dal || "")}" style="width:100%">
        <div class="row">
          <button class="btn primary" onclick="saveClassEdit('${id}')">Kaydet</button>
          <button class="btn" onclick="closeModal()">İptal</button>
        </div>
      </div>
    </div>`;
}
function saveClassEdit(id) {
  const cls = classById(id);
  if (!cls) return;
  const name = document.getElementById("ecl-name").value.trim();
  if (!name) { alert("Sınıf adı girin."); return; }
  cls.name = name;
  cls.grade = gradeFromClassName(name);
  cls.dal = document.getElementById("ecl-dal").value.trim();
  save(); closeModal(); renderMain();
}
function addAssignment(classId, courseId) {
  const cls = classById(classId);
  const allTeacherIds = S.teachers.map(t => t.id);
  cls.assignments.push({ id: uid("a"), courseId, eligibleTeacherIds: cls.id === "cl-idari" ? [] : allTeacherIds.slice(), teacherCount: 1, roomIds: [] });
  save(); renderMain();
}
function removeAssignment(classId, assignmentId) {
  if (!confirm("Bu ders ataması sınıftan kaldırılsın mı? (Bu derse ait dağıtılmış saatler de silinir)")) return;
  const cls = classById(classId);
  cls.assignments = cls.assignments.filter(a => a.id !== assignmentId);
  Object.keys(S.schedule).forEach(k => { if (S.schedule[k].classId === classId && S.schedule[k].assignmentId === assignmentId) delete S.schedule[k]; });
  save(); renderMain();
}
function setAssignmentTeacherCount(classId, assignmentId, value) {
  const cls = classById(classId);
  const a = cls.assignments.find(x => x.id === assignmentId);
  if (!a) return;
  a.teacherCount = Math.max(1, parseInt(value) || 1);
  if (!a.eligibleTeacherIds || a.eligibleTeacherIds.length === 0) a.eligibleTeacherIds = S.teachers.map(t => t.id);
  save(); renderMain();
}
function toggleEligibleTeacher(classId, assignmentId, teacherId) {
  const cls = classById(classId);
  const a = cls.assignments.find(x => x.id === assignmentId);
  if (!a.eligibleTeacherIds) a.eligibleTeacherIds = [];
  if (a.eligibleTeacherIds.includes(teacherId)) a.eligibleTeacherIds = a.eligibleTeacherIds.filter(x => x !== teacherId);
  else a.eligibleTeacherIds.push(teacherId);
  save(); renderMain();
}
function setAllEligible(classId, assignmentId, on) {
  const cls = classById(classId);
  const a = cls.assignments.find(x => x.id === assignmentId);
  a.eligibleTeacherIds = on ? S.teachers.map(t => t.id) : [];
  save(); renderMain();
}
function resetAllEligibleForClass(classId) {
  const cls = classById(classId);
  if (!cls) return;
  if (!confirm(`${cls.name} sınıfındaki TÜM derslerin öğretmen kısıtlaması kaldırılıp herkese açılsın mı?`)) return;
  const allTeacherIds = S.teachers.map(t => t.id);
  cls.assignments.forEach(a => { a.eligibleTeacherIds = allTeacherIds.slice(); });
  save(); renderMain();
}
function toggleAssignmentRoom(classId, assignmentId, roomId) {
  const cls = classById(classId);
  const a = cls && cls.assignments.find(x => x.id === assignmentId);
  if (!a) return;
  if (!Array.isArray(a.roomIds)) a.roomIds = [];
  if (a.roomIds.includes(roomId)) a.roomIds = a.roomIds.filter(x => x !== roomId);
  else a.roomIds.push(roomId);
  save(); renderMain();
}

/* ---- Koordinatörlük ---- */
let koordGrupFiltresi = "ALL";
function setKoordGrupFiltresi(g) { koordGrupFiltresi = g; renderMain(); }
const KOORD_GRUP_KISA_ETIKET = { psc: "P-S-Ç", cpc: "Ç-P-C", mesem: "MESEM" };
function addIsletme(groupKey, name) {
  name = (name || "").trim();
  if (!name) return;
  const existing = S.isletmeler.find(i => i.name.toLowerCase() === name.toLowerCase());
  if (existing) { if (!existing.groups.includes(groupKey)) existing.groups.push(groupKey); }
  else S.isletmeler.push({ id: uid("isletme"), name, groups: [groupKey], adres: "" });
  save(); renderMain();
}
function toggleIsletmeGrubu(id, groupKey, checked) {
  const isl = isletmeById(id);
  if (!isl) return;
  if (checked) { if (!isl.groups.includes(groupKey)) isl.groups.push(groupKey); }
  else {
    if (isl.groups.length <= 1) { alert(`"${isl.name}" en az bir gün grubuna ait olmalı. Tamamen kaldırmak için "Sil" butonunu kullanın.`); renderMain(); return; }
    isl.groups = isl.groups.filter(g => g !== groupKey);
  }
  save(); renderMain();
}
function silIsletmeTamamen(id) {
  const isl = isletmeById(id);
  if (!isl) return;
  if (!confirm(`"${isl.name}" işletmesi tamamen silinsin mi? Bu işlem geri alınamaz.`)) return;
  S.isletmeler = S.isletmeler.filter(i => i.id !== id);
  save(); renderMain();
}
function editIsletme(id) {
  const isl = isletmeById(id);
  if (!isl) return;
  const root = document.getElementById("modal-root");
  const groupCheck = (key) => `
    <label style="display:block;margin:4px 0;">
      <input type="checkbox" id="ei-g-${key}" ${isl.groups.includes(key) ? 'checked' : ''}> ${GROUP_LABELS[key]}
    </label>`;
  root.innerHTML = `
    <div class="modal-bg" onclick="if(event.target===this) closeModal()">
      <div class="modal" style="width:400px;">
        <h3>İşletmeyi Düzenle</h3>
        <label class="small">İşletme Adı</label><input type="text" id="ei-name" value="${escHtml(isl.name)}" style="width:100%">
        <label class="small">Adres</label><textarea id="ei-adres" rows="2" style="width:100%">${escHtml(isl.adres || "")}</textarea>
        <label class="small" style="margin-top:10px;">Gün Grupları</label>
        ${groupCheck('psc')}${groupCheck('cpc')}${groupCheck('mesem')}
        <div class="row">
          <button class="btn primary" onclick="saveIsletmeEdit('${id}')">Kaydet</button>
          <button class="btn" onclick="closeModal()">İptal</button>
        </div>
      </div>
    </div>`;
}
function saveIsletmeEdit(id) {
  const isl = isletmeById(id);
  if (!isl) return;
  const name = document.getElementById("ei-name").value.trim();
  if (!name) { alert("İşletme adı girin."); return; }
  const groups = ["psc", "cpc", "mesem"].filter(k => document.getElementById("ei-g-" + k).checked);
  if (groups.length === 0) { alert("En az bir gün grubu seçili olmalı."); return; }
  isl.name = name;
  isl.adres = document.getElementById("ei-adres").value.trim();
  isl.groups = groups;
  save(); closeModal(); renderMain();
}
function tumIsletmeleriSil() {
  if (!confirm("Tüm işletmeler kalıcı olarak silinsin mi? Bu işlem geri alınamaz.")) return;
  const silinenIdler = S.isletmeler.map(i => i.id);
  S.isletmeler = [];
  silinenIdler.forEach(id => {
    const classId = "isletme-" + id;
    S.classes = S.classes.filter(c => c.id !== classId);
    Object.keys(S.schedule).forEach(k => { if (S.schedule[k].classId === classId) delete S.schedule[k]; });
  });
  save(); renderMain();
}
function viewKoordinatorluk() {
  const filtreSekmeler = [
    { id: "ALL", label: "Tümü (" + S.isletmeler.length + ")" },
    { id: "psc", label: "Pazartesi-Salı-Çarşamba" },
    { id: "cpc", label: "Çarşamba-Perşembe-Cuma" },
    { id: "mesem", label: "MESEM" }
  ];
  const filtreBar = `<div class="row no-print" style="flex-wrap:wrap;">${filtreSekmeler.map(f => `<button class="btn ${f.id === koordGrupFiltresi ? 'primary' : ''}" onclick="setKoordGrupFiltresi('${f.id}')">${escHtml(f.label)}</button>`).join("")}</div>`;
  const gosterilecek = (koordGrupFiltresi === "ALL" ? S.isletmeler : S.isletmeler.filter(i => i.groups.includes(koordGrupFiltresi)))
    .slice().sort((a, b) => a.name.localeCompare(b.name, "tr"));
  const grupCheckbox = (isl, key) => `<label class="small" style="display:inline-flex;align-items:center;gap:3px;margin-right:12px;white-space:nowrap;">
    <input type="checkbox" ${isl.groups.includes(key) ? "checked" : ""} onchange="toggleIsletmeGrubu('${isl.id}','${key}',this.checked)"> ${KOORD_GRUP_KISA_ETIKET[key]}
  </label>`;
  const rows = gosterilecek.map(isl => `
    <tr>
      <td>${escHtml(isl.name)}</td>
      <td>${grupCheckbox(isl, "psc")}${grupCheckbox(isl, "cpc")}${grupCheckbox(isl, "mesem")}</td>
      <td style="text-align:center;"><input type="number" min="1" placeholder="${KOORD_BLOCK_LEN}" value="${isl.koordSaat !== undefined ? isl.koordSaat : ''}" style="width:56px;text-align:center;" onchange="updateIsletmeSaat('${isl.id}',this.value)" title="Bu işletmeye ders programında kaç saat koordinatörlük yazılacağı (boş bırakılırsa varsayılan ${KOORD_BLOCK_LEN} saat kullanılır)"></td>
      <td><button class="btn" onclick="editIsletme('${isl.id}')">Düzenle</button> <button class="btn danger" onclick="silIsletmeTamamen('${isl.id}')">Sil</button></td>
    </tr>`).join("");
  const grupAdi = { psc: "Pazartesi-Salı-Çarşamba", cpc: "Çarşamba-Perşembe-Cuma", mesem: "MESEM" };
  const printRows = gosterilecek.map(isl => `
    <tr>
      <td>${escHtml(isl.name)}</td>
      <td>${isl.groups.map(g => grupAdi[g] || g).join(", ")}</td>
      <td style="text-align:center;">${isl.koordSaat !== undefined ? isl.koordSaat : KOORD_BLOCK_LEN}</td>
    </tr>`).join("");
  return `
  <div class="card no-print" style="background:var(--teal-card-bg);border-color:var(--teal);">
    <div class="row" style="justify-content:space-between;align-items:center;">
      <h2 style="color:var(--teal-ink);margin:0;">Koordinatörlük / İşletme Listesi</h2>
      ${S.isletmeler.length ? `<button class="btn danger" onclick="tumIsletmeleriSil()">Tüm İşletmeleri Sil</button>` : ''}
    </div>
    <p class="small">MESEM öğrencileri Pazartesi, Salı, Perşembe ve Cuma günleri işletmededir; okula sadece Çarşamba günü gelirler. Koordinatör öğretmen bu 4 günden birinde ziyaret eder. Bir işletme birden fazla gün grubuna ait olabilir.</p>
    <div class="row" style="max-width:520px;align-items:flex-end;">
      <div style="flex:1;"><label class="small">Yeni İşletme Adı</label><input type="text" id="isl-yeni-name" style="width:100%"></div>
      <div><label class="small">Gün Grubu</label>
        <select id="isl-yeni-grup" style="width:100%">
          <option value="psc">Pazartesi-Salı-Çarşamba</option>
          <option value="cpc">Çarşamba-Perşembe-Cuma</option>
          <option value="mesem">MESEM</option>
        </select>
      </div>
      <button class="btn primary" onclick="addIsletme(document.getElementById('isl-yeni-grup').value, document.getElementById('isl-yeni-name').value); document.getElementById('isl-yeni-name').value='';">Ekle</button>
    </div>
  </div>
  <div class="card no-print">
    ${filtreBar}
    <div style="overflow-x:auto;margin-top:10px;">
    <table><thead><tr><th>İşletme Adı</th><th>Gün Grupları</th><th>Koord. Saati</th><th></th></tr></thead>
    <tbody>${rows || `<tr><td colspan="4" class="small">${koordGrupFiltresi === "ALL" ? "Henüz işletme eklenmedi." : "Bu grupta işletme yok."}</td></tr>`}</tbody></table>
    </div>
  </div>
  <div class="card no-print" style="background:var(--panel-2);">
    <h2>Koordinatörlük ziyaretleri elle atanır</h2>
    <p class="small">"Programı Yenile" sadece ders saatlerini dağıtır, işletme ziyaretlerine hiç dokunmaz. Bir öğretmenin işletme ziyaretini yazmak için <b>Programlar</b> ekranından ilgili öğretmenin haftalık tablosunu açın, boş bir hücreye tıklayın ve açılan pencereden işletmeyi ve kaç saat yazılacağını seçin.</p>
    ${belgeAracCubugu("Koordinatörlük - İşletme Listesi")}
  </div>
  <div class="print-area">
    ${belgeYazdirmaBasligi("Koordinatörlük / İşletme Listesi")}
    <div class="card">
      <table><thead><tr><th>İşletme Adı</th><th>Gün Grupları</th><th>Koord. Saati</th></tr></thead>
      <tbody>${printRows || `<tr><td colspan="3" class="small">Henüz işletme eklenmedi.</td></tr>`}</tbody></table>
    </div>
  </div>`;
}
function updateIsletmeSaat(isletmeId, value) {
  const isl = S.isletmeler.find(i => i.id === isletmeId);
  if (!isl) return;
  const n = parseInt(value);
  if (Number.isNaN(n) || n <= 0) delete isl.koordSaat;
  else isl.koordSaat = n;
  save();
}
function koordManualConflicts(teacherId, classId, day, hourStart, hourCount) {
  const problems = [];
  for (let h = hourStart; h < hourStart + hourCount; h++) {
    if (!isClassFree(classId, day, h)) problems.push(h);
    else if (!isTeacherFreeAt(teacherId, day, h)) problems.push(h);
  }
  return problems;
}
function addManualKoordCell(teacherId, isletmeId, day, hourStart, hourCount) {
  let classId, isletmeAdi, siniflarAdi;
  if (isletmeId) {
    const isl = isletmeById(isletmeId);
    if (!isl) return { ok: false, error: "İşletme bulunamadı." };
    classId = "isletme-" + isl.id;
    isletmeAdi = isl.name;
    siniflarAdi = isl.name;
  } else {
    classId = uid("isletme-belirsiz-");
    isletmeAdi = "";
    siniflarAdi = "İşletme Belirlenmedi";
  }
  const hours = Math.max(1, Math.min(hourCount, S.hoursPerDay - hourStart));
  const conflicts = koordManualConflicts(teacherId, classId, day, hourStart, hours);
  if (conflicts.length > 0) {
    const t = teacherById(teacherId);
    return { ok: false, error: `${t ? t.name : '?'} · ${DAYS[day]} · ${conflicts[0] + 1}. saat müsait değil.` };
  }
  if (!classById(classId)) {
    S.classes.push({ id: classId, name: siniflarAdi, grade: 0, excludeFromDistribution: true, assignments: [] });
  }
  const assignmentId = uid("koord");
  for (let h = hourStart; h < hourStart + hours; h++) {
    S.schedule[scheduleKey(classId, day, h)] = {
      day, hour: h, classId, assignmentId, courseId: KOORD_COURSE_ID,
      teacherIds: [teacherId], roomIds: [], locked: true, isletme: isletmeAdi, paid: true
    };
  }
  return { ok: true, isletmeBelirsiz: !isletmeId };
}

/* ---- Programlar ---- */
let activeProgramlarOgretmenId = "__ALL__";
function selectProgramlarOgretmen(id) { activeProgramlarOgretmenId = id; renderMain(); }
function yeniProgramEkle() {
  const varsayilan = "Program " + (S.schedulePrograms.length + 1);
  promptModal("Yeni programın adı ne olsun? (Ders atamaları sıfırdan, boş başlar — öğretmenler, sınıflar, ders havuzu ve koordinatörlük ortak kalır.)", varsayilan, (name) => {
    if (!name || !name.trim()) return;
    const id = uid("prog");
    S.schedulePrograms.push({ id, name: name.trim(), schedule: {} });
    S.activeScheduleProgramId = id;
    S.schedule = {};
    save(); renderMain();
  });
}
function programaGec(id) {
  if (id === S.activeScheduleProgramId) { toggleTabDropdown("program-secici"); return; }
  const p = S.schedulePrograms.find(x => x.id === id);
  if (!p) return;
  const aktif = S.schedulePrograms.find(x => x.id === S.activeScheduleProgramId);
  if (!confirm(`"${p.name}" programına geçilsin mi? Şu anki çalışmanız zaten "${aktif ? aktif.name : '?'}" programına kaydedilmiş durumda, kaybolmaz.`)) return;
  S.activeScheduleProgramId = id;
  S.schedule = JSON.parse(JSON.stringify(p.schedule || {}));
  save(); renderTabbar(); renderMain();
}
function programAdiniDuzenle(id) {
  const p = S.schedulePrograms.find(x => x.id === id);
  if (!p) return;
  promptModal("Programın adını değiştir:", p.name, (name) => {
    if (!name || !name.trim()) return;
    p.name = name.trim();
    save(); renderMain();
  });
}
function programSil(id) {
  if (S.schedulePrograms.length <= 1) { alert("En az bir program kalmalı, bu son program silinemez."); return; }
  const p = S.schedulePrograms.find(x => x.id === id);
  if (!p) return;
  if (!confirm(`"${p.name}" programı kalıcı olarak silinsin mi? Bu işlem geri alınamaz.`)) return;
  S.schedulePrograms = S.schedulePrograms.filter(x => x.id !== id);
  if (S.activeScheduleProgramId === id) {
    const yeniAktif = S.schedulePrograms[0];
    S.activeScheduleProgramId = yeniAktif.id;
    S.schedule = JSON.parse(JSON.stringify(yeniAktif.schedule || {}));
  }
  save(); renderMain();
}
function programSeciciWidget() {
  const aktif = S.schedulePrograms.find(x => x.id === S.activeScheduleProgramId);
  const items = S.schedulePrograms.map(p => `
    <div class="tab-dropdown-item" style="display:flex;align-items:center;gap:6px;">
      <span onclick="programaGec('${jsq(p.id)}')" style="flex:1;cursor:pointer;">${p.id === S.activeScheduleProgramId ? "✓ " : ""}${escHtml(p.name)}</span>
      <span onclick="event.stopPropagation(); programAdiniDuzenle('${jsq(p.id)}');" style="cursor:pointer;" title="Adını düzenle">✎</span>
      <span onclick="event.stopPropagation(); programSil('${jsq(p.id)}');" style="cursor:pointer;" title="Bu programı sil">✕</span>
    </div>`).join("");
  return `<div class="row no-print" style="align-items:center;flex-wrap:wrap;margin-bottom:10px;">
    <div class="tab-dropdown">
      <button class="btn" onclick="toggleTabDropdown('program-secici')" title="Kaydedilmiş programlar arasında geçiş yapın">📋 ${aktif ? escHtml(aktif.name) : "Program"} ▾</button>
      <div id="tabdd-program-secici" class="tab-dropdown-menu">${items}</div>
    </div>
    <button class="btn" onclick="yeniProgramEkle()">+ Yeni Program Ekle</button>
  </div>`;
}
function showWorkingOverlay(text) {
  const root = document.getElementById("modal-root");
  root.innerHTML = `
    <div class="modal-bg">
      <div class="modal" style="text-align:center;width:320px;">
        <div class="spinner"></div>
        <p id="working-text" style="font-weight:600;margin:0 0 4px;">${text}</p>
        <p class="small" id="working-sub">Başlıyor…</p>
      </div>
    </div>`;
}
function updateWorkingOverlay(sub) { const s = document.getElementById("working-sub"); if (s) s.textContent = sub; }
function hideWorkingOverlay() { closeModal(); }
function preDistributionChecks() {
  const warnings = [];
  S.classes.forEach(cls => {
    if (cls.excludeFromDistribution) return;
    cls.assignments.forEach(a => {
      const course = courseById(a.courseId);
      if (!course || course.name === "Rehberlik") return;
      const poolSize = (a.eligibleTeacherIds || []).length;
      if ((a.teacherCount || 0) > 0 && poolSize === 0) {
        warnings.push({ text: `${cls.name} — ${course.name}: hiç öğretmen seçilmemiş, bu ders kesinlikle yerleşemeyecek.`, buttonLabel: "Sınıflar ve Ders Atama'ya git, şimdi seç", buttonAction: `setModule('ders-programi'); setTab('sinif'); activeClassId='${cls.id}'; closeModal();` });
      } else if ((a.teacherCount || 0) > poolSize) {
        warnings.push({ text: `${cls.name} — ${course.name}: ${a.teacherCount} öğretmen gerekiyor ama havuzda sadece ${poolSize} kişi var.`, buttonLabel: "Sınıflar ve Ders Atama'ya git, havuzu genişlet", buttonAction: `setModule('ders-programi'); setTab('sinif'); activeClassId='${cls.id}'; closeModal();` });
      }
    });
  });
  return warnings;
}
function showPreDistributionWarnings(onProceed) {
  const warnings = preDistributionChecks();
  if (warnings.length === 0) { onProceed(); return; }
  window._pendingDistribute = onProceed;
  const root = document.getElementById("modal-root");
  root.innerHTML = `
    <div class="modal-bg">
      <div class="modal" style="width:440px;">
        <h3 style="color:var(--warn);">Dağıtmadan önce ${warnings.length} uyarı var</h3>
        <ul style="max-height:240px;overflow:auto;padding-left:18px;">${warnings.map(w => `<li class="small" style="margin-bottom:8px;">${w.text}${w.buttonAction ? `<div style="margin-top:4px;"><button class="btn primary" onclick="${w.buttonAction}">${w.buttonLabel}</button></div>` : ``}</li>`).join("")}</ul>
        <div class="row">
          <button class="btn" onclick="closeModal()">Vazgeç, düzelteyim</button>
          <button class="btn primary" onclick="window._pendingDistribute();">Yine de Devam Et</button>
        </div>
      </div>
    </div>`;
}
function refreshProgram() {
  showPreDistributionWarnings(() => {
    showWorkingOverlay("Program hesaplanıyor…");
    setTimeout(() => {
      distributeAllBestAsync(3000,
        (r) => { hideWorkingOverlay(); activeTab = "programlar"; renderTabbar(); renderMain(); showDistributionIssuesModal(r); },
        (done, total, bestScore) => { updateWorkingOverlay(`Deneme ${done} / ${total} — en iyi kombinasyon aranıyor${bestScore != null ? ` (en iyi skor: ${bestScore})` : ''}`); }
      );
    }, 20);
  });
}
function resetAll() {
  if (!confirm("Tüm haftalık dağıtım silinsin mi?")) return;
  S.schedule = {};
  save(); renderMain();
}
function findRescueTeacherCandidate(cls, assignment, blockLen) {
  const schoolDays = (cls.schoolDays && cls.schoolDays.length) ? cls.schoolDays : [0, 1, 2, 3, 4];
  const currentPool = new Set(assignment.eligibleTeacherIds || []);
  const candidates = S.teachers.filter(t => {
    if (currentPool.has(t.id)) return false;
    const max = teacherMaxHours(t.id);
    if (max === null) return true;
    return teacherDersLoad(t.id) + blockLen <= max;
  });
  for (const t of candidates) {
    for (const day of schoolDays) {
      for (let hour = 0; hour <= S.hoursPerDay - blockLen; hour++) {
        let ok = true;
        for (let h = hour; h < hour + blockLen; h++) { if (!isTeacherFreeAt(t.id, day, h)) { ok = false; break; } }
        if (ok) return t;
      }
    }
  }
  return null;
}
function addTeacherToAssignmentPool(classId, assignmentId, teacherId) {
  const cls = classById(classId);
  if (!cls) return;
  const a = cls.assignments.find(x => x.id === assignmentId);
  if (!a) return;
  if (!a.eligibleTeacherIds) a.eligibleTeacherIds = [];
  if (!a.eligibleTeacherIds.includes(teacherId)) a.eligibleTeacherIds.push(teacherId);
  save(); closeModal(); refreshProgram();
}
function clearAssignmentRooms(classId, assignmentId) {
  const cls = classById(classId);
  if (!cls) return;
  const a = cls.assignments.find(x => x.id === assignmentId);
  if (!a) return;
  a.roomIds = [];
  save(); closeModal(); refreshProgram();
}
function diagnoseAndSuggest(fail) {
  if (fail.isletmeName) {
    return { text: `Koordinatörlük — ${fail.isletmeName}: o günlerde tam gün boş, uygun öğretmen bulunamadı.`, buttonLabel: "Koordinatörlük ekranına git", buttonAction: "setModule('ders-programi'); setTab('koordinatorluk'); closeModal();" };
  }
  const cls = classById(fail.classId);
  const a = cls ? cls.assignments.find(x => x.id === fail.assignmentId) : null;
  const course = a ? courseById(a.courseId) : null;
  const label = `${cls ? cls.name : '?'} — ${course ? course.name : '?'} (${fail.blockLen} saatlik blok)`;
  if (!a) return { text: `${label}: ders artık mevcut değil (silinmiş olabilir).` };
  if ((a.teacherCount || 0) > 0 && (!a.eligibleTeacherIds || a.eligibleTeacherIds.length === 0)) {
    return { text: `${label}: bu derse henüz hiç öğretmen seçilmemiş.`, buttonLabel: "Sınıflar ve Ders Atama'ya git, şimdi seç", buttonAction: `setModule('ders-programi'); setTab('sinif'); activeClassId='${cls.id}'; closeModal();` };
  }
  const schoolDays = (cls.schoolDays && cls.schoolDays.length) ? cls.schoolDays : [0, 1, 2, 3, 4];
  if (schoolDays.length === 0) {
    return { text: `${label}: sınıfın okula geldiği günler henüz belirlenmedi.`, buttonLabel: "Sınıflar ve Ders Atama'ya git, günleri seç", buttonAction: `setModule('ders-programi'); setTab('sinif'); activeClassId='${cls.id}'; closeModal();` };
  }
  const text = diagnoseFailure(cls, a, fail.blockLen);
  const rescue = findRescueTeacherCandidate(cls, a, fail.blockLen);
  if (rescue) {
    return { text: `${label}: ${text}.`, buttonLabel: `Çözüm önerisi: ${rescue.name} bu derse eklensin ve program yeniden dağıtılsın`, buttonAction: `addTeacherToAssignmentPool('${cls.id}','${a.id}','${rescue.id}')` };
  }
  if ((a.roomIds || []).length > 0) {
    return { text: `${label}: ${text}.`, buttonLabel: "Çözüm önerisi: bu dersteki mekan şartını kaldır ve yeniden dağıt", buttonAction: `clearAssignmentRooms('${cls.id}','${a.id}')` };
  }
  return { text: `${label}: ${text}. Şu an otomatik bir çözüm bulamadım — öğretmen havuzunu genişletmeniz ya da elle yerleştirmeniz gerekebilir.` };
}
function showDistributionIssuesModal(r) {
  if (!r || !r.failed || r.failed === 0) return;
  const root = document.getElementById("modal-root");
  const items = (r.failedList || []).map(f => {
    const s = diagnoseAndSuggest(f);
    return `<li class="small" style="margin-bottom:8px;">${s.text}${s.buttonAction ? `<div style="margin-top:4px;"><button class="btn primary" onclick="${s.buttonAction}">${s.buttonLabel}</button></div>` : ``}</li>`;
  }).join("");
  root.innerHTML = `
    <div class="modal-bg" onclick="if(event.target===this) closeModal()">
      <div class="modal" style="width:440px;">
        <h3 style="color:var(--warn);">Program tamamlandı ama ${r.failed} yer yerleştirilemedi</h3>
        <ul style="max-height:340px;overflow:auto;padding-left:18px;">${items}</ul>
        <div class="row"><button class="btn" onclick="closeModal()">Kapat</button></div>
      </div>
    </div>`;
}
function viewDersDoluluk() {
  const rows = [];
  S.classes.filter(c => c.id !== "cl-idari" && !c.id.startsWith("isletme-") && !c.excludeFromDistribution).forEach(cls => {
    cls.assignments.forEach(a => {
      const course = courseById(a.courseId);
      if (!course || course.name === "Rehberlik") return;
      const gerekli = a.teacherCount || 1;
      const havuz = (a.eligibleTeacherIds || []).length;
      const yerlesenIds = new Set();
      Object.values(S.schedule).forEach(c2 => { if (c2.classId === cls.id && c2.assignmentId === a.id) (c2.teacherIds || []).forEach(id => yerlesenIds.add(id)); });
      const yerlesen = yerlesenIds.size;
      let durum, pillClass;
      if (yerlesen === 0) { durum = "Henüz yerleşmedi"; pillClass = "warn"; }
      else if (yerlesen < gerekli) { durum = `Eksik (${yerlesen}/${gerekli})`; pillClass = "warn"; }
      else if (yerlesen > gerekli) {
        const kilitli = isAssignmentLocked(cls.id, a.id);
        durum = `Fazla (${yerlesen}/${gerekli})` + (kilitli ? ' — kilitli, önce kilidi kaldırıp yeniden dağıtmanız gerekir' : ' — "Programı Yenile" ile düzelir');
        pillClass = "info";
      } else { durum = "Tamam"; pillClass = "ok"; }
      rows.push({ sinif: cls.name, ders: course.name, gerekli, havuz, yerlesen, durum, pillClass, potansiyel: havuz > gerekli });
    });
  });
  rows.sort((a, b) => { const rank = r => r.pillClass === "warn" ? 0 : (r.pillClass === "info" || r.potansiyel ? 1 : 2); return rank(a) - rank(b); });
  const body = rows.map(r => `<tr>
    <td>${escHtml(r.sinif)}</td><td>${escHtml(r.ders)}</td>
    <td style="text-align:center;">${r.gerekli}</td><td style="text-align:center;">${r.havuz}</td><td style="text-align:center;">${r.yerlesen}</td>
    <td><span class="pill ${r.pillClass}">${r.durum}</span>${r.potansiyel ? ' <span class="pill info">+ havuzda yer var</span>' : ''}</td>
  </tr>`).join("") || `<tr><td colspan="6" class="small">Henüz ders ataması yok.</td></tr>`;
  return `
  <div class="card no-print">
    <h2>Ders Doluluk</h2>
    <p class="small">Her dersin kaç öğretmen gerektirdiği (<b>Gerekli</b>), havuzda kaç öğretmenin bu derse uygun olduğu (<b>Havuz</b>) ve şu an fiilen kaç öğretmenin yerleştiği (<b>Yerleşen</b>) özetlenir.</p>
    <table><tr><th>Sınıf</th><th>Ders</th><th>Gerekli</th><th>Havuz</th><th>Yerleşen</th><th>Durum</th></tr>${body}</table>
  </div>`;
}
function viewProgramlar() {
  if (activeProgramlarOgretmenId !== "__ALL__" && !S.teachers.some(t => t.id === activeProgramlarOgretmenId)) activeProgramlarOgretmenId = "__ALL__";
  const hoursSummary = S.teachers.map(t => {
    const h = teacherTotalHours(t.id);
    const dersH = teacherDersLoad(t.id);
    const mode = t.hoursMode || "min";
    const target = t.hoursTarget;
    let ok;
    if (mode === "exact") ok = (dersH === target);
    else ok = (typeof target !== "number") || (dersH >= target);
    return `<span class="pill ${ok ? 'ok' : 'warn'}" style="margin-right:6px;">${escHtml(t.name)}: ${h} sa</span>`;
  }).join("");
  const secilenOgretmen = teacherById(activeProgramlarOgretmenId);
  const gosterilecekOgretmenler = secilenOgretmen ? [secilenOgretmen] : S.teachers;
  const secenekler = [{ value: "__ALL__", label: "Tümü (" + S.teachers.length + " öğretmen)" }].concat(S.teachers.map(t => ({ value: t.id, label: t.name })));
  const body = gosterilecekOgretmenler.map((t, i) => `<div class="card sched-print-page${i > 0 ? ' print-page-break' : ''}">${renderEditableTeacherGrid(t.id)}</div>`).join('<hr class="no-print" style="margin:22px 0;border:none;border-top:1px solid var(--line);">');
  const dosyaAdi = secilenOgretmen ? "Öğretmen Programı - " + secilenOgretmen.name : "Öğretmen Programları";
  const teacherRows = S.teachers.map(t => {
    const hrs = teacherTotalHours(t.id);
    const koordH = teacherCoordHours(t.id);
    const idariH = teacherIdariSaat(t.id);
    const rehberlikH = teacherRehberlikSaat(t.id);
    const dersH = teacherDersLoad(t.id);
    const mode = t.hoursMode || "min";
    const target = t.hoursTarget;
    let ok;
    if (mode === "exact") ok = (dersH === target);
    else ok = (typeof target !== "number") || (dersH >= target);
    const modeLabel = mode === "exact" ? "tam " + target + " saat hedefi" : (typeof target === "number" ? "en az " + target + " saat" : "hedef yok");
    const nedenMetni = !ok ? diagnoseTeacherShortfall(t.id) : "";
    return `<tr><td>${escHtml(t.name)}</td><td>${dersH}</td><td>${koordH}</td><td>${idariH}</td><td>${rehberlikH}</td><td><b>${hrs}</b></td><td>${modeLabel}</td><td><span class="pill ${ok ? 'ok' : 'warn'}" ${nedenMetni ? `title="${escHtml(nedenMetni)}"` : ''}>${ok ? 'Uygun' : 'Hedefte değil'}</span>${nedenMetni ? `<div class="small" style="margin-top:2px;color:var(--ink-soft);">${escHtml(nedenMetni)}</div>` : ''}</td></tr>`;
  }).join("");
  const fairnessHoursNow = S.teachers.filter(t => t.hoursMode !== "exact").map(t => teacherTotalHours(t.id));
  const spreadNow = fairnessHoursNow.length ? Math.max(...fairnessHoursNow) - Math.min(...fairnessHoursNow) : 0;
  return `
  <div class="card no-print">
    <h2>Programlar</h2>
    ${programSeciciWidget()}
    <p class="small">Sistem tek denemeyle yetinmiyor — onlarca farklı sıralama/kombinasyon deneyip <b>en az boşta ders bırakan, en dengeli saat dağıtan</b> sonucu seçiyor. Bu birkaç saniye sürebilir. Koordinatörlük saatleri de bu dağıtıma dahildir — bkz. <b>Koordinatörlük</b> sekmesi.</p>
    <p class="small"><b>"Programı Yenile"</b> dersliği/atölyeyi de AYNI ANDA, ayrı bir adım gerekmeden otomatik atar — ders adında geçen anahtar kelimeyle eşleşen mekan öncelikli denenir, aynı mekan aynı saatte iki derse asla verilmez. ("Sınıflar ve Ders Atama"daki Mekan/Atölye kutucuklarından bir dersi ELLE belirli bir mekana sabitlerseniz, o seçime dokunulmaz.) Sonucu <b>Derslik Dağılım Çizelgesi</b>'nden görüp yazdırabilirsiniz.</p>
    <div class="row" style="max-width:620px"><button class="btn primary" onclick="refreshProgram()">Programı Yenile (baştan farklı kombinasyonla dağıt)</button>
    <button class="btn danger" onclick="resetAll()">Tüm Dağıtımı Sıfırla</button></div>
    <p class="small" style="margin-top:14px;">Boş bir hücreye tıklayın: ders ekleyin ya da o saati boşta kilitleyin. Dolu bir hücreye tıklayın: dersi kilitleyin ya da kaldırın. Bir öğretmenin programında birden fazla hücrede aynı anda işlem yapmak için o öğretmenin başlığındaki <b>Çoklu Seçim</b>'i açın: ardışık olmayan saatleri tek tek tıklayarak seçime ekleyip <b>Uygula</b> ile toplu işleyin, ya da basılı tutup sürükleyerek bitişik bir aralığı tek hamlede seçin.</p>
    <div style="margin-bottom:10px;">${hoursSummary}</div>
    <div class="row" style="flex-wrap:wrap;margin-bottom:6px;">
      <span class="small" style="align-self:center;font-weight:600;">Ekranda göster:</span>
      ${sekmeDropdown("programlar-ogretmen", secenekler, activeProgramlarOgretmenId, "selectProgramlarOgretmen('{v}')")}
    </div>
  </div>
  <div class="card no-print">
    <h2>Öğretmen Haftalık Saat Kontrolü (Genel Toplam, adalet hedefi: en fazla 2 saat fark)</h2>
    <p class="small">"Ders Saati" SADECE gerçek sınıflara anlatılan dersleri sayar — Koordinatörlük, idari/şeflik ve Rehberlik ayrı sütunlarda gösterilip Genel Toplam'a eklenir. Esnek (sabit hedefi olmayan) öğretmenler arasında en yüksek ile en düşük Genel Toplam arasındaki fark şu an: <b>${spreadNow} saat</b> ${spreadNow <= 2 ? '(uygun)' : '(hedefin üzerinde)'}${spreadNow > 2 ? `<br><span style="color:var(--warn);">${escHtml(diagnoseSpreadBlock())}</span>` : ''}</p>
    <table><tr><th>Öğretmen</th><th>Ders Saati (fiili)</th><th>Koordinatörlük Saati</th><th>İdari/Şeflik Saati</th><th>Rehberlik Saati</th><th>Genel Toplam</th><th>Hedef</th><th>Durum</th></tr>${teacherRows}</table>
  </div>
  <div class="card no-print">${belgeAracCubugu(dosyaAdi, true, "indirProgramlarScheduleExcel")}</div>
  <div class="print-area">${body}</div>`;
}
function toggleMultiSelectFor(teacherId) {
  if (multiSelectMode && activeTeacherId === teacherId) multiSelectMode = false;
  else { activeTeacherId = teacherId; multiSelectMode = true; }
  selectedTeacherCells.clear();
  renderMain();
}
function renderEditableTeacherGrid(teacherId) {
  const t = teacherById(teacherId);
  if (!t) return `<p class="small">Öğretmen seçin.</p>`;
  const grid = teacherWeeklySchedule(teacherId);
  const legend = Object.keys(GRADE_COLORS).map(grade =>
    `<span style="display:inline-flex;align-items:center;gap:5px;margin-right:12px;font-size:11.5px;">
      <span class="grade-swatch grade-cell-${grade}"></span>${GRADE_COLORS[grade].label}
    </span>`
  ).join("");
  const gridMultiSelect = multiSelectMode && activeTeacherId === teacherId;
  let html = `<div class="no-print" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
    <h2 style="margin:0;">${escHtml(t.name)} Haftalık Programı</h2>
    <div style="display:flex;gap:6px;align-items:center;">
      <button class="btn ${gridMultiSelect ? 'primary' : ''}" style="padding:4px 9px;font-size:11px;" onclick="toggleMultiSelectFor('${teacherId}')">${gridMultiSelect ? '✓ Çoklu Seçim Açık' : 'Çoklu Seçim'}</button>
      ${gridMultiSelect && selectedTeacherCells.size > 0 ? `<button class="btn primary" style="padding:4px 9px;font-size:11px;" onclick="applySelectedCells('${teacherId}')">Uygula (${selectedTeacherCells.size})</button><button class="btn" style="padding:4px 9px;font-size:11px;" onclick="clearSelection()">Seçimi Temizle</button>` : ``}
    </div>
  </div>
  <div class="print-only" style="text-align:center;margin-bottom:22px;">
    <div style="font-size:24px;font-weight:700;letter-spacing:.3px;">${escHtml(t.name.toLocaleUpperCase("tr-TR"))}</div>
    <div style="font-size:14px;color:#333;margin-top:10px;">Haftalık Ders Programı</div>
  </div>
  <div class="no-print" style="margin:8px 0 10px;">${legend}</div>`;
  html += `<table class="sched-table"><tr><th>Saat</th>${DAYS.map(d => `<th>${d}</th>`).join("")}</tr>`;
  for (let h = 0; h < S.hoursPerDay; h++) {
    html += `<tr><td class="small" style="text-align:center;">${h + 1}</td>`;
    DAYS.forEach((d, day) => {
      const cell = grid[day + "_" + h];
      const blocked = S.teacherBlockedSlots[teacherBlockKey(teacherId, day, h)];
      const selKey = day + "_" + h;
      const selected = gridMultiSelect && selectedTeacherCells.has(selKey);
      const selStyle = selected ? "outline:2px solid var(--navy);outline-offset:-2px;" : "";
      const eventAttrs = gridMultiSelect
        ? `onmousedown="startCellDrag(event,${day},${h})" onmouseenter="continueCellDrag(${day},${h})" ondragstart="return false"`
        : `onclick="openTeacherCellModal('${teacherId}',${day},${h})"`;
      if (cell) {
        const course = courseById(cell.courseId);
        const cls = classById(cell.classId);
        const isKoord = cell.courseId === KOORD_COURSE_ID;
        const gradeCls = isKoord ? "grade-cell-koord" : "grade-cell-" + (cls ? cls.grade : 0);
        const odaAdlari = (cell.roomIds || []).map(rid => { const r = roomById(rid); return r ? r.name : null; }).filter(Boolean);
        html += `<td><div class="sched-cell filled ${gradeCls}" style="${selStyle}" ${eventAttrs}>
          <div class="c1">${isKoord ? 'Koordinatörlük' : (course ? escHtml(course.name) : '?')}${cell.locked ? ' 🔒' : ''}</div>
          <div class="c2">${isKoord ? escHtml(cell.isletme || 'İşletme belirlenmedi') : (cls ? escHtml(cls.name) : '')}</div>
          ${odaAdlari.length ? `<div class="c2" style="font-size:9.5px;opacity:.75;">${escHtml(odaAdlari.join(", "))}</div>` : ''}
        </div></td>`;
      } else if (blocked) {
        html += `<td><div class="sched-cell" style="background:var(--panel-3);${selStyle}" ${eventAttrs}>
          <div class="c2" style="text-align:center;">Kilitli · Boş</div>
        </div></td>`;
      } else {
        html += `<td><div class="sched-cell" style="${selStyle}" ${eventAttrs}></div></td>`;
      }
    });
    html += "</tr>";
  }
  html += `</table>`;
  return html;
}
function toggleMultiSelect() { multiSelectMode = !multiSelectMode; selectedTeacherCells.clear(); renderMain(); }
function clearSelection() { selectedTeacherCells.clear(); renderMain(); }
let isDragging = false;
let dragAnchorKey = null;
let dragMoved = false;
let dragAdding = true;
function startCellDrag(e, day, hour) {
  if (e && e.preventDefault) e.preventDefault();
  isDragging = true;
  dragMoved = false;
  dragAnchorKey = day + "_" + hour;
  dragAdding = !selectedTeacherCells.has(dragAnchorKey);
}
function continueCellDrag(day, hour) {
  if (!isDragging) return;
  dragMoved = true;
  const key = day + "_" + hour;
  if (dragAdding) { selectedTeacherCells.add(dragAnchorKey); selectedTeacherCells.add(key); }
  else { selectedTeacherCells.delete(dragAnchorKey); selectedTeacherCells.delete(key); }
  renderMain();
}
function endCellDrag() {
  if (!isDragging) return;
  isDragging = false;
  if (!multiSelectMode) { dragAnchorKey = null; return; }
  if (!dragMoved) {
    if (dragAdding) selectedTeacherCells.add(dragAnchorKey); else selectedTeacherCells.delete(dragAnchorKey);
    dragAnchorKey = null;
    renderMain();
    return;
  }
  dragAnchorKey = null;
  if (selectedTeacherCells.size === 0) return;
  openBulkActionModal(activeTeacherId);
}
function applySelectedCells(teacherId) {
  if (selectedTeacherCells.size === 0) return;
  openBulkActionModal(teacherId);
}
function selectedDayHours() {
  return Array.from(selectedTeacherCells).map(k => { const [day, hour] = k.split("_").map(Number); return { day, hour }; });
}
function bulkBlockEmpty(teacherId) {
  selectedDayHours().forEach(({ day, hour }) => {
    const cell = findTeacherCell(teacherId, day, hour);
    if (cell) return;
    S.teacherBlockedSlots[teacherBlockKey(teacherId, day, hour)] = true;
  });
  selectedTeacherCells.clear();
  save(); renderMain();
}
function bulkUnblock(teacherId) {
  selectedDayHours().forEach(({ day, hour }) => { delete S.teacherBlockedSlots[teacherBlockKey(teacherId, day, hour)]; });
  selectedTeacherCells.clear();
  save(); renderMain();
}
function bulkLockFilled(teacherId) {
  selectedDayHours().forEach(({ day, hour }) => { const cell = findTeacherCell(teacherId, day, hour); if (cell) cell.locked = true; });
  selectedTeacherCells.clear();
  save(); renderMain();
}
function bulkUnlockFilled(teacherId) {
  selectedDayHours().forEach(({ day, hour }) => { const cell = findTeacherCell(teacherId, day, hour); if (cell) cell.locked = false; });
  selectedTeacherCells.clear();
  save(); renderMain();
}
function bulkRemoveFilled(teacherId) {
  if (!confirm("Seçili dolu hücrelerdeki dersler kaldırılsın mı?")) return;
  selectedDayHours().forEach(({ day, hour }) => { const cell = findTeacherCell(teacherId, day, hour); if (cell) delete S.schedule[scheduleKey(cell.classId, day, hour)]; });
  selectedTeacherCells.clear();
  save(); renderMain();
}
function bulkAddCourseToSelected(teacherId) {
  const sel = document.getElementById('bulk-assignment');
  if (!sel || !sel.value) { alert("Geçerli bir ders seçin."); return; }
  const [classId, assignmentId] = sel.value.split("|");
  const cls = classById(classId);
  const a = cls.assignments.find(x => x.id === assignmentId);
  if (!a) { alert("Geçerli bir ders seçin."); return; }
  let placed = 0;
  const skipped = [];
  selectedDayHours().forEach(({ day, hour }) => {
    if (findTeacherCell(teacherId, day, hour)) { skipped.push(`${DAYS[day]} ${hour + 1}. saat (dolu)`); return; }
    if (S.teacherBlockedSlots[teacherBlockKey(teacherId, day, hour)]) { skipped.push(`${DAYS[day]} ${hour + 1}. saat (kilitli-boş)`); return; }
    if (!isClassFree(classId, day, hour)) { skipped.push(`${DAYS[day]} ${hour + 1}. saat (sınıfın başka dersi var)`); return; }
    const key = scheduleWriteKey(classId, a.id, day, hour);
    if (!areRoomsFree(a.roomIds, day, hour, key)) { skipped.push(`${DAYS[day]} ${hour + 1}. saat (mekan dolu)`); return; }
    S.schedule[key] = { day, hour, classId, assignmentId: a.id, courseId: a.courseId, teacherIds: [teacherId], roomIds: (a.roomIds || []).slice() };
    placed++;
  });
  selectedTeacherCells.clear();
  save(); closeModal(); renderMain();
  if (skipped.length > 0) alert(`${placed} hücreye eklendi. ${skipped.length} hücre atlandı:\n` + skipped.join("\n"));
}
function eligibleOpenAssignmentsForTeacher(teacherId) {
  const list = [];
  S.classes.forEach(cls => {
    cls.assignments.forEach(a => {
      if (!(a.eligibleTeacherIds || []).includes(teacherId)) return;
      const course = courseById(a.courseId);
      if (!course) return;
      const placed = Object.values(S.schedule).filter(c => c.classId === cls.id && c.assignmentId === a.id).length;
      if (placed >= course.hours) return;
      list.push({ cls, assignment: a, course });
    });
  });
  return list;
}
function openBulkActionModal(teacherId) {
  const t = teacherById(teacherId);
  const cells = selectedDayHours();
  const emptyCells = cells.filter(({ day, hour }) => !findTeacherCell(teacherId, day, hour) && !S.teacherBlockedSlots[teacherBlockKey(teacherId, day, hour)]);
  const filledCells = cells.filter(({ day, hour }) => !!findTeacherCell(teacherId, day, hour));
  const blockedCells = cells.filter(({ day, hour }) => !!S.teacherBlockedSlots[teacherBlockKey(teacherId, day, hour)]);
  const openList = eligibleOpenAssignmentsForTeacher(teacherId);
  const courseOptions = openList.map(({ cls, assignment, course }) => `<option value="${cls.id}|${assignment.id}">${escHtml(cls.name)} — ${escHtml(course.name)}</option>`).join("");
  const root = document.getElementById("modal-root");
  root.innerHTML = `
    <div class="modal-bg" onclick="if(event.target===this){ closeModal(); }">
      <div class="modal" style="width:420px;">
        <h3>${escHtml(t.name)} · ${cells.length} hücre seçili</h3>
        <p class="small">Boş: ${emptyCells.length} · Dolu: ${filledCells.length} · Kilitli-boş: ${blockedCells.length}</p>
        ${emptyCells.length > 0 ? `
        <div style="border-top:1px solid var(--line);padding-top:8px;margin-top:8px;">
          <label>Seçili boş hücrelere ders ekle (${emptyCells.length} hücre)</label>
          <select id="bulk-assignment" style="width:100%">${courseOptions || '<option value="">Bu öğretmen için açık ders yok</option>'}</select>
          <div class="row"><button class="btn primary" onclick="bulkAddCourseToSelected('${teacherId}')">Seçili Boşlara Ekle</button></div>
          <div class="row"><button class="btn" onclick="bulkBlockEmpty('${teacherId}'); closeModal();">Seçili Boşları Kilitle</button></div>
        </div>` : ``}
        ${blockedCells.length > 0 ? `
        <div style="border-top:1px solid var(--line);padding-top:8px;margin-top:8px;">
          <div class="row"><button class="btn" onclick="bulkUnblock('${teacherId}'); closeModal();">Kilitli-Boşların Kilidini Kaldır (${blockedCells.length})</button></div>
        </div>` : ``}
        ${filledCells.length > 0 ? `
        <div style="border-top:1px solid var(--line);padding-top:8px;margin-top:8px;">
          <div class="row"><button class="btn" onclick="bulkLockFilled('${teacherId}'); closeModal();">Dolu Olanları Kilitle (${filledCells.length})</button></div>
          <div class="row"><button class="btn" onclick="bulkUnlockFilled('${teacherId}'); closeModal();">Dolu Olanların Kilidini Kaldır</button></div>
          <div class="row"><button class="btn danger" onclick="bulkRemoveFilled('${teacherId}'); closeModal();">Dolu Olanları Kaldır</button></div>
        </div>` : ``}
        <div class="row"><button class="btn" onclick="closeModal()">Kapat (seçim kalsın)</button></div>
      </div>
    </div>`;
}
function openTeacherCellModal(teacherId, day, hour) {
  const t = teacherById(teacherId);
  const bKey = teacherBlockKey(teacherId, day, hour);
  const cell = findTeacherCell(teacherId, day, hour);
  const blocked = S.teacherBlockedSlots[bKey];
  const root = document.getElementById("modal-root");
  if (cell && cell.courseId === KOORD_COURSE_ID) {
    const isletmeDuzenleHtml = S.isletmeler.length ? `
          <div style="border-top:1px solid var(--line);padding-top:8px;margin-top:8px;">
            <label>${cell.isletme ? "İşletmeyi değiştir" : "İşletmeyi belirle"}</label>
            <select id="tgrid-isletme-duzenle" style="width:100%">
              <option value="">İşletme seçin</option>
              ${S.isletmeler.map(isl => `<option value="${isl.id}">${escHtml(isl.name)}</option>`).join("")}
            </select>
            <div class="row"><button class="btn primary" onclick="teacherGridSetKoordIsletme('${cell.classId}','${cell.assignmentId}')">Kaydet</button></div>
          </div>` : ``;
    root.innerHTML = `
      <div class="modal-bg" onclick="if(event.target===this) closeModal()">
        <div class="modal">
          <h3>${escHtml(t.name)} · ${DAYS[day]} · ${hour + 1}. saat</h3>
          <p class="small"><b>Koordinatörlük</b> — ${escHtml(cell.isletme || 'işletme belirlenmedi')}</p>
          ${isletmeDuzenleHtml}
          <div class="row">
            ${cell.locked
              ? `<button class="btn" onclick="teacherGridToggleKoordLock('${cell.classId}','${cell.assignmentId}')">Kilidi Kaldır</button>`
              : `<button class="btn" onclick="teacherGridToggleKoordLock('${cell.classId}','${cell.assignmentId}')">Kilitle</button>`}
            <button class="btn danger" onclick="teacherGridRemoveCell('${cell.classId}',${day},${hour},'${cell.assignmentId}')">Kaldır</button>
          </div>
          <div class="row"><button class="btn" onclick="closeModal()">Kapat</button></div>
        </div>
      </div>`;
    return;
  }
  if (cell) {
    const course = courseById(cell.courseId);
    const cls = classById(cell.classId);
    root.innerHTML = `
      <div class="modal-bg" onclick="if(event.target===this) closeModal()">
        <div class="modal">
          <h3>${escHtml(t.name)} · ${DAYS[day]} · ${hour + 1}. saat</h3>
          <p class="small"><b>${course ? escHtml(course.name) : '?'}</b> — ${cls ? escHtml(cls.name) : '?'}<br>${cell.teacherIds.map(id => { const tt = teacherById(id); return tt ? escHtml(tt.name) : '?'; }).join(", ")}</p>
          <div class="row">
            ${cell.locked
              ? `<button class="btn" onclick="unlockAssignment('${cell.classId}','${cell.assignmentId}'); closeModal();">Kilidi Kaldır</button>`
              : `<button class="btn" onclick="lockAssignment('${cell.classId}','${cell.assignmentId}'); closeModal();">Kilitle</button>`}
            <button class="btn danger" onclick="teacherGridRemoveCell('${cell.classId}',${day},${hour},'${cell.assignmentId}')">Kaldır</button>
          </div>
          <div class="row"><button class="btn" onclick="closeModal()">Kapat</button></div>
        </div>
      </div>`;
    return;
  }
  if (blocked) {
    root.innerHTML = `
      <div class="modal-bg" onclick="if(event.target===this) closeModal()">
        <div class="modal">
          <h3>${escHtml(t.name)} · ${DAYS[day]} · ${hour + 1}. saat</h3>
          <p class="small">Bu saat şu anda <b>boşta kilitli</b> — dağıtım bu saate ${escHtml(t.name)} için hiç ders koymaz.</p>
          <div class="row"><button class="btn primary" onclick="teacherUnblockSlot('${teacherId}',${day},${hour})">Kilidi Kaldır</button></div>
          <div class="row"><button class="btn" onclick="closeModal()">Kapat</button></div>
        </div>
      </div>`;
    return;
  }
  const openList = eligibleOpenAssignmentsForTeacher(teacherId);
  const options = openList.map(({ cls, assignment, course }) => `<option value="${cls.id}|${assignment.id}">${escHtml(cls.name)} — ${escHtml(course.name)}</option>`).join("");
  const maxKoordSaat = S.hoursPerDay - hour;
  const isletmeOptions = S.isletmeler.map(isl => `<option value="${isl.id}">${escHtml(isl.name)}</option>`).join("");
  root.innerHTML = `
    <div class="modal-bg" onclick="if(event.target===this) closeModal()">
      <div class="modal">
        <h3>${escHtml(t.name)} · ${DAYS[day]} · ${hour + 1}. saat (boş)</h3>
        <label>Buraya ders ekle</label>
        <select id="tgrid-assignment" style="width:100%" onchange="renderTeacherGridPicker('${teacherId}',${day},${hour})">${options || '<option value="">Bu öğretmen için açık ders yok</option>'}</select>
        <div id="tgrid-teacher-picker"></div>
        <div class="row"><button class="btn primary" onclick="teacherGridAddCell('${teacherId}',${day},${hour})">Ekle</button></div>
        <div style="border-top:1px solid var(--line);padding-top:8px;margin-top:8px;">
          <label>Buraya koordinatörlük (işletme ziyareti) ekle</label>
          <select id="tgrid-isletme" style="width:100%">
            <option value="">İşletme seçin (henüz belli değilse boş bırakın)</option>
            ${isletmeOptions}
          </select>
          <label class="small" style="display:flex;align-items:center;gap:4px;margin-top:6px;">Kaç saat:
            <input type="number" id="tgrid-koord-saat" min="1" max="${maxKoordSaat}" value="${Math.min(KOORD_BLOCK_LEN, maxKoordSaat)}" style="width:60px">
          </label>
          <div class="row"><button class="btn primary" onclick="teacherGridAddKoordCell('${teacherId}',${day},${hour})">Koordinatörlük Ekle</button></div>
        </div>
        <div class="row"><button class="btn danger" onclick="teacherBlockSlot('${teacherId}',${day},${hour})">Bu saati boşta kilitle</button></div>
        <div class="row"><button class="btn" onclick="closeModal()">Kapat</button></div>
      </div>
    </div>`;
  renderTeacherGridPicker(teacherId, day, hour);
}
function teacherGridAddKoordCell(teacherId, day, hour) {
  const sel = document.getElementById("tgrid-isletme");
  const saatInput = document.getElementById("tgrid-koord-saat");
  let saat = parseInt(saatInput ? saatInput.value : "", 10);
  if (!Number.isFinite(saat) || saat < 1) saat = 1;
  const isletmeId = sel ? sel.value : "";
  const result = addManualKoordCell(teacherId, isletmeId, day, hour, saat);
  if (!result.ok) { alert(result.error); return; }
  save(); closeModal(); renderMain();
  if (result.isletmeBelirsiz) alert("Koordinatörlük eklendi — işletme seçilmedi, sadece \"Koordinatörlük\" olarak görünecek. İşletme belli olunca bu hücreyi tekrar açıp düzenleyebilirsiniz.");
}
function teacherGridSetKoordIsletme(classId, assignmentId) {
  const sel = document.getElementById("tgrid-isletme-duzenle");
  if (!sel || !sel.value) { alert("Bir işletme seçin."); return; }
  const isl = isletmeById(sel.value);
  if (!isl) { alert("İşletme bulunamadı."); return; }
  const eskiHucreler = Object.entries(S.schedule).filter(([, c]) => c.classId === classId && c.assignmentId === assignmentId);
  if (eskiHucreler.length === 0) { alert("Hücre bulunamadı."); return; }
  const yeniClassId = "isletme-" + isl.id;
  if (yeniClassId !== classId) {
    for (const [, c] of eskiHucreler) { if (!isClassFree(yeniClassId, c.day, c.hour)) { alert(`${DAYS[c.day]} · ${c.hour + 1}. saat "${isl.name}" işletmesinde zaten dolu.`); return; } }
  }
  if (!classById(yeniClassId)) {
    S.classes.push({ id: yeniClassId, name: isl.name, grade: 0, excludeFromDistribution: true, assignments: [] });
  }
  eskiHucreler.forEach(([k, c]) => {
    delete S.schedule[k];
    S.schedule[scheduleKey(yeniClassId, c.day, c.hour)] = Object.assign({}, c, { classId: yeniClassId, isletme: isl.name });
  });
  save(); closeModal(); renderMain();
}
function teacherGridToggleKoordLock(classId, assignmentId) {
  const hucreler = Object.values(S.schedule).filter(c => c.classId === classId && c.assignmentId === assignmentId);
  if (hucreler.length === 0) return;
  const yeniDurum = !hucreler[0].locked;
  hucreler.forEach(c => { c.locked = yeniDurum; });
  save(); closeModal(); renderMain();
}
function renderTeacherGridPicker(teacherId, day, hour) {
  const sel = document.getElementById("tgrid-assignment");
  const el = document.getElementById("tgrid-teacher-picker");
  if (!sel || !el) return;
  if (!sel.value) { el.innerHTML = ""; return; }
  const [classId, assignmentId] = sel.value.split("|");
  const cls = classById(classId);
  const a = cls.assignments.find(x => x.id === assignmentId);
  if (!a) return;
  const checks = (a.eligibleTeacherIds || []).map(tid => {
    const t = teacherById(tid);
    const free = (tid === teacherId) ? true : isTeacherFreeAt(tid, day, hour);
    const checked = (tid === teacherId);
    return `<label style="display:block;font-size:12px;margin:4px 0;${free ? '' : 'color:var(--warn);'}">
      <input type="checkbox" class="tgrid-t-check" value="${tid}" ${checked ? 'checked' : ''} ${(tid === teacherId || !free) ? 'disabled' : ''}> ${t ? escHtml(t.name) : '?'} ${free ? '' : ' (müsait değil)'}
    </label>`;
  }).join("") || '<p class="small">Havuzda öğretmen yok.</p>';
  el.innerHTML = `<label>Kim girecek (gerekli: ${a.teacherCount || 0})</label>${checks}<input type="hidden" id="tgrid-fixed-teacher" value="${teacherId}">`;
}
function teacherGridAddCell(teacherId, day, hour) {
  const sel = document.getElementById("tgrid-assignment");
  if (!sel || !sel.value) { alert("Geçerli bir ders seçin."); return; }
  const [classId, assignmentId] = sel.value.split("|");
  const cls = classById(classId);
  const a = cls.assignments.find(x => x.id === assignmentId);
  if (!a) { alert("Geçerli bir ders seçin."); return; }
  const checked = Array.from(document.querySelectorAll(".tgrid-t-check:checked")).map(el => el.value);
  if (!checked.includes(teacherId)) checked.push(teacherId);
  const key = scheduleWriteKey(classId, a.id, day, hour);
  if (!isClassFree(classId, day, hour)) { alert("Bu saatte sınıfın başka bir dersi var."); return; }
  if (!areRoomsFree(a.roomIds, day, hour, key)) { alert("Bu saatte seçili mekan(lar)dan biri kullanılıyor."); return; }
  S.schedule[key] = { day, hour, classId, assignmentId: a.id, courseId: a.courseId, teacherIds: checked, roomIds: (a.roomIds || []).slice(), locked: true };
  save(); closeModal(); renderMain();
}
function teacherGridRemoveCell(classId, day, hour, assignmentId) {
  delete S.schedule[scheduleWriteKey(classId, assignmentId, day, hour)];
  save(); closeModal(); renderMain();
}
function teacherBlockSlot(teacherId, day, hour) { S.teacherBlockedSlots[teacherBlockKey(teacherId, day, hour)] = true; save(); closeModal(); renderMain(); }
function teacherUnblockSlot(teacherId, day, hour) { delete S.teacherBlockedSlots[teacherBlockKey(teacherId, day, hour)]; save(); closeModal(); renderMain(); }

/* ---- Ders Dağılım Çizelgesi (öğretmen × gün × saat ızgarası) ---- */
let dersDagitimKaynakProgramId = null;
function setDersDagitimKaynak(id) { dersDagitimKaynakProgramId = id || null; renderMain(); }
function viewDersDagitimCizelgesi() {
  const programlar = S.schedulePrograms || [];
  const seciliProgram = dersDagitimKaynakProgramId ? programlar.find(p => p.id === dersDagitimKaynakProgramId) : null;
  if (dersDagitimKaynakProgramId && !seciliProgram) dersDagitimKaynakProgramId = null;
  const kaynakSeciciHtml = `<div class="no-print" style="margin:10px 0;">
    <label class="small" style="display:block;margin-bottom:4px;">Hangi programdan oluşturulsun?</label>
    <select onchange="setDersDagitimKaynak(this.value)" style="max-width:420px;">
      ${programlar.map(p => {
        const aktifMi = p.id === S.activeScheduleProgramId;
        const seciliMi = seciliProgram ? seciliProgram.id === p.id : aktifMi;
        return `<option value="${p.id}" ${seciliMi ? "selected" : ""}>${escHtml(p.name)}${aktifMi ? " (Aktif)" : ""}</option>`;
      }).join("")}
    </select>
    ${seciliProgram && seciliProgram.id !== S.activeScheduleProgramId ? `<p class="small" style="margin-top:4px;">"${escHtml(seciliProgram.name)}" adlı programdan gösteriliyor — çalışma alanınız değişmedi.</p>` : ""}
  </div>`;
  const gercekSchedule = S.schedule;
  if (seciliProgram && seciliProgram.id !== S.activeScheduleProgramId) S.schedule = JSON.parse(JSON.stringify(seciliProgram.schedule || {}));
  try { return gercekDersDagitimCizelgesiHtml(kaynakSeciciHtml); }
  finally { S.schedule = gercekSchedule; }
}
function gercekDersDagitimCizelgesiHtml(kaynakSeciciHtml) {
  const teachers = S.teachers;
  const grids = teachers.map(t => teacherWeeklySchedule(t.id));
  function hucreIcerik(cell) {
    if (!cell) return "";
    const isKoord = cell.courseId === KOORD_COURSE_ID;
    const isIdari = cell.classId === "cl-idari";
    const course = courseById(cell.courseId);
    let satir1, satir2;
    if (isKoord) { satir1 = "Koordinatörlük"; satir2 = cell.isletme || "İşletme belirlenmedi"; }
    else if (isIdari) { satir1 = course ? course.name : "İdari Görev"; satir2 = "İdari Görev"; }
    else { const cls = classById(cell.classId); satir1 = course ? course.name : "?"; satir2 = cls ? cls.name : ""; }
    return `<div class="ddc-c1">${escHtml(satir1)}</div><div class="ddc-c2">${escHtml(satir2)}</div>`;
  }
  const toplamKolon = 2 + teachers.length;
  let gridRows = "";
  for (let day = 0; day < DAYS.length; day++) {
    let gunSatirlari = "";
    for (let h = 0; h < S.hoursPerDay; h++) {
      const gunHucresi = h === 0 ? `<td rowspan="${S.hoursPerDay}" class="ddc-gun">${escHtml(DAYS[day])}</td>` : "";
      const teacherHucreleri = grids.map(g => `<td>${hucreIcerik(g[day + "_" + h])}</td>`).join("");
      gunSatirlari += `<tr>${gunHucresi}<td class="ddc-saat">${h + 1}</td>${teacherHucreleri}</tr>`;
    }
    const ayracSatiri = day < DAYS.length - 1 ? `<tr class="ddc-ayrac"><td colspan="${toplamKolon}"></td></tr>` : "";
    gridRows += `<tbody class="ddc-gun-blok">${gunSatirlari}${ayracSatiri}</tbody>`;
  }
  const dersRow = teachers.map(t => `<td>${teacherDersLoad(t.id)}</td>`).join("");
  const koordRow = teachers.map(t => `<td>${teacherCoordHours(t.id)}</td>`).join("");
  const idariRow = teachers.map(t => `<td>${teacherIdariSaat(t.id)}</td>`).join("");
  const rehberlikRow = teachers.map(t => `<td>${teacherRehberlikSaat(t.id)}</td>`).join("");
  const toplamRow = teachers.map(t => `<td>${teacherTotalHours(t.id)}</td>`).join("");
  const sabitKolonSayisi = 2;
  const teacherGenislik = (89 / Math.max(teachers.length, 1)).toFixed(2);
  const colgroup = `<colgroup><col style="width:6%"><col style="width:5%">${teachers.map(() => `<col style="width:${teacherGenislik}%">`).join("")}</colgroup>`;
  const baslikSatiri = `<tr><th colspan="${sabitKolonSayisi}">Gün / Saat</th>${teachers.map(t => `<th>${escHtml(t.name)}${t.unvan ? `<br><span style="font-weight:400;">${escHtml(t.unvan)}</span>` : ""}</th>`).join("")}</tr>`;
  const dosyaAdi = "Ders Dağılım Çizelgesi";
  const alanSefiEntry = S.imzaListesi.find(e => (e.unvan || "").toLocaleLowerCase("tr-TR").includes("alan şefi"));
  const alanSefiAdi = alanSefiEntry ? alanSefiEntry.ad : "";
  const k = OKUL.kurumBilgileri;
  return `
  <div class="card no-print">
    <h2>Ders Dağılım Çizelgesi</h2>
    <p class="small">Ders Programı'ndaki güncel, fiilen yerleştirilmiş programdan otomatik üretilir — hangi öğretmenin hangi gün/saatte hangi derse/sınıfa girdiği tek bir ızgarada, altında da öğretmen başına haftalık saat toplamları. Okul Müdürü onayına sunmak için yazdırın/indirin.</p>
    ${kaynakSeciciHtml}
    ${belgeAracCubugu(dosyaAdi, true, null)}
  </div>
  <div class="print-area">
    ${belgeYazdirmaBasligi(dosyaAdi)}
    <div class="card" style="overflow-x:auto;">
      <table class="ders-dagitim-tablo">
        ${colgroup}
        <thead>${baslikSatiri}</thead>
        ${gridRows}
        <tbody class="ddc-ozet-blok">
          <tr><td colspan="${sabitKolonSayisi}">Ders Saati (fiili)</td>${dersRow}</tr>
          <tr><td colspan="${sabitKolonSayisi}">Koordinatörlük/İşletme</td>${koordRow}</tr>
          <tr><td colspan="${sabitKolonSayisi}">İdari/Şeflik</td>${idariRow}</tr>
          <tr><td colspan="${sabitKolonSayisi}">Rehberlik</td>${rehberlikRow}</tr>
          <tr class="ddc-genel-toplam" style="font-weight:700;"><td colspan="${sabitKolonSayisi}">GENEL TOPLAM</td>${toplamRow}</tr>
        </tbody>
      </table>
    </div>
    <div class="card print-no-break">
      <table style="table-layout:fixed;width:100%;border:none;margin-top:28px;"><tr>
        <td style="border:none;text-align:center;width:50%;padding:0 12px;">
          <div style="height:46px;border-bottom:1px solid #999;margin-bottom:8px;"></div>
          <div style="font-weight:700;">${escHtml(alanSefiAdi)}</div>
          <div style="font-size:11px;">${escHtml(alanAdi(OKUL.aktifAlanId))} Alan Şefi</div>
        </td>
        <td style="border:none;text-align:center;width:50%;padding:0 12px;">
          <div style="height:46px;border-bottom:1px solid #999;margin-bottom:8px;"></div>
          <div style="font-weight:700;">UYGUNDUR<br>${escHtml(k.mudurAdi || "")}</div>
          <div style="font-size:11px;">OKUL MÜDÜRÜ</div>
          <div style="font-size:11px;">…../…../..........</div>
        </td>
      </tr></table>
    </div>
  </div>`;
}

/* ---- Derslik Dağılım Çizelgesi (derslik × gün × saat ızgarası) ---- */
function viewDerslikCizelgesi() {
  const programlar = S.schedulePrograms || [];
  const seciliProgram = dersDagitimKaynakProgramId ? programlar.find(p => p.id === dersDagitimKaynakProgramId) : null;
  if (dersDagitimKaynakProgramId && !seciliProgram) dersDagitimKaynakProgramId = null;
  const kaynakSeciciHtml = `<div class="no-print" style="margin:10px 0;">
    <label class="small" style="display:block;margin-bottom:4px;">Hangi programdan oluşturulsun?</label>
    <select onchange="setDersDagitimKaynak(this.value)" style="max-width:420px;">
      ${programlar.map(p => {
        const aktifMi = p.id === S.activeScheduleProgramId;
        const seciliMi = seciliProgram ? seciliProgram.id === p.id : aktifMi;
        return `<option value="${p.id}" ${seciliMi ? "selected" : ""}>${escHtml(p.name)}${aktifMi ? " (Aktif)" : ""}</option>`;
      }).join("")}
    </select>
    ${seciliProgram && seciliProgram.id !== S.activeScheduleProgramId ? `<p class="small" style="margin-top:4px;">"${escHtml(seciliProgram.name)}" adlı programdan gösteriliyor.</p>` : ""}
  </div>`;
  const gercekSchedule = S.schedule;
  if (seciliProgram && seciliProgram.id !== S.activeScheduleProgramId) S.schedule = JSON.parse(JSON.stringify(seciliProgram.schedule || {}));
  try { return gercekDerslikCizelgesiHtml(kaynakSeciciHtml); }
  finally { S.schedule = gercekSchedule; }
}
function gercekDerslikCizelgesiHtml(kaynakSeciciHtml) {
  const rooms = S.rooms;
  if (!rooms.length) {
    return `<div class="card no-print"><h2>Derslik Dağılım Çizelgesi</h2>
      <p class="small">Henüz hiç derslik/atölye tanımlanmadı. Ders Programı &gt; Derslikler'den ekleyin.</p></div>`;
  }
  const grids = rooms.map(r => roomWeeklySchedule(r.id));
  function hucreIcerik(cell) {
    if (!cell) return "";
    const isKoord = cell.courseId === KOORD_COURSE_ID;
    const isIdari = cell.classId === "cl-idari";
    const course = courseById(cell.courseId);
    const cls = classById(cell.classId);
    const ogretmenAdlari = (cell.teacherIds || []).map(tid => { const t = teacherById(tid); return t ? t.name : "?"; }).join(", ");
    let satir1, satir2;
    if (isKoord) { satir1 = "Koordinatörlük"; satir2 = cell.isletme || "İşletme belirlenmedi"; }
    else if (isIdari) { satir1 = course ? course.name : "İdari Görev"; satir2 = "İdari Görev"; }
    else { satir1 = course ? course.name : "?"; satir2 = cls ? cls.name : ""; }
    return `<div class="ddc-c1">${escHtml(satir1)}</div><div class="ddc-c2">${escHtml(satir2)}</div><div class="ddc-c2" style="opacity:.75;">${escHtml(ogretmenAdlari)}</div>`;
  }
  const toplamKolon = 2 + rooms.length;
  let gridRows = "";
  for (let day = 0; day < DAYS.length; day++) {
    let gunSatirlari = "";
    for (let h = 0; h < S.hoursPerDay; h++) {
      const gunHucresi = h === 0 ? `<td rowspan="${S.hoursPerDay}" class="ddc-gun">${escHtml(DAYS[day])}</td>` : "";
      const odaHucreleri = grids.map(g => `<td>${hucreIcerik(g[day + "_" + h])}</td>`).join("");
      gunSatirlari += `<tr>${gunHucresi}<td class="ddc-saat">${h + 1}</td>${odaHucreleri}</tr>`;
    }
    const ayracSatiri = day < DAYS.length - 1 ? `<tr class="ddc-ayrac"><td colspan="${toplamKolon}"></td></tr>` : "";
    gridRows += `<tbody class="ddc-gun-blok">${gunSatirlari}${ayracSatiri}</tbody>`;
  }
  const kullanimRow = rooms.map((r, i) => `<td>${Object.keys(grids[i]).length}</td>`).join("");
  const sabitKolonSayisi = 2;
  const odaGenislik = (89 / Math.max(rooms.length, 1)).toFixed(2);
  const colgroup = `<colgroup><col style="width:6%"><col style="width:5%">${rooms.map(() => `<col style="width:${odaGenislik}%">`).join("")}</colgroup>`;
  const baslikSatiri = `<tr><th colspan="${sabitKolonSayisi}">Gün / Saat</th>${rooms.map(r => `<th>${escHtml(r.name)}</th>`).join("")}</tr>`;
  const dosyaAdi = "Derslik Dağılım Çizelgesi";
  const alanSefiEntry = S.imzaListesi.find(e => (e.unvan || "").toLocaleLowerCase("tr-TR").includes("alan şefi"));
  const alanSefiAdi = alanSefiEntry ? alanSefiEntry.ad : "";
  const k = OKUL.kurumBilgileri;
  return `
  <div class="card no-print">
    <h2>Derslik Dağılım Çizelgesi</h2>
    <p class="small">Ders Programı'ndaki güncel, fiilen yerleştirilmiş programdan otomatik üretilir — hangi dersin hangi gün/saatte hangi derslikte/atölyede işlendiği tek bir ızgarada. Okul Müdürü onayına sunmak için yazdırın/indirin.</p>
    <p class="small">Not: Koordinatörlük/İşletme ziyaretleri, İdari Görevler ve Rehberlik saatleri fiziksel bir derslik/atölye gerektirmediği için bu çizelgeye hiç yerleşmez (boş görünür).</p>
    ${kaynakSeciciHtml}
    ${belgeAracCubugu(dosyaAdi, true, null)}
  </div>
  <div class="print-area">
    ${belgeYazdirmaBasligi(dosyaAdi)}
    <div class="card" style="overflow-x:auto;">
      <table class="ders-dagitim-tablo">
        ${colgroup}
        <thead>${baslikSatiri}</thead>
        ${gridRows}
        <tbody class="ddc-ozet-blok">
          <tr class="ddc-genel-toplam" style="font-weight:700;"><td colspan="${sabitKolonSayisi}">Haftalık Kullanım (saat)</td>${kullanimRow}</tr>
        </tbody>
      </table>
    </div>
    <div class="card print-no-break">
      <table style="table-layout:fixed;width:100%;border:none;margin-top:28px;"><tr>
        <td style="border:none;text-align:center;width:50%;padding:0 12px;">
          <div style="height:46px;border-bottom:1px solid #999;margin-bottom:8px;"></div>
          <div style="font-weight:700;">${escHtml(alanSefiAdi)}</div>
          <div style="font-size:11px;">${escHtml(alanAdi(OKUL.aktifAlanId))} Alan Şefi</div>
        </td>
        <td style="border:none;text-align:center;width:50%;padding:0 12px;">
          <div style="height:46px;border-bottom:1px solid #999;margin-bottom:8px;"></div>
          <div style="font-weight:700;">UYGUNDUR<br>${escHtml(k.mudurAdi || "")}</div>
          <div style="font-size:11px;">OKUL MÜDÜRÜ</div>
          <div style="font-size:11px;">…../…../..........</div>
        </td>
      </tr></table>
    </div>
  </div>`;
}

/* ---- Öğretmen programı (Programlar) nav state ---- */
let selectedTeacherCells = new Set();
let multiSelectMode = false;
let activeTeacherId = null;
