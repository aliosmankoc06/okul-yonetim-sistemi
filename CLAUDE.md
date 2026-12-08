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

## Veri girişi akışı

Ali Osman Koç her alan için şunları gönderir, buraya (o alanı aktif alan
seçip) işlenir: öğretmen listesi + kimin alan/atölye şefi olduğu (Ünvan
alanı), Ders Bilgi Formlarından çıkarılan ders adı/haftalık saat/blok
bilgisi (Ders Havuzu), sınıf listesi + ders ataması + öğretmen havuzu
(Sınıflar ve Ders Atama), varsa derslik/atölye listesi, varsa işletme/staj
koordinatörlük bilgisi.
