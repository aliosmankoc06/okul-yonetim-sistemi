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
    ogretimYili: "",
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
  if (typeof s.ogretimYili !== "string") s.ogretimYili = "";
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
  // Diğer 7 alanın Ders Havuzu'nun ilk veri yüklemesi (2026 Aralık, kullanıcının
  // gönderdiği resmi çerçeve öğretim programı PDF'lerinden). Her alan için İKİ
  // müfredat kuşağı var: "yeni" (2026 Türkiye Yüzyılı Maarif Modeli — bu seneki
  // 9. sınıflar bunu 4 yıl boyunca takip edecek) ve "eski" (2024, hâlâ mevcut
  // 10-11-12. sınıfların takip ettiği; kullanıcı onayıyla bu okulda Anadolu
  // MESLEK Programı uygulanıyor, bütün saat/sınıf verisi o varyanttan alındı).
  // Her alanın okulda FİİLEN açık olan TEK dalı kullanıcıya tek tek soruldu ve
  // teyit edildi (bkz. CLAUDE.md "Çerçeve öğretim programı taraması" notu) —
  // teyit edilmeyen dallar (ör. Metal'de Metal Doğrama/Alüminyum Yapı Sistemleri,
  // Mobilya'da İç Mekân Ressamlığı, Tesisat'ta Soğutma ve İklimlendirme
  // Sistemleri) bilerek DAHIL EDİLMEDİ. "Mesleki Gelişim Atölyesi" (9.sınıf,
  // 2 saat) ve "İşletmelerde Mesleki Eğitim" (12.sınıf, 24 saat) tüm alanlarda
  // ortak olup kaynak PDF'lerin alana özgü ders tablosunda ayrı modül içermediği
  // için (atölye/işyeri dersi) elle, tutarlı şekilde eklendi — Makine alanındaki
  // "9. Sınıf Ortak" MGA kaydıyla aynı desen. Sadece Ders Havuzu dolduruluyor;
  // öğretmen/derslik/sınıf verisi henüz yok (kullanıcı ayrıca gönderecek).
  if (!s.digerAlanlarDersHavuzu2026Yuklendi) {
    s.digerAlanlarDersHavuzu2026Yuklendi = true;

    const el = s.alanVerileri["alan-elektrik"];
    if (el && el.courses.length === 0) {
      el.courses = [
        { id: "el-y-c9-1", code: "MGA", name: "Mesleki Gelişim Atölyesi", dal: "9. Sınıf Ortak", grade: 9, hours: 2, blocks: [2], kusak: "yeni" },
        { id: "el-y-c9-2", code: "TRS", name: "Teknik Resim", dal: "9. Sınıf Ortak", grade: 9, hours: 2, blocks: [2], kusak: "yeni" },
        { id: "el-y-c9-3", code: "TEE", name: "Temel Elektrik-Elektronik", dal: "9. Sınıf Ortak", grade: 9, hours: 8, blocks: [8], kusak: "yeni" },
        { id: "el-y-c10-1", code: "EEE", name: "Elektrik-Elektronik Esasları", dal: "Alan Ortak (10-12)", grade: 10, hours: 3, blocks: [3], kusak: "yeni" },
        { id: "el-y-c10-2", code: "BDD", name: "Bilgisayarla Devre Dizaynı", dal: "Alan Ortak (10-12)", grade: 10, hours: 2, blocks: [2], kusak: "yeni" },
        { id: "el-y-c10-3", code: "ZAT", name: "Zayıf Akım Tesisatları", dal: "Elektrik Tesisatları ve Dağıtımı", grade: 10, hours: 5, blocks: [5], kusak: "yeni" },
        { id: "el-y-c10-4", code: "ETP", name: "Elektrik Tesisat Projeleri", dal: "Elektrik Tesisatları ve Dağıtımı", grade: 10, hours: 3, blocks: [3], kusak: "yeni" },
        { id: "el-y-c11-1", code: "KAT", name: "Kuvvetli Akım Tesisleri", dal: "Elektrik Tesisatları ve Dağıtımı", grade: 11, hours: 4, blocks: [4], kusak: "yeni" },
        { id: "el-y-c11-2", code: "KMS", name: "Kumanda Sistemleri", dal: "Elektrik Tesisatları ve Dağıtımı", grade: 11, hours: 5, blocks: [5], kusak: "yeni" },
        { id: "el-y-c11-3", code: "PİM", name: "Pano İmalatları", dal: "Elektrik Tesisatları ve Dağıtımı", grade: 11, hours: 8, blocks: [8], kusak: "yeni" },
        { id: "el-y-c12-1", code: "İME", name: "İşletmelerde Mesleki Eğitim", dal: "Elektrik Tesisatları ve Dağıtımı", grade: 12, hours: 24, blocks: [24], kusak: "yeni" },
        { id: "el-e-c10-1", code: "EEE", name: "Elektrik-Elektronik Esasları", dal: "Alan Ortak (10-12)", grade: 10, hours: 3, blocks: [3], kusak: "eski" },
        { id: "el-e-c10-2", code: "BDD", name: "Bilgisayarla Devre Dizaynı", dal: "Alan Ortak (10-12)", grade: 10, hours: 2, blocks: [2], kusak: "eski" },
        { id: "el-e-c10-3", code: "TSA", name: "Tesisat Atölyesi", dal: "Elektrik Tesisatları ve Dağıtımı", grade: 10, hours: 8, blocks: [8], kusak: "eski" },
        { id: "el-e-c11-1", code: "PNA", name: "Pano Atölyesi", dal: "Elektrik Tesisatları ve Dağıtımı", grade: 11, hours: 9, blocks: [9], kusak: "eski" },
        { id: "el-e-c11-2", code: "ETP", name: "Elektrik Tesisat Projeleri", dal: "Elektrik Tesisatları ve Dağıtımı", grade: 11, hours: 4, blocks: [4], kusak: "eski" },
        { id: "el-e-c11-3", code: "KNP", name: "Kontrol Panoları", dal: "Elektrik Tesisatları ve Dağıtımı", grade: 11, hours: 4, blocks: [4], kusak: "eski" },
        { id: "el-e-c12-1", code: "İME", name: "İşletmelerde Mesleki Eğitim", dal: "Elektrik Tesisatları ve Dağıtımı", grade: 12, hours: 24, blocks: [24], kusak: "eski" }
      ];
    }

    const ot = s.alanVerileri["alan-otomasyon"];
    if (ot && ot.courses.length === 0) {
      ot.courses = [
        { id: "ot-y-c9-1", code: "MGA", name: "Mesleki Gelişim Atölyesi", dal: "9. Sınıf Ortak", grade: 9, hours: 2, blocks: [2], kusak: "yeni" },
        { id: "ot-y-c9-2", code: "TRES", name: "Teknik Resim", dal: "9. Sınıf Ortak", grade: 9, hours: 2, blocks: [2], kusak: "yeni" },
        { id: "ot-y-c9-3", code: "TELK", name: "Temel Elektronik", dal: "9. Sınıf Ortak", grade: 9, hours: 4, blocks: [4], kusak: "yeni" },
        { id: "ot-y-c9-4", code: "TMEK", name: "Temel Mekanik", dal: "9. Sınıf Ortak", grade: 9, hours: 4, blocks: [4], kusak: "yeni" },
        { id: "ot-y-c10-1", code: "ENKN", name: "Endüstriyel Kontrol", dal: "Endüstriyel Otomasyon Teknolojileri", grade: 10, hours: 7, blocks: [7], kusak: "yeni" },
        { id: "ot-y-c10-2", code: "ROBP", name: "Robotik Programlama", dal: "Endüstriyel Otomasyon Teknolojileri", grade: 10, hours: 3, blocks: [3], kusak: "yeni" },
        { id: "ot-y-c10-3", code: "MVM", name: "Modelleme ve Montaj", dal: "Endüstriyel Otomasyon Teknolojileri", grade: 10, hours: 3, blocks: [3], kusak: "yeni" },
        { id: "ot-y-c11-1", code: "MKTU", name: "Mekatronik Uygulamalar", dal: "Endüstriyel Otomasyon Teknolojileri", grade: 11, hours: 5, blocks: [5], kusak: "yeni" },
        { id: "ot-y-c11-2", code: "OTUR", name: "Otomatik Üretim", dal: "Endüstriyel Otomasyon Teknolojileri", grade: 11, hours: 5, blocks: [5], kusak: "yeni" },
        { id: "ot-y-c11-3", code: "GPRG", name: "Görsel Programlama", dal: "Endüstriyel Otomasyon Teknolojileri", grade: 11, hours: 4, blocks: [4], kusak: "yeni" },
        { id: "ot-y-c11-4", code: "PHU", name: "Pnömatik ve Hidrolik Uygulamalar", dal: "Endüstriyel Otomasyon Teknolojileri", grade: 11, hours: 3, blocks: [3], kusak: "yeni" },
        { id: "ot-y-c12-1", code: "İME", name: "İşletmelerde Mesleki Eğitim", dal: "Endüstriyel Otomasyon Teknolojileri", grade: 12, hours: 24, blocks: [24], kusak: "yeni" },
        { id: "ot-e-c10-1", code: "MVM", name: "Modelleme ve Montaj", dal: "Endüstriyel Otomasyon Teknolojileri", grade: 10, hours: 2, blocks: [2], kusak: "eski" },
        { id: "ot-e-c10-2", code: "SNSR", name: "Sensörler", dal: "Endüstriyel Otomasyon Teknolojileri", grade: 10, hours: 2, blocks: [2], kusak: "eski" },
        { id: "ot-e-c10-3", code: "ATOL", name: "Atölye", dal: "Endüstriyel Otomasyon Teknolojileri", grade: 10, hours: 9, blocks: [9], kusak: "eski" },
        { id: "ot-e-c11-1", code: "MKTS", name: "Mekatronik Sistemler", dal: "Endüstriyel Otomasyon Teknolojileri", grade: 11, hours: 3, blocks: [3], kusak: "eski" },
        { id: "ot-e-c11-2", code: "OTUR", name: "Otomatik Üretim", dal: "Endüstriyel Otomasyon Teknolojileri", grade: 11, hours: 5, blocks: [5], kusak: "eski" },
        { id: "ot-e-c11-3", code: "ATOL", name: "Atölye", dal: "Endüstriyel Otomasyon Teknolojileri", grade: 11, hours: 9, blocks: [9], kusak: "eski" },
        { id: "ot-e-c12-1", code: "İME", name: "İşletmelerde Mesleki Eğitim", dal: "Endüstriyel Otomasyon Teknolojileri", grade: 12, hours: 24, blocks: [24], kusak: "eski" }
      ];
    }

    const md = s.alanVerileri["alan-maden"];
    if (md && md.courses.length === 0) {
      md.courses = [
        { id: "md-y-c9-0", code: "MGA", name: "Mesleki Gelişim Atölyesi", dal: "9. Sınıf Ortak", grade: 9, hours: 2, blocks: [2], kusak: "yeni" },
        { id: "md-y-c9-1", code: "MGE", name: "Madenciliğe Giriş ve Etik", dal: "9. Sınıf Ortak", grade: 9, hours: 3, blocks: [3], kusak: "yeni" },
        { id: "md-y-c9-2", code: "MMI", name: "Madenlerde Mekanik İşlemler", dal: "9. Sınıf Ortak", grade: 9, hours: 3, blocks: [3], kusak: "yeni" },
        { id: "md-y-c9-3", code: "TRES", name: "Teknik Resim", dal: "9. Sınıf Ortak", grade: 9, hours: 2, blocks: [2], kusak: "yeni" },
        { id: "md-y-c9-4", code: "GJEO", name: "Genel Jeoloji", dal: "9. Sınıf Ortak", grade: 9, hours: 2, blocks: [2], kusak: "yeni" },
        { id: "md-y-c10-1", code: "YUMI", name: "Yer Üstü Maden İşlemleri", dal: "Madencilik", grade: 10, hours: 4, blocks: [4], kusak: "yeni" },
        { id: "md-y-c10-2", code: "TSON", name: "Temel Sondaj İşlemleri", dal: "Madencilik", grade: 10, hours: 3, blocks: [3], kusak: "yeni" },
        { id: "md-y-c10-3", code: "BDC", name: "Bilgisayar Destekli Çizim", dal: "Madencilik", grade: 10, hours: 2, blocks: [2], kusak: "yeni" },
        { id: "md-y-c10-4", code: "MEMM", name: "Makine Elemanları ve Maden Makineleri", dal: "Madencilik", grade: 10, hours: 2, blocks: [2], kusak: "yeni" },
        { id: "md-y-c10-5", code: "MTOP", name: "Maden Topografyası", dal: "Madencilik", grade: 10, hours: 2, blocks: [2], kusak: "yeni" },
        { id: "md-y-c11-1", code: "CHZE", name: "Cevher Hazırlama ve Zenginleştirme", dal: "Madencilik", grade: 11, hours: 5, blocks: [5], kusak: "yeni" },
        { id: "md-y-c11-2", code: "YAMI", name: "Yer Altı Maden İşlemleri", dal: "Madencilik", grade: 11, hours: 6, blocks: [6], kusak: "yeni" },
        { id: "md-y-c11-3", code: "TELK", name: "Temel Elektrik", dal: "Madencilik", grade: 11, hours: 2, blocks: [2], kusak: "yeni" },
        { id: "md-y-c11-4", code: "HPNO", name: "Hidrolik-Pnömatik", dal: "Madencilik", grade: 11, hours: 2, blocks: [2], kusak: "yeni" },
        { id: "md-y-c11-5", code: "MLZB", name: "Malzeme Bilgisi", dal: "Madencilik", grade: 11, hours: 2, blocks: [2], kusak: "yeni" },
        { id: "md-y-c12-1", code: "İME", name: "İşletmelerde Mesleki Eğitim", dal: "Madencilik", grade: 12, hours: 24, blocks: [24], kusak: "yeni" },
        { id: "md-e-c10-1", code: "TMI", name: "Temel Mekanik İşlemler", dal: "Madencilik", grade: 10, hours: 2, blocks: [2], kusak: "eski" },
        { id: "md-e-c10-2", code: "YAMI", name: "Yer Altı Maden İşlemleri", dal: "Madencilik", grade: 10, hours: 6, blocks: [6], kusak: "eski" },
        { id: "md-e-c10-3", code: "MTOP", name: "Maden Topoğrafyası", dal: "Madencilik", grade: 10, hours: 3, blocks: [3], kusak: "eski" },
        { id: "md-e-c10-4", code: "BDC", name: "Bilgisayar Destekli Çizim", dal: "Madencilik", grade: 10, hours: 2, blocks: [2], kusak: "eski" },
        { id: "md-e-c11-1", code: "YUMI", name: "Yer Üstü Maden İşlemleri", dal: "Madencilik", grade: 11, hours: 6, blocks: [6], kusak: "eski" },
        { id: "md-e-c11-2", code: "SOND", name: "Sondaj", dal: "Madencilik", grade: 11, hours: 3, blocks: [3], kusak: "eski" },
        { id: "md-e-c11-3", code: "HPNO", name: "Hidrolik Pnömatik", dal: "Madencilik", grade: 11, hours: 2, blocks: [2], kusak: "eski" },
        { id: "md-e-c11-4", code: "TELK", name: "Temel Elektrik", dal: "Madencilik", grade: 11, hours: 2, blocks: [2], kusak: "eski" },
        { id: "md-e-c11-5", code: "CZEN", name: "Cevher Zenginleştirme", dal: "Madencilik", grade: 11, hours: 4, blocks: [4], kusak: "eski" },
        { id: "md-e-c12-1", code: "İME", name: "İşletmelerde Mesleki Eğitim", dal: "Madencilik", grade: 12, hours: 24, blocks: [24], kusak: "eski" }
      ];
    }

    const mt = s.alanVerileri["alan-metal"];
    if (mt && mt.courses.length === 0) {
      mt.courses = [
        { id: "mt-y-c9-0", code: "MGA", name: "Mesleki Gelişim Atölyesi", dal: "9. Sınıf Ortak", grade: 9, hours: 2, blocks: [2], kusak: "yeni" },
        { id: "mt-y-c9-1", code: "TRES", name: "Teknik Resim", dal: "9. Sınıf Ortak", grade: 9, hours: 2, blocks: [2], kusak: "yeni" },
        { id: "mt-y-c9-2", code: "EMB", name: "Endüstriyel Malzeme Bilgisi", dal: "9. Sınıf Ortak", grade: 9, hours: 2, blocks: [2], kusak: "yeni" },
        { id: "mt-y-c9-3", code: "TMI", name: "Temel Metal İşlemleri", dal: "9. Sınıf Ortak", grade: 9, hours: 6, blocks: [6], kusak: "yeni" },
        { id: "mt-y-c10-1", code: "B2BT", name: "Bilgisayarda İki Boyutlu Tasarım", dal: "Kaynak Teknolojisi", grade: 10, hours: 4, blocks: [4], kusak: "yeni" },
        { id: "mt-y-c10-2", code: "KYIL", name: "Kaynak İlkeleri", dal: "Kaynak Teknolojisi", grade: 10, hours: 2, blocks: [2], kusak: "yeni" },
        { id: "mt-y-c10-3", code: "TKIS", name: "Temel Kaynak İşlemleri", dal: "Kaynak Teknolojisi", grade: 10, hours: 7, blocks: [7], kusak: "yeni" },
        { id: "mt-y-c11-1", code: "B3BT", name: "Bilgisayarda Üç Boyutlu Tasarım", dal: "Kaynak Teknolojisi", grade: 11, hours: 4, blocks: [4], kusak: "yeni" },
        { id: "mt-y-c11-2", code: "GKMAK", name: "Gaz Korumalı Metal Ark Kaynağı", dal: "Kaynak Teknolojisi", grade: 11, hours: 8, blocks: [8], kusak: "yeni" },
        { id: "mt-y-c11-3", code: "IFV", name: "İmalatta Form Verme", dal: "Kaynak Teknolojisi", grade: 11, hours: 5, blocks: [5], kusak: "yeni" },
        { id: "mt-y-c12-1", code: "İME", name: "İşletmelerde Mesleki Eğitim", dal: "Kaynak Teknolojisi", grade: 12, hours: 24, blocks: [24], kusak: "yeni" },
        { id: "mt-e-c10-1", code: "TKT", name: "Temel Kaynak Teknolojisi", dal: "Kaynakçılık", grade: 10, hours: 2, blocks: [2], kusak: "eski" },
        { id: "mt-e-c10-2", code: "TKA", name: "Temel Kaynak Atölyesi", dal: "Kaynakçılık", grade: 10, hours: 7, blocks: [7], kusak: "eski" },
        { id: "mt-e-c10-3", code: "BKM", name: "Bilgisayarda Katı Modelleme", dal: "Kaynakçılık", grade: 10, hours: 4, blocks: [4], kusak: "eski" },
        { id: "mt-e-c11-1", code: "AKT", name: "Ark Kaynak Teknolojisi", dal: "Kaynakçılık", grade: 11, hours: 2, blocks: [2], kusak: "eski" },
        { id: "mt-e-c11-2", code: "AKA", name: "Ark Kaynak Atölyesi", dal: "Kaynakçılık", grade: 11, hours: 7, blocks: [7], kusak: "eski" },
        { id: "mt-e-c11-3", code: "GKT", name: "Gaz Korumalı Kaynak Teknolojisi", dal: "Kaynakçılık", grade: 11, hours: 2, blocks: [2], kusak: "eski" },
        { id: "mt-e-c11-4", code: "GKA", name: "Gaz Korumalı Kaynak Atölyesi", dal: "Kaynakçılık", grade: 11, hours: 6, blocks: [6], kusak: "eski" },
        { id: "mt-e-c12-1", code: "İME", name: "İşletmelerde Mesleki Eğitim", dal: "Kaynakçılık", grade: 12, hours: 24, blocks: [24], kusak: "eski" }
      ];
    }

    const mb = s.alanVerileri["alan-mobilya"];
    if (mb && mb.courses.length === 0) {
      mb.courses = [
        { id: "mb-y-c9-0", code: "MGA", name: "Mesleki Gelişim Atölyesi", dal: "9. Sınıf Ortak", grade: 9, hours: 2, blocks: [2], kusak: "yeni" },
        { id: "mb-y-c9-1", code: "TRES", name: "Teknik Resim", dal: "9. Sınıf Ortak", grade: 9, hours: 2, blocks: [2], kusak: "yeni" },
        { id: "mb-y-c9-2", code: "BABÇ", name: "Bilgisayarda Ahşap Birleştirme Çizimi", dal: "9. Sınıf Ortak", grade: 9, hours: 2, blocks: [2], kusak: "yeni" },
        { id: "mb-y-c9-3", code: "TAHU", name: "Temel Ahşap Uygulamaları", dal: "9. Sınıf Ortak", grade: 9, hours: 6, blocks: [6], kusak: "yeni" },
        { id: "mb-y-c10-1", code: "BTMÇ", name: "Bilgisayarda Temel Mobilya Çizimi", dal: "Mobilya Üretim Teknolojisi", grade: 10, hours: 4, blocks: [4], kusak: "yeni" },
        { id: "mb-y-c10-2", code: "AİM", name: "Ahşap İşleme Makineleri", dal: "Mobilya Üretim Teknolojisi", grade: 10, hours: 2, blocks: [2], kusak: "yeni" },
        { id: "mb-y-c10-3", code: "MMÜ", name: "Masif Mobilya Üretimi", dal: "Mobilya Üretim Teknolojisi", grade: 10, hours: 7, blocks: [7], kusak: "yeni" },
        { id: "mb-y-c11-1", code: "BİMR", name: "Bilgisayarda İç Mekân Resmi", dal: "Mobilya Üretim Teknolojisi", grade: 11, hours: 3, blocks: [3], kusak: "yeni" },
        { id: "mb-y-c11-2", code: "BKÜG", name: "Bilgisayar Kontrollü Üretime Giriş", dal: "Mobilya Üretim Teknolojisi", grade: 11, hours: 3, blocks: [3], kusak: "yeni" },
        { id: "mb-y-c11-3", code: "MGB", name: "Malzeme ve Gereç Bilgisi", dal: "Mobilya Üretim Teknolojisi", grade: 11, hours: 2, blocks: [2], kusak: "yeni" },
        { id: "mb-y-c11-4", code: "PMÜ", name: "Panel Mobilya Üretimi", dal: "Mobilya Üretim Teknolojisi", grade: 11, hours: 9, blocks: [9], kusak: "yeni" },
        { id: "mb-y-c12-1", code: "İME", name: "İşletmelerde Mesleki Eğitim", dal: "Mobilya Üretim Teknolojisi", grade: 12, hours: 24, blocks: [24], kusak: "yeni" },
        { id: "mb-e-c10-1", code: "MKB", name: "Makine Bilgisi", dal: "Mobilya Üretim Teknolojisi", grade: 10, hours: 2, blocks: [2], kusak: "eski" },
        { id: "mb-e-c10-2", code: "BTMÇ", name: "Bilgisayarlı Temel Mobilya Çizimi", dal: "Mobilya Üretim Teknolojisi", grade: 10, hours: 4, blocks: [4], kusak: "eski" },
        { id: "mb-e-c10-3", code: "MMÜ", name: "Masif Mobilya Üretimi", dal: "Mobilya Üretim Teknolojisi", grade: 10, hours: 7, blocks: [7], kusak: "eski" },
        { id: "mb-e-c11-1", code: "TMB", name: "Tasarım ve Malzeme Bilgisi", dal: "Mobilya Üretim Teknolojisi", grade: 11, hours: 2, blocks: [2], kusak: "eski" },
        { id: "mb-e-c11-2", code: "CNC", name: "Bilgisayar Kontrollü Makinelerde Üretim (CNC)", dal: "Mobilya Üretim Teknolojisi", grade: 11, hours: 4, blocks: [4], kusak: "eski" },
        { id: "mb-e-c11-3", code: "BİMR", name: "Bilgisayarlı İç Mekân Resmi", dal: "Mobilya Üretim Teknolojisi", grade: 11, hours: 3, blocks: [3], kusak: "eski" },
        { id: "mb-e-c11-4", code: "PMÜ", name: "Panel Mobilya Üretimi", dal: "Mobilya Üretim Teknolojisi", grade: 11, hours: 8, blocks: [8], kusak: "eski" },
        { id: "mb-e-c12-1", code: "İME", name: "İşletmelerde Mesleki Eğitim", dal: "Mobilya Üretim Teknolojisi", grade: 12, hours: 24, blocks: [24], kusak: "eski" }
      ];
    }

    const ts = s.alanVerileri["alan-tesisat"];
    if (ts && ts.courses.length === 0) {
      ts.courses = [
        { id: "ts-y-c9-0", code: "MGA", name: "Mesleki Gelişim Atölyesi", dal: "9. Sınıf Ortak", grade: 9, hours: 2, blocks: [2], kusak: "yeni" },
        { id: "ts-y-c9-1", code: "TR", name: "Teknik Resim", dal: "9. Sınıf Ortak", grade: 9, hours: 2, blocks: [2], kusak: "yeni" },
        { id: "ts-y-c9-2", code: "TTİ", name: "Temel Tesisat İşlemleri", dal: "9. Sınıf Ortak", grade: 9, hours: 8, blocks: [8], kusak: "yeni" },
        { id: "ts-y-c10-1", code: "BTMR", name: "Bilgisayarda Tesisat Meslek Resmi", dal: "Tesisat ve Enerji Sistemleri", grade: 10, hours: 4, blocks: [4], kusak: "yeni" },
        { id: "ts-y-c10-2", code: "IDGT", name: "Isıtma ve Doğal Gaz Tesisatı", dal: "Tesisat ve Enerji Sistemleri", grade: 10, hours: 7, blocks: [7], kusak: "yeni" },
        { id: "ts-y-c10-3", code: "TİEİ", name: "Tesisat ve İklimlendirme Elektrik İşlemleri", dal: "Alan Ortak (10-12)", grade: 10, hours: 2, blocks: [2], kusak: "yeni" },
        { id: "ts-y-c11-1", code: "GYCM", name: "Gaz Yakıcı Cihazların Montajı", dal: "Tesisat ve Enerji Sistemleri", grade: 11, hours: 6, blocks: [6], kusak: "yeni" },
        { id: "ts-y-c11-2", code: "TP", name: "Tesisat Projeleri", dal: "Tesisat ve Enerji Sistemleri", grade: 11, hours: 3, blocks: [3], kusak: "yeni" },
        { id: "ts-y-c11-3", code: "STS", name: "Sıhhi Tesisat Sistemleri", dal: "Tesisat ve Enerji Sistemleri", grade: 11, hours: 8, blocks: [8], kusak: "yeni" },
        { id: "ts-y-c12-1", code: "İME", name: "İşletmelerde Mesleki Eğitim", dal: "Tesisat ve Enerji Sistemleri", grade: 12, hours: 24, blocks: [24], kusak: "yeni" },
        { id: "ts-e-c10-1", code: "TEL", name: "Temel Elektrik", dal: "Alan Ortak (10-12)", grade: 10, hours: 2, blocks: [2], kusak: "eski" },
        { id: "ts-e-c10-2", code: "BDTMR", name: "Bilgisayar Destekli Tesisat Meslek Resmi", dal: "Tesisat ve Enerji Sistemleri", grade: 10, hours: 4, blocks: [4], kusak: "eski" },
        { id: "ts-e-c10-3", code: "IDGTA", name: "Isıtma ve Doğal Gaz Tesisatı Atölyesi", dal: "Tesisat ve Enerji Sistemleri", grade: 10, hours: 7, blocks: [7], kusak: "eski" },
        { id: "ts-e-c11-1", code: "TP", name: "Tesisat Projeleri", dal: "Tesisat ve Enerji Sistemleri", grade: 11, hours: 3, blocks: [3], kusak: "eski" },
        { id: "ts-e-c11-2", code: "GYCA", name: "Gaz Yakıcı Cihazlar Atölyesi", dal: "Tesisat ve Enerji Sistemleri", grade: 11, hours: 6, blocks: [6], kusak: "eski" },
        { id: "ts-e-c11-3", code: "STGEA", name: "Sıhhi Tesisat ve Güneş Enerjisi Atölyesi", dal: "Tesisat ve Enerji Sistemleri", grade: 11, hours: 8, blocks: [8], kusak: "eski" },
        { id: "ts-e-c12-1", code: "İME", name: "İşletmelerde Mesleki Eğitim", dal: "Tesisat ve Enerji Sistemleri", grade: 12, hours: 24, blocks: [24], kusak: "eski" }
      ];
    }

    const ye = s.alanVerileri["alan-yenilenebilir"];
    if (ye && ye.courses.length === 0) {
      ye.courses = [
        { id: "ye-y-c9-0", code: "MGA", name: "Mesleki Gelişim Atölyesi", dal: "9. Sınıf Ortak", grade: 9, hours: 2, blocks: [2], kusak: "yeni" },
        { id: "ye-y-c9-1", code: "YES", name: "Yenilenebilir Enerji Sistemleri", dal: "9. Sınıf Ortak", grade: 9, hours: 8, blocks: [8], kusak: "yeni" },
        { id: "ye-y-c9-2", code: "TR", name: "Teknik Resim", dal: "9. Sınıf Ortak", grade: 9, hours: 2, blocks: [2], kusak: "yeni" },
        { id: "ye-y-c10-1", code: "MEE", name: "Meslek Elektrik-Elektroniği", dal: "Yenilenebilir Enerji Teknolojileri", grade: 10, hours: 4, blocks: [4], kusak: "yeni" },
        { id: "ye-y-c10-2", code: "SKUR", name: "Santral Kurulumu", dal: "Yenilenebilir Enerji Teknolojileri", grade: 10, hours: 9, blocks: [9], kusak: "yeni" },
        { id: "ye-y-c11-1", code: "MVM", name: "Modelleme ve Montaj", dal: "Yenilenebilir Enerji Teknolojileri", grade: 11, hours: 3, blocks: [3], kusak: "yeni" },
        { id: "ye-y-c11-2", code: "SIST", name: "Santral İşletilmesi", dal: "Yenilenebilir Enerji Teknolojileri", grade: 11, hours: 6, blocks: [6], kusak: "yeni" },
        { id: "ye-y-c11-3", code: "SKO", name: "Santral Kontrol ve Otomasyonu", dal: "Yenilenebilir Enerji Teknolojileri", grade: 11, hours: 8, blocks: [8], kusak: "yeni" },
        { id: "ye-y-c12-1", code: "İME", name: "İşletmelerde Mesleki Eğitim", dal: "Yenilenebilir Enerji Teknolojileri", grade: 12, hours: 24, blocks: [24], kusak: "yeni" },
        { id: "ye-e-c10-1", code: "ATL", name: "Atölye", dal: "Yenilenebilir Enerji Teknolojileri", grade: 10, hours: 8, blocks: [8], kusak: "eski" },
        { id: "ye-e-c10-2", code: "MEE", name: "Meslek Elektrik-Elektroniği", dal: "Yenilenebilir Enerji Teknolojileri", grade: 10, hours: 3, blocks: [3], kusak: "eski" },
        { id: "ye-e-c10-3", code: "TMR", name: "Teknik ve Meslek Resim", dal: "Yenilenebilir Enerji Teknolojileri", grade: 10, hours: 2, blocks: [2], kusak: "eski" },
        { id: "ye-e-c11-1", code: "ATL", name: "Atölye", dal: "Yenilenebilir Enerji Teknolojileri", grade: 11, hours: 9, blocks: [9], kusak: "eski" },
        { id: "ye-e-c11-2", code: "MVM", name: "Modelleme ve Montaj", dal: "Yenilenebilir Enerji Teknolojileri", grade: 11, hours: 2, blocks: [2], kusak: "eski" },
        { id: "ye-e-c11-3", code: "SIST", name: "Santral İşletilmesi", dal: "Yenilenebilir Enerji Teknolojileri", grade: 11, hours: 6, blocks: [6], kusak: "eski" },
        { id: "ye-e-c12-1", code: "İME", name: "İşletmelerde Mesleki Eğitim", dal: "Yenilenebilir Enerji Teknolojileri", grade: 12, hours: 24, blocks: [24], kusak: "eski" }
      ];
    }
  }

  // Makine'nin İKİNCİ dalı — Bilgisayarlı Makine İmalatı (B şube) — ve onun
  // Ders Havuzu + sınıfları (2026 Aralık, kullanıcı isteği: "Makine Bakım
  // Onarım dalıyla Bilgisayarlı Makine İmalatı dalı olduğunu unutmuşsun,
  // B şubesini de ekle"). Kaynak: `aliosmankoc06/alan`'daki GERÇEK,
  // düzeltilmiş veri ("Alan yönetim sisteminden çeksene o bölümü komple" —
  // kullanıcı isteği), model.js'teki bilgisayarliMakineImalati* migrasyon
  // zincirinin SON (düzeltilmiş) hali birebir kopyalandı: 10-11. sınıf
  // ders saatleri oradaki son düzeltmeyle aynı (CAD 4, CNC-CAM 9, Yenilikçi
  // İmalat Yöntemleri 4 — ilk sürümdeki 3/10/3 DEĞİL). 9-B, 9-A'daki ortak
  // 9.sınıf müfredatını (dal ayrımından önce) paylaşır. 9-B/10-B/11-B o
  // sistemde HÂLÂ "şubesi/öğrencisi olmayan, ileride kullanılmak üzere"
  // (excludeFromDistribution:true) — SADECE 12-B gerçekten aktif (gerçek
  // öğrencisi/dersleri var, orada ayrıca düzeltilip doğrulanmıştı). Aynı
  // durum burada da birebir uygulandı.
  if (!s.makineBmiSubesiEklendi2026) {
    s.makineBmiSubesiEklendi2026 = true;
    const mk = s.alanVerileri["alan-makine"];
    if (mk && !mk.courses.some(c => c.dal === "Bilgisayarlı Makine İmalatı")) {
      mk.courses.push(
        { id: "mk-c10b-1", code: "BDÇ", name: "Bilgisayar Destekli Çizim", dal: "Bilgisayarlı Makine İmalatı", grade: 10, hours: 3, blocks: [3] },
        { id: "mk-c10b-2", code: "MMR", name: "Makine Meslek Resmi", dal: "Bilgisayarlı Makine İmalatı", grade: 10, hours: 3, blocks: [3] },
        { id: "mk-c10b-3", code: "İMİ", name: "İmalat İşlemleri", dal: "Bilgisayarlı Makine İmalatı", grade: 10, hours: 7, blocks: [7] },
        { id: "mk-c11b-1", code: "CAD", name: "Bilgisayar Destekli Tasarım (CAD)", dal: "Bilgisayarlı Makine İmalatı", grade: 11, hours: 4, blocks: [4] },
        { id: "mk-c11b-2", code: "CNC", name: "Bilgisayar Kontrollü Üretim (CNC-CAM)", dal: "Bilgisayarlı Makine İmalatı", grade: 11, hours: 9, blocks: [9] },
        { id: "mk-c11b-3", code: "YİY", name: "Yenilikçi İmalat Yöntemleri", dal: "Bilgisayarlı Makine İmalatı", grade: 11, hours: 4, blocks: [4] }
      );
    }
    if (mk && !mk.classes.some(c => c.id === "mk-cl-9b")) {
      const tumOgretmenler = mk.teachers.map(t => t.id);
      mk.classes.push(
        { id: "mk-cl-9b", name: "9-B", grade: 9, dal: "9. Sınıf Ortak", excludeFromDistribution: true, assignments: [
          { id: "mk-a-9b-1", courseId: "mk-c9-1", eligibleTeacherIds: tumOgretmenler.slice(), teacherCount: 1, roomIds: [] },
          { id: "mk-a-9b-2", courseId: "mk-c9-2", eligibleTeacherIds: tumOgretmenler.slice(), teacherCount: 1, roomIds: [] },
          { id: "mk-a-9b-3", courseId: "mk-c9-3", eligibleTeacherIds: tumOgretmenler.slice(), teacherCount: 1, roomIds: [] }
        ] },
        { id: "mk-cl-10b", name: "10-B", grade: 10, dal: "Bilgisayarlı Makine İmalatı", excludeFromDistribution: true, assignments: [
          { id: "mk-a-10b-1", courseId: "mk-c10b-1", eligibleTeacherIds: tumOgretmenler.slice(), teacherCount: 1, roomIds: [] },
          { id: "mk-a-10b-2", courseId: "mk-c10b-2", eligibleTeacherIds: tumOgretmenler.slice(), teacherCount: 1, roomIds: [] },
          { id: "mk-a-10b-3", courseId: "mk-c10b-3", eligibleTeacherIds: tumOgretmenler.slice(), teacherCount: 1, roomIds: [] }
        ] },
        { id: "mk-cl-11b", name: "11-B", grade: 11, dal: "Bilgisayarlı Makine İmalatı", excludeFromDistribution: true, assignments: [
          { id: "mk-a-11b-1", courseId: "mk-c11b-1", eligibleTeacherIds: tumOgretmenler.slice(), teacherCount: 1, roomIds: [] },
          { id: "mk-a-11b-2", courseId: "mk-c11b-2", eligibleTeacherIds: tumOgretmenler.slice(), teacherCount: 1, roomIds: [] },
          { id: "mk-a-11b-3", courseId: "mk-c11b-3", eligibleTeacherIds: tumOgretmenler.slice(), teacherCount: 1, roomIds: [] }
        ] },
        { id: "mk-cl-12b", name: "12-B", grade: 12, dal: "Bilgisayarlı Makine İmalatı", assignments: [
          { id: "mk-a-12b-1", courseId: "mk-sec-3", eligibleTeacherIds: ["mk-t3"], teacherCount: 1, roomIds: [] },
          { id: "mk-a-12b-2", courseId: "mk-sec-4", eligibleTeacherIds: ["mk-t3"], teacherCount: 1, roomIds: [] }
        ] }
      );
    }
  }

  // Diğer 7 alanın sınıfları + ders ataması (2026 Aralık, kullanıcı
  // isteği: okuldaki gerçek şube harfleri tek tek verildi — Elektrik C ve
  // D [tek dalı iki paralel şube olarak okutuyor, Makine'nin aksine bu İKİ
  // AYRI DAL DEĞİL], Otomasyon O, Maden M, Metal F, Mobilya H, Tesisat T,
  // Yenilenebilir Enerji Y; "sadece bizim bölüm [Makine] iki dal olarak"
  // diye kullanıcı açıkça belirtti. Bu 7 alanın HER BİRİ yıllarca gerçek
  // öğrencilerle çalışıyor (Makine'nin yeni açılan B dalının aksine
  // "henüz öğrencisi olmayan" bir durum YOK) — o yüzden hepsi başından
  // itibaren AKTİF (excludeFromDistribution yok). 9.sınıf dersleri "yeni"
  // (2026 Maarif Modeli) kuşaktan, 10-11-12.sınıf dersleri "eski" (2024)
  // kuşaktan seçildi (bkz. CLAUDE.md, "Çerçeve öğretim programı taraması").
  // Öğretmen/derslik verisi HENÜZ YOK (kullanıcı ayrıca gönderecek) —
  // eligibleTeacherIds bilerek BOŞ bırakıldı, uydurma isim YOK.
  if (!s.diger7AlanSiniflariEklendi2026) {
    s.diger7AlanSiniflariEklendi2026 = true;
    const subeliSiniflarEkle = (alanId, subeHarfleri, dersSetleri) => {
      const alan = s.alanVerileri[alanId];
      if (!alan || alan.classes.length > 0) return;
      subeHarfleri.forEach(sube => {
        [9, 10, 11, 12].forEach(grade => {
          const dersler = dersSetleri[grade];
          alan.classes.push({
            id: uid("cl"),
            name: grade + "-" + sube,
            grade: grade,
            dal: dersler.dal,
            assignments: dersler.courses.map(c => ({ id: uid("a"), courseId: c.id, eligibleTeacherIds: [], teacherCount: 1, roomIds: [] }))
          });
        });
      });
    };
    const bul = (alanId, idPrefix) => s.alanVerileri[alanId] ? s.alanVerileri[alanId].courses.filter(c => c.id.startsWith(idPrefix)) : [];

    subeliSiniflarEkle("alan-elektrik", ["C", "D"], {
      9: { dal: "9. Sınıf Ortak", courses: bul("alan-elektrik", "el-y-c9-") },
      10: { dal: "Elektrik Tesisatları ve Dağıtımı", courses: bul("alan-elektrik", "el-e-c10-") },
      11: { dal: "Elektrik Tesisatları ve Dağıtımı", courses: bul("alan-elektrik", "el-e-c11-") },
      12: { dal: "Elektrik Tesisatları ve Dağıtımı", courses: bul("alan-elektrik", "el-e-c12-") }
    });
    subeliSiniflarEkle("alan-otomasyon", ["O"], {
      9: { dal: "9. Sınıf Ortak", courses: bul("alan-otomasyon", "ot-y-c9-") },
      10: { dal: "Endüstriyel Otomasyon Teknolojileri", courses: bul("alan-otomasyon", "ot-e-c10-") },
      11: { dal: "Endüstriyel Otomasyon Teknolojileri", courses: bul("alan-otomasyon", "ot-e-c11-") },
      12: { dal: "Endüstriyel Otomasyon Teknolojileri", courses: bul("alan-otomasyon", "ot-e-c12-") }
    });
    subeliSiniflarEkle("alan-maden", ["M"], {
      9: { dal: "9. Sınıf Ortak", courses: bul("alan-maden", "md-y-c9-") },
      10: { dal: "Madencilik", courses: bul("alan-maden", "md-e-c10-") },
      11: { dal: "Madencilik", courses: bul("alan-maden", "md-e-c11-") },
      12: { dal: "Madencilik", courses: bul("alan-maden", "md-e-c12-") }
    });
    subeliSiniflarEkle("alan-metal", ["F"], {
      9: { dal: "9. Sınıf Ortak", courses: bul("alan-metal", "mt-y-c9-") },
      10: { dal: "Kaynakçılık", courses: bul("alan-metal", "mt-e-c10-") },
      11: { dal: "Kaynakçılık", courses: bul("alan-metal", "mt-e-c11-") },
      12: { dal: "Kaynakçılık", courses: bul("alan-metal", "mt-e-c12-") }
    });
    subeliSiniflarEkle("alan-mobilya", ["H"], {
      9: { dal: "9. Sınıf Ortak", courses: bul("alan-mobilya", "mb-y-c9-") },
      10: { dal: "Mobilya Üretim Teknolojisi", courses: bul("alan-mobilya", "mb-e-c10-") },
      11: { dal: "Mobilya Üretim Teknolojisi", courses: bul("alan-mobilya", "mb-e-c11-") },
      12: { dal: "Mobilya Üretim Teknolojisi", courses: bul("alan-mobilya", "mb-e-c12-") }
    });
    subeliSiniflarEkle("alan-tesisat", ["T"], {
      9: { dal: "9. Sınıf Ortak", courses: bul("alan-tesisat", "ts-y-c9-") },
      10: { dal: "Tesisat ve Enerji Sistemleri", courses: bul("alan-tesisat", "ts-e-c10-") },
      11: { dal: "Tesisat ve Enerji Sistemleri", courses: bul("alan-tesisat", "ts-e-c11-") },
      12: { dal: "Tesisat ve Enerji Sistemleri", courses: bul("alan-tesisat", "ts-e-c12-") }
    });
    subeliSiniflarEkle("alan-yenilenebilir", ["Y"], {
      9: { dal: "9. Sınıf Ortak", courses: bul("alan-yenilenebilir", "ye-y-c9-") },
      10: { dal: "Yenilenebilir Enerji Teknolojileri", courses: bul("alan-yenilenebilir", "ye-e-c10-") },
      11: { dal: "Yenilenebilir Enerji Teknolojileri", courses: bul("alan-yenilenebilir", "ye-e-c11-") },
      12: { dal: "Yenilenebilir Enerji Teknolojileri", courses: bul("alan-yenilenebilir", "ye-e-c12-") }
    });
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
/* ============ Genel Geri Al / İleri Al ============
   Hangi alanda/modülde/sekmede olunursa olsun çalışan çok adımlı geri al/
   ileri al — Ali Osman Koç'un kendi Alan Yönetim Sistemi'ndeki aynı desen
   (model.js, genelGeriAl/genelIleriAl). Her save() çağrısından ÖNCEKİ tam
   OKUL durumunu (localStorage'a yazılmış hâliyle) bir yığında (undoStack)
   biriktirir — bu, 8 alanın HEPSİNİ kapsar (undo tek bir alana değil, o anki
   TÜM okul durumuna döner). Bellek şişmesin diye en fazla UNDO_STACK_MAX adım
   saklanır. Geri al/ileri al SIRASINDA DEĞİL, yeni bir değişiklik yapılınca
   redoStack sıfırlanır — Word'de yeni bir şey yazınca "ileri" seçeneğinin
   kaybolması gibi. */
let undoStack = [];
let redoStack = [];
let undoRedoInProgress = false;
const UNDO_STACK_MAX = 50;
// Arşiv Görüntüleme modunda (aşağıda, Yıl Arşivi bölümü) iken save()/
// genelGeriAl/genelIleriAl BAŞTAN ÇIKAR — salt okunur gösterimde
// yanlışlıkla yapılan hiçbir tıklama gerçek veriye (localStorage/undo
// yığını) karışmasın diye, tıpkı aliosmankoc06/alan'daki aynı korumada
// olduğu gibi.
let arsivGoruntulemeId = null;
function save() {
  if (arsivGoruntulemeId) return;
  try {
    const prevRaw = localStorage.getItem(LS_KEY);
    if (!undoRedoInProgress) {
      if (prevRaw) {
        undoStack.push(prevRaw);
        if (undoStack.length > UNDO_STACK_MAX) undoStack.shift();
      }
      redoStack = [];
    }
    localStorage.setItem(LS_KEY, JSON.stringify(OKUL));
    sonKayitZamani = new Date();
    sonKayitDurumunuGoster();
    if (typeof renderUndoRedoBar === "function") renderUndoRedoBar();
  } catch (e) {
    console.error("Kaydetme hatası:", e);
  }
}
function genelGeriAl() {
  if (arsivGoruntulemeId || !undoStack.length) return;
  const currentRaw = localStorage.getItem(LS_KEY);
  const prevRaw = undoStack.pop();
  let restored;
  try { restored = normalizeState(JSON.parse(prevRaw)); } catch (e) { return; }
  if (currentRaw) {
    redoStack.push(currentRaw);
    if (redoStack.length > UNDO_STACK_MAX) redoStack.shift();
  }
  OKUL = restored;
  if (!OKUL.aktifAlanId || !OKUL.alanVerileri[OKUL.aktifAlanId]) OKUL.aktifAlanId = ALAN_TANIMLARI[0].id;
  S = OKUL.alanVerileri[OKUL.aktifAlanId];
  undoRedoInProgress = true;
  save();
  undoRedoInProgress = false;
  if (typeof undoRedoEkraniGuncelle === "function") undoRedoEkraniGuncelle();
}
function genelIleriAl() {
  if (arsivGoruntulemeId || !redoStack.length) return;
  const currentRaw = localStorage.getItem(LS_KEY);
  const nextRaw = redoStack.pop();
  let restored;
  try { restored = normalizeState(JSON.parse(nextRaw)); } catch (e) { return; }
  if (currentRaw) {
    undoStack.push(currentRaw);
    if (undoStack.length > UNDO_STACK_MAX) undoStack.shift();
  }
  OKUL = restored;
  if (!OKUL.aktifAlanId || !OKUL.alanVerileri[OKUL.aktifAlanId]) OKUL.aktifAlanId = ALAN_TANIMLARI[0].id;
  S = OKUL.alanVerileri[OKUL.aktifAlanId];
  undoRedoInProgress = true;
  save();
  undoRedoInProgress = false;
  if (typeof undoRedoEkraniGuncelle === "function") undoRedoEkraniGuncelle();
}
/* ============ Yıl Arşivi (Dönem Arşivi benzeri) ============
   Ali Osman Koç'un kendi Alan Yönetim Sistemi'ndeki "Yeni Öğretim Yılına
   Geç" ile AYNI, kasıtlı olarak MUHAFAZAKAR mantık: öğretim yılı etiketi
   değişir, geçiş ÖNCESİ TÜM okulun (8 alan) hali otomatik arşivlenir —
   ama sınıflar/ders atamaları/programlar OLDUĞU GİBİ kalır, sınıfları bir
   üst seviyeye taşımak (9-A'yı 10-A yapmak vb.) kullanıcının kendi
   elleriyle "Sınıflar ve Ders Atama"dan yapacağı bir iştir (otomatik
   tahmin yapılmaz — her okulun/alanın şube adlandırması farklı olabilir,
   yanlış bir otomatik eşleme veri bozar).
   Arşiv kaydı, ana OKUL kaydının (her save()'de yazılan LS_KEY) İÇİNE
   GÖMÜLMEZ — ayrı bir localStorage anahtarında tutulur. aliosmankoc06/alan
   sisteminde "arşiv her save()'de ana kayda gömülüyordu" hatası (katlanarak
   büyüme, bkz. o projenin CLAUDE.md'si) burada en baştan böyle önlenmiş
   olur; bu sistemde veri hacmi zaten çok daha küçük (sadece ders programı)
   olduğu için IndexedDB'ye gerek duyulmadı. */
const OKUL_ARSIV_KEY = "okul-sistem-arsiv-v1";
function okulArsivListesiYukle() {
  try {
    const raw = localStorage.getItem(OKUL_ARSIV_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch (e) { return []; }
}
function okulArsivListesiKaydet(liste) {
  try { localStorage.setItem(OKUL_ARSIV_KEY, JSON.stringify(liste)); } catch (e) { console.error("Arşiv kaydetme hatası:", e); }
}
// hangiOkul: arşivlenecek OKUL nesnesi — varsayılan canlı OKUL, ama
// arsivCanliyaGeriYukle gibi durumlarda "geri yüklemeden önceki" ayrı bir
// anlık görüntüyü arşivlemek için de kullanılır.
function donemArsiviKaydet(etiket, hangiOkul) {
  const kopya = JSON.parse(JSON.stringify(hangiOkul || OKUL));
  const kayit = { id: uid("arsiv"), etiket: etiket.trim(), tarih: new Date().toLocaleDateString("tr-TR"), veri: kopya };
  const liste = okulArsivListesiYukle();
  liste.push(kayit);
  okulArsivListesiKaydet(liste);
  return kayit;
}
function donemArsiviSil(id) {
  if (!confirm("Bu arşiv kaydı kalıcı olarak silinecek. Emin misiniz?")) return;
  okulArsivListesiKaydet(okulArsivListesiYukle().filter(a => a.id !== id));
  if (typeof renderYilWidget === "function") renderYilWidget();
  if (typeof renderMain === "function") renderMain();
}
/* ---- Arşiv Görüntüleme (salt okunur) ----
   Sol menüdeki TÜM modüller (hangi alanda olursa olsun) o arşivin
   dondurulmuş haliyle gezilebilir — ama save() yukarıda arsivGoruntulemeId
   doluyken baştan çıktığı için buradaki hiçbir tıklama gerçek veriye
   karışmaz. "Canlı Çalışmaya Dön" gerçek OKUL'u localStorage'dan yeniden
   okuyup kaldığı yerden devam ettirir. */
let arsivGercekOkul = null;
function arsivGoruntulemeyeGir(id) {
  const kayit = okulArsivListesiYukle().find(a => a.id === id);
  if (!kayit) { alert("Arşiv kaydı bulunamadı."); return; }
  if (!arsivGoruntulemeId) arsivGercekOkul = OKUL;
  arsivGoruntulemeId = id;
  OKUL = normalizeState(JSON.parse(JSON.stringify(kayit.veri)));
  if (!OKUL.aktifAlanId || !OKUL.alanVerileri[OKUL.aktifAlanId]) OKUL.aktifAlanId = ALAN_TANIMLARI[0].id;
  S = OKUL.alanVerileri[OKUL.aktifAlanId];
  if (typeof closeModal === "function") closeModal();
  if (typeof undoRedoEkraniGuncelle === "function") undoRedoEkraniGuncelle();
  if (typeof renderArsivBanner === "function") renderArsivBanner();
}
function arsivGoruntulemedenCik() {
  if (!arsivGoruntulemeId) return;
  OKUL = arsivGercekOkul;
  arsivGercekOkul = null;
  arsivGoruntulemeId = null;
  if (typeof closeModal === "function") closeModal();
  if (typeof undoRedoEkraniGuncelle === "function") undoRedoEkraniGuncelle();
  if (typeof renderArsivBanner === "function") renderArsivBanner();
}
// Bir arşivi, güncel/canlı çalışmanın YERİNE kalıcı olarak geri yükler.
// Güvenlik için: geri yüklemeden hemen önceki hal de önce ayrıca arşivlenir.
function arsivCanliyaGeriYukle(id) {
  if (arsivGoruntulemeId) { alert('Önce "Canlı Çalışmaya Dön" ile arşiv görüntülemeden çıkın, sonra tekrar deneyin.'); return; }
  const kayit = okulArsivListesiYukle().find(a => a.id === id);
  if (!kayit) { alert("Arşiv kaydı bulunamadı."); return; }
  if (!confirm(`"${kayit.etiket}" arşivi, GÜNCEL/CANLI çalışmanızın YERİNE geri yüklenecek — tüm alanların ders programı verisi bu arşivdeki haline dönecek.\n\nGüvenlik için şu anki haliniz önce otomatik olarak ayrı bir arşive kaydedilecek, hiçbir veri kaybolmaz.\n\nDevam edilsin mi?`)) return;
  const simdikiYil = OKUL.ogretimYili || "Geri Yüklemeden Önceki";
  donemArsiviKaydet(simdikiYil + " (Geri Yüklemeden Önceki Hâl)");
  OKUL = normalizeState(JSON.parse(JSON.stringify(kayit.veri)));
  if (!OKUL.aktifAlanId || !OKUL.alanVerileri[OKUL.aktifAlanId]) OKUL.aktifAlanId = ALAN_TANIMLARI[0].id;
  S = OKUL.alanVerileri[OKUL.aktifAlanId];
  save();
  if (typeof closeModal === "function") closeModal();
  if (typeof undoRedoEkraniGuncelle === "function") undoRedoEkraniGuncelle();
  alert(`"${kayit.etiket}" arşivi canlı çalışmanıza geri yüklendi.`);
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
