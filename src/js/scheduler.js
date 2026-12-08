/* ============================================================
   ZAMANLAMA / DAĞITIM MOTORU
   ============================================================ */

function scheduleKey(classId, day, hour) { return classId + "_" + day + "_" + hour; }
function blockKey(classId, day, hour) { return classId + "_" + day + "_" + hour; }
function teacherBlockKey(teacherId, day, hour) { return teacherId + "_" + day + "_" + hour; }

function isClassFree(classId, day, hour) {
  // "İdari Görevler" (Planlama Bakım Onarım) gerçek bir sınıf değil —
  // birden çok öğretmen kendi ayrı bakım/planlama görevini AYNI ANDA
  // yapabilir (kullanıcı isteği: "isterse 4 öğretmen de aynı gün aynı
  // saatte planlama bakım onarım alabilir, bunun için bir derslik yok").
  // Normal sınıflarda "aynı anda iki ders olamaz" kısıtı anlamlı ama
  // idaride hiç uygulanmaz — her öğretmenin kendi müsaitliği zaten ayrıca
  // (isTeacherFreeAt) kontrol ediliyor.
  if (classId === "cl-idari") return true;
  if (S.blockedSlots[blockKey(classId, day, hour)]) return false;
  return !S.schedule[scheduleKey(classId, day, hour)];
}
// İdari Görevler'de birden çok öğretmenin aynı gün/saate yazılabilmesi için
// (bkz. isClassFree) yazma/silme anahtarına assignmentId de eklenir —
// aksi halde farklı öğretmenlerin hücreleri aynı "cl-idari_gün_saat"
// anahtarını paylaşıp birbirinin üzerine yazardı. Gerçek sınıflarda
// davranış DEĞİŞMEDİ (scheduleKey ile birebir aynı sonucu verir).
function scheduleWriteKey(classId, assignmentId, day, hour) {
  if (classId === "cl-idari") return classId + "-" + assignmentId + "_" + day + "_" + hour;
  return scheduleKey(classId, day, hour);
}

function isTeacherOffAt(teacherId, day, hour) {
  const t = teacherById(teacherId);
  if (!t || !t.timeOff) return false;
  const status = t.timeOff[day];
  if (!status || status === "none") return false;
  if (status === "full") return true;
  const half = Math.floor(S.hoursPerDay / 2);
  if (status === "am") return hour < half;
  if (status === "pm") return hour >= half;
  return false;
}

function isTeacherFreeAt(teacherId, day, hour) {
  if (isTeacherOffAt(teacherId, day, hour)) return false;
  if (S.teacherBlockedSlots[teacherBlockKey(teacherId, day, hour)]) return false;
  for (const key in S.schedule) {
    const cell = S.schedule[key];
    if (cell.day === day && cell.hour === hour && cell.teacherIds.includes(teacherId)) return false;
  }
  return true;
}

function teacherLoad(teacherId) {
  return Object.values(S.schedule).filter(c => c.teacherIds.includes(teacherId) && (c.courseId !== KOORD_COURSE_ID || c.paid)).length;
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

function areRoomsFree(roomIds, day, hour, exceptKey) {
  const rooms = (roomIds || []).filter(Boolean);
  if (rooms.length === 0) return true;
  for (const key in S.schedule) {
    if (key === exceptKey) continue;
    const cell = S.schedule[key];
    if (cell.day === day && cell.hour === hour) {
      const cellRooms = (cell.roomIds || []).filter(Boolean);
      if (cellRooms.some(r => rooms.includes(r))) return false;
    }
  }
  return true;
}

/* ---- Derslik/Atölye — OTOMATİK DAĞITIMLA AYNI ANDA, dinamik seçim ----
   Kullanıcı isteği (2026 Aralık, İKİNCİ tur — ilk sürüm "Dersliklere
   Otomatik Ata" adında AYRI, statik bir ön-adımdı): "bu dersliklere de
   atamayı senin yapmanı istiyorum... ders programıyla beraber çakışmadan
   derslikleri de ata... o 3000'lik kombinasyonu sağlarken dersliği de
   içine kat." Yani mekan seçimi artık gün/saat/öğretmen aramasıyla TAMAMEN
   AYNI tek arama döngüsünün (tryPlaceAssignmentWithTeam, aşağıda) bir
   PARÇASI — ayrı bir buton/adım YOK, "Programı Yenile" tek başına hem
   gün/saati hem dersliği birlikte, çakışmasız kuruyor.
   Mekan havuzları ADA GÖRE (S.rooms[].name) belirleniyor, sabit id'lerle
   DEĞİL — kullanıcı Ayarlar'dan mekan adını/sayısını değiştirirse havuz
   da otomatik güncellenir:
   - adında "yöntemleri" geçen mekan -> İmalat Yöntemleri dersinin kendi
     atölyesi (öncelik).
   - adında "işlemleri" geçen (ve "bilgisayar" OLMAYAN) mekan -> İmalat
     İşlemleri/Temel İmalat İşlemleri dersinin kendi atölyesi (öncelik).
   - adında "derslik" geçen mekanlar -> diğer TÜM derslerin GENEL havuzu.
   - adında "bilgisayar" geçen mekan(lar) -> hem genel hem atölye
     derslerinin ORTAK son çaresi ("çok zorda kaldıkça").
   - geri kalanı (tanımsız/başka adlı mekanlar) -> en son çare. */
function dersOdaHavuzuBilgisi() {
  const adindaGecer = (r, kelime) => (r.name || "").toLocaleLowerCase("tr-TR").includes(kelime);
  const bilgisayarRooms = S.rooms.filter(r => adindaGecer(r, "bilgisayar")).map(r => r.id);
  const yontemleriRooms = S.rooms.filter(r => adindaGecer(r, "yöntemleri")).map(r => r.id);
  const islemleriRooms = S.rooms.filter(r => adindaGecer(r, "işlemleri") && !adindaGecer(r, "bilgisayar")).map(r => r.id);
  const dersliklikRooms = S.rooms.filter(r => adindaGecer(r, "derslik")).map(r => r.id);
  const bilinenler = new Set([...bilgisayarRooms, ...yontemleriRooms, ...islemleriRooms, ...dersliklikRooms]);
  const digerRooms = S.rooms.filter(r => !bilinenler.has(r.id)).map(r => r.id);
  return { bilgisayarRooms, yontemleriRooms, islemleriRooms, dersliklikRooms, digerRooms };
}
// Bir ders+sınıf için, mekan arama sırasında hangi SIRAYLA mekan deneneceğini
// döner (en uygunu başta) — tryPlaceAssignmentWithTeam bu sıradaki ilk
// uygun (o GERÇEK gün/saatte boş) mekanları seçer. İdari görevler,
// Koordinatörlük ve Rehberlik fiziksel bir mekan gerektirmediği için boş
// dizi döner (zaten hiç mekan ARANMAZ, bkz. gerekliOdaSayisi).
function dersIcinOdaOncelikSirasi(cls, course) {
  if (!course || cls.id === "cl-idari" || course.name === "Rehberlik") return [];
  const h = dersOdaHavuzuBilgisi();
  const ad = course.name.toLocaleLowerCase("tr-TR");
  if (ad.includes("imalat yöntemleri")) {
    return [...h.yontemleriRooms, ...h.islemleriRooms, ...h.dersliklikRooms, ...h.bilgisayarRooms, ...h.digerRooms];
  }
  if (ad.includes("imalat işlemleri")) {
    return [...h.islemleriRooms, ...h.yontemleriRooms, ...h.dersliklikRooms, ...h.bilgisayarRooms, ...h.digerRooms];
  }
  return [...h.dersliklikRooms, ...h.bilgisayarRooms, ...h.digerRooms, ...h.yontemleriRooms, ...h.islemleriRooms];
}

function placeBlockFixed(cls, assignment, blockLen, teacherIds) {
  const schoolDays = (cls.schoolDays && cls.schoolDays.length) ? cls.schoolDays : [0, 1, 2, 3, 4];
  for (const day of schoolDays) {
    for (let hour = 0; hour <= S.hoursPerDay - blockLen; hour++) {
      let ok = true;
      for (let h = hour; h < hour + blockLen; h++) {
        if (!isClassFree(cls.id, day, h)) { ok = false; break; }
        if (!areRoomsFree(assignment.roomIds, day, h, null)) { ok = false; break; }
        for (const tid of teacherIds) {
          if (!isTeacherFreeAt(tid, day, h)) { ok = false; break; }
        }
        if (!ok) break;
      }
      if (ok) {
        for (let h = hour; h < hour + blockLen; h++) {
          S.schedule[scheduleKey(cls.id, day, h)] = {
            day, hour: h, classId: cls.id, assignmentId: assignment.id,
            courseId: assignment.courseId, teacherIds: teacherIds.slice(),
            roomIds: (assignment.roomIds || []).slice()
          };
        }
        return true;
      }
    }
  }
  return false;
}

function clearClassSchedule(classId) {
  Object.keys(S.schedule).forEach(k => { if (S.schedule[k].classId === classId) delete S.schedule[k]; });
}

function diagnoseFailure(cls, assignment, blockLen) {
  if ((assignment.teacherCount || 0) > 0 && (!assignment.eligibleTeacherIds || assignment.eligibleTeacherIds.length === 0)) {
    return "bu derse henüz öğretmen havuzu seçilmedi";
  }
  const schoolDays = (cls.schoolDays && cls.schoolDays.length) ? cls.schoolDays : [0, 1, 2, 3, 4];
  if (schoolDays.length === 0) return "sınıfın okula geldiği günler henüz belirlenmedi (Sınıflar ve Ders Atama ekranından ayarlayın)";
  // Sınıf haftanın HER günü değil, sadece belirli gün(ler) okula geliyorsa
  // (ör. 12. sınıflarda işletme/okul dönüşümlü programı) bu, bir dersin
  // yerleştirilememesinin en somut nedeni olabilir — mesajın sonuna bu
  // kısıtlamayı açıkça ekleriz, yoksa "öğretmenler müsait değil" mesajı tek
  // başına kullanıcıyı "ben zaten öğretmen seçtim" diye yanlış yönlendirir
  // (gerçek neden genelde: seçilen öğretmenlerin boş saatleri tam da
  // sınıfın okula GELMEDİĞİ günlere denk geliyor).
  const gunKisitiMetni = schoolDays.length < DAYS.length
    ? ` (sınıf sadece ${schoolDays.slice().sort((a, b) => a - b).map(d => DAYS[d]).join("/")} günleri okula geliyor)`
    : "";
  let classBlocked = 0, roomBlocked = 0, teacherBlocked = 0, teamSizeBlocked = 0, totalSlots = 0;
  let maxTeamFound = 0;
  for (const day of schoolDays) {
    for (let hour = 0; hour <= S.hoursPerDay - blockLen; hour++) {
      totalSlots++;
      let classOk = true;
      for (let h = hour; h < hour + blockLen; h++) { if (!isClassFree(cls.id, day, h)) { classOk = false; break; } }
      if (!classOk) { classBlocked++; continue; }
      let roomOk = true;
      for (let h = hour; h < hour + blockLen; h++) { if (!areRoomsFree(assignment.roomIds, day, h, null)) { roomOk = false; break; } }
      if (!roomOk) { roomBlocked++; continue; }
      if ((assignment.teacherCount || 0) > 0) {
        const avail = (assignment.eligibleTeacherIds || []).filter(tid => {
          for (let h = hour; h < hour + blockLen; h++) { if (!isTeacherFreeAt(tid, day, h)) return false; }
          return true;
        });
        if (avail.length === 0) { teacherBlocked++; continue; }
        maxTeamFound = Math.max(maxTeamFound, avail.length);
        // En az bir öğretmen müsait ama atamanın istediği takım sayısına
        // (teacherCount) ulaşmıyor — bu, "hiç kimse uygun değil" demekten
        // FARKLI bir durum: sistem bu dersi tek öğretmenle (ya da eksik bir
        // takımla) yine de yerleştirebilir (findBestTeamForAssignment takım
        // boyutunu kademeli düşürüyor), ama kullanıcı bunun FARKINDA
        // olmalı — asıl istenen takımın tam olarak bir araya gelemediğini.
        if (avail.length < (assignment.teacherCount || 0)) { teamSizeBlocked++; continue; }
      }
    }
  }
  if (classBlocked === totalSlots) return "sınıfın okula geldiği günlerdeki programda bu derse ayıracak boş saat kalmadı" + gunKisitiMetni;
  if (teacherBlocked > 0 && teacherBlocked >= roomBlocked && teacherBlocked >= teamSizeBlocked) return "havuzdaki öğretmenlerin hiçbiri o uzunlukta uygun/boş bir zaman dilimine denk gelmiyor (izinli günler veya başka derslerle çakışma)" + gunKisitiMetni;
  if (teamSizeBlocked > 0) return `havuzdaki öğretmenlerden en fazla ${maxTeamFound}'i aynı anda müsait oluyor, ama bu ders ${assignment.teacherCount} öğretmen gerektiriyor (istenen takım hiç bir araya gelmiyor)` + gunKisitiMetni;
  if (roomBlocked > 0) return "seçili fiziki mekan uygun saatlerde sürekli dolu";
  return "bilinmeyen bir çakışma nedeniyle yerleştirilemedi";
}

// Bir öğretmen asgari ("en az X saat") hedefinin altında kaldığında NEDEN
// (Ana Sayfa/Programlar'daki dersSaati uyarısıyla aynı mantık,
// diagnoseFailure'ı yeniden kullanır) — kullanıcı bulgusu: "Hedefte değil"
// yazısı tek başına "sistem tembellik etti" izlenimi veriyordu, oysa genelde
// gerçek bir neden var: ya bu öğretmenin eligibleTeacherIds'e girdiği
// derslerin TOPLAM saati zaten hedefin altında (havuz dar/örtüşmüyor), ya
// da bir çakışma (ör. idari görev kilidi) bazı saatleri yerleştirilemez
// yapıyor.
function diagnoseTeacherShortfall(teacherId) {
  const t = teacherById(teacherId);
  if (!t) return "";
  const ilgiliDersler = [];
  let toplamHavuzSaati = 0;
  S.classes.forEach(cls => {
    if (cls.excludeFromDistribution || cls.id === "cl-idari") return;
    (cls.assignments || []).forEach(a => {
      if (!(a.eligibleTeacherIds || []).includes(teacherId)) return;
      const course = courseById(a.courseId);
      if (!course) return;
      toplamHavuzSaati += course.hours;
      const placed = Object.values(S.schedule).filter(x => x.classId === cls.id && x.assignmentId === a.id).length;
      if (placed < course.hours) {
        const blocks = (course.blocks && course.blocks.length) ? course.blocks : [course.hours];
        ilgiliDersler.push({ cls, a, course, placed, neden: diagnoseFailure(cls, a, blocks[0]) });
      }
    });
  });
  if (toplamHavuzSaati < (t.hoursTarget || 0)) {
    return `bu öğretmenin atanabileceği derslerin TOPLAM saati (${toplamHavuzSaati} saat — Sınıflar ve Ders Atama'daki öğretmen havuzları) hedefin (${t.hoursTarget} saat) zaten altında; hedefi karşılamak için bu öğretmeni başka derslerin havuzuna da eklemeniz gerekir`;
  }
  if (ilgiliDersler.length === 0) return "";
  const ilk = ilgiliDersler[0];
  return `${ilk.cls.name} — ${ilk.course.name} (${ilk.placed}/${ilk.course.hours} saat): ${ilk.neden}`;
}

// Esnek öğretmenler arasındaki fark 2 saati aşınca (rebalanceAfterGreedy
// yine de kapatamadıysa) kullanıcıya SOMUT bir neden göstermek için — en
// yüklü ile en az yüklü öğretmeni bulur, en yüklünün bir dersini en az
// yüklüye vermenin neden mümkün olmadığını (paylaşılan uygun bir ders yok,
// ya da en az yüklü o saatlerde zaten başka bir şeyle — ör. idari görevi —
// meşgul) açıklar. rebalanceAfterGreedy'nin AYNI arama mantığını kullanır
// ama hücreleri değiştirmek yerine İLK bloklayan nedeni döndürür.
function diagnoseSpreadBlock() {
  const flexPool = S.teachers.filter(t => t.hoursMode !== "exact" && typeof t.hoursTarget === "number");
  if (flexPool.length < 2) return "";
  // rebalanceAfterGreedy/scheduleQualityScore ile aynı ölçüt (Genel Toplam —
  // bkz. oradaki gerekçe) kullanılmazsa bu tanı metni onlarla tutarsız,
  // yanlış öğretmeni/sayıyı gösterebilir.
  const loads = flexPool.map(t => ({ id: t.id, name: teacherById(t.id).name, load: teacherTotalHours(t.id) }));
  const over = loads.slice().sort((a, b) => b.load - a.load)[0];
  const under = loads.slice().sort((a, b) => a.load - b.load)[0];
  if (over.load - under.load <= 2 || over.id === under.id) return "";
  const groups = {};
  Object.values(S.schedule).forEach(cell => {
    if (cell.courseId === KOORD_COURSE_ID || cell.classId === "cl-idari") return;
    if (!cell.teacherIds.includes(over.id)) return;
    const gKey = cell.classId + "|" + cell.assignmentId;
    (groups[gKey] = groups[gKey] || []).push(cell);
  });
  for (const gKey in groups) {
    const cells = groups[gKey];
    const [classId, assignmentId] = gKey.split("|");
    const cls = classById(classId);
    if (!cls) continue;
    const a = (cls.assignments || []).find(x => x.id === assignmentId);
    if (!a || !(a.eligibleTeacherIds || []).includes(under.id)) continue;
    if (cells.some(c => c.teacherIds.includes(under.id))) continue;
    const course = courseById(a.courseId);
    const busy = cells.map(c => Object.values(S.schedule).find(x => x !== c && x.day === c.day && x.hour === c.hour && x.teacherIds.includes(under.id))).find(Boolean);
    if (busy) {
      const meslekAdi = courseById(busy.courseId) ? courseById(busy.courseId).name : (busy.courseId === KOORD_COURSE_ID ? "Koordinatörlük" : busy.courseId);
      const meslekSinif = classById(busy.classId) ? classById(busy.classId).name : "";
      return `${over.name} (${over.load} saat) ile ${under.name} (${under.load} saat) arasında ${over.load - under.load} saat fark var: ${cls.name} — ${course ? course.name : ""} dersi ${under.name}'e verilebilirdi, ama tam o saatlerde ${under.name} zaten ${meslekSinif ? meslekSinif + " — " : ""}${meslekAdi} ile meşgul.`;
    }
  }
  return `${over.name} (${over.load} saat) ile ${under.name} (${under.load} saat) arasında ${over.load - under.load} saat fark var; ikisinin birden uygun olduğu, henüz ${under.name}'e verilmemiş bir ders/saat bulunamadı.`;
}

function runChunked(totalAttempts, attemptFn, onProgress, onDone, batchSize) {
  let i = 0;
  const size = batchSize || 3;
  function step() {
    const end = Math.min(i + size, totalAttempts);
    for (; i < end; i++) { attemptFn(); }
    if (onProgress) onProgress(i, totalAttempts);
    if (i < totalAttempts) setTimeout(step, 0);
    else onDone();
  }
  step();
}

function combinations(arr, k) {
  const result = [];
  function helper(start, combo) {
    if (combo.length === k) { result.push(combo.slice()); return; }
    for (let i = start; i < arr.length; i++) { combo.push(arr[i]); helper(i + 1, combo); combo.pop(); }
  }
  helper(0, []);
  return result;
}
// teacherLoad (ham toplam) DEĞİL teacherDersLoad (fiili ders — Koordinatörlük
// VE idari/şeflik hariç) kullanılıyor: aksi halde ör. 10 saat Planlama Bakım
// Onarım görevi olan bir öğretmen bu ek görevi yüzünden "zaten dolu"
// görünüp, takım seçiminde SÜREKLİ yeni ders ataması için es geçiliyordu —
// kullanıcı isteği: idari görev gerçek ders dağıtımını/adaletini
// ETKİLEMEMELİ, sadece üstüne eklenen ayrı bir yük olmalı.
function sumLoad(combo) { return combo.reduce((s, id) => s + teacherDersLoad(id), 0); }
// "min" modundaki bir öğretmenin hedefine ne kadar UZAK olduğu (0 = hedefe
// zaten ulaşmış/aşmış ya da hedefi yok). findBestTeamForAssignment'taki
// takım seçimi eskiden SADECE en düşük toplam yükü (sumLoad) tercih
// ediyordu — bu doğal olarak yükü öğretmenler arasında eşitlemeye
// çalışıyordu, ama kullanıcı "asgari hedefi her şekilde doldursun"
// istediği için bu, hedefi olan bir öğretmenin aleyhine işleyebiliyordu
// (herkese biraz biraz dağıtılır, kimse hedefine ulaşamaz). Artık takım
// seçimi ÖNCE "kimin hedefe daha çok ihtiyacı var"a bakıyor, eşitlik
// ancak hiç kimsenin eksik hedefi kalmadığında devreye giriyor.
function teacherUnmetMinNeed(teacherId) {
  const t = teacherById(teacherId);
  if (!t || t.hoursMode !== "min" || typeof t.hoursTarget !== "number") return 0;
  return Math.max(0, t.hoursTarget - teacherDersLoad(teacherId));
}
function comboUnmetMinNeed(combo) { return combo.reduce((s, id) => s + teacherUnmetMinNeed(id), 0); }

function tryPlaceAssignmentWithTeam(cls, assignment, blocks, team, commit) {
  const reservations = [];
  // Mekan seçimi iki modda çalışır:
  // - MANUEL: kullanıcı "Sınıflar ve Ders Atama"daki Mekan/Atölye
  //   kutucuklarından bu atama için ELLE sabit bir mekan seçtiyse
  //   (assignment.roomIds dolu) o seçime harfiyen uyulur — bilinçli
  //   tercihe asla karışılmaz.
  // - OTOMATİK (varsayılan, roomIds boşsa): mekan artık gün/saat/öğretmen
  //   aramasıyla TAMAMEN AYNI ANDA, dinamik olarak seçiliyor (kullanıcı
  //   isteği, 2026 Aralık: "ders programıyla beraber çakışmadan derslikleri
  //   de ata... o kombinasyonu sağlarken dersliği de içine kat") — her aday
  //   gün/saat için, dersin uygun havuzundan (bkz. dersIcinOdaOncelikSirasi)
  //   O ANDA boş olan ilk uygun mekan(lar) seçilir; başka bir ders/sınıf
  //   onları zaten tutuyorsa otomatik olarak bir başka gün/saate geçilir.
  const manuelRoomIds = (assignment.roomIds || []).filter(Boolean);
  const manuelMi = manuelRoomIds.length > 0;
  const course = manuelMi ? null : courseById(assignment.courseId);
  const odaOncelikSirasi = manuelMi ? null : dersIcinOdaOncelikSirasi(cls, course);
  const gerekliOdaSayisi = manuelMi ? manuelRoomIds.length : (odaOncelikSirasi.length === 0 ? 0 : team.length);

  function classFreeSim(day, hour) {
    if (!isClassFree(cls.id, day, hour)) return false;
    return !reservations.some(r => r.type === 'class' && r.day === day && r.hour === hour);
  }
  function teacherFreeSim(tid, day, hour) {
    if (!isTeacherFreeAt(tid, day, hour)) return false;
    return !reservations.some(r => r.type === 'teacher' && r.id === tid && r.day === day && r.hour === hour);
  }
  // İKİ katmanlı kontrol — classFreeSim/teacherFreeSim ile AYNI desen:
  // (1) bu çağrıdaki reservations (henüz commit edilmemiş, SADECE bu
  // atamanın kendi blokları arasında çakışmayı önler), (2) GERÇEK
  // S.schedule (bu attempt() içinde DAHA ÖNCE commit EDİLMİŞ başka
  // atamaların/sınıfların mekanları). (2) unutulursa aynı attempt
  // içinde iki farklı ders aynı mekanı aynı saatte alabiliyordu (gerçek
  // test verisiyle bulundu) — areRoomsFree zaten bunu statik modda
  // yapıyordu, dinamik modda da aynı küresel kontrol şart.
  function odaDoluMu(roomId, day, hour) {
    if (reservations.some(r => r.type === 'room' && r.id === roomId && r.day === day && r.hour === hour)) return true;
    for (const key in S.schedule) {
      const cell = S.schedule[key];
      if (cell.day === day && cell.hour === hour && (cell.roomIds || []).includes(roomId)) return true;
    }
    return false;
  }
  // Manuel moddaki sabit oda listesinin TAMAMI, bloğun HER saatinde boş mu?
  function manuelOdalarMusaitMi(day, hour) {
    if (!areRoomsFree(manuelRoomIds, day, hour, null)) return false;
    return manuelRoomIds.every(rid => !odaDoluMu(rid, day, hour));
  }
  // Otomatik moddaki havuzdan, bloğun [hourStart,hourStart+len) aralığının
  // HER saatinde boş olan n tane BAĞIMSIZ mekan bulur — bulamazsa null
  // (bu gün/saat bu ders için uygun DEĞİL, arama bir sonraki saate geçer).
  function dinamikOdalariBul(day, hourStart, len) {
    if (gerekliOdaSayisi <= 0) return [];
    const secilen = [];
    for (const roomId of odaOncelikSirasi) {
      if (secilen.includes(roomId)) continue;
      let musait = true;
      for (let h = hourStart; h < hourStart + len; h++) {
        if (odaDoluMu(roomId, day, h)) { musait = false; break; }
      }
      if (musait) { secilen.push(roomId); if (secilen.length === gerekliOdaSayisi) break; }
    }
    return secilen.length === gerekliOdaSayisi ? secilen : null;
  }
  // Gün sırası her seferinde karıştırılır — sabit 0..4 sırası olsaydı dersler
  // sistematik olarak haftanın erken günlerine yığılır, Perşembe/Cuma hep boş
  // kalırdı. Bu da Pazartesi-Salı-Çarşamba grubu koordinatörlük görevlerinin
  // (aynı erken günlere ihtiyaç duyduğu için) sürekli boş gün bulamamasına
  // yol açıyordu.
  const schoolDays = shuffle((cls.schoolDays && cls.schoolDays.length) ? cls.schoolDays : [0, 1, 2, 3, 4]);
  const placements = [];
  for (const len of blocks) {
    let placed = false;
    for (const day of schoolDays) {
      for (let hour = 0; hour <= S.hoursPerDay - len; hour++) {
        let ok = true;
        for (let h = hour; h < hour + len; h++) {
          if (!classFreeSim(day, h)) { ok = false; break; }
          if (manuelMi && !manuelOdalarMusaitMi(day, h)) { ok = false; break; }
          for (const tid of team) { if (!teacherFreeSim(tid, day, h)) { ok = false; break; } }
          if (!ok) break;
        }
        let seciliOdalar = manuelRoomIds;
        if (ok && !manuelMi) {
          seciliOdalar = dinamikOdalariBul(day, hour, len);
          if (!seciliOdalar) ok = false;
        }
        if (ok) {
          for (let h = hour; h < hour + len; h++) {
            reservations.push({ type: 'class', day, hour: h });
            seciliOdalar.forEach(rid => reservations.push({ type: 'room', id: rid, day, hour: h }));
            team.forEach(tid => reservations.push({ type: 'teacher', id: tid, day, hour: h }));
          }
          placements.push({ day, hourStart: hour, len, rooms: seciliOdalar.slice() });
          placed = true;
          break;
        }
      }
      if (placed) break;
    }
    if (!placed) return null;
  }
  if (commit) {
    placements.forEach(p => {
      for (let h = p.hourStart; h < p.hourStart + p.len; h++) {
        S.schedule[scheduleKey(cls.id, p.day, h)] = {
          day: p.day, hour: h, classId: cls.id, assignmentId: assignment.id,
          courseId: assignment.courseId, teacherIds: team.slice(), roomIds: p.rooms.slice()
        };
      }
    });
  }
  return placements;
}

function teacherMaxHours(teacherId) {
  const t = teacherById(teacherId);
  if (!t) return null;
  const exactCap = (t.hoursMode === "exact" && typeof t.hoursTarget === "number") ? t.hoursTarget : null;
  const elleCap = (typeof t.hoursMax === "number") ? t.hoursMax : null;
  // İkisi de girilmişse daha sıkı (küçük) olan geçerli olur — "exact" zaten
  // kendi başına bir tavan, elle girilen hoursMax bunu gevşetemez.
  if (exactCap !== null && elleCap !== null) return Math.min(exactCap, elleCap);
  return exactCap !== null ? exactCap : elleCap;
}
// "cl-idari" sınıfına atanan dersler (ör. "Planlama Bakım Onarım" — Alan
// Şefi/Atölye Şefi ek görev ücreti) gerçek bir sınıfa ders anlatmak değil,
// idari/şeflik görevi — kullanıcı isteği: bunlar HİÇBİR ZAMAN "fiili ders
// saati" sayılmaz (asgari haftalık ders yükü hesabına dahil edilmez),
// Genel Toplam'a ayrı bir sütun olarak üstüne eklenmeye devam eder.
function teacherIdariSaat(teacherId) {
  return Object.values(S.schedule).filter(c => c.teacherIds.includes(teacherId) && c.classId === "cl-idari").length;
}
// "Rehberlik" dersi de gerçek alan dersi değil — kullanıcı isteği: bu da
// hiçbir zaman "fiili ders saati"/asgari hedef hesabına girmesin, ayrıca
// SONRADAN ELLE eklenen bir ders olduğu için otomatik dağıtıma da hiç
// dahil edilmesin (bkz. distributeAllBestAsync'teki hariç tutma). Tek bir
// paylaşılan "Rehberlik" ders kaydı (courseId) tüm sınıflarda aynı —
// isme göre eşleniyor.
function teacherRehberlikSaat(teacherId) {
  return Object.values(S.schedule).filter(c => {
    if (!c.teacherIds.includes(teacherId)) return false;
    const course = courseById(c.courseId);
    return course && course.name === "Rehberlik";
  }).length;
}
// "Ders Saati"/"fiili ders" artık ne Koordinatörlük'ü, ne idari/şeflik
// (Planlama Bakım Onarım), ne de Rehberlik'i kapsar — sadece gerçek
// sınıflara anlatılan alan derslerinin saatidir. Asgari/tam ders saati
// hedefi (hoursTarget) yönetmelikteki "en az X saat FİİLEN derse girme"
// zorunluluğu olduğu için (ek görev ücreti alınan koordinatörlük/idari
// görevler VE sonradan elle eklenen Rehberlik bu sayıma girmez),
// zamanlama motoru hedefe ulaşmayı değerlendirirken SADECE bu sayıya
// bakmalı — önceden idari saatler de "ders" sayıldığı için (teacherLoad -
// teacherCoordHours), bir öğretmen 10 saat idari görev alınca motor
// "zaten 10 saate ulaştı" sanıp gerçek ders atamasını erken durduruyordu
// (kullanıcı bulgusu: 10 saat Planlama Bakım Onarım + sadece 19 saat
// gerçek ders = 29 toplam, hedef 20 olduğu halde "Uygun" gösteriliyordu
// — oysa fiilen sadece 19 saat derse giriyordu, 20'nin altında).
function teacherDersLoad(teacherId) {
  return teacherLoad(teacherId) - teacherCoordHours(teacherId) - teacherIdariSaat(teacherId) - teacherRehberlikSaat(teacherId);
}

function teacherGapCount(teacherId) {
  let gaps = 0;
  for (let day = 0; day < DAYS.length; day++) {
    let busyHours = [];
    for (let h = 0; h < S.hoursPerDay; h++) {
      const busy = Object.values(S.schedule).some(c => c.day === day && c.hour === h && c.teacherIds.includes(teacherId));
      busyHours.push(busy);
    }
    const first = busyHours.indexOf(true);
    const last = busyHours.lastIndexOf(true);
    if (first === -1) continue;
    for (let h = first; h <= last; h++) { if (!busyHours[h]) gaps++; }
  }
  return gaps;
}
function teacherLateStartSum(teacherId) {
  let sum = 0;
  for (let day = 0; day < DAYS.length; day++) {
    let first = -1;
    for (let h = 0; h < S.hoursPerDay; h++) {
      const busy = Object.values(S.schedule).some(c => c.day === day && c.hour === h && c.teacherIds.includes(teacherId));
      if (busy) { first = h; break; }
    }
    if (first > 0) sum += first;
  }
  return sum;
}
function totalLateStartSum() {
  return S.teachers.reduce((s, t) => s + teacherLateStartSum(t.id), 0);
}
function totalGapCount() {
  return S.teachers.reduce((s, t) => s + teacherGapCount(t.id), 0);
}
function classGapCount(classId) {
  const cls = classById(classId);
  const schoolDays = (cls.schoolDays && cls.schoolDays.length) ? cls.schoolDays : [0, 1, 2, 3, 4];
  let gaps = 0;
  schoolDays.forEach(day => {
    let busyHours = [];
    for (let h = 0; h < S.hoursPerDay; h++) { busyHours.push(!!S.schedule[scheduleKey(classId, day, h)]); }
    const first = busyHours.indexOf(true);
    const last = busyHours.lastIndexOf(true);
    if (first === -1) return;
    for (let h = first; h <= last; h++) { if (!busyHours[h]) gaps++; }
  });
  return gaps;
}
function totalClassGapCount() {
  return S.classes.reduce((s, c) => s + classGapCount(c.id), 0);
}

// Bir öğretmenin ders saatleri kaç FARKLI güne yayılmış (koordinatörlük hariç).
// Aynı toplam saat, ne kadar az güne sığarsa o kadar iyi: hem o günün içinde
// boşluk kalma ihtimali azalır, hem de geriye tamamen boş kalan gün(ler)
// artar — bu da o öğretmene koordinatörlük (tam gün gerektirir) atanabilmesini
// kolaylaştırır. Yani "ders saatlerini yoğunlaştır" ile "daha çok
// koordinatörlük/genel toplam saat alsın" isteği aynı şeyin iki yüzü.
function teacherWorkingDayCount(teacherId) {
  let days = 0;
  for (let day = 0; day < DAYS.length; day++) {
    const busy = Object.values(S.schedule).some(c => c.day === day && c.courseId !== KOORD_COURSE_ID && c.teacherIds.includes(teacherId));
    if (busy) days++;
  }
  return days;
}
function totalTeacherWorkingDays() {
  return S.teachers.reduce((s, t) => s + teacherWorkingDayCount(t.id), 0);
}
// Ders yükünü öğretmen başına en fazla kaç güne toplamaya çalışalım — kalan
// (5 - bu) gün koordinatörlüğe temiz kalsın diye. Matematiksel asgari
// (ör. çok yüksek saatli bir öğretmende) bunu aşarsa o zaman geçerli olur.
const TEACHER_TARGET_DERS_DAYS = 3;
// Bir öğretmenin ders saatlerini TEACHER_TARGET_DERS_DAYS güne (ya da
// matematiksel olarak sığmıyorsa gereken asgari gün sayısına, hangisi
// büyükse) TOPLAMANIN ÜZERİNDE kaç gün kullanılmış (ör. hedef 3 gün,
// 4 gün kullanılıyorsa 1 gün "fazladan" — ders 4. güne sarkmış demektir).
// Her fazladan gün, o öğretmene bir koordinatörlük ziyareti (8 saat) daha
// alabileceği bir tam boş günü elinden alıyor demektir.
function teacherWorkingDayExcess(teacherId) {
  const days = teacherWorkingDayCount(teacherId);
  const dersSaat = teacherTotalHours(teacherId) - teacherCoordHours(teacherId);
  if (dersSaat <= 0) return 0;
  const mathMin = Math.ceil(dersSaat / S.hoursPerDay);
  const minDays = Math.max(mathMin, Math.min(TEACHER_TARGET_DERS_DAYS, DAYS.length));
  return Math.max(0, days - minDays);
}
function totalTeacherWorkingDayExcess() {
  return S.teachers.reduce((s, t) => s + teacherWorkingDayExcess(t.id), 0);
}

// Açgözlü (greedy) yerleştirme, dersleri işlenme SIRASINA göre dolduruyor —
// bu yüzden tek başına her zaman en adil sonucu bulamıyor (bir dersin
// takımı erken kurulup kilitlenince, daha sonra "aslında burada az yüklü
// X öğretmeni, çok yüklü Y yerine daha uygun olurdu" fırsatı
// değerlendirilemiyor). Bu fonksiyon yerleştirme TAMAMLANDIKTAN SONRA
// çalışır: en yüklü ile en az yüklü esnek (hoursMode!=="exact") öğretmeni
// bulur, ikisinin de uygun olduğu ("eligibleTeacherIds") bir dersin TÜM
// saatlerini (bir bloğun yarısını değil, assignment'ın bütününü — tutarsız,
// yarı-yarıya bölünmüş bir takım oluşmasın diye) en yüklüden en az yükle
// takas eder; en az yüklü öğretmen o saatlerin HEPSİNDE gerçekten müsaitse
// VE zaten o takımda değilse takas uygulanır. Fark 2 saate inince ya da
// uygun bir takas kalmayınca durur — asgari hedefleri bozmaz (sadece
// eligibleTeacherIds içindeki öğretmenler arasında yer değiştirir, toplam
// yerleştirilmiş saat sayısı hiç değişmez).
function rebalanceAfterGreedy(maxIters) {
  for (let iter = 0; iter < maxIters; iter++) {
    const flexPool = S.teachers.filter(t => t.hoursMode !== "exact" && typeof t.hoursTarget === "number");
    if (flexPool.length < 2) return;
    // scheduleQualityScore ile AYNI adalet ölçütü (Genel Toplam — bkz. oradaki
    // gerekçe) kullanılmazsa, bu fonksiyon fiili ders saatini eşitlemeye
    // çalışırken skor fonksiyonu Genel Toplam'ı eşitlemeye çalışır ve ikisi
    // birbirini geçersiz kılar. Takas yine SADECE gerçek ders hücrelerini
    // taşır (idari/koordinatörlük/Rehberlik hücreleri aşağıda zaten hariç) —
    // sadece KİME daha fazla ders saati gerektiğine karar verirken Genel
    // Toplam'a bakılıyor.
    const loads = flexPool.map(t => ({ id: t.id, load: teacherTotalHours(t.id) }));
    const maxLoad = Math.max(...loads.map(x => x.load));
    const minLoad = Math.min(...loads.map(x => x.load));
    if (maxLoad - minLoad <= 2) return;
    // SADECE en yüklü ile en az yüklü ikiliyi denemek yetersizdi — tam o
    // ikisi arasında uygun bir takas yoksa (ör. en az yüklü öğretmen tam o
    // saatlerde zaten başka bir şeyle meşgul), aslında üçüncü/dördüncü
    // sıradaki bir öğretmenle feasible bir takas varken arama erken
    // bitiyordu. Artık fark>2 olan HER (yüklü, az yüklü) çiftini, bulunan
    // ilk uygun takasa kadar sırayla dener.
    const overCandidates = loads.filter(x => x.load > minLoad).sort((a, b) => b.load - a.load);
    const underCandidates = loads.filter(x => x.load < maxLoad).sort((a, b) => a.load - b.load);
    let swapped = false;
    outer:
    for (const over of overCandidates) {
      for (const under of underCandidates) {
        if (over.id === under.id || over.load - under.load <= 2) continue;
        const groups = {};
        Object.entries(S.schedule).forEach(([key, cell]) => {
          if (cell.courseId === KOORD_COURSE_ID || cell.classId === "cl-idari") return;
          if (!cell.teacherIds.includes(over.id)) return;
          const gKey = cell.classId + "|" + cell.assignmentId;
          (groups[gKey] = groups[gKey] || []).push(cell);
        });
        for (const gKey in groups) {
          const cells = groups[gKey];
          const [classId, assignmentId] = gKey.split("|");
          const cls = classById(classId);
          if (!cls) continue;
          const a = (cls.assignments || []).find(x => x.id === assignmentId);
          if (!a || !(a.eligibleTeacherIds || []).includes(under.id)) continue;
          if (cells.some(cell => cell.teacherIds.includes(under.id))) continue;
          // under'ı over'ın yerine koymak, takımdaki KALAN (over hariç)
          // diğer öğretmenlerle "birlikte girilmeyecek" bir çift
          // oluşturmasın.
          if (cells[0].teacherIds.some(tid => tid !== over.id && teachersIncompatible(tid, under.id))) continue;
          if (!cells.every(cell => isTeacherFreeAt(under.id, cell.day, cell.hour))) continue;
          cells.forEach(cell => { cell.teacherIds[cell.teacherIds.indexOf(over.id)] = under.id; });
          swapped = true;
          break outer;
        }
      }
    }
    if (!swapped) return;
  }
}

function scheduleQualityScore() {
  let unplaced = 0;
  S.classes.forEach(cls => {
    cls.assignments.forEach(a => {
      const course = courseById(a.courseId);
      if (!course) return;
      const placed = Object.values(S.schedule).filter(c => c.classId === cls.id && c.assignmentId === a.id).length;
      unplaced += Math.max(0, course.hours - placed);
    });
  });
  const poolTeachers = S.teachers.filter(t => t.coordEligible !== false);
  // "Ders saati adaleti" (kullanıcı kuralı: öğretmenler arası fark en fazla
  // 2 saat olmalı, biri 35 diğeri 28 gibi büyük farklar OLMAZ) SADECE esnek
  // (sabit "tam X saat" hedefi OLMAYAN) öğretmenler arasında ölçülür — bir
  // öğretmen "bana tam N saat ver" deyip hoursMode="exact" ile sabitlemişse
  // (ör. kısmi zamanlı/vekil bir öğretmenin 6 saati), bu kendi isteğiyle
  // belirlenmiş bir sayı ve diğerleriyle eşit olması beklenmez — onu eşitlik
  // havuzuna dahil etmek spread'i yapay olarak devasa gösterip (ör. 35-6=29)
  // asıl sorunu (esnek öğretmenler arasındaki 35 vs 28 farkını) etkisiz bir
  // sinyale dönüştürüyordu.
  // (2026 Aralık, kullanıcı bulgusu) Burada eskiden fiili ders saati
  // (teacherDersLoad) kullanılıyordu — "idari/şeflik görevi olan biri bu
  // yüzden zaten yeterince yüklü sayılıp adalet karşılaştırmasından haksız
  // yere avantajlı çıkmasın" diye. Ama bu TERSİNE bir haksızlığa yol açtı:
  // şeflik görevi (Planlama Bakım Onarım, 6-10 saat) SADECE isim olarak
  // atanmış 4 öğretmene verilebiliyor; bu görevi olmayan bir öğretmen (ör.
  // sıradan bir Alan Öğretmeni) sadece ders saati eşitlenince bile GENEL
  // TOPLAMDA (ders+idari+rehberlik) şeflerin 6-10 saat gerisinde kalıyordu
  // — "herkesin saati eşit olsun" beklentisiyle açıkça çelişiyordu. Adalet
  // karşılaştırması artık Genel Toplam'a (teacherTotalHours — ders+
  // koordinatörlük+idari/şeflik+Rehberlik, tabloda gösterilen aynı sayı)
  // bakıyor; idari/şeflik görevi olmayan bir öğretmene bu farkı kapatmanın
  // TEK yolu daha fazla ders saati olduğu için (idari/Rehberlik atamaları
  // zaten elle, kişiye özel yapılıyor — motor bunları başka bir öğretmene
  // kaydıramaz), bu motoru otomatik olarak "daha fazla ders ver" yönüne
  // iter. Asgari hedef kontrolü (capPenalty, under20 — "en az X saat FİİLEN
  // derse girme" yönetmelik zorunluluğu) KASITLI OLARAK hâlâ SADECE fiili
  // ders saatine bakıyor, değişmedi.
  const fairnessPool = S.teachers.filter(t => t.hoursMode !== "exact");
  const fairnessHours = fairnessPool.map(t => teacherTotalHours(t.id));
  const maxH = fairnessHours.length ? Math.max(...fairnessHours) : 0;
  const minH = fairnessHours.length ? Math.min(...fairnessHours) : 0;
  const spread = maxH - minH;
  const under20 = poolTeachers.map(t => teacherDersLoad(t.id)).filter(h => h < 20).length;
  const koordHoursArr = poolTeachers.map(t => teacherCoordHours(t.id));
  const koordMax = koordHoursArr.length ? Math.max(...koordHoursArr) : 0;
  const koordMin = koordHoursArr.length ? Math.min(...koordHoursArr) : 0;
  const koordSpread = koordMax - koordMin;
  let capPenalty = 0;
  S.teachers.forEach(t => {
    const dersSaat = teacherDersLoad(t.id); // hedef SADECE fiili ders saatini kapsar — koordinatörlük VE idari/şeflik (Planlama Bakım Onarım) ayrıca üstüne eklenir, hedefe sayılmaz
    if (t.hoursMode === "exact" && typeof t.hoursTarget === "number") {
      capPenalty += Math.abs(dersSaat - t.hoursTarget) * 800;
    } else if (t.hoursMode === "min" && typeof t.hoursTarget === "number") {
      // Kullanıcı açıkça "asgari ders saatini her şekilde yerleştirsin,
      // başka bir şey istemiyorum" dedi — bu yüzden bir öğretmenin asgari
      // hedefinin altında kalması, gap/spread/çalışma günü gibi diğer tüm
      // kalite tercihlerinden EZİCİ ÖLÇÜDE daha ağır cezalandırılır (900/saat
      // — fiilen yerleştirilemeyen bir saate (1000/saat) çok yakın), böylece
      // matematiksel olarak mümkün olduğu her durumda asgari hedef dolmadan
      // "en iyi" sonuç asla seçilmez.
      capPenalty += Math.max(0, t.hoursTarget - dersSaat) * 900;
      // (KALDIRILDI, 2026 Aralık — kullanıcı bulgusu: Seyit Ömer Şeker 25
      // saatte kalırken diğerleri 30-31'e çıkıyordu.) Burada eskiden
      // hedefin ÜZERİNE çıkan her saate HER öğretmenin KENDİ hoursTarget'ına
      // göre ayrı, hafif bir ceza (20/saat) ekleniyordu. Bu, tüm "min"
      // öğretmenlerin hoursTarget'ı birbirine eşitken zararsızdı, ama
      // gerçek veride targetlar farklı olunca (ör. şeflik görevi olmayan
      // bir öğretmenin hedefi diğerlerinden düşükse) tam ters etki
      // yapıyordu: o öğretmen kendi (düşük) hedefini geçer geçmez cezalanıp
      // dağıtım motoru onu diğerlerinden GERİDE bırakmayı tercih ediyordu —
      // "sınırı yok, dağıtabildiğin kadar dağıt" kuralına aykırı. Aşağıdaki
      // spreadPenalty zaten aynı amacı (bir öğretmenin tek başına aşırı
      // yüklenmesini caydırmak) öğretmenler ARASI gerçek farka (kendi sabit
      // hedefine değil) bakarak, çok daha güçlü (170/saat) karşılıyor —
      // bu yüzden bireysel-hedef tabanlı ayrı ceza tamamen kaldırıldı.
    }
  });
  // Kullanıcı kuralı: "2 saat fark olabilir ama bu kadar çok fark
  // olmaması lazım" — serbest eşik 3'ten 2'ye indirildi, eşiği aşan her
  // saat de (120→170/saat) daha ağır cezalandırılıyor; asgari hedef
  // cezası (900/saat) kadar ağır değil ama gap/geç başlama gibi diğer
  // tüm kalite tercihlerini ezecek kadar güçlü.
  const spreadPenalty = spread <= 2 ? spread : (spread - 2) * 170 + 2;
  // Kullanıcının gerçek programında koordinatörlük saatleri öğretmenler
  // arasında eşit değil (14-21 saat arası doğal bir fark var) — önemli olan
  // MÜMKÜN OLDUĞUNCA ÇOK koordinatörlüğün yerleşmesi, birebir eşitlik değil.
  // Bu yüzden eşitlik cezası eskisinden çok daha gevşek.
  const koordSpreadPenalty = koordSpread <= 8 ? koordSpread : (koordSpread - 8) * 100 + 8;
  const workingDays = totalTeacherWorkingDays();
  const workingDayExcess = totalTeacherWorkingDayExcess();
  // Kullanıcı kuralı (2026 Aralık, "temel kural" olarak belirtildi): bir
  // sınıf alanımıza (atölyeye) geldiğinde dersleri ARDI ARDINA olsun,
  // günün içinde boş saatle bölünmesin — "program parçalanmasın, okul
  // idaresi de diğer branş derslerini kalan günlere daha rahat yerleştirsin".
  // totalClassGapCount() zaten tam bunu ölçüyordu (bir sınıfın BU alanın
  // kendi derslerindeki boş saat sayısı) ama ağırlığı (15) gap/under20 gibi
  // diğer tercihlerin yanında neredeyse etkisizdi. Artık öğretmen boşluğuna
  // (300) yakın, ciddi bir ağırlıkla cezalandırılıyor.
  const classGapPenalty = totalClassGapCount() * 220;
  return { unplaced, spread, koordSpread, under20, capPenalty, gaps: totalGapCount(), workingDays, workingDayExcess, score: unplaced * 1000 + totalGapCount() * 300 + workingDayExcess * 320 + under20 * 40 + classGapPenalty + totalLateStartSum() * 3 + spreadPenalty + koordSpreadPenalty + capPenalty };
}

function taskDifficulty(t) {
  // Küçük sayı = daha zor/kısıtlı, önce yerleştirilmeli
  const poolSize = (t.assignment.eligibleTeacherIds || []).length || 999;
  const days = (t.cls.schoolDays && t.cls.schoolDays.length) ? t.cls.schoolDays.length : 5;
  return poolSize * 10 + days;
}
function shuffleTasksByTier(tasks) {
  const idariTasks = shuffle(tasks.filter(t => t.cls.id === "cl-idari"));
  const otherTasks = tasks.filter(t => t.cls.id !== "cl-idari");
  const tiers = {};
  otherTasks.forEach(t => {
    const k = t.assignment.teacherCount || 0;
    if (!tiers[k]) tiers[k] = [];
    tiers[k].push(t);
  });
  const keys = Object.keys(tiers).map(Number).sort((a, b) => b - a);
  let result = idariTasks.slice();
  keys.forEach(k => {
    const buckets = {};
    tiers[k].forEach(t => {
      const d = taskDifficulty(t);
      if (!buckets[d]) buckets[d] = [];
      buckets[d].push(t);
    });
    const dKeys = Object.keys(buckets).map(Number).sort((a, b) => a - b);
    dKeys.forEach(d => result = result.concat(shuffle(buckets[d])));
  });
  return result;
}

// İki öğretmen "birlikte derse girmesin" olarak işaretlenmişse (kullanıcı
// isteği, Öğretmenler ekranı) HİÇBİR takımda birlikte yer almasınlar — tek
// yönlü saklanıyor (A'nın listesinde B var) ama kontrol HER İKİ yönü de
// bakıyor, kullanıcı sadece kendi kartından işaretlese yeterli olsun diye.
function teachersIncompatible(idA, idB) {
  if (idA === idB) return false;
  const a = teacherById(idA), b = teacherById(idB);
  if (a && (a.kacinilacakOgretmenler || []).includes(idB)) return true;
  if (b && (b.kacinilacakOgretmenler || []).includes(idA)) return true;
  return false;
}
function comboHasIncompatiblePair(combo) {
  for (let i = 0; i < combo.length; i++) {
    for (let j = i + 1; j < combo.length; j++) {
      if (teachersIncompatible(combo[i], combo[j])) return true;
    }
  }
  return false;
}
function findBestTeamForAssignment(cls, assignment, blocks) {
  const maxT = assignment.teacherCount || 0;
  if (maxT === 0) {
    const ok = tryPlaceAssignmentWithTeam(cls, assignment, blocks, [], false);
    return ok ? [] : null;
  }
  const totalCourseHours = blocks.reduce((s, l) => s + l, 0);
  const pool = (assignment.eligibleTeacherIds || []).filter(id => {
    const max = teacherMaxHours(id);
    if (max === null) return true;
    return teacherDersLoad(id) + totalCourseHours <= max;
  });
  for (let size = Math.min(maxT, pool.length); size >= 1; size--) {
    let combos = combinations(pool, size).filter(c => !comboHasIncompatiblePair(c));
    combos = shuffle(combos);
    combos.sort((a, b) => comboUnmetMinNeed(b) - comboUnmetMinNeed(a) || sumLoad(a) - sumLoad(b));
    for (const combo of combos) {
      if (tryPlaceAssignmentWithTeam(cls, assignment, blocks, combo, false)) {
        return combo;
      }
    }
  }
  return null;
}

function distributeAllBestAsync(attempts, onDone, onProgress) {
  // Koordinatörlük artık burada hiç ele alınmıyor — kullanıcı işletme
  // ziyaretlerini kendi eliyle, Programlar ekranındaki öğretmen tablosunun
  // boş hücrelerine tıklayarak atıyor (bkz. teacherGridAddKoordCell). Var
  // olan koordinatörlük hücreleri (excludeFromDistribution sınıfında
  // oldukları için) hiç silinmeden aynen korunur, bu fonksiyon sadece
  // normal ders saatlerini dağıtır.
  const frozenSnapshot = {};
  const lockedAssignmentKeys = new Set();
  Object.keys(S.schedule).forEach(k => {
    const cell = S.schedule[k];
    const cls = classById(cell.classId);
    // Rehberlik de (Koordinatörlük gibi) kullanıcı isteğiyle otomatik
    // dağıtıma hiç dahil edilmiyor, sadece elle boş hücreye eklenebiliyor
    // — zaten yerleştirilmiş bir Rehberlik hücresi KİLİTLİ olmasa bile
    // "Programı Yenile" onu silip tekrar yerleştirmeye çalışmamalı,
    // olduğu gibi korunmalı.
    const course = courseById(cell.courseId);
    const isRehberlik = course && course.name === "Rehberlik";
    if ((cls && cls.excludeFromDistribution) || cell.locked || isRehberlik) {
      frozenSnapshot[k] = JSON.parse(JSON.stringify(cell));
      if (cell.locked) lockedAssignmentKeys.add(cell.classId + "|" + cell.assignmentId);
    }
  });
  let bestScoreValue = null;
  let candidates = [];
  function attempt() {
    S.schedule = JSON.parse(JSON.stringify(frozenSnapshot));
    let tasks = [];
    S.classes.forEach(cls => {
      if (cls.excludeFromDistribution) return;
      cls.assignments.forEach(a => {
        if (lockedAssignmentKeys.has(cls.id + "|" + a.id)) return;
        const course = courseById(a.courseId);
        if (course && course.name === "Rehberlik") return;
        tasks.push({ cls, assignment: a });
      });
    });
    tasks = shuffleTasksByTier(tasks);
    let placed = 0, failed = 0, failedList = [];
    tasks.forEach(({ cls, assignment: a }) => {
      const course = courseById(a.courseId);
      if (!course) return;
      const blocks = (course.blocks && course.blocks.length) ? course.blocks : [course.hours];
      const team = findBestTeamForAssignment(cls, a, blocks);
      if (team === null) {
        blocks.forEach(len => {
          failed++;
          failedList.push({ classId: cls.id, assignmentId: a.id, blockLen: len });
        });
        return;
      }
      tryPlaceAssignmentWithTeam(cls, a, blocks, team, true);
      placed += blocks.length;
    });
    // Kullanıcı kuralı: "biri 35 diğeri 28 olmasın, en fazla 2 saat fark
    // olsun" — açgözlü (greedy) yerleştirme, hücreleri işlenme SIRASINA
    // göre doldurduğu için tek başına her zaman en adil sonucu bulamıyor
    // (ör. bir dersin takımı erken kurulup kilitlenince, daha sonra ortaya
    // çıkan "aslında X öğretmeni burada Y'nin yerine daha uygun olurdu"
    // fırsatını değerlendiremez). rebalanceAfterGreedy bu YERLEŞTİRME
    // BİTTİKTEN SONRA, en yüklü ile en az yüklü esnek öğretmen arasında
    // ikisinin de uygun olduğu ("eligibleTeacherIds") bir dersin TÜM
    // saatlerini (bir bloğun yarısını değil) bütün halinde en az yükten
    // en çok yüke doğru TAKAS ederek asgari hedefi bozmadan farkı
    // küçültmeye çalışır.
    rebalanceAfterGreedy(60);
    const q = scheduleQualityScore();
    const combinedScore = q.score;
    const snapshot = JSON.parse(JSON.stringify(S.schedule));
    if (bestScoreValue === null || combinedScore < bestScoreValue) {
      bestScoreValue = combinedScore;
      candidates = [{ schedule: snapshot, result: { placed, failed, failedList, score: combinedScore } }];
    } else if (combinedScore === bestScoreValue) {
      if (candidates.length < 25) candidates.push({ schedule: snapshot, result: { placed, failed, failedList, score: combinedScore } });
    }
  }
  runChunked(attempts, attempt, (done, total) => { if (onProgress) onProgress(done, total, bestScoreValue); }, () => {
    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    S.schedule = chosen ? chosen.schedule : frozenSnapshot;
    save();
    onDone(chosen ? chosen.result : { placed: 0, failed: 0, failedList: [] });
  });
}

/* ------------------------------------------------------------
   KOORDİNATÖRLÜK (İŞLETME) — otomatik yerleştirme YOK. İşletmeler
   burada sadece isim/grup/koordinatörlük-saati olarak tanımlanır;
   hangi öğretmenin hangi gün/saatte hangi işletmeyi ziyaret ettiğini
   kullanıcı Programlar ekranındaki öğretmen tablosunun boş bir
   hücresine tıklayarak kendi eliyle yazar (bkz. addManualKoordCell,
   teacherGridAddKoordCell).
   ------------------------------------------------------------ */

function addIsletme(groupKey, name) {
  name = (name || "").trim();
  if (!name) return;
  const existing = S.isletmeler.find(i => i.name.toLowerCase() === name.toLowerCase());
  if (existing) {
    if (!existing.groups.includes(groupKey)) existing.groups.push(groupKey);
  } else {
    S.isletmeler.push({ id: uid("isletme"), name, groups: [groupKey], kontenjanlar: {}, talep: "", adres: "", talepFormuSayilari: {} });
  }
  save(); renderMain();
}
function toggleIsletmeGrubu(id, groupKey, checked) {
  const isl = isletmeById(id);
  if (!isl) return;
  if (checked) {
    if (!isl.groups.includes(groupKey)) isl.groups.push(groupKey);
  } else {
    if (isl.groups.length <= 1) { alert(`"${isl.name}" en az bir gün grubuna ait olmalı. Tamamen kaldırmak için "Sil" butonunu kullanın.`); renderMain(); return; }
    isl.groups = isl.groups.filter(g => g !== groupKey);
  }
  save(); renderMain();
}
function silIsletmeTamamen(id) {
  const isl = isletmeById(id);
  if (!isl) return;
  // İşletme adı S.students/S.stajdakiOgrenciler'de serbest metin olarak
  // (id ile değil) tutuluyor — silmeden önce kaç öğrencinin bu işletmeye
  // atanmış olduğunu göstermeden sessizce silmek, deleteTeacher/deleteCourse
  // gibi diğer silme işlemlerindeki "N kayıt etkilenecek" uyarısıyla
  // tutarsız olurdu.
  const yerlestirmeSayisi = S.students.filter(s => s.isletme === isl.name).length;
  const takipSayisi = S.stajdakiOgrenciler.filter(s => s.isletme === isl.name).length;
  let mesaj = `"${isl.name}" işletmesi tamamen silinsin mi? Bu işlem geri alınamaz.`;
  if (yerlestirmeSayisi || takipSayisi) {
    mesaj += `\n\nUYARI: Staj Yerleştirme'de ${yerlestirmeSayisi}, Staj Takip'te ${takipSayisi} öğrenci bu işletmeye atanmış görünüyor. İşletme silinince bu öğrencilerin kaydındaki işletme adı (geçmiş bilgi olarak) olduğu gibi kalır, ama bu işletme bundan sonra kontenjan/koordinatörlük listelerinde görünmez.`;
  }
  if (!confirm(mesaj)) return;
  S.isletmeler = S.isletmeler.filter(i => i.id !== id);
  delete S.isletmeTeacherAssign[id];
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
  const eskiAd = isl.name;
  isl.name = name;
  isl.adres = document.getElementById("ei-adres").value.trim();
  isl.groups = groups;
  // S.students/S.stajdakiOgrenciler'deki işletme bağı id değil, isim
  // string'i üzerinden kuruluydu — isim değişince bu kayıtlar güncellen-
  // miyor, bağ sessizce kopuyordu. Ad değiştiyse eski adı taşıyan tüm
  // kayıtları yeni adla eşleştiriyoruz.
  if (eskiAd !== name) {
    S.students.forEach(st => { if (st.isletme === eskiAd) st.isletme = name; });
    S.stajdakiOgrenciler.forEach(st => { if (st.isletme === eskiAd) st.isletme = name; });
  }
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
  save(); renderTabbar(); renderMain();
}
function updateIsletmeSaat(isletmeId, value) {
  const isl = S.isletmeler.find(i => i.id === isletmeId);
  if (!isl) return;
  const n = parseInt(value);
  if (Number.isNaN(n) || n <= 0) delete isl.koordSaat;
  else isl.koordSaat = n;
  save();
}
// Koordinatörlük (işletme ziyareti) artık otomatik dağıtılmıyor — kullanıcı
// bunu Programlar ekranındaki öğretmen tablosunun boş bir hücresine
// tıklayıp elle ekliyor. Aşağıdaki iki fonksiyon o elle-ekleme akışını
// destekler; ders dağıtım algoritmasına (distributeAllBestAsync) hiç
// karışmazlar, hangi hücrelerin dolu/boş olduğuna göre sadece basit bir
// çakışma kontrolü yapıp seçilen saatleri yazarlar.
function koordManualConflicts(teacherId, classId, day, hourStart, hourCount) {
  const problems = [];
  for (let h = hourStart; h < hourStart + hourCount; h++) {
    if (!isClassFree(classId, day, h)) problems.push(h);
    else if (!isTeacherFreeAt(teacherId, day, h)) problems.push(h);
  }
  return problems;
}
// Kullanıcı isteği: işletme henüz netleşmemişken (ör. yıl başında, okullar
// açılmadan) Koordinatörlük yine de eklenebilsin — "işletme seçin" zorunlu
// olmasın, sadece "Koordinatörlük" yazsın, işletme belli olunca aynı
// hücreden düzenlenir. isletmeId boş/undefined gelirse her çağrı için
// AYRI (uid'li) bir geçici sahte-sınıf ("isletme-belirsiz-...") açılıyor —
// sabit/paylaşılan tek bir id kullansaydık, aynı gün/saatte işletmesi
// henüz belli olmayan başka bir öğretmenin eklemesi "o saat dolu" diye
// yanlışlıkla engellenirdi (ki ikisinin gerçek işletmesi hiç alakasız
// olabilir). cell.isletme boş kalınca mevcut render kuralı zaten
// "İşletme belirlenmedi" gösteriyor (bkz. renderEditableTeacherGrid).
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
    S.classes.push({ id: classId, name: siniflarAdi, grade: 0, dal: "KOORD", excludeFromDistribution: true, maxTeachersPerCourse: 1, assignments: [] });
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
function teacherCoordHours(teacherId) {
  return Object.values(S.schedule).filter(c => c.courseId === KOORD_COURSE_ID && c.paid && c.teacherIds.includes(teacherId)).length;
}

function teacherWeeklySchedule(teacherId) {
  const grid = {};
  Object.values(S.schedule).forEach(cell => {
    if (cell.teacherIds.includes(teacherId)) {
      grid[cell.day + "_" + cell.hour] = cell;
    }
  });
  return grid;
}
/* Derslik Dağılım Çizelgesi için — teacherWeeklySchedule ile BİREBİR aynı
   mantık, sadece teacherIds yerine roomIds'e bakıyor. Bir hücrenin roomIds'i
   BİRDEN FAZLA mekan içerebilir (bir ders aynı anda birden fazla öğretmenle,
   her biri farklı bir atölyede/derslikte yürüyorsa — bkz. tryPlaceAssignmentWithTeam,
   views.js) — bu durumda AYNI hücre, ilgili HER mekanın kendi grid'inde ayrı
   ayrı görünür (çakışma değil, aynı dersin paralel gruplarının doğru gösterimi). */
function roomWeeklySchedule(roomId) {
  const grid = {};
  Object.values(S.schedule).forEach(cell => {
    if ((cell.roomIds || []).includes(roomId)) {
      grid[cell.day + "_" + cell.hour] = cell;
    }
  });
  return grid;
}
function teacherTotalHours(teacherId) {
  return Object.values(S.schedule).filter(c => c.teacherIds.includes(teacherId) && (c.courseId !== KOORD_COURSE_ID || c.paid)).length;
}
