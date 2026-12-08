/* ============================================================
   Tarayıcı belge indirme — Ali Osman Koç'un Alan Yönetim
   Sistemi'ndeki web-belgeler.js'in SADECE bu sistemin kullandığı
   kısmı (Word HTML üretimi + dosya indirme). Excel indirme
   views.js içinde doğrudan XLSX/ExcelJS çağrılarıyla yapılıyor,
   ayrı bir sarmalayıcıya gerek yok (kapsam küçük).
   ============================================================ */

function webDosyaIndir(blob, dosyaAdi) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = dosyaAdi;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return dosyaAdi;
}

/* PDF/Word/Excel ekran/PDF ile tutarlı olmalı (bkz. CLAUDE.md) — yeni bir
   sınıf/stil app.css'e eklenince buraya da aynı kuralın eklenmesi gerekir. */
function webBuildWordHtml(innerHtml, landscape) {
  const pageSize = landscape ? "29.7cm 21cm" : "21cm 29.7cm";
  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8">
<!--[if gte mso 9]>
<xml>
<w:WordDocument>
<w:View>Print</w:View>
<w:Zoom>100</w:Zoom>
<w:DoNotOptimizeForBrowser/>
</w:WordDocument>
</xml>
<![endif]-->
<style>
  @page { size: ${pageSize}; margin: 2cm 1.8cm; }
  body { font-family: Calibri, Arial, sans-serif; font-size: 11pt; color:#000; }
  h2 { font-family: Georgia, 'Times New Roman', serif; font-size: 15pt; color:#0E1B33; margin: 0 0 8pt; }
  h3 { font-family: Georgia, 'Times New Roman', serif; font-size: 12.5pt; color:#0E1B33; margin: 0 0 6pt; }
  table { border-collapse: collapse; width: 100%; font-size: 10.5pt; margin-bottom: 8pt; }
  th, td { border: 1px solid #666; padding: 4pt 6pt; text-align: left; vertical-align: top; }
  th { background: #EEF0F4; font-weight: 700; }
  .card { border: 1px solid #999; padding: 10pt; margin-bottom: 10pt; }
  .sched-print-page { padding-top: 60pt; padding-bottom: 60pt; }
  .sched-table { table-layout: fixed; }
  .sched-table th:first-child, .sched-table td:first-child { width: 40pt; }
  .small { font-size: 9.5pt; color:#333; }
  .print-doc-header { text-align: center; border-bottom: 2pt solid #000; padding-bottom: 8pt; margin-bottom: 14pt; }
  .print-doc-header .logo { height: 30pt; width: auto; max-width: 90pt; margin: 0 auto 3pt; display: block; }
  .print-doc-header .okul { font-weight: 700; font-size: 12.5pt; }
  .print-doc-header .alan { font-size: 10.5pt; color:#333; }
  .print-doc-header .baslik { font-weight: 700; font-size: 11.5pt; margin-top: 5pt; }
  .sched-cell { border-radius: 4pt; padding: 2pt 4pt; }
  .sched-cell .c1 { font-weight: 600; }
  .sched-cell .c2 { color: #333; font-size: 8.5pt; }
  .sched-cell.filled.grade-cell-9 { background: #E8F1FC; } .sched-cell.filled.grade-cell-9 .c1 { color: #0D4A82; }
  .sched-cell.filled.grade-cell-10 { background: #EAF5E9; } .sched-cell.filled.grade-cell-10 .c1 { color: #1F6B2F; }
  .sched-cell.filled.grade-cell-11 { background: #FBEAF2; } .sched-cell.filled.grade-cell-11 .c1 { color: #7A2A4B; }
  .sched-cell.filled.grade-cell-12 { background: #FCF0DC; } .sched-cell.filled.grade-cell-12 .c1 { color: #7A4A08; }
  .sched-cell.filled.grade-cell-0 { background: #EEF0F4; } .sched-cell.filled.grade-cell-0 .c1 { color: #3C4356; }
  .sched-cell.filled.grade-cell-koord { background: #EDE3F5; } .sched-cell.filled.grade-cell-koord .c1 { color: #5B3A85; }
  .print-page-break { page-break-before: always; mso-break-type: page-break; }
  .no-print { display: none; }
  .print-only { display: block; }
  .print-only-cell { display: table-cell; }
  .print-only-inline { display: inline; }
  .print-no-break { page-break-inside: avoid; mso-break-type: avoid; }
  .pill { display: inline-block; padding: 1pt 6pt; border-radius: 8pt; font-weight: 700; font-size: 9pt; }
  .pill.ok { background: #E2F5EE; color: #075A45; }
  .pill.warn { background: #FCEAE6; color: #B3311F; }
  .pill.info { background: #FBEEDD; color: #8A4A10; }
  /* Ders/Derslik Dağılım Çizelgesi — bkz. app.css'teki aynı kuralın
     açıklaması: GÜN×SAAT×ÖĞRETMEN(ya da MEKAN) ızgarası, her gün bloğu
     kendi tbody'sinde. Öğretmen adı/unvanı ve gün adı gövdeden daha
     büyük punto (kullanıcı gerçek çıktısı: isimler/günler okunamıyordu). */
  .ders-dagitim-tablo { table-layout: fixed; font-size: 6pt; line-height: 1.1; }
  .ders-dagitim-tablo th, .ders-dagitim-tablo td { padding: 0.75pt 1.5pt; text-align: center; vertical-align: top; }
  .ders-dagitim-tablo th { font-size: 8pt; }
  .ders-dagitim-tablo .ddc-gun { font-weight: 700; font-size: 8.5pt; }
  .ders-dagitim-tablo .ddc-c1 { font-weight: 700; }
  .ders-dagitim-tablo .ddc-c2 { }
  .ders-dagitim-tablo tbody.ddc-gun-blok { page-break-inside: avoid; mso-break-type: avoid; }
  .ders-dagitim-tablo tbody.ddc-ozet-blok { page-break-inside: avoid; mso-break-type: avoid; }
  .ders-dagitim-tablo tr.ddc-ayrac td { border: none; padding: 0; height: 4pt; }
  .ddc-genel-toplam { font-size: 8pt; }
  input, textarea, select, button { display: none; }
</style>
</head>
<body>
${innerHtml}
</body>
</html>`;
}
