# Proje notları

Bu sistem Ali Osman Koç'un (Alan Şefi) kendi "Makine ve Tasarım Teknolojisi
Alanı Yönetim Sistemi"nden (ayrı repo: `aliosmankoc06/alan`) KASITLI OLARAK
bağımsız, ayrı bir sistemdir: Soma Mesleki ve Teknik Anadolu Lisesi'nin
**tüm alanlarının** ders programını tek bir yerden hazırlamak için var.
Ali Osman Koç burada "okul yönetimi" sıfatıyla her alanın verisini kendisi
girer/yükler — alan şefleri ayrı giriş yapmaz.

## Kapsam (bilerek dar tutuldu)

SADECE ders programı hazırlamayla ilgili: Ders Havuzu, Öğretmenler,
Sınıflar ve Ders Atama, Derslikler, Koordinatörlük (işletme/staj ziyaret
takibi), Programlar (otomatik dağıtım + öğretmen bazlı düzenleme), Ders
Doluluk, Ders Dağılım Çizelgesi, Derslik Dağılım Çizelgesi. Norm Kadro,
Staj Yerleştirme, Öğrenci Listesi, Performans, Sınav, Yıllık/Günlük Plan
**YOK** — bunlar `aliosmankoc06/alan`'a özgü, kullanıcı açıkça "sadece ders
programı yapmak için olacak" dedi (2026 Aralık).

## Mimari: 8 alan, tam izole

`model.js`'teki `ALAN_TANIMLARI` (8 sabit alan) her biri `OKUL.alanVerileri`
altında TAM BAĞIMSIZ bir çalışma alanı tutar (kendi öğretmenleri, dersleri,
sınıfları, derslikleri, programı — bkz. `bosAlanVerisi()`). `S` değişkeni
HER ZAMAN "o an aktif alanın" nesnesinin KENDİSİNE (referans, kopya değil)
eşittir — `setAktifAlan(id)` sadece `S`'i yeniden ATAR. Bu sayede
`scheduler.js` (dağıtım motoru — tryPlaceAssignmentWithTeam,
findBestTeamForAssignment, distributeAllBestAsync) `aliosmankoc06/alan`'dan
**TEK SATIR DEĞİŞİKLİK OLMADAN** kopyalandı: S.teachers/S.courses/
S.classes/S.rooms/S.schedule gibi bütün referanslar hâlâ "aktif alanın"
verisine işaret ediyor, scheduler.js'in buna karışması gerekmiyor.

Okul geneli PAYLAŞILAN tek şey: `OKUL.kurumBilgileri` (okul adı/şehir/
müdür adı) ve `OKUL.alanAdlariOverride` (8 alanın görünen adı, Ayarlar'dan
değiştirilebilir). `S.imzaListesi`, `S.hoursPerDay`, `S.schedulePrograms`
vb. HER ŞEY alan-özel.

## Alan sisteminden (aliosmankoc06/alan) BİLEREK basitleştirilenler

- **"Dal" kavramı**: orijinal sistemdeki çok-dal yönetim alt sistemi
  (dalTanimlari/dalFiltresi/DAL_LABELS) burada YOK — sadece serbest metin
  bir `dal` etiketi (ders ve sınıf kartlarında, filtre işlevi olmadan).
- **Norm Kadro bağlantılı otomatik öğretmen sayısı** (`otomatikOgretmenSayisi`)
  YOK — "Öğretmen sayısı" alanı serbestçe girilen bir sayı (taban yok,
  varsayılan 1).
- **"İdari Görevler" sınıfı** (`cl-idari` sabit id) otomatik oluşmuyor —
  "Sınıflar ve Ders Atama" ekranındaki "+ İdari Görevler Sınıfı Ekle"
  butonuyla isteğe bağlı kurulur. scheduler.js bu sabit id'yi (fiziksel
  mekan gerektirmeyen, birden fazla öğretmenin aynı anda görev alabildiği
  özel sınıf) hâlâ tanıyor — orijinal sistemle birebir aynı davranış.
- **Öğretmen "gün bazlı izin" (timeOff sabah/öğleden sonra/tam gün)**
  PORT EDİLMEDİ — orijinal sistemde bu veri alanı ve `isTeacherOffAt`
  fonksiyonu vardı ama hiçbir ekranda bunu DÜZENLEYEN bir arayüz yoktu
  (ölü kod, grep ile doğrulandı: `setTeacherTimeOff`'a hiçbir onclick
  bağlı değildi). Saat bazlı "boşta kilitle" (`teacherBlockedSlots`,
  Programlar ekranındaki hücre tıklaması) zaten aynı işlevi görüyor ve
  gerçekten kullanılabilir durumda — o taşındı.
- **Dönem Arşivi / Kayıtlı Programlar / Bulut Senkronu (Firebase)** YOK —
  tek bir localStorage anahtarında (`okul-sistem-v1`) saklanıyor. İleride
  istenirse eklenebilir ama ilk sürümde kapsam dışı bırakıldı.
- **Ders Bilgi Formu (DBF) kütüphanesi/görüntüleyici** YOK — ders havuzuna
  girilecek dersler (ad, haftalık saat) Ali Osman Koç'un gönderdiği DBF
  PDF'lerinden OKUNUP Ders Havuzu'na elle/manuel girilir, ayrı bir DBF
  tarayıcı ekranına gerek yok (sadece ders programı için önemli olan ad +
  saat + blok bilgisi kullanılıyor).

## Yazdırma kuralları — `aliosmankoc06/alan` ile AYNI disiplin

- PDF/Word/ekran tutarlı olmalı: yeni bir stil `app.css`'e eklenince
  `web-belgeler.js`'teki `webBuildWordHtml()`'e de eklenmeli.
  `table-layout:fixed` + `<colgroup>` yüzdeleri kullan, ASLA
  `display:flex`/`display:grid` yazdırılan içerikte.
  Bir düzeltme gerçek PDF render + piksel/metin doğrulaması (Playwright
  `page.pdf()`) olmadan "düzeldi" denmemeli.
- Ders/Derslik Dağılım Çizelgesi (GÜN×SAAT×ÖĞRETMEN/MEKAN ızgarası) zaten
  gerçek PDF'te ölçülmüş bir desen taşıyor (`aliosmankoc06/alan`'dan
  BİREBİR kopyalandı): gövde hücreleri 6.5px (okunabilirlik sınırı),
  öğretmen adı/unvanı ve gün adı 8.5-9px (tek satır/sütun oldukları için
  büyütmenin sayfa sayısını arttırma riski yok). Bkz. `.ders-dagitim-tablo`
  app.css'te.

## Makine ve Tasarım Teknolojisi Alanı — ilk veri (2026 Aralık)

Kullanıcı isteği: "makine bölümünün bilgilerini aynen alıp oraya işle."
`model.js`'teki `normalizeState()`'in sonunda bir kerelik, flag'li bir
migrasyon (`s.makineIlkVeriYuklendi2026`) `alan-makine`'yi
`aliosmankoc06/alan`'daki GERÇEK, hâlihazırda kullanılan öğretmen (6
kişi)/ders havuzu (15 ders)/derslik (6 mekan, 2026 Aralık'taki gerçek
düzeltmeden sonraki hal) ve sınıf (9-A/10-A/11-A/12-A + İdari Görevler,
gerçek ders atamaları ve öğretmen sayılarıyla) verisiyle dolduruyor —
diğer 7 alan BOŞ bırakıldı. 9-B/10-B/11-B/12-B (Bilgisayarlı Makine
İmalatı dalı şubeleri) BİLEREK dahil edilmedi — bu oturumda onların
GÜNCEL ders atama verisine erişim yoktu, yanlış/eksik veri taşımaktansa
boş bırakılıp kullanıcıya sorulması tercih edildi. Migrasyon, alan-makine
hâlâ TAMAMEN BOŞSA (teachers/courses/classes/rooms hepsi boş) çalışır —
kullanıcı kendi eliyle bir şey eklediyse veya bilerek silip boş
bıraktıysa ASLA üzerine yazmaz (bkz. `aliosmankoc06/alan`'ın kendi
"fix source + flag'li bir kerelik migrasyon" geleneğiyle aynı desen).

## Diğer 7 alanın Ders Havuzu — çerçeve öğretim programı taraması (2026 Aralık)

Kullanıcı, okuldaki 7 alanın (Makine hariç) resmî çerçeve öğretim programı
(ÇÖP) PDF'lerini gönderdi — her alan için ÜÇ ayrı belge ("_9"/"_10"/"_11"
son ekli), çünkü müfredat reform yılı (2026-2027) itibariyle bu sene başlayan
9. sınıflar YENİ müfredatı (Türkiye Yüzyılı Maarif Modeli 2026) takip ediyor,
mevcut 10. ve 11. sınıflar ise hâlâ bir önceki (2024) müfredatı takip ediyor.
"_10" ve "_11" belgeleri incelemede AYNI 2024 belgesi çıktı (reform sadece bu
seneki 9. sınıflardan başladığı için 10. ve 11. sınıflar aynı eski müfredata
tabi) — yani pratikte sadece İKİ kuşak var: **"yeni"** (2026 Maarif Modeli,
bu seneki 9'lar → 4 yıl boyunca bunu takip edecekler) ve **"eski"** (2024,
şu an 10-11-12. sınıfta olanlar). `course.kusak` alanı ("yeni"/"eski") bunu
ayırt eder; `course.grade` HER ZAMAN kesin bir sınıf sayısıdır (aralık değil).

Kullanıcı, okulun **Anadolu Meslek Programı** uyguladığını ve her alanda
FİİLEN açık olan TEK dalı tek tek onayladı (AskUserQuestion ile, bölüm
bölüm soruldu):
- Elektrik-Elektronik Teknolojisi Alanı → **Elektrik Tesisatları ve Dağıtımı**
  (6 daldan sadece bu; "Asansör ve Elektromekanik Taşıyıcılar", "Elektronik
  ve Haberleşme", "Endüstriyel Bakım Onarım", "Elektrikli Cihazlar Teknik
  Servisi", "Savunma Elektronik Sistemleri" YOK)
- Endüstriyel Otomasyon Teknolojileri Alanı → tek dalı (Endüstriyel Otomasyon
  Teknolojileri) var
- Maden Teknolojisi Alanı → tek dalı (Madencilik) var
- Metal Teknolojisi Alanı → **Kaynak Teknolojisi** (yeni müfredattaki adı;
  eski müfredatta "Kaynakçılık" — AYNI fiziksel dal). "Metal Doğrama",
  "Metal Tasarım ve İmalat", "Alüminyum Yapı Sistemleri" YOK (son ikisi
  zaten sadece yeni müfredatla gelen dallar, okulda açılmadı)
- Mobilya ve İç Mekân Tasarımı Alanı → **Mobilya Üretim Teknolojisi**
  ("İç Mekân Ressamlığı" dalı YOK)
- Tesisat ve İklimlendirme Teknolojisi Alanı → **Tesisat ve Enerji
  Sistemleri** ("Soğutma ve İklimlendirme Sistemleri" dalı YOK)
- Yenilenebilir Enerji Sistemleri Alanı → tek dalı (Yenilenebilir Enerji
  Teknolojileri) var

`normalizeState()`'in sonunda bir kerelik, flag'li bir migrasyon
(`s.digerAlanlarDersHavuzu2026Yuklendi`) bu 7 alanın `courses` dizisini,
SADECE o alan hâlâ TAMAMEN BOŞSA (Makine'deki aynı güvenlik deseni),
yukarıdaki onaylı dalın hem "yeni" hem "eski" kuşak derslerini resmî
ÇÖP'lerden PDF okuyarak dolduruyor. Her ders kaydında `dal` alanı ya
"9. Sınıf Ortak" (alan ortak 9.sınıf dersleri), ya onaylı dal adının
kendisi, ya da "Alan Ortak (10-12)" (birden fazla dala ortak okutulan ders,
ör. Elektrik'teki "Elektrik-Elektronik Esasları") olabilir — bu alan SADECE
görsel/bilgi amaçlıdır, scheduler.js hiç okumaz (grep ile doğrulandı).

"Mesleki Gelişim Atölyesi" (9.sınıf, 2 saat) ve "İşletmelerde Mesleki
Eğitim" (12.sınıf, 24 saat) her alanın kendi ÇÖP'ündeki alana-özgü ders
tablosunda AYRI bir modül/öğrenme birimi içermediği için (atölye/işyeri
dersi, Makine'deki "9. Sınıf Ortak" MGA kaydıyla aynı desen) elle,
TUTARLI şekilde her 7 alana da eklendi — her sınıf seviyesi için resmî
"Meslek Ders Saati Toplamı" (9:12, 10:13, 11:17, 12:24 — bu rakamlar
TÜM 7 alanda aynı, Anadolu Meslek Programı'nın millî standardı) ile
Playwright'ta birebir doğrulandı.

**Henüz eklenmeyenler:** öğretmen listesi, derslik/atölye listesi, sınıf
listesi + ders ataması — bunlar için gerçek/güncel veri yoktu, kullanıcı
ayrıca gönderecek (bkz. "Veri girişi akışı" altta). Yani şu an bu 7 alanın
Ders Havuzu dolu ama Öğretmenler/Sınıflar/Derslikler sekmeleri hâlâ boş.

## Genel Geri Al / İleri Al, Yıl Arşivi, eksik yazdırma araç çubukları (2026 Aralık)

Kullanıcı isteği: "yıl yıl kaydedebilecek şekilde hazırladın mı, bir de
geri/ileri butonu, bir de yazdırma ayarları." Üçü de `aliosmankoc06/alan`
sistemindeki AYNI, kanıtlanmış desenlerle eklendi:

- **Geri Al/İleri Al** (model.js: `undoStack`/`redoStack`/`genelGeriAl`/
  `genelIleriAl`): her `save()`'den önceki TAM `OKUL` durumunu (8 alanın
  hepsi) yığınlıyor — alan sistemindekinden tek farkı, oradaki `S` zaten
  tüm state iken burada `S` sadece aktif alanın referansı olduğu için
  geri/ileri al `OKUL`'u değiştirip `S`'i yeniden atıyor. En fazla 50 adım.
  Sidebar'da `#undo-redo-bar` (views.js `renderUndoRedoBar`).
- **Yıl Arşivi** (model.js, "Yıl Arşivi" bölümü): `OKUL.ogretimYili` yeni
  bir üst-seviye alan. Arşiv kayıtları ayrı bir localStorage anahtarında
  (`okul-sistem-arsiv-v1`) — ana `OKUL` kaydının İÇİNE GÖMÜLMÜYOR (alan
  sistemindeki "her save()'de katlanarak büyüme" hatası böylece en baştan
  önlendi; bu sistemde veri hacmi zaten çok daha küçük olduğu için
  IndexedDB'ye gerek duyulmadı). `yeniOgretimYilinaGec()` KASITLI OLARAK
  SADE: geçiş öncesi TÜM okulu arşivler, öğretim yılı etiketini günceller,
  ama sınıflar/ders atamaları/programlar DOKUNULMADAN kalır — sınıfları
  bir üst seviyeye taşımak kullanıcının "Sınıflar ve Ders Atama"dan kendi
  yapacağı bir iştir (alan sistemindeki `yeniOgretimYilinaGec`'in GERÇEK
  davranışı da budur, otomatik terfi YAPMAZ). Arşiv Görüntüleme (salt
  okunur, `arsivGoruntulemeId`) modunda `save()`/`genelGeriAl`/
  `genelIleriAl` baştan çıkar — Playwright'ta doğrulandı (arşiv modunda
  yapılan değişiklik localStorage'a hiç yazılmadı). Sidebar'da `#yil-widget`
  (yıl çipi, tıklanınca `openYilSeciciModal()`), üstte `#arsiv-banner`
  (arşiv modundayken "Canlı Çalışmaya Dön" uyarısı).
- **Eksik yazdırma araç çubukları**: Derslikler, Sınıflar ve Ders Atama,
  Koordinatörlük ekranlarına da `belgeAracCubugu()` + `.print-area` eklendi
  (diğer 5 ekranla aynı desen) — "Sınıflar ve Ders Atama" editör ekranı
  olduğu için yazdırılan hali tüm sınıfların özet tablosu (sınıf/dal/
  atanmış dersler/toplam saat).

## Okuldaki gerçek şubeler + Makine'nin 2. dalı (2026 Aralık)

Kullanıcı okuldaki GERÇEK şube harflerini tek tek verdi (sesli mesaj,
birkaç tur netleştirme sonrası):

- **Makine**: A = Makine Bakım Onarım dalı, B = **Bilgisayarlı Makine
  İmalatı dalı** (kullanıcı: "Makine Bakım Onarım dalıyla Bilgisayarlı
  Makine İmalatı dalı olduğunu unutmuşsun" — B şubesi hiç yoktu, eklendi).
  **SADECE Makine'de 2 ayrı DAL var** — kullanıcı açıkça belirtti ("iki
  dal olarak sadece bizim bölüm var").
- **Elektrik**: C ve D — bunlar 2 ayrı dal DEĞİL, Elektrik Tesisatları ve
  Dağıtımı dalının 2 paralel ŞUBESİ (aynı ders/saat, iki ayrı sınıf seti).
- **Otomasyon**: O · **Maden**: M · **Metal**: F · **Mobilya**: H ·
  **Tesisat**: T · **Yenilenebilir Enerji**: Y — hepsi tek şube.

`normalizeState()`'te iki yeni, birbirinden bağımsız flag'li migrasyon:

1. **`s.makineBmiSubesiEklendi2026`** — Makine'nin BMI dalı Ders
   Havuzu'na (10.sınıf: Bilgisayar Destekli Çizim 3sa/Makine Meslek Resmi
   3sa/İmalat İşlemleri 7sa; 11.sınıf: CAD 4sa/CNC-CAM 9sa/Yenilikçi
   İmalat Yöntemleri 4sa) ve 9-B/10-B/11-B/12-B sınıflarına ekleniyor.
   Kaynak: `aliosmankoc06/alan`'daki model.js — kullanıcı isteği ("Alan
   yönetim sisteminden çeksene o bölümü komple") üzerine o sistemin KENDİ
   migrasyon zincirinin SON, düzeltilmiş hali (ilk sürümdeki 3/10/3 saat
   DEĞİL, düzeltilmiş 4/9/4) birebir buraya taşındı. **9-B/10-B/11-B
   `excludeFromDistribution:true`** — o sistemde hâlâ "şubesi/öğrencisi
   olmayan, ileride kullanılmak üzere" durumunda; **12-B AKTİF** (gerçek
   öğrencisi/dersleri var, o sistemde ayrıca doğrulanmıştı) — öğretmeni de
   oradaki gibi SADECE Gökhan Arslan (mk-t3).
2. **`s.diger7AlanSiniflariEklendi2026`** — diğer 7 alanın hepsine
   (Elektrik'te C+D olmak üzere) 9-12. sınıf sınıfları, kendi Ders
   Havuzu'ndaki doğru kuşaktan (9.sınıf "yeni" 2026 Maarif Modeli,
   10-11-12.sınıf "eski" 2024) ders atamalarıyla birlikte eklendi. Bu 7
   alan Makine'nin B dalının aksine YILLARDIR gerçek öğrencilerle
   çalışıyor, o yüzden HİÇBİRİ `excludeFromDistribution` değil — hepsi
   aktif. `eligibleTeacherIds` bilerek BOŞ bırakıldı (bu alanlarda henüz
   hiç öğretmen yok, uydurma isim YOK) — kullanıcı öğretmen listesini
   gönderince "Sınıflar ve Ders Atama"dan doldurulacak.

Her alanda sınıf başına toplam ders saati (Playwright'ta doğrulandı):
9.sınıf 12, 10.sınıf 13, 11.sınıf 17, 12.sınıf 24 — bu, Anadolu Meslek
Programı'nın TÜM alanlarda aynı olan millî standart toplamı, tesadüf değil.

## Veri girişi akışı

Ali Osman Koç her alan için şunları gönderir, buraya (o alanı aktif alan
seçip) işlenir: öğretmen listesi + kimin alan/atölye şefi olduğu (Ünvan
alanı), Ders Bilgi Formlarından çıkarılan ders adı/haftalık saat/blok
bilgisi (Ders Havuzu), sınıf listesi + ders ataması + öğretmen havuzu
(Sınıflar ve Ders Atama), varsa derslik/atölye listesi, varsa işletme/staj
koordinatörlük bilgisi.
