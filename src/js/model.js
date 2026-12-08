/* ============================================================
   VERİ MODELİ
   ------------------------------------------------------------
   Bu sistem, Soma Mesleki ve Teknik Anadolu Lisesi'nin TÜM
   alanlarının ders programını tek bir yerden hazırlaması için var —
   Ali Osman Koç'un kendi "Makine ve Tasarım Teknolojisi Alanı Yönetim
   Sistemi"nden (ayrı bir repo/site) KASITLI OLARAK bağımsız: o sistem
   tek bir alanın NORM KADRO/STAJ/PERFORMANS/SINAV gibi onlarca modülünü
   kapsıyor, bu sistem ise SADECE ders programı hazırlamaya (Ders
   Havuzu, Öğretmenler, Sınıflar ve Ders Atama, Derslikler,
   Koordinatörlük, Programlar, Ders Doluluk, Ders Dağılım Çizelgesi,
   Derslik Dağılım Çizelgesi) odaklanıyor, ama 8 alanın HER BİRİ için
   ayrı ayrı.

   Alan izolasyonu: OKUL (kalıcı, localStorage'a yazılan tek nesne)
   `alanVerileri` altında her alan için TAM BAĞIMSIZ bir çalışma
   alanı (öğretmenler/dersler/sınıflar/derslikler/program) tutar. S
   değişkeni HER ZAMAN "o an aktif alanın" çalışma nesnesinin KENDİSİNE
   (referans olarak, kopya değil) eşittir — yani scheduler.js ve
   views.js'teki bütün S.teachers/S.courses/S.classes/S.rooms/
   S.schedule... kodu, Ali Osman Koç'un kendi sisteminden BİREBİR AYNI
   şekilde çalışır, tek satır değişikliğe gerek kalmadan: S.teachers.
   push(...) gibi bir mutasyon zaten aynı nesneyi (OKUL.alanVerileri[id])
   değiştiriyor çünkü ikisi aynı referans. Alan değiştirmek sadece S
   değişkenini yeniden ATAMAKTAN ibaret (bkz. setAktifAlan, views.js).
   ============================================================ */

const LS_KEY = "okul-sistem-v1";
const DAYS = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma"];
const KOORD_COURSE_ID = "crs-koordinatorluk";
const KOORD_BLOCK_LEN = 8;
const GROUP_LABELS = { psc: "Pazartesi-Salı-Çarşamba", cpc: "Çarşamba-Perşembe-Cuma", mesem: "Pazartesi-Salı-Perşembe-Cuma (MESEM)" };

const GRADE_COLORS = {
  9: { bg: "#E8F1FC", ink: "#0D4A82", label: "9. Sınıf" },
  10: { bg: "#EAF5E9", ink: "#1F6B2F", label: "10. Sınıf" },
  11: { bg: "#FBEAF2", ink: "#7A2A4B", label: "11. Sınıf" },
  12: { bg: "#FCF0DC", ink: "#7A4A08", label: "12. Sınıf" },
  0: { bg: "#EEF0F4", ink: "#3C4356", label: "İdari" }
};
function gradeColor(grade) {
  return GRADE_COLORS[grade] !== undefined ? GRADE_COLORS[grade] : GRADE_COLORS[0];
}

function uid(prefix) { return prefix + Math.random().toString(36).slice(2, 9); }

// Okulun 8 alanı — sabit liste (Ayarlar'dan yeniden adlandırılabilir ama
// eklenip çıkarılamaz; yeni bir alan gerekirse buraya elle eklenir).
const ALAN_TANIMLARI = [
  { id: "alan-makine", ad: "Makine ve Tasarım Teknolojisi Alanı" },
  { id: "alan-elektrik", ad: "Elektrik-Elektronik Teknolojisi Alanı" },
  { id: "alan-otomasyon", ad: "Otomasyon Teknolojileri Alanı" },
  { id: "alan-yenilenebilir", ad: "Yenilenebilir Enerji Sistemleri Alanı" },
  { id: "alan-tesisat", ad: "Tesisat ve İklimlendirme Teknolojisi Alanı" },
  { id: "alan-metal", ad: "Metal Teknolojisi Alanı" },
  { id: "alan-mobilya", ad: "Mobilya ve İç Dekorasyon Teknolojisi Alanı" },
  { id: "alan-maden", ad: "Maden Teknolojisi Alanı" }
];
function alanTanimiById(id) { return ALAN_TANIMLARI.find(a => a.id === id); }

function bosAlanVerisi() {
  return {
    hoursPerDay: 10,
    rooms: [],
    teachers: [],
    courses: [],
    classes: [],
    schedule: {},
    blockedSlots: {},
    teacherBlockedSlots: {},
    isletmeler: [],
    schedulePrograms: [],
    activeScheduleProgramId: null,
    imzaListesi: []
  };
}

function defaultState() {
  const alanVerileri = {};
  ALAN_TANIMLARI.forEach(a => { alanVerileri[a.id] = bosAlanVerisi(); });
  return {
    kurumBilgileri: {
      okulAdi: "",
      sehir: "",
      mudurAdi: "",
      logo: "",
      mebLogo: ""
    },
    alanAdlariOverride: {},
    aktifAlanId: ALAN_TANIMLARI[0].id,
    alanVerileri
  };
}
function emptyState() { return defaultState(); }

// O an geçerli alan adı — Ayarlar'dan yeniden adlandırılmışsa onu,
// yoksa ALAN_TANIMLARI'ndaki varsayılanı döner.
function alanAdi(alanId) {
  const ov = OKUL.alanAdlariOverride && OKUL.alanAdlariOverride[alanId];
  if (ov && ov.trim()) return ov.trim();
  const t = alanTanimiById(alanId);
  return t ? t.ad : alanId;
}

function normalizeState(s) {
  if (!s.kurumBilgileri) s.kurumBilgileri = {};
  if (typeof s.kurumBilgileri.okulAdi !== "string") s.kurumBilgileri.okulAdi = "";
  if (typeof s.kurumBilgileri.sehir !== "string") s.kurumBilgileri.sehir = "";
  if (typeof s.kurumBilgileri.mudurAdi !== "string") s.kurumBilgileri.mudurAdi = "";
  if (typeof s.kurumBilgileri.logo !== "string") s.kurumBilgileri.logo = "";
  if (typeof s.kurumBilgileri.mebLogo !== "string") s.kurumBilgileri.mebLogo = "";
  if (!s.alanAdlariOverride) s.alanAdlariOverride = {};
  if (!s.alanVerileri) s.alanVerileri = {};
  ALAN_TANIMLARI.forEach(a => {
    if (!s.alanVerileri[a.id]) s.alanVerileri[a.id] = bosAlanVerisi();
    const v = s.alanVerileri[a.id];
    if (typeof v.hoursPerDay !== "number") v.hoursPerDay = 10;
    if (!Array.isArray(v.rooms)) v.rooms = [];
    if (!Array.isArray(v.teachers)) v.teachers = [];
    if (!Array.isArray(v.courses)) v.courses = [];
    if (!Array.isArray(v.classes)) v.classes = [];
    if (!v.schedule || typeof v.schedule !== "object") v.schedule = {};
    if (!v.blockedSlots || typeof v.blockedSlots !== "object") v.blockedSlots = {};
    if (!v.teacherBlockedSlots || typeof v.teacherBlockedSlots !== "object") v.teacherBlockedSlots = {};
    if (!Array.isArray(v.isletmeler)) v.isletmeler = [];
    if (!Array.isArray(v.imzaListesi)) v.imzaListesi = [];
    v.classes.forEach(c => {
      if (!Array.isArray(c.assignments)) c.assignments = [];
      c.assignments.forEach(a => {
        if (!Array.isArray(a.eligibleTeacherIds)) a.eligibleTeacherIds = [];
        if (!Array.isArray(a.roomIds)) a.roomIds = [];
        if (typeof a.teacherCount !== "number") a.teacherCount = 1;
      });
    });
    // Her programda ayrı saklanan S.schedule anlık görüntüsü (bkz.
    // Ali Osman Koç'un sistemindeki aynı desen, views.js yeniProgramEkle) —
    // öğretmen/sınıf/ders havuzu/koordinatörlük alan içinde ORTAK kalır,
    // sadece schedule program başına ayrı.
    if (!Array.isArray(v.schedulePrograms) || v.schedulePrograms.length === 0) {
      const id = uid("prog");
      v.schedulePrograms = [{ id, name: "Program 1", schedule: JSON.parse(JSON.stringify(v.schedule || {})) }];
      v.activeScheduleProgramId = id;
    }
    if (!v.activeScheduleProgramId || !v.schedulePrograms.some(p => p.id === v.activeScheduleProgramId)) {
      v.activeScheduleProgramId = v.schedulePrograms[0].id;
    }
  });
  // Bir kerelik ilk veri yüklemesi (2026 Aralık, kullanıcı isteği: "sen
  // makine bölümünün bilgilerini aynen alıp oraya işlesene") — Ali Osman
  // Koç'un kendi Alan Yönetim Sistemi'ndeki (aliosmankoc06/alan) GERÇEK,
  // hâlihazırda kullanılan öğretmen/ders/sınıf/derslik verisi, bire bir.
  // Diğer 7 alan BOŞ bırakılıyor — onların verisi ayrıca, çerçeve öğretim
  // programları gönderildikçe işlenecek. Flag + "hâlâ tamamen boş mu"
  // çift kontrolü var: kullanıcı bu arada kendi eliyle bir şey eklediyse
  // (ya da bilerek silip boş bıraktıysa) ASLA üzerine yazılmaz.
  if (!s.makineIlkVeriYuklendi2026) {
    s.makineIlkVeriYuklendi2026 = true;
    const mk = s.alanVerileri["alan-makine"];
    if (mk && mk.teachers.length === 0 && mk.courses.length === 0 && mk.classes.length === 0 && mk.rooms.length === 0) {
      mk.rooms = [
        { id: "mk-r1", name: "B1 - Derslik" },
        { id: "mk-r2", name: "B2 - Derslik" },
        { id: "mk-r3", name: "B7 - Derslik" },
        { id: "mk-r4", name: "Bilgisayar Atölyesi" },
        { id: "mk-r5", name: "İmalat Yöntemleri Atölyesi" },
        { id: "mk-r6", name: "İmalat İşlemleri Atölyesi" }
      ];
      mk.teachers = [
        { id: "mk-t1", name: "Ali Osman Koç", hoursMode: "min", hoursTarget: 20, unvan: "Alan Şefi" },
        { id: "mk-t2", name: "Arzu Kırıcı", hoursMode: "min", hoursTarget: 20, unvan: "Laboratuvar Şefi" },
        { id: "mk-t3", name: "Gökhan Arslan", hoursMode: "min", hoursTarget: 20, unvan: "İmalat Yöntemleri Atölye Şefi" },
        { id: "mk-t4", name: "Şerif Yetim", hoursMode: "min", hoursTarget: 20, unvan: "İmalat İşlemleri Atölye Şefi" },
        { id: "mk-t5", name: "Seyit Ömer Şeker", hoursMode: "min", hoursTarget: 20, unvan: "Alan Öğretmeni" },
        { id: "mk-t6", name: "Levent Ergin", hoursMode: "exact", hoursTarget: 6, coordEligible: false, unvan: "Teknik Müdür Yardımcısı" }
      ];
      mk.courses = [
        { id: "mk-c9-1", code: "MGA", name: "Mesleki Gelişim Atölyesi", dal: "9. Sınıf Ortak", grade: 9, hours: 2, blocks: [2] },
        { id: "mk-c9-2", code: "TRS", name: "Teknik Resim", dal: "9. Sınıf Ortak", grade: 9, hours: 2, blocks: [2] },
        { id: "mk-c9-3", code: "TIİ", name: "Temel İmalat İşlemleri", dal: "9. Sınıf Ortak", grade: 9, hours: 8, blocks: [8] },
        { id: "mk-c10-1", code: "İYT", name: "İmalat Yöntemleri", dal: "Makine Bakım Onarım", grade: 10, hours: 6, blocks: [6] },
        { id: "mk-c10-2", code: "BOM", name: "Bakım Onarım Meslek Resmi", dal: "Makine Bakım Onarım", grade: 10, hours: 3, blocks: [3] },
        { id: "mk-c10-3", code: "ÖLÇ", name: "Ölçme ve Kontrol", dal: "Makine Bakım Onarım", grade: 10, hours: 2, blocks: [2] },
        { id: "mk-c10-4", code: "MLZ", name: "Malzeme Bilgisi", dal: "Makine Bakım Onarım", grade: 10, hours: 2, blocks: [2] },
        { id: "mk-c11-1", code: "MBO", name: "Mekanik Bakım Onarım", dal: "Makine Bakım Onarım", grade: 11, hours: 6, blocks: [6] },
        { id: "mk-c11-2", code: "OKS", name: "Otomatik Kontrol Sistemleri", dal: "Makine Bakım Onarım", grade: 11, hours: 6, blocks: [6] },
        { id: "mk-c11-3", code: "MKZ", name: "Mekanizmalar", dal: "Makine Bakım Onarım", grade: 11, hours: 3, blocks: [3] },
        { id: "mk-c11-4", code: "TEL", name: "Temel Elektrik", dal: "Makine Bakım Onarım", grade: 11, hours: 2, blocks: [2] },
        { id: "mk-sec-3", code: "SEÇ3", name: "Seçmeli Dersler (3 Saat)", dal: "Makine Bakım Onarım", grade: 12, hours: 3, blocks: [3] },
        { id: "mk-sec-4", code: "SEÇ4", name: "Seçmeli Dersler (4 Saat)", dal: "Makine Bakım Onarım", grade: 12, hours: 4, blocks: [4] },
        { id: "mk-pbo-10", code: "PBO", name: "Planlama Bakım Onarım (Alan Şefi)", dal: "İdari", grade: 0, hours: 10, blocks: [10] },
        { id: "mk-pbo-6", code: "PBO", name: "Planlama Bakım Onarım (Atölye Şefi)", dal: "İdari", grade: 0, hours: 6, blocks: [6] }
      ];
      mk.classes = [
        { id: "mk-cl-9a", name: "9-A", grade: 9, dal: "9. Sınıf Ortak", assignments: [
          { id: "mk-a-9a-1", courseId: "mk-c9-2", eligibleTeacherIds: ["mk-t1", "mk-t5"], teacherCount: 2, roomIds: [] },
          { id: "mk-a-9a-2", courseId: "mk-c9-3", eligibleTeacherIds: ["mk-t1", "mk-t5"], teacherCount: 2, roomIds: [] },
          { id: "mk-a-9a-3", courseId: "mk-c9-1", eligibleTeacherIds: ["mk-t1", "mk-t5"], teacherCount: 2, roomIds: [] }
        ] },
        { id: "mk-cl-10a", name: "10-A", grade: 10, dal: "Makine Bakım Onarım", assignments: [
          { id: "mk-a-10a-1", courseId: "mk-c10-1", eligibleTeacherIds: ["mk-t3", "mk-t2", "mk-t4"], teacherCount: 3, roomIds: [] },
          { id: "mk-a-10a-2", courseId: "mk-c10-2", eligibleTeacherIds: ["mk-t3", "mk-t6"], teacherCount: 2, roomIds: [] },
          { id: "mk-a-10a-3", courseId: "mk-c10-3", eligibleTeacherIds: ["mk-t3", "mk-t2", "mk-t4"], teacherCount: 3, roomIds: [] },
          { id: "mk-a-10a-4", courseId: "mk-c10-4", eligibleTeacherIds: ["mk-t3", "mk-t2", "mk-t4"], teacherCount: 3, roomIds: [] }
        ] },
        { id: "mk-cl-11a", name: "11-A", grade: 11, dal: "Makine Bakım Onarım", assignments: [
          { id: "mk-a-11a-1", courseId: "mk-c11-1", eligibleTeacherIds: ["mk-t1", "mk-t5"], teacherCount: 2, roomIds: [] },
          { id: "mk-a-11a-2", courseId: "mk-c11-2", eligibleTeacherIds: ["mk-t2", "mk-t4"], teacherCount: 2, roomIds: [] },
          { id: "mk-a-11a-3", courseId: "mk-c11-3", eligibleTeacherIds: ["mk-t5", "mk-t6"], teacherCount: 2, roomIds: [] },
          { id: "mk-a-11a-4", courseId: "mk-c11-4", eligibleTeacherIds: ["mk-t1", "mk-t5"], teacherCount: 2, roomIds: [] }
        ] },
        { id: "mk-cl-12a", name: "12-A", grade: 12, dal: "Makine Bakım Onarım", schoolDays: [0, 1, 2, 3, 4], assignments: [
          { id: "mk-a-12a-1", courseId: "mk-sec-3", eligibleTeacherIds: ["mk-t3", "mk-t2"], teacherCount: 2, roomIds: [] },
          { id: "mk-a-12a-2", courseId: "mk-sec-4", eligibleTeacherIds: ["mk-t2", "mk-t4"], teacherCount: 2, roomIds: [] }
        ] },
        { id: "cl-idari", name: "İdari Görevler (Alan/Atölye Şefliği)", grade: 0, excludeFromDistribution: true, assignments: [
          { id: "mk-a-idari-1", courseId: "mk-pbo-10", eligibleTeacherIds: ["mk-t1"], teacherCount: 1, roomIds: [] },
          { id: "mk-a-idari-2", courseId: "mk-pbo-6", eligibleTeacherIds: ["mk-t2"], teacherCount: 1, roomIds: [] },
          { id: "mk-a-idari-3", courseId: "mk-pbo-6", eligibleTeacherIds: ["mk-t4"], teacherCount: 1, roomIds: [] },
          { id: "mk-a-idari-4", courseId: "mk-pbo-6", eligibleTeacherIds: ["mk-t3"], teacherCount: 1, roomIds: [] }
        ] }
      ];
      mk.imzaListesi = [
        { id: "mk-im1", ad: "Ali Osman Koç", unvan: "Alan Şefi" },
        { id: "mk-im2", ad: "Arzu Kırıcı", unvan: "Laboratuvar Şefi" },
        { id: "mk-im3", ad: "Gökhan Arslan", unvan: "İmalat Yöntemleri Atölye Şefi" },
        { id: "mk-im4", ad: "Şerif Yetim", unvan: "İmalat İşlemleri Atölye Şefi" },
        { id: "mk-im5", ad: "Seyit Ömer Şeker", unvan: "Alan Öğretmeni" },
        { id: "mk-im6", ad: "Levent Ergin", unvan: "Teknik Müdür Yardımcısı" }
      ];
    }
  }
  if (!s.aktifAlanId || !s.alanVerileri[s.aktifAlanId]) s.aktifAlanId = ALAN_TANIMLARI[0].id;
  return s;
}

function courseById(id) { return S.courses.find(c => c.id === id); }
function teacherById(id) { return S.teachers.find(t => t.id === id); }
function roomById(id) { return S.rooms.find(r => r.id === id); }
function classById(id) { return S.classes.find(c => c.id === id); }
function isletmeById(id) { return S.isletmeler.find(i => i.id === id); }

/* ============ KAYDET / YÜKLE ============
   Tek bir localStorage anahtarında TÜM okul (8 alanın hepsi birden)
   saklanır — Ali Osman Koç'un kendi sisteminin aksine burada Dönem
   Arşivi/Bulut Senkronu/Kayıtlı Programlar YOK (kapsam dışı, bkz.
   CLAUDE.md); ileride istenirse eklenir. */
function loadState() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}
let sonKayitZamani = null;
function save() {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(OKUL));
    sonKayitZamani = new Date();
    sonKayitDurumunuGoster();
  } catch (e) {
    console.error("Kaydetme hatası:", e);
  }
}
function sonKayitDurumunuGoster() {
  const el = document.getElementById("son-kayit-metni");
  if (!el) return;
  if (!sonKayitZamani) { el.textContent = "Henüz kayıt yok"; return; }
  const hh = String(sonKayitZamani.getHours()).padStart(2, "0");
  const mm = String(sonKayitZamani.getMinutes()).padStart(2, "0");
  el.textContent = "Son kayıt: " + hh + ":" + mm;
}

/* ============ TEMA (açık/koyu) ============ */
const THEME_KEY = "okul-theme-v1";
function currentTheme() {
  try { return localStorage.getItem(THEME_KEY) || "light"; } catch (e) { return "light"; }
}
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  const icon = document.getElementById("theme-toggle-icon");
  if (icon) {
    icon.innerHTML = theme === "dark"
      ? '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.5M12 19v2.5M4.6 4.6l1.8 1.8M17.6 17.6l1.8 1.8M2.5 12h2.5M19 12h2.5M4.6 19.4l1.8-1.8M17.6 6.4l1.8-1.8"/>'
      : '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z"/>';
  }
}
function toggleTheme() {
  const next = currentTheme() === "dark" ? "light" : "dark";
  try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
  applyTheme(next);
}

let OKUL = normalizeState(loadState() || defaultState());
let S = OKUL.alanVerileri[OKUL.aktifAlanId];
