# PPL Soru Bankası — çalışma kuralları

PPL teori sınavlarına hazırlık için soru bankası ve çalışma sitesi.
Sorular ATPL TV platformundaki *PPL Turkey (English)* sınav raporlarından elle çevrildi.

**Banka ağırlıkla PPL.** ATPL soruları ileride eklenecek. Seviye `subjects.level`
sütununda ve dışa aktarımdaki `lv` alanında tutulur, varsayılan `ppl`. ATPL eklenirken
veri JSON'una `"level": "atpl"` yaz; uygulamada seviye süzgeci o zaman eklenir. Depo
dizini tarihsel olarak `atpl/` adında, karışmasın.

**502 · Güvenlik Bilinci PPL değil**, SHGM güvenlik bilinci sınavının dersidir;
`"level": "gb"` ile işaretli. Seviye süzgeci eklenirken bu modülü PPL'in içine sayma.
Uygulamada modül listesinde 501'in yanında görünür — bu bilinçli.

## Bozulmaması gereken kural

**Veritabanında her sorunun doğru cevabı A şıkkıdır.** Kaynak rapor şıkları doğru cevap
en başta olacak şekilde veriyor; bu sıra `data/*.json` içinde ve `atpl.db`'de korunur.
Şıkları veritabanında karıştırma. Karıştırma yalnızca sunum katmanında yapılır:

- `server/` — sunucuda, tur tohumu + soru id'sinden türeyen sabit sırayla
- `web/` artifact — tarayıcıda

## Yerleşim

```
data/*.json          soru kaynağı (elle çevrilmiş, tek doğruluk kaynağı)
data/tr/*.json       soruların Türkçe çevirisi (id → metin + şıklar)
data/tr/_dersler.json ders ve bölüm adlarının Türkçesi
data/_tekrarlar.json elle doğrulanmış tekrar grupları
scripts/init_db.py   data/ → atpl.db  (idempotent, ON CONFLICT ile günceller)
scripts/check_tr.py  çevirileri kaynakla karşılaştırıp doğrular
scripts/find_duplicates.py  benzer soru tarayıcı
scripts/topic_gap.py   ders notunda olup soruda olmayan konuları listeler
atpl.db              üretilmiş soru bankası — elle düzenleme, JSON'u düzelt
server/              FastAPI çalışma sitesi (misafir öncelikli, giriş isteğe bağlı)
server/app.db        kullanıcı verisi — .gitignore'da, YEDEKLENMESİ GEREKEN TEK DOSYA
web/template.html    çalışma uygulamasının kaynağı (build_web.py veriyi gömer)
web/atpl-soru-bankasi.html  üretilmiş tek dosya — elle düzenleme, template'i düzelt
notes/               ders notları ve cheat sheet'ler
```

Soru değişikliği her zaman `data/*.json` üzerinden yapılır, sonra:

```bash
python3 scripts/init_db.py     # bankayı yeniden üret
python3 scripts/build_web.py   # artifact sürümünü tazele
```

`init_db.py` tabloları düşürmez; kullanıcı verisi ayrı dosyada olduğu için güvenlidir.

## Soru dili (İngilizce / Türkçe)

**Her sorunun iki dilde de karşılığı vardır ve kip içinde dil karışmaz.** Varsayılan
İngilizcedir — sınavda öyle çıkıyor. Kaynak dosyalara dokunulmaz; karşılıklar ayrı
klasörlerde durur:

- `data/tr/*.json` — kaynağı İngilizce olan soruların Türkçesi (2.207 soru)
- `data/en/*.json` — kaynağı Türkçe olan soruların İngilizcesi (501, 502, ders notu
  soruları; 520 soru). Bunlar dosya düzeyinde `"lang": "tr"` taşır.

```json
{ "questions": { "14227": { "text": "Soru?", "options": ["Şık 1", "Şık 2"] } } }
```

- **Şıklar sırayla eşlenir.** Kaynakta doğru cevap ilk şıktır; çeviri aynı sırayı
  taşımak zorundadır. Sayı tutmazsa `init_db.py` ve `check_tr.py` derlemeyi durdurur —
  sıra kayarsa yanlış şık doğru diye işaretlenirdi.
- Bir dilde karşılığı eksik kalan soru o kipte **kaynak dilinde** görünür. Bu bir
  gerileme sayılır: `check_tr.py` iki yönü de sayar, `init_db.py` eksik varsa uyarır.
  Yeni soru eklerken diğer dildeki karşılığını da ekle.
- Ders/bölüm adları `data/tr/_dersler.json` ve `data/en/_dersler.json` içinde.

Çeviri eklendikten sonra:

```bash
python3 scripts/check_tr.py            # şık sayısı, boş/çevrilmemiş metin, çift id
python3 scripts/init_db.py && python3 scripts/build_web.py
```

Uygulamada tercih `F.lang` (`'en'` varsayılan), Ayarlar'daki **Soru dili** satırından
seçilir ve `S.pref` içinde saklanıp cihazlar arasında eşitlenir. Metin seçimi tek yerden
geçer: `qText(q)` / `qOpts(q)` / `subjName(s)` / `secName(sc)`. Soru metnini doğrudan
`q[3]`, şıkları `q[4]` diye okuma — dil süzgeci devre dışı kalır. Seçim her çizimde
yapıldığı için yarım kalan tura dönünce kalan sorular da seçili dilde gelir.

**İlerleme dilden bağımsızdır.** Kayıt soru **id'sine** bağlı; dili değiştirmek
çözülmüşleri sıfırlamaz ve aynı soruyu iki dilde iki kez sormaz. Şık dizilerinin uzunluğu
iki dilde aynı olduğu için tur ortasında dil değiştirmek cevap konumlarını da bozmaz.

Dışa aktarımda soru satırı: `q[3]`/`q[4]` kaynak metin+şıklar, `q[10]`/`q[11]` Türkçesi,
`q[12]`/`q[13]` İngilizcesi. **Kaynak dilin alanı boş bırakılır** — o dilde zaten
`q[3]`/`q[4]` okunur, aynı metin iki kez gömülmez. Bölüm satırı da benzer:
`[kod, kaynak ad, Türkçe ad, İngilizce ad]`, sondaki boşlar atılır.

## Tekrar grupları

`data/_tekrarlar.json` içinde her grubun ilk id'si kanonik, diğerleri `dup_of` ile
ona bağlanır. **Cevabı farklı olan benzer sorular tekrar sayılmaz** — onlar sınavın
en değerli tuzakları (ör. 15613 METAR'da true north / 15666 ATIS'te magnetic north).
Yeni ders eklerken hem metin benzerliğini hem de "cevabı aynı ama metni farklı"
çiftleri tara; karar insana ait.

**Tarayıcılar dil-kördür.** `find_duplicates.py` ve `topic_gap.py` yalnız sorunun kaynak
dilindeki metnine bakar; Türkçe ders notu/üretilmiş soru ile İngilizce banka arasında
eşleşme kuramazlar. 090'ın ilk nesil üretilmiş setinde "tekrar yok" sonucu bu yüzden eksik
çıktı: 96 sorudan 25'i bankada zaten sorulan bilgiyi soruyordu. Dili karışık bir derste
karşılaştırmayı iki dilde yap (`text_en` / `text_tr` sütunları) ve adayları tek tek oku.

**Tekrar tanımı — kullanıcının sözüyle (2026-09-23): "ya soru aynı veya çok benzer, cevap
aynı."** Yalnız **soru metni aynı ya da çok benzer VE cevabı aynı** olan sorular gizlenir.
Aşağıdakiler tekrar **değildir**, görünür kalır:

- **Ters yönden** sormak ("WILCO ne demek" / "anladım-uygulayacağım için ne denir";
  "QNH nedir" / "irtifanın Q kodu"). Kullanıcı: "farklı yönden sorması sorun değil."
- **Aynı konuda farklı soru** (QDM / QDR; ORBIT LEFT / ORBIT RIGHT; VACATE LEFT / RIGHT).
- **Kural ile örneği** (DECIMAL her zaman söylenir / 118.1 nasıl okunur).
- **Aynı kalıpta farklı sayı** — cevap metni farklıdır (Hezarfen 118.025 / Çorlu 120.375
  frekans değişimi cevabı; 1500 ft / 13 500 / 23 500 ft; saat örnekleri).
- Cevabı farklı olan benzer sorular — sınav tuzağıdır (menzil ×1,25 / ×12).

Bir önceki geçişte (aynı gün) ters yön, kural-örnek ve farklı sayılı sorular da bağlanmıştı;
kullanıcı "aynı konu değil, aynı şeyi soran aynı cevabı olanları gizle" diyip geri aldırdı.
Bu listeyi yeniden genişletme.

**Üretilmiş soru gerçek bir soruyla aynıysa gerçek soru kanoniktir**, üretilmiş olan ona
bağlanır. Gerçek sorular (ATPL TV ve ders notu) hiçbir zaman üretilmiş bir soru yüzünden
gizlenmez. Üretilmiş soru yazarken ölçü daha geniştir: gerçek bir sorunun zaten sorduğu
bilgiyi (ters yönden de olsa) yeniden sorma — orada amaç gizlemek değil, hiç yazmamaktır.

**Üretilmiş soru azdır, seçilmiştir; tekrar bağlamaktan önce hiç yazmamak gelir.**
Kullanıcı 2026-09-22'de "zaten çok soru var, anlamsız sorulara vakit harcamayayım" diyip
090'ın 96 soruluk ilk nesil setini sildirdi. Yerine **en çok 30** soru: yalnız ders notunda
geçen, sınavlık (kısaltma, frekans, sayı, tanım, ifade) ve 203 gerçek sorunun hiçbirinde
sorulmayan bilgiler; her aday iki dilde tek tek karşılaştırıldı. Aynı ölçüyü başka derse
uygula: önce gerçek soruların tamamını oku, sonra boşlukları say, sonra yaz. Ders notunun
tartışmalı ya da kendiyle çelişen yerlerinden (090'da antenlerin yeri) soru üretme.

**Emekli kimlikler yeniden kullanılmaz.** İlerleme (`S.c`), soru süresi (`S.qt`) ve "Sor"
sayısı (`S.sor`) soru kimliğine bağlıdır; silinen 90901–90996 bandı yeni soruya verilirse
kullanıcının eski kaydı yeni soruya yapışır (çözülmemiş soru "yanlışlarım"da çıkar). 090'ın
ikinci nesli 91001+ bandında; dosyanın `id_convention` alanı bunu yazar. `init_db.py`
tam içe aktarımda JSON'da olmayan soruları veritabanından **düşürür** (`prune_removed`),
tek dosya verilince düşürmez. Uygulama silinen kimliğe dayanıklı: `report()` günlükteki
kimliği `BY_ID`'de arar, `qtBlok`/`sorBlok` bulunmayanı atlar.

Yan etkisi bilinerek kabul edildi: kanonik İngilizce bankadaysa (090-01…06), yalnız
"Ders Notundan Üretilmiş" (090-U) seçiliyken o bilgi turda hiç çıkmaz; modülün tamamı
seçiliyken kanonik soru gelir. 070'te 90725/90726, 502'de 95257 gerçek soruyla aynı bilgiyi
soruyor ama henüz bağlanmadı — kullanıcı yalnız 090'ı istedi.

**090'da gerçek sorular arasındaki tekrarlar (2026-09-23).** Kullanıcı tam modül turunda
"hâlâ tekrar eden sorular var" dedi; eski gruplar metin benzerliğine bakıyordu ve ATPL TV
ile ders notu soruları bilerek bağlanmamıştı. Yukarıdaki tanımla 200 görünür soru tek tek
okundu; 16'sı gizlendi. Ayrıca eski gruplardan cevabı farklı olan iki soru geri açıldı
(16463 ORBIT RIGHT; 16428 konum raporunun sırasını değil içeriğini soruyor) → 185 görünür.

- **ATPL TV ile ders notu sorusu aynıysa ders notu kanoniktir** (590xx). Kullanıcı "ders
  notu soruları önemli ve kalmalı" demişti; B1–B4 bölümleri boşalmasın. İngilizce metinler
  zaten neredeyse aynı. Önceki "590xx bilerek bağlanmadı" kararı bununla kalktı.
- Bağlananlar: HJ, HX, FIS, ATIS'in ilk temasta bildirilmesi, otomatik yayın = ATIS, görüş
  1200 metres, blind transmission, 118–136.975 bandı (üç kopya), 121.5, kesişen trafik
  sırası, "anladım-uygulayacağım" → Wilco, sabit ses seviyesi, TC-ABC → T-BC, istasyon
  çağrı adının atlanması, MAYDAY'den sonraki öğe, CORRECTION'ın QNH örneği (16405 —
  soru "hata için hangi ifade", cevap yine correction).

**040 (Human Performance) aynı tanımla tarandı (2026-09-24).** 251 soru tek tek okundu →
212 görünür. Yeni gizlenen 5: 15052 (dolaşım), 15103 (ek O2 gereği → basınç), 15085
(yarı basınç 18.000 ft), 15116 (hipoksi nedir), 15198 (yukarı eğimli pist → sığ yaklaşma;
15191 "izlenim: overshoot" tuzak olduğu için açık). Eski gruplardan ters yönden sorulan
ya da farklı soru olan 7'si geri açıldı: 15065 (DCS → Henry), 15141 (pozitif G → önce
grey-out), 15192 (çevresel görme → çubuklar), 15238 (doğrusal ivme → otolitler), 15235
(dönüşte baş hareketi → Coriolis), 15067 (cardiovascular = ?), 15069 (atardamar, toplardamar,
kılcal, kalp → hangi sistem). Kullanıcı bu listeyi onayladı ("böyle daha iyi").

Aynı gün 040 ders notunun 20 bölüm sonu sorusu eklendi (54001–54020, 040-B1…B7). Üçü
ATPL TV sorusuyla aynı soru + aynı cevap; ders notu kanonik: 54008 ← 15192 (zayıf ışık →
rodlar), 54011 ← 15230 (kulak zarının arkasındaki kemik → çekiç), 54012 ← 15205 (20–20.000
Hz).

**040 son tur (2026-09-24, kullanıcı: "ders notu soruları temel alınacak").** 271 soru doğru
cevaba göre kümelendi (İngilizce ve Türkçe cevap benzerliği), ayrıca cevap anahtar kelimesi
ortak ve içerik kelimeleri benzeyen çiftler tarandı; her aday iki dilde okundu. Tek yeni bağ:
15124 → 15135 (yüksek irtifa / solunan havada düşük O2 kısmi basıncı → hipoksik hipoksi; ipucu
farklı yazılmış ama aynı şey). 040: 208 ATPL TV + 20 ders notu = **228 görünür**. Bilerek açık
kalanlar, yeniden bağlama: 15055 ↔ 15056 (hemoglobinin görevi O2 + CO2, alyuvarınki yalnız
O2), 15146 ↔ 15088 (sigara/CO — biri mekanizmayı, öbürü 210 katı soruyor), 15113 ↔ 15132
(cevaplarda neden-sonuç ters), 54006 ↔ 15108 (760 mmHg / 1013,25 mb — birim farklı), 54007 ↔
15124/15135 (ters yön: türden nedene).

**040 dördüncü tur (2026-09-24, kullanıcı "242 çok değil mi, baştan bak"):** 242 görünür soru
sıfırdan okundu, yeni tekrar çıkmadı; kalan yakınlıklar ters yön / farklı cevap (tanım
gereği açık). 242'nin nedeni banka değil havuz: ATPL TV 040 havuzu 15043–15290 kesintisiz
248 kimlik + 3, ilk içe aktarımdan beri aynı; öteki derslerle aynı ölçekte. PPL dışı konu
yok — kaynak zaten PPL Turkey havuzu ve EASA PPL 040 müfredatı bütün bölümleri kapsıyor;
ATPL kokan ama havuzda olan sorular: 15071/15087/15129 (35.000–40.000 ft eşikleri), 19920
(Rasmussen), 15285 (antropometri), 15157 (JAR-FCL 3). Kullanıcı istemeden gizleme.

**040-U: 14 üretilmiş soru (90401–90414, 2026-09-24).** Kullanıcı "mutlaka olmalı dediğin
birkaç soru, çok ekleme" dedi; 23 adaydan 14 seçildi, ölçü ve elenenler dosyanın `selection`
alanında. 8'e indirme teklifini kullanıcı reddetti: "14'ün hepsi kalsın" — budama. Hepsi bankada hiç sorulmayan bilgi: fizyolojik yetersizlik bölgesi, histotoksik
hipoksi, kâğıt torba, Valsalva, sarı humma aşısı, ADEK, karanlığa uyum 30 dk, presbitlik,
leans, jet-lag doğu, Selye'nin üç aşaması, steril kokpit, FORDEC'te R, Maslow'un tepesi.
040 toplam: 208 ATPL TV + 20 ders notu + 14 üretilmiş = **242 görünür**. Elenen 9 adayı
(difüzyon, FRC, trombosit, alkaloz, barodentalji, yaşlanma, SA dört unsur, CRM nesilleri,
otomasyon tatmini) kullanıcı istemeden ekleme.

**KDM ders notu soruları (2026-10-01).** SHGM KDM platformundan (010, 020, 030, 050, 060, 080)
bölüm sonu soruları cevap anahtarıyla çekildi: `data/<ders>_ders_notu_sorulari.json` +
`data/en/..._01.json`; kimlik bantları 51 (010), 52 (020), 53 (030), 55 (050; 55101 İngilizce
kaynaklı, Türkçesi `data/tr/050_meteoroloji2_bolum_sonu_01.json`), 56 (060), 58 (080). Ders notları
`notes/020|030|060|080-ders-notlari.md`; 050 için platformda ders metni yok (UO 137/138 yalnız
sınav). Bu sorular ATPL TV ile aynı olduğunda **ders notu kanoniktir**, ATPL TV kopyası gizlenir
(010, 020, 040, 050, 060, 080 iki turda, komşu + bölüm süpürmesi + cevap kümesi taramasıyla tarandı;
her aday çift iki bağımsız hakemle doğrulandı). Bu çeviriler (İngilizce) ayrıca iki aşamalı
gözden geçirildi. Haberleşme (090), prosedür (070), 030, 501, 502 kullanıcı "geçtim" dediği için
tekrar taramasına alınmadı. Bilerek ayrı bırakılanlar: 14605↔52004 (sonuç/mekanizma farklı cevap).

## Çalışma uygulaması (`web/`)

Asıl kullanılan sürüm bu: tek dosya, sunucusuz, `localStorage` tabanlı.

Varsayılanlar `DEFAULTS` sabitinde: `deck:'new'` (çözülmemişler), `count:0` (sınırsız tur),
`pick:{}` (**tüm banka**).

**Kapsam varsayılan olarak bütün bankadır.** Açılışta modül daraltması yapılmaz —
`autoPickModule()` yalnız "Sıradaki modüle geç" ve geçilen ders işaretlemesinde çalışır.
"Başla" tek turda kapsamdaki bütün soruları açar; bölüm bölüm ya da 20'şerlik turlara
bölme yoktur (tur uzunluğu Ayarlar'dan isteyerek daraltılabilir, varsayılanı Tümü).
Kullanıcı bunu açıkça istedi; modül odaklı eski akışa geri döndürme.

Sayaçlar **toplam / çözülmemiş** okur (çözülen/toplam değil): kimlik satırında
`G.total`/`G.total - G.seen`, kapsam kutusunda `total` ve `counts['new']`.

Ekran üç katmandır ve bu sırayı koru: (1) `.idline` — avatar + ad + toplam istatistik,
tek satır, dokunulunca Durum paneli; (2) `.hero` — ilerleme halkası (`ringSvg`) + modül
kutusu + **tek** birincil düğme; (3) `.chiprow` — deste çipleri, sayısı sıfır olan deste
hiç çizilmez. İlk ziyarette (`G.seen === 0`) hero "Hoş geldin" sürümüne düşer ve çip
satırı gizlenir. Ana ekranı sayı yığınına çevirme — kullanıcı tek birincil eylem istedi.

**Yarım kalan tur varken birincil eylem "Devam et"tir, "Başla" değil.** Hero'nun eylem
satırını tek bir yer üretir: `home()` içindeki `hact(label, disabled)`. `openRun()` bir
tur döndürüyorsa `#go` "Devam et" olur (alt satırında turun adı ve `runSeen`/`n0`
sayacı, `.gsub`) ve `resumeRun` çağırır; yanında ikincil `#goNew` "Yeni tur" durur.
`#goNew` `yeniTur` bayrağını kaldırıp seçiciyi açar: kullanıcı kapsamı **eliyle** seçer,
`#go` o zaman "Başla · N soru" olur, yanında `#goBack` "Vazgeç" ile eski turuna döner.
Bayrak `start()` ve `resumeRun()` içinde sıfırlanır. Kaldığı yerde 266 soru kalmış
kullanıcıya "Başla · 266 soru" demek turu baştan başlatıyordu; bu düzeni bozma.

`.gsub` adı bilerek `.sub` değil: genel `.sub` kuralı rengi `--ink-2`'ye çeker ve alt
satır pembe düğme üzerinde okunmaz olur.

**Konu seçimi ayrı bir bölüm değil.** Modül kutusuna (`modPick`, `#mPick`) dokununca
altında `#picker` açılır; kapsam yalnız oradan seçilir. Ayrı "Konular" akordeonu isteme,
kullanıcı açıkça kaldırttı. Seçici içinde iki ayrı davranış var, ikisini de koru:
modül/bölüm **adına** dokunmak (`data-solo`) seçimi tek başına ona alır ve seçiciyi
kapatır (dropdown gibi), **kutucuğa** (`data-s`) dokunmak çoklu seçim yapar ve seçici
açık kalır. `pickOpen` durumu `home()` yeniden çizimleri arasında korunur.

**Tur içinde gezinme.** `R.orders[i]` her sorunun şık sırasını, `R.picks[i]` verilen
cevabı tutar; ikisi de indeks bazlı olduğu için geri gidince şıklar yeniden karışmaz ve
cevap görünür kalır. `pick()` `R.picked !== null` ise erken döner — geri gidip yeniden
cevaplamak **çift puanlamaz**. Yeni yanlış turunda `orders`/`picks` sıfırlanır.
`resumeRun` cevapları `R.log`'dan geri kurar: kayıtta kaynak şık indeksi durur, yeni
karıştırmadaki karşılığı `orderFor(i).indexOf(...)` ile bulunur.

`goTo(i)` / `prevQ()` / `nextQ()` konumu değiştirir ve bekleyen otomatik geçişi iptal
eder. `nextQ` son soruda turu kazara bitirmez — ancak cevap verilmişse `next()`'e düşer.

**Parmakla kaydırma** telefonda tek gezinme yoludur: sola sonraki, sağa önceki soru.
Dikey kaydırmayı bozmamak için hareket yatay baskın (1.5 kat), 55 pikselden uzun ve
800 ms'den kısa olmalı; `.navpop`, `.figbox`, form alanları ve açık Durum paneli
dışlanır. Kaydırma sonrası 400 ms boyunca şık tıklaması yok sayılır (`sonKaydirma`) —
yoksa parmağın kalktığı şık seçilmiş olurdu. Bunu kaldırma, ok tuşları telefonda yok.

**Klavye:** `A`–`E` ve `1`–`5` cevaplar, `←` `→` soru değiştirir, `Home`/`End` başa ve
sona gider, `Enter` devam eder, `I` çevrimdışı ipucu/açıklama açar, `S` yıldızlar, `P` tur sayacını durdurup sürdürür,
`T` canlı sayaç şeridini açıp kapatır, `Esc` açık paneli kapatır.

**Nokta (`.`) = Enter**, yalnız soru ekranında: cevaplı soruda (geri dönülmüş ya da yanlış
yapılmış) sonraki adım, Speedrun'da cevaplanmamış soruda tek şıkkı işaretler, cevaplanmamış
normal soruda bir şey yapmaz. `e.key === '.'` bakılır, `e.code === 'Period'` değil — Türkçe
Q klavyede o fiziksel tuş "ç" yazar; sayısal tuş takımının noktası `NumpadDecimal`. Basılı
tutma (`e.repeat`) yok sayılır. **Boşluk tuşuna bir şey bağlama:** 2026-09-24'te Boşluk "ekrandaki
pembe ana düğme" yapılmıştı (ana ekranda Başla, raporda Devam et dahil); kullanıcı "daha
kötü" deyip geri aldırdı ve yerine noktayı istedi.

**Etkin süre: sayaçlar saniye saniye birikir ve HİÇ GERİ GİTMEZ.** Bir an çalışma
sayılır eğer sayfa görünür, bilgisayar uyanık ve son dokunuştan (tuş, fare, kaydırma)
bu yana `BOS_MS` (3 dk) geçmemişse. `BOS_MS` dolunca sayaçlar durur ve solar (`.bosta`,
`.dur`); ekran açık kaldıkça sonrası "boşta" sayılır, dokunduğun an kaldığı yerden sürer.
İlk `BOS_MS` çalışma sayılır, çünkü hareketsizlik kâğıtta hesap da olabilir, kalkıp gitmek
de. Önceki model 3 dakikayı aşan boşluğun tamamını geriye dönük siliyordu: ekrandaki sayı
geri düşüyor, uzun düşünülen soru "0 sn" kaydediliyordu. Kullanıcı "toplam ve boşta
sayaçları işe yaramıyor" dedi ve kusursuz bir sayaç istedi; geriye dönük silmeye geri
dönme. Bedeli: kalkıp gidince en çok 3 dakika çalışma sayılır.

- `akit(an)` son tıktan `an`'a kadar geçen süreyi dağıtır (son dokunuştan sonraki ilk
  `BOS_MS` çalışma, ötesi boşta). Saniyede bir ve **her dokunuşta** çağrılır;
  dinleyiciler `window`'da yakalama evresinde olduğu için süre, tıklamanın değiştireceği
  durumdan (tur, soru, duraklatma) önce o anki duruma yazılır. Durum değiştiren her yer
  de önce `akit` çağırır: `soruAc`, `soruKapat`, `tmrCevir`, `done`.
- Görünürken iki tık arası `UYKU_MS`'yi (5 sn) aşarsa bilgisayar uyudu ya da sayfa dondu:
  o ara hiçbir yere yazılmaz. Görünür olunca `sonTik` de sıfırlanır, yoksa arka planda
  seyrekleşen tık sahte uyku sanılır. Gizlenişte ve `pagehide`'da `sureBirak()` yazar ve
  sayımı durdurur. "Sor" ile açılan sohbet sekmesinde geçen süre sayılmaz; kullanıcı
  "sayfada aktif olduğumuz süre" dedi.
- Testte `.click()` `pointerdown` üretmez; önce `PointerEvent('pointerdown')` gönder.

**Soru ekranında iki sayaç var, üst bilgi satırında (`.meta`) sağda, yan yana:**

- **Soru sayacı** (`#qtm`, tur sayacı çipinin hemen solunda): "bu soru 0:12 · ort 0:35".
  Önce ilerleme çubuğuyla aynı satırdaydı; kullanıcı 2026-09-24'te "progress bar'ın yanında
  olmasın" dedi — çubuk tam genişlik kalır, sayacı oraya geri koyma. Yeni satır da açılmaz:
  400px altında "Soru 4 / 2547" (`.qpos`) gizlenir (alt şeritteki `#navBtn` aynı sayıyı
  gösteriyor) ve etiket "soru"ya kısalır; satır yine sığmazsa (320px, saatleri aşan tur)
  `tmrBoya` taşmayı ölçüp `.dar` ekler, "ort" düşer, süre hep görünür. Her yeni soruda 0:00'dan başlar; süre `sureEkle` ile ekrandaki
  cevaplanmamış soruya (`R.qAcik`) akar, geri gidip gelince toplanır. Cevapta donar
  (`.bitti`) ve geri dönünce o sorunun süresi görünür (`R.qSon`). 1 dakikayı geçince
  turuncu (`.uzun`, `YAVAS_MS`), duraklatılınca ya da boştayken soluk (`.dur`). "ort", bu
  turda cevaplanan soruların **kendi sürelerinin** ortalamasıdır (`R.qTop / R.qN`, yalnız
  ilk deneme); tur süresini cevap sayısına bölmek, cevaplanmamış sorunun ve cevaptan sonra
  doğru şıkkı okumanın süresini de katıp şişiriyordu. Ekrandaki sorunun birikimi tur
  kaydında (`rec.qAn`) — sayfa yenilenince sıfırlanmaz. `role="timer"`, `aria-live="off"`:
  ekran okuyucu her saniyeyi okumasın.
- **Tur sayacı** (`#tmr` çipi, üst satırda): turda çalışılan süre (`R.sure`). Dokununca ya
  da `P` ile iki sayaç birlikte durur/sürer (`R.durdu`, tur kaydında saklanır). Elle
  durdurma site toplamını durdurmaz. Simge yapılacak eylemi gösterir ve CSS ile çizilir —
  iOS ⏸'yi renkli emojiye çeviriyor.
- Canlı "boşta · toplam" satırı üst başlıktan kaldırıldı; yerine kartın altında **aç/kapa
  yapılabilen ince canlı sayaç şeridi** (`#timerStrip`, tercih `F.timers`, varsayılan açık;
  `×` düğmesi, `⋯` panelindeki `#quizTimersToggle`, `Ayarlar → Çalışma düzeni → Sayaç şeridini
  göster` veya `T` kısayolu ile anında açılıp kapatılır) bulunur: `Toplam` (tur duvar saati),
  durdurulabilir `Aktif` çipi (`#tsAct`), `Önceki` (bir önceki cevaplanan soruya harcanan son
  süre `R.lastQMs`/`R.lastQWall`, yenilemede korunur), `Ort` ve `Site açık` (`SITE_T0`,
  `sessionStorage` ile sekme içi yenilemede korunur; 360px altında gizlenen üst saat yerine
  `Soru` da şeritte görünür). Kartın altında durduğu için üst çubuğu büyütmez ve soruyu aşağı
  itmez. Ana ekran `.idline` satırında (tercih açıkken) ve `Durum` panelinde (`#statsSiteOpen`)
  canlı `Site açık` süresi gösterilir; boşta süre Durum panelinde ve tur raporunda kalır.
- `sureYaz()` tur kaydına süreleri yazarken `tN`'ye dokunmaz; birleştirmede turun
  ilerlemesi ölçülürken yalnız süre değişikliği sayılmasın.

**Kayıtlar ve özetler:**

- **Rapor**: turun çalışma süresi ve soru başı ortalama (`qTop/qN`; yoksa eski hesap),
  boşta süresi (`bosTam` turda). Süre yalnız `sureTam` turda, yoksa duvar saati.
- **Soru başına süre** `S.qt[id] = [toplam ms, kaç kez, son ms, en uzun ms]`, cevapta
  `soruSureYaz`. Yalnız turun ilk denemesi kaydedilir; yanlış turundaki tekrar hızlıdır.
  Eşitlemede kart gibi daha çok denenmiş kayıt kazanır.
- **Uzun sürenler destesi** (`'slow'`): son denemesi `YAVAS_MS`'yi (1 dk) geçen sorular.
  Ortalama değil son deneme: hızlanınca deste kendiliğinden boşalsın. Akıllı sırada en
  yavaştan başlar. Ana ekranda çip, kartta "uzun sürdü" etiketi, tur biter bitmez raporda
  her sorunun süresi (geçmişten açılan raporda yok: son deneme başka tura ait olabilir),
  Durum panelinde ortalamaya göre en uzun 8 ve (10+ ölçümde) en kısa 5 soru. Oradaki
  "Bunlara çalış" kapsamı bütün derslere açar, çünkü liste bütün derslerden gelir.
- **Toplam ve boşta süre** `S.sure[cihaz]` / `S.bos[cihaz]` = `{t, g:{gün: ms}}`, cihaz
  kimliği `atpl.cihaz`. Her cihaz yalnız kendi sayacını artırır; `mergeState` cihaz
  bazında **en büyüğü** alır, toplam hepsinin toplamıdır. Tek sayıyla tutup en büyüğü
  almak, telefon ve bilgisayarın aynı gün çalışmasında birini silerdi; toplayarak
  birleştirmek her eşitlemede ikiye katlardı. Gün kayıtları 120 günde budanır. Kimlik
  satırında toplam çalışma ("12 sa çalışma"; dar ekranda satır sarılır), Durum panelinde
  çalışma ve boşta için bugün / son 7 gün / toplam.
- **Bulut belgesi tek parça, 1 MiB sınırlı:** profilin tamamı Firestore'da tek `data`
  alanında. En büyük parça tur günlükleri (`runs[].log`). Bu yüzden süre günlük
  kayıtlarına değil soru başına özete yazıldı; yeni alan eklerken boyutu düşün.

**Şık vurgusu imleç kıpırdayınca açılır.** Yeni soruda, son dokunulan yerdeki ya da
hareketsiz imlecin altındaki şık "seçili" gibi yanıyordu; kullanıcı bunu "odak kalıyor"
diye bildirdi. Gerçek odak değildi, üzerine gelme vurgusuydu. `.opt:hover` artık yalnız
`@media (hover:hover) and (pointer:fine)` içinde ve `.opts.hov` iken çalışır: `draw()`
imlecin o anki yerini `hovCapa`'ya alır, fare oradan 4 pikselden fazla kıpırdayınca
`.hov` eklenir. Kuralı düz `.opt:hover`'a geri çevirme.

**Dikey yer ölçülüdür.** Soru ekranı uzun metinli sorularda ekrandan taşmasın diye
sıkı tutuluyor: sayfa alt boşluğu 24px (eylem şeridi zaten `position:sticky`, altında
80px ölü alana gerek yok), `.qt` 14px üst boşluk, `.opts` 9px/6px, `.opt` 10-11px iç
boşluk. Yazı boyutları küçültülmedi — okunurluk sınavda önemli. Bu değerleri büyütmeden
önce 375×812'de uzun bir soruyla (ör. 14634) ölç: aynı 30 soruda kaydırma gerektiren
soru 13'ten 2'ye inmişti.

**Gezinme alt şeritte, dikeyde bedava.** `.foot` sticky kutusu iki şeyi sarar: açılır
`#navPop` ve eylem satırı `.acts`. Eylem satırının solunda `.navgrp` durur — `◀`,
`#navBtn` (`4/2547`), `▶` — yani önceki/sonraki her zaman görünür ve başparmağın altında,
ama **yeni satır açmaz**, eylem düğmeleriyle aynı yüksekliği paylaşır. `#navBtn` panelı
açar (`navOpen`, çizimler arası korunur): ilk/önceki/sonraki/son, numara kutusu ve "Git".
Panel `.acts`'ın hemen üstünde açılır; "Git" tek atımlık olduğu için `navGo` paneli kapatır.
Üst satırdaki sayaç artık salt bilgi (`.qpos`), düğme değil.

Kullanıcı ilk turda bu düğmeleri bulamadığını söyledi — görünürlüğü geri alma. Ama
kalıcı **ikinci** bir çubuk da ekleme; kural "hep görünür ama fazladan satır yok".
`Atla` düğmesi kaldırıldı: `▶` zaten cevaplamadan geçiriyor ve son soruda turu kazara
bitirmiyor (`nextQ`).

Bağlama `el('view').querySelectorAll('[data-nav]')` üzerinden yapılır — düğmeler iki
yerde (şeritte ve panelde), seçiciyi `#navPop` ile daraltma.

**Soru kartının başlığında ders kodu yok** (ör. "090"): bölüm adıyla başlar. Kullanıcı
gereksiz bulup kaldırttı; ders, bölüm adından ve üst satırdaki desteden anlaşılıyor.

**Hero'da eylem hiyerarşisi üç basamak, aynı boyda görünmesin:** birincil pembe düğme
(Başla / Devam et), ikincil Speedrun (`.hsec`: tam genişlik, çerçeveli, tek satır, sayı ve
"yalnız doğru cevap" gri alt bilgi), üçüncül Düz metin (`.hmini`: küçük gri yazı bağlantısı).
İlk sürümde ikisi de aynı boy yazı bağlantısıydı ve Speedrun üç satıra kırılıyordu;
kullanıcı "UI UX çok kötü" dedi. Speedrun'u yazı bağlantısına düşürme, Düz metin'i düğmeye
çıkarma.

**Speedrun** (`start(true)`, ana ekranda eylem satırının altındaki `#goSr`): normal tur
gibi akar, tek fark her soruda yalnız doğru cevabın **tek şık** olarak gelmesi (`orderFor`
`R.sr` iken `[0]` döner, şık etiketi "✓"). Şıkka basmak ya da `Enter` doğru saymak ve 260 ms
sonra otomatik geçmektir; karar satırı çizilmez. Kapsamı baştan sona hızlıca okuyup geçmek
için. **İlerlemeye normal tur gibi işlenir** — kullanıcı "doğru cevap seçmiş olacağız"
dedi; salt okuma listesi istemedi. Kayıt `rec.sr`, başlık "… · Speedrun", geçmişten
sürdürülür. `start(sr)` `sr === true` ile kontrol eder: `onclick = start` olay nesnesi
geçirir, o speedrun sayılmasın.

**Düz metin** (`#goTxt` → `openSrText()`): kapsamdaki soruların metni ve doğru cevabı,
Durum panelinin yerinde bir kutuda + Kopyala (`srMetin`: "N. soru ⏎ → cevap"). Tur
uzunluğu sınırı uygulanmaz, seçili dilde. Speedrun'dan **ayrı** bağlantı; kullanıcı ikisinin
karışmasını istemedi.

**Soruyu yapay zekâya sorma.** Kart başlığındaki `Sor` düğmesi (`askBtn`) kişisel isteği
(varsayılan: "Cevap anahtarına göre doğru şıkkın neden bu olduğunu kısaca, basitçe ve akılda kalıcı şekilde Türkçe anlat."),
soruyu, gördüğün sıradaki şıkları, cevap anahtarının doğru şıkkını ve (yanlış işaretlendiyse)
seçtiğin şıkkı düz metne çevirip (`askText`) panoya kopyalar ve seçilen sohbeti yeni sekmede açar. Düğme gerçek bir
`<a target="_blank">`; `window.open` sandbox'ta engellenebiliyor. Sağlayıcı `AI`
sözlüğünde (ChatGPT varsayılan; Claude, Gemini, Grok, Perplexity, Google), seçim
`F.ai` ile Ayarlar'dan yapılır; eski varsayılan istek (`OLD_AI_PROMPT`, `S.prefV < 3`) yeni varsayılana otomatik geçirilir.

**Satır içi API eklemeyi deneme.** Bu dosya herkese açık statik bir sayfa olarak
yayınlanıyor; API anahtarı gömmek anahtarı sızdırır ve faturayı kullanıcıya keser.
Artifact çalışma zamanının yetenekleri de (`artifact`, `downloads`, `mcp`, `self`)
dil modeli çağrısı içermiyor. Kopyala-ve-aç yolu bilinçli tercihtir.

**"Sor" sayılır** (kullanıcı hangi soruda kaç kez sorduğunu görmek istedi):
`S.sor[id] = [kaç kez, son an]`, `sorSay` tıklamada **eşzamanlı ve ilk iş** olarak çalışır —
bağlantı yeni sekme açınca sayfa gizlenir, kayıt `flushLocal` ile o an diske iner.
Düğmenin içinde küçük sayı (`askEtiket`, `.askn`); "Kopyalandı" yazısından sonra etiket
`innerHTML` ile yeniden kurulur, `textContent` sayıyı silerdi. Durum panelinde en çok
sorulan 8 soru (`sorBlok`). Eşitlemede büyük sayı, eşitse son soran kazanır.

Şekil gerektiren soruda metne "şekil metne aktarılamadı" notu eklenir — yoksa model
görmediği bir çizim hakkında uydurur. Adres `URL_MAX`'i aşarsa düğme yalnız kopyalar.

**Geri bildirim.** `feedback(ok)` kartta tek atımlık renk vurgusu (`fok`/`fbad`/`fnew`)
verir; ses `pick()` başlangıcında doğrudan kullanıcı jesti içinde `beep()` ile çalar (haricî
ses dosyası yoktur). iPadOS/Safari sessiz mod (zil kapalı) açıkken WebAudio `ambient`
oturumunu susturduğu için birincil yol olarak `navigator.audioSession.type = 'playback'` ve
saf JS ile üretilen 16-bit PCM WAV veri URI'leri (`wavUri`) tek bir `HTMLAudioElement`
üzerinden oynatılır; ayrıca ilk jestte ayrı bir sessiz `unlockEl` medya oturumunu uyandırır.
HTML `<audio>` oynatması başarısız olursa güçlendirilmiş WebAudio (`beepWebAudio`, `'interrupted'`
kurtarma, eşzamansız `resume()` ve `disconnect()` temizliği) yedeğine düşer. `Ayarlar → Ses`
altında `Sesi test et` düğmesi bulunur. `prefers-reduced-motion` açıksa animasyon çalışmaz.
**Sınav modunda ses ve renk nötrdür** (`fnew` + tek nota) — aksi hâlde doğru cevabı ele verir.
`F.sound` Ayarlar'dan kapatılır.

**Tam ekran (`#bFs`, `#quizFs`).** `canFullscreen()` ile özellik saptanır (iPhone Safari ve
zaten tam ekran olan PWA standalone kipinde gizlidir). Ana ekran üst çubuğunda (`> 480px`,
tablet ve masaüstü) `Tema` yanında küçük simge düğmesi (`#bFs`), soru ekranında ise üst
çubuğu kalabalıklaştırmadan `⋯` paneli içindeki `.quiz-actions` grubunda `Tam ekran` /
`Tam ekrandan çık` düğmesi (`#quizFs`) bulunur; `fullscreenchange` ve `webkitfullscreenchange`
olaylarıyla durum eşitlenir.

**Tablet dokunma ve klavye güvenilirliği.** Tüm düğmelerde `touch-action: manipulation` ve
`user-select: none` vardır (çift dokunma büyütmesi ve yanlış metin seçimi tıklamayı
yutmasın); `pointer: coarse` tabletlerde `‹`/`›` ve üst düğmeler ≥ 42–44px dokunma
hedefindedir. `touchcancel` kaydırma durumunu sıfırlar ve kaydırma sonrası hayalet tıklama
koruması (`sonKaydirmaQ`) yalnız aynı soruya uygulanır (yeni soruda anında dokunulur).
Klavye dinleyicisi gizlenmiş `<input>`'ta takılı kalan iPadOS odağını otomatik düşürür,
odaklanmış düğmelerde `Enter`'ı yutmaz, `Cmd`/`Ctrl`/`Alt`/IME tuşlarını dışlar, Türkçe
`ı`/`İ` tuşlarını `I` ipucu kısayoluyla eşler ve `#navNo` içinde `Esc` ile paneli kapatır.
Doğrulama: `scripts/test_tablet_input_audio.cjs`.

**Geçilen sınavlar.** `S.passed` profil bazında geçilen ders kodlarını tutar. Geçilen
ders kapsamdan tümüyle çıkar: `inScope` ve `inToggles` `notPassed(q)` ile eler, dolayısıyla
toplam sayı, deste sayaçları, konu seçici, `openModules`/`autoPickModule` ve turlar
otomatik olarak dışlar. İşaretleme Durum panelindeki **Geçtiğim sınavlar** çip listesinden
yapılır; konu seçicideki `#tPass` düğmesi oraya götürür. `inToggles(q, withPassed)` ikinci
parametreyle geçilenleri de sayar — yalnız o listenin kendi sayıları için kullanılır.

> `inToggles`/`inScope` gibi ikinci parametre alan yüklemleri `filter()`'a **çıplak verme**;
> `Array.filter` ikinci argüman olarak indeksi geçirir ve süzgeç sessizce devre dışı kalır.
> Her zaman `filter(q => inToggles(q))` yaz.

Geçilen ders seçili kapsamdaysa `togglePassed` onu düşürür ve `autoPickModule()` ile yeni
modüle geçer. Hepsi geçilirse ana ekran "Hepsini geçtin" boş durumuna düşer — o durumda
`#mPick` ve `#tree` çizilmez, `buildTree` erken döner.

**Turlar kalıcıdır.** Her `start()` bir kayıt açar (`S.runs`, en yeni başta, `RUN_MAX`
tane tutulur). Her cevapta ve her soru geçişinde `saveRun()` çalışır; sekme gizlenince
`flush()` bekleyen yazmayı hemen diske indirir. Açılışta `S.runs[0]` bitmemişse uygulama
doğrudan o soruya döner — ana ekrana uğramaz. Soru ekranındaki **`‹ Ana ekran`**
(`#hb`, `.backb`) turu **kapatmaz**, ana ekrana döner; `Turu bitir` (`#quit`, `.go3`)
kapatır ve raporu çizer.

**Soru ekranındaki ağırlık sırası: Sonraki > gezinme takımı > Turu bitir.** Geri düğmesi
çerçeveli ve etiketli (`.backb`, dar ekranda etiket kalır, yerine deste adı gizlenir);
`Turu bitir` sessiz üçüncül (`.go3`: çerçevesiz, 12px, `--ink-3`) ama dokunma alanı
korunur. Kullanıcı tersini şikâyet etti — geri dönüşü görünmez, turu bitirmeyi göz
önünde bulan düzene geri dönme.

`.acts .go` **tek satırda kalmalı** (`white-space:nowrap`): "Anladım, devam" 375px'te
sarınca alt şerit 70px'ten 95px'e çıkıyor ve soruya kalan yer daralıyor. 420px altında
yazı 15px'e, `.navgrp`/`.go3` iç boşlukları birer punto küçülür. Bu ölçüleri değiştirirsen
375×812'de "Anladım, devam" ile yeniden ölç.

`openRun()` cevaplanmış turu öne alır, `dropEmptyRun()` (geri düğmesinde) hiç cevap
verilmemiş turu kayıttan düşürür: yeni açılıp bırakılan boş tur ana ekranda gerçek
yarım turun önüne geçmesin.

Bitmemiş tur artık hero'nun birincil düğmesidir; `.resume` şeridi yalnız "hepsini
geçtin" boş durumunda çizilir (hero orada başka iş yapıyor). Tüm turlar
`Geçmiş` akordeonunda listelenir (`hisRow`): biteni açmak raporu gösterir (`report(rec,
false)` — "Devam et" düğmesi yalnız `live` iken çizilir), bitmeyeni açmak `resumeRun()`
ile kaldığı yerden sürdürür. Biten turların `ids`/`missed` alanları silinir, geri
yüklenmezler. Hiç soru çözülmeden bırakılan turlar bir sonraki `start()`'ta atılır.

İlk ziyarette `randomName()` rastgele bir profil adı üretir ve profil kendiliğinden açılır;
giriş yoktur. Google ile giriş yapılırsa profil hesabın ad soyadına döner (aşağıya bak).
Ad Durum panelinden değiştirilir (`renameProfile` localStorage anahtarını taşır). Aralıklı tekrar
kutuları `BOX_MS`, takılma eşiği `LEECH`, yanlış defterinden çıkış `MASTER` sabitleriyle
ayarlanır. Kaynak `web/template.html`; `__DATA__` yer tutucusuna `build_web.py` veriyi
gömer. Değişiklikten sonra `python3 scripts/build_web.py` çalıştır.

Yedekleme metin kopyala/yapıştır üzerinden yapılır — artifact kum havuzunda dosya
indirme engelli. Dosya düğmeleri yalnızca `window.self === window.top` iken gösterilir.

## Çevrimdışı çalışma (PWA) ve soru açıklamaları (`data/aciklamalar/`)

Uygulama uçak modunda / çevrimdışı tamamen çalışacak şekilde tasarlandı:

- **Service Worker (`docs/sw.js`)**: `scripts/build_web.py` tarafından her derlemede `docs/`
  dosyalarının SHA-256 özetiyle (`ppl-offline-<hash>`) otomatik üretilir. `index.html`
  (tüm sorular, çeviriler, ders notları, SVG çizimler ve açıklamalar gömülü), `site.webmanifest`
  (kararlı `"id": "./"`) ve ikonları önbelleğe alır. Sayfa gezinmelerinde uçak Wi-Fi'ında
  takılmamak için 2 sn ağ zaman aşımı + anında önbellek yedeği uygular; `sw.js` güncellemesi
  ve Firebase istekleri önbelleklenmez.
- **Bulut / çevrimdışı uyumu**: `Cloud.init()` çevrimdışıyken `acik = false` yapmaz,
  `online` olayı gelince başlatır. Cevap anında `flushLocal()` senkron yazılır ve
  `atpl.dirty` işaretlenir; çevrimdışı iken Firestore'a zaman aşımı hataları yağdırılmaz,
  bağlantı dönünce `esitle(true)` tüm çevrimdışı ilerlemeyi kaynaştırıp yedekler.
- **Çevrimdışı soru açıklamaları (`data/aciklamalar/<ders>.json`)**: Her soru için
  `ipucu` (cevabı ele vermeyen Türkçe kavram/formül ipucu), `tr` (Türkçe tam açıklama) ve
  `en` (İngilizce tam açıklama) alanları taşır. `scripts/init_db.py` içindeki
  `import_explanations()` bunları `questions.hint`, `explanation`, `explanation_en`
  sütunlarına yazar (`import_notes()` sonrasında çalışır, böylece `_kaynak_notlari.json`
  notları korunurken `hint` alanı yine gelir). `build_web.py` ipucunu `XT[id].h` olarak
  gömer. Doğrulama: `python3 scripts/check_aciklamalar.py`.
- **Arayüz**: Çevrimdışıyken üst şeritte `Çevrimdışı` rozeti görünür; soru üst çubuğundaki
  `Sor` düğmesi dış site açmak yerine `İpucu` / `Açıkla` düğmesine dönüşür (klavye `I`,
  çevrimiçiyken de `⋯` menüsünden erişilir). Açıklama kutusunda `TR` / `EN` dil geçişi
  (varsayılan `F.expLang = 'tr'`) ve Ayarlar → Çalışma düzeni altında `Doğruda otomatik geç`
  (`F.autoNext`, varsayılan açık) anahtarı bulunur. Durum → Hesap ve yedek altında önbellek
  durumu, doğrulama, uygulama yükleme ve tek dosya HTML indirme düğmeleri vardır.
- **Test**: `scripts/test_offline_web.cjs` gerçek `context.setOffline(true)` altında soğuk
  yeniden yükleme, 030 ipucu/açıklama, TR/EN geçişi, rapor açıklamaları ve çevrimiçi
  toparlanmayı doğrular (`npm test` içinde çalışır).
- Şu an yalnızca **030 (Flight Performance and Planning)** için tam kapsamlı çevrimdışı
  açıklama ve ipucu seti (`data/aciklamalar/030.json`, 302/302 soru) eklendi.

## Sınav hatırlatma ve ECQB eksikleri (`020-SH`, `020-EC`, `030-EC`, `030-U`)

Kullanıcı 2026-11-17'de 020 (Uçak Genel Bilgisi) sınavına girdi, hatırladığı konular: static discharge,
100LL, küçük uçak voltajı, hectopascal, altimetre kapsülü, magneto OFF primer devre. Bankada olmayanlar
**ayrı bir kategoriye** girdi (kullanıcı istedi): `data/020_sinav_hatirlatma_sorulari.json`, bölüm
`020-SH` "Sınavda Çıkanlar (Hatırlama)", kimlik 52201+, `isaret: aday`. Bankada zaten olanlar
işaretlendi: 14608 magneto OFF `dogrulanmis`; 14567, 14717, 52015 `aday`. Hektopaskal sorusu kullanıcının
sözüyle "hangisi sıcaklık birimi değildir" (Kelvin, Celsius, hektopaskal…) → 52205 `dogrulanmis`; hiçbir
açık bankada bulunamadı. İlk tahmin 52204 (1 hPa ≈ 27 ft) sınavda çıkmadığı için 020-EC'ye taşındı.

Austro Control'ün açık ECQB-PPL(A) 80 AGK özeti (162 soru; cevap `pdftotext -raw` çıktısında U+F0FE
işaretli kutu, U+F0A8 boş kutu) bankayla tek tek eşlendi. Bankada hiç sorulmayan, ders notunda geçen,
şekilsiz bilgiler `data/020_ecqb_eksik_sorulari.json` → `020-EC` "Başka Bankalardan Eksikler"
("Missing From Other Banks"), 52204 + 52211–52222 (13 soru; ECQB'nin birim soruları sınavda birim sorusu
çıktığı öğrenilince alındı, 52204 Traficom 150),
`origin: ek`; elenenlerin nedeni dosyanın `ecqb_eslesme` alanında. Bunlar `kaynak_derle.py` zincirine
girmez (ECQB kayıtlı kaynak değil); `kaynak_koru_kontrol.py` `*_sinav_hatirlatma_sorulari.json`,
`*_ecqb_eksik_sorulari.json` ve `*_uretilmis_sorular.json` kimliklerini bant dışı saymaz. Başka bir ders için aynı iş istenirse aynı
düzeni kullan: `<ders>-SH` / `<ders>-EC`, bant `<ders notu bandı>2xx`.

**030-EC ve 030-U boşluk kapatma seti (2026-11-23).** Kullanıcı 030 (Uçuş Performansı ve Planlama) için aşırı soru
yığmadan, mevcut ATPL TV + KDM havuzunun (258 toplam / 225 görünür) karşılamadığı açık Avrupa PPL(A) konularını ve
ders notu (`notes/030-ders-notlari.md`) boşluklarını kapatmamızı istedi:

- `030-EC` ("Başka Bankalardan Eksikler" / "Missing From Other Banks"): `data/030_ecqb_eksik_sorulari.json` +
  `data/tr/030_ecqb_eksik_sorulari_01.json`, 27 soru (`53201–53227`, `origin: ek`). Austro Control ECQB-PPL-A-70,
  Traficom PPL030ENG ve Sırbistan CAD 030 listeleri taranarak bankada hiç sorulmayan, ek/grafik gerektirmeyen,
  bağımsız yazılmış 27 yüksek öncelikli kavram (BEM içeriği, tartımda yakıt boşaltma, AFM W&B bölümü, kg→lb, yakıt
  yanması sonrası iniş CG, rampa→MTOM taksi yakıtı, fiziksel yakıt kontrolü, PA/DA kuralları ve sayısal hesabı, VFE,
  sarı ark, pist rüzgâr bileşeni, çim pist, tırmanışta arka rüzgâr kesmesi, Vy fazla güç, en iyi süzülüşte Di=Dp,
  min çöküş < en iyi süzülüş, tırmanışlı dönüşte ROC, arka rüzgârda azami menzil hızı, hamleli rüzgârda Vref+½ gust,
  Trip Fuel toplamı, 180° geçişli VFR FL, MEF, AIP AD pist mesafeleri, AFIL→FIS, geç kontrol noktasında yeniden planlama).
- `030-U` ("Ders Notundan Üretilmiş" / "Generated from Course Notes"): `data/030_uretilmis_sorular.json` +
  `data/en/030_uretilmis_sorular_01.json`, 17 soru (`90301–90317`, `origin: uretilmis`). Yalnız `notes/030-ders-notlari.md`
  içinde geçen ve mevcut 258 + 27 `030-EC` sorusunun kapsamadığı 17 sınavlık kavram (Payload/Traffic Load, Contingency
  %5/5 dk, Final Reserve 45/30 dk, Extra fuel, ISA sabitleri, CAS→EAS sıkışabilirlik, beyaz ark VS0–VFE, Sınıf B tanımı,
  35/50 ft screen height, ıslak pist V1/VMCG, %50/%150 rüzgâr payı, OLTOM vs CLTOM arka rüzgâr, VFR/IFR Total EET,
  MZFM kanat kökü eğilme momenti, RTOM/RLM/MZFM'den izin verilen MTOM hesabı, %MAC hesabı, alan yük limiti ve yük dağıtıcılar).
- 44 yeni sorunun tamamı için çevrimdışı ipucu ve TR/EN açıklamalar `data/aciklamalar/030.json` içine eklendi (302/302).
  030 toplam: 269 görünür (302 toplam, tekrarlar ve ortak 15376 dâhil).

## Ek kaynak soruları (`<ders>-EK`)

Dış PPL soru listelerinden (Traficom, Sırbistan CAD, Transport Canada, Son Yaklaşma örnekleri, Austro Control
ECQB özeti, CAAB, Linx) bankada **olmayan** sorular her derste kendi **tek** kategorisine girer: bölüm
`<ders>-EK` ("Ek Sorular" / "Additional Questions"), kimlik bandı 61xxx (010), 62xxx (020), 63xxx, 64xxx (040),
65xxx (050), 66xxx (060), 67xxx, 68xxx (080), 69xxx. Kartta "ek kaynak" etiketi, cevaptan sonra kısa açıklama ve
kaynak satırı görünür. Soru **konu bölümlerine dağıtılmaz** (kullanıcı tek ek kategori istedi, 2026-10-13).

**Ölçüt** (kullanıcının sözü: "tekrar etmeyen VE konu anlatım konularına dahil, aşırı gereksiz aynı konudan
ek soru istemiyorum"): bir soru ancak (1) bankadaki hiçbir soruyla "aynı soru + aynı cevap" değilse **ve** aynı
bilgiyi başka biçimde soran soru da yoksa, (2) ders notunda (ya da 050'de EASA 050 müfredatında) geçen bir
konudaysa, (3) cevabı resmî bir dayanakla doğrulandıysa, (4) aynı konudan zaten birden çok soru yoksa eklenir;
aynı konunun başka bir yönü ya da başka sayısal örneği ayrı soru **sayılmaz**. Şekil/ek gerektiren, helikopter,
ulusal (Kanada/Finlandiya/Sırbistan/Bangladeş) kural soruları eklenmez. Cevabı kaynaklarda çelişen ya da
doğrulanamayan soru **inceleme kuyruğuna** (`data/kaynaklar/inceleme_<ders>.json`) gider; aktif havuza girmez.
Bu yüzden getiri düşüktür (banka zaten aynı ECQB havuzunu içeriyor).

**Ders notu denetimi (2026-10-13, kullanıcı: "ders notlarında konusu geçmeyen soru olmasın").** Her ek soru, dersin
`notes/` dosyasındaki bir başlık ya da metne bağlanabilmelidir; bağlanamayan **emekli edilir**. Air Law notu
(`hava_hukuku_1_TASLAK.md`) KDM'den ham alınmış, çoğu slaytın metni boş (görsel/video); bu yüzden ölçü **slayt
başlığının konuyu adıyla anması** (ör. B4.1-5 Geçiş Seviyesi, B3.1-10 Özel VFR, B3.2-8 Arkadan gelip geçme) ya da
metnin kendisidir. Part-FCL eğitim kuralları (solo süre, FSTD kredisi, SPIC), Part-NCO (can yeleği, yorgunluk),
IFR usulü, uçuş planı, RMZ/TMZ gibi başlığı olmayan konular elenir. Aynı başlığın altında en çok iki soru kalır.
Sonuç: Air Law 88 → 42, 050 3 → 0 (**050 için ders notu yok**, bu derse ek soru eklenmez), 060 3 → 2 (VOR
istasyon geçişi notlarda yok), 020/040/080'in eskileri notlarla doğrulandı. Kullanıcının sınavda gördüğü TL (61002)
ve Code 3 (61001) kaldı.

> Notlardaki hata: `hava_hukuku_1_TASLAK.md` B3.1-9 yarı daire tablosunda 000–179° için çift, 180–359° için tek
> seviyeler yazılı; ICAO Annex 2 Ek 3'te tersidir (doğuya tek, batıya çift). Bu konudaki ek sorular (61036–61038)
> notla çelişeceği için emekli edildi; konu bankada 14295 ile var. Ders notu uygulamaya girerken bu satır
> düzeltilip "Ders metninde:" kutusuyla belirtilmelidir.

**Emekli ek soru:** `data/kaynaklar/decisions/<ders>_emekli.json` içinde `{"retired": {"<aday anahtarı>":
{"neden_tr": …, "neden_en": …}}}`; `kaynak_derle.py` bu dosyayı da komut satırında alır. Soru derlenmez, `init_db.py`
tam içe aktarımda veritabanından düşürür, kimlik `idler_<ders>.json`'daki `emekli` alanında ayrılı kalır
(yeniden kullanılmaz), kararları `out_of_scope` olur. Ders notu denetimi sonrası eklemek için de aynı yol: önce
notta bağı kur, sonra adayı sil (emekli listesinden çıkar).

**Metin bağımsız yazılır** (kaynak metni birebir aktarılmaz, toplu çoğaltma yok): kavram ders notuyla ve resmî
dayanakla doğrulanır, soru kendi cümlemizle iki dilde yazılır; kaynak soru no/sayfa/adres `data/_kaynak_notlari.json`
içinde, doğrulama adresi `answer_verification` ile tutulur. Erişim engelli ya da kullanım şartı toplu kopyalamayı
yasaklayan kaynaklar (Scribd, QuizVDS, Furious, pdfcoffee, Dauntless, Rotate) taranmaz; engel aşılmaz. Cevap
anahtarı olmayan kaynak (Traficom, CAAB) ve "doğru hep a)" kuralı koyan kaynak (CAD/Linx) cevap otoritesi sayılmaz.

Akış (her ders için; araçlar `scripts/` altında, ham dosyalar `data/kaynaklar/_ham/` gitignore'da):

```bash
pdftotext -layout liste.pdf liste.txt && python3 -I scripts/kaynak_ayristir.py traficom|cad|tc|ecqb … # ham soru JSON
python3 scripts/kaynak_esle.py 080                                   # bankayla eşleştirme + kümeler
python3 scripts/kaynak_karar_olustur.py acik 080 <secim.json> --ust 0.55   # kararı olmayanlar + en yakın banka soruları
python3 scripts/kaynak_karar_olustur.py ara "regex" 080              # bankada kavram başka biçimde var mı?
python3 scripts/kaynak_karar_olustur.py uret 080 data/kaynaklar/decisions/080_secim.json
python3 scripts/kaynak_derle.py 080 data/kaynaklar/decisions/080_ek.json [080_emekli.json]   # kimlik, çeviri, not, rapor
python3 scripts/init_db.py && python3 scripts/check_tr.py && python3 scripts/build_web.py
python3 scripts/kaynak_koru_kontrol.py   # ESKİ 2.934 sorunun hiçbiri değişmedi mi (ae0aeb2'ye göre)
python3 scripts/kaynak_rapor.py          # ders ve kaynak bazında tablo
```

Her ham sorunun akıbeti (bankada var / eklendi / aynı konu / kapsam dışı / inceleme) karar dosyasında; `uret`
karar verilmemiş küme kalırsa durur. Kimlikler `data/kaynaklar/idler_<ders>.json` içinde kalıcıdır; mevcut soru
asla değiştirilmez/silinmez, emekli kimlik yeniden kullanılmaz. Mevcut sorulara yalnız kaynak bilgisi eklenir
(`_kaynak_notlari.json`). `kaynak_koru_kontrol.py` her değişiklikten sonra çalıştırılır; çözüm geçmişi tarayıcıda
soru kimliğine bağlı olduğu için kimlik ve içerik korunduğu sürece geçmiş korunur.

## Şekiller

Şekil gerektiren sorular (`questions.needs_figure = 1`) için çizimler `figures/` altında
SVG olarak durur; `figures/index.json` soru id'sini çizim adına bağlar, birden çok soru
aynı çizimi paylaşabilir.

```bash
python3 scripts/make_figures.py    # figures/*.svg + index.json üretir
python3 scripts/check_figures.py   # figures/_kontrol.html — geriye doğru teyit sayfası
```

`make_figures.py` çizimlerin tek kaynağıdır — SVG dosyalarını elle düzenleme, betiği
düzelt. Çizim kuralı: **beyaz zemin, siyah çizgi, temel şekiller** (doğru, daire, elips,
üçgen, yay); gri yalnız zemin dolgusu gibi ayırt etmesi zorunlu yerlerde. Uygulamada
`.figbox` beyaz kalır, koyu temada basılı bir şekil gibi durur.

**Yeni çizim eklerken teyit zorunlu:** `check_figures.py` her çizimi sorusunun ve doğru
şıkkının yanına koyar; şekle bakıp cevabın çizimden okunabildiği doğrulanır. Çizimi
olmayan soru kalırsa betik hata verir, `build_web.py` de uyarı basar.

**Şekil süzgeci kaldırıldı.** Hepsi çizildiği için `hideFig` tercihi yok; şekil gerektiren
hiçbir soru gizlenmiyor. Eski kayıtlardaki `hideFig` `loadProfile`'da siliniyor. Çizimi
olmayan bir soru eklenirse kartta "şekil gerekli" rozeti çıkar — o zaman çizimini üret.

**050 (Meteoroloji) şekilli soruları (2026-10-04).** 411 sorunun hepsinin metni tek tek tarandı;
şekil gerektiren yalnız 15525–15528 (bulut biçimleri), 15571 / 20939 (oklüzyon cephesi, 20939
gizli kopya) ve 15611 (rüzgâr oku, 65 kt 270°) — hepsinin çizimi var, başka şekilsiz soru
yok. Bulut çizimi 2×2 panel (telefonda her bulut büyük görünsün) ve her panel bulutun ayırt
edici özelliğini taşır; sıra cevap anahtarıyla aynı: 1 kümülüs (kabarık tepe), 2 altokümülüs
lentikülaris (üst üste mercek), 3 altokümülüs kastellanus (ortak tabandan kuleler), 4 kümülonimbus
kapillatus (örs + lifli tepe). Sırayı değiştirme: 15525–15528'in doğru şıkları bu numaralara bağlı.

## Soru üretimi

Kullanıcı ders notu verdiğinde iş akışı:

1. Notu `notes/` altına koy, `python3 scripts/build_web.py` ile uygulamaya göm
2. `python3 scripts/topic_gap.py notes/<dosya>.md <ders>` ile boşlukları çıkar
3. Gerçekten soru gereken konulara karar ver (betik yalnızca aday listeler)
4. Soruları `data/<ders>_uretilmis_sorular.json` içine yaz — **`"origin": "uretilmis"`
   alanı zorunlu**, ID'ler mevcutlarla çakışmasın, doğru cevap ilk şık olsun
5. `python3 scripts/init_db.py && python3 scripts/build_web.py`

**Ders notu yazımı.** Not ham metin olarak değil düzenlenmiş hâliyle girer: başlıklar,
tablolar, listeler; kaynaktaki "Detaylı bilgi için butonların üzerine gelin" gibi etkileşim
kalıntıları ve tekrar eden paragraflar atılır. Ders metnindeki hata ya da çelişki sessizce
silinmez: düzeltilir ve `> Ders metninde: …` kutusuyla belirtilir. ATPL TV bankasında farklı
geçen bilgi (040'ta kısa süreli bellek 10–20 sn, bağırsak gazı 18.000 ft) `> Soru bankası: …`
kutusuyla yanına yazılır. Bölüm sonu soruları nota değil `data/<ders>_ders_notu_sorulari.json`
dosyasına girer; kaynakta cevap işaretli değilse ders notuna göre belirlenir. **Kullanıcının
elinde cevap anahtarı var:** ders notunda karşılığı olmayan ya da iki şıkkı savunulabilen
soruları kaynaktaki harfleriyle listeleyip kullanıcıya sor, tahminle gönderme. 040'ta dört soru
soruldu; 54010'da tahmin yanlıştı ("Konlar ve rod hücreleri" değil "Sadece rod hücreleri").
Kullanıcıdan gelen cevaplar dosyanın `answer_convention` alanına yazılır.

Uygulamadaki `md()` küçük bir çeviricidir: başlık (`#`–`####`), tablo, düz liste (iç içe
yok, girintili madde aynı listeye düşer), alıntı, kalın/italik, bağlantı. Sarılan liste
maddesinin devam satırı **girintili** yazılır, aynı maddeye eklenir (2026-09-24'e kadar
ayrı paragrafa düşüyordu; 090/502 notlarında 94 yer bozuktu). `##` başlığı zaten üst çizgi
taşır; önüne `---` koyma, çift çizgi olur. Boşluklar tek boşluğa iner; hizalama gerekiyorsa
U+2003 (em boşluk) kullan — 040'taki kör nokta deneyi böyle.

Üretilmiş sorular uygulamada "üretilmiş" etiketiyle görünür ve kapsam anahtarından
kapatılabilir; gerçek sınav sorularıyla asla karıştırılmaz.

**Üretilmiş sorular kendi bölümünde durur: "Ders Notundan Üretilmiş"** (İngilizcesi
"Generated from Course Notes", `data/en/_dersler.json`). Ders notu soruları ayrı
bölümde kalır: 070-06 / 070-07, 01-02 / 01-03, 090-B1…B4 / 090-U, 040-B1…B7 / 040-U. Kod, konu
seçicide ders
notu bölümlerinin **arkasına** düşecek biçimde seçilir (bölümler koda göre sıralanır;
090'da `-07` B'lerin önüne düşerdi, o yüzden `-U`). 090'da üretilmişler önce B1–B4'e
karışmıştı ve kullanıcı konu seçicide onları ayrı bulamadığını söyledi. Konuya göre
kimlik aralıkları dosyanın `id_convention` alanında yazılı. Seçim bölüm **koduyla**
saklandığı için (`F.pick`), yeni bölüm eklemek kayıtlı seçimleri bozmaz. 090-U'da 30
soru var (91001–91030), hepsi görünür; hangi bilgiyi neden sorduğu dosyanın `selection`
alanında.

**090-X "Supplementary · EASA" ve 090-Y "Supplementary · JAA"** (91101–91134,
`data/090_ek_sorular.json`, kaynak dili İngilizce, Türkçesi `data/tr/090_04.json`; Türkçe adları
"Ek Sorular · EASA" / "Ek Sorular · JAA"). Önce tek bölümdü ("EASA/JAA Pool"); kullanıcı kartın
başlığında sorunun hangi listeden geldiğinin anlaşılmadığını söyledi, bölüm `src`'ye göre
ikiye ayrıldı. Yeni soru eklerken bölümü `src`'nin önekine göre seç. Kullanıcı açık kaynaklardan kendi derlediği bir EASA
ve bir JAA soru listesini metin olarak verip "bizde olmayan iyi soruları ekle, hepsini ekleme,
JAA'da temkinli ol" dedi. 120 sorudan 34'ü alındı (91101–91134): 25 EASA, 9 JAA (yalnız ICAO
tanımıyla birebir doğrulananlar); her sorunun `src` alanı listedeki numarasını yazar.

**Yalnız PPL.** Kullanıcı sonra "bunlar ATPL mi PPL mi, ben sadece PPL istiyordum" dedi.
Listeler ATPL bankasının *091 VFR Communications* dersinden (paylaştığı Dauntless adresi
`groundschooleasa/atpl/…/vfr_communication`); bu dersin müfredatı EASA PPL Communications ile
aynı başlıklar, IFR (092) sorusu yok. Ölçü: bir soru ancak konusu **gerçek SHGM PPL
sorularında ya da PPL ders notunda** geçiyorsa kalır. Bu ölçüyle 91103 (QUJ) ve 91121 (HEAVY,
136 t) çıkarıldı, kimlikleri emekli → 32 soru (23 EASA, 9 JAA), 31 görünür. ATPL havuzundan
yeni soru eklerken aynı ölçüyü uygula; havayolu işletmesine özgü bilgiyi (ağır uçak, IFR
usulü, şirket mesajı) alma.

Kalan 86'nın her biri için bankadaki karşılık (ör. "var: 16376") ya da alınmama gerekçesi dosyanın
`alinmayanlar` alanında — liste yeniden taranırsa oradan başla. Kullanıcı "diğerlerinin önemli
olmadığından emin misin" diye sorunca liste tek tek eşlendi ve 4 soru daha eklendi (91131–91134).

**91109 (EASA Q416) gizli, 16471'e bağlı.** Şıkları "as above but squawk 7700" biçiminde; soru
yalnız squawk kodunu ölçüyor, yani 16471'in "telsiz arızası → 7600" sorusu. Asıl eklenmek
istenen "bir sonraki yayının saatini bildir" bilgisini 91131 (JAA Q290) soruyor. Şıkları ortak
metni tekrar edip tek öğede ayrılan havuz sorularında tekrarı o öğeye bakarak ara.

**Soru metni ve şıklar listedeki gibi, birebir.** İlk sürümde metinleri kendi ifademle yeniden
yazmıştım; kullanıcı "metinleri olduğu gibi kullan, saçma iş yapma" deyip geri aldırdı. Yazım
kusurları (`The phrase BREAK BREAK used to indicate`, `as above but squawk 7700`) da kaynaktaki
gibi kalır — düzeltme, yeniden yazma. Yalnız doğru şık başa alınır (bankanın kuralı), diğer
şıklar listedeki sırayı korur. Listelerde cevap yoktu; doğru şık Annex 10 Vol II, Doc 9432,
Doc 4444'e göre işaretlendi. Gerçek havuz sorusu oldukları için `origin: banka`: "üretilmiş"
etiketi almazlar, üretilmiş anahtarı kapatılınca gizlenmezler.

Alınmayanlar: bankada olanlar, düşük değerliler (RVR açılımı, MHz), JAA Q298 DISREGARD — ICAO/
CAP 413 tanımı ("o yayını gönderilmemiş say") bankadaki ATPL TV sorusu 16320'nin cevabıyla
çelişiyor (16320 bunu yanlış şık sayıyor); gerçek sınavın hangisini doğru saydığı bilinmiyor.

502 bu kurala henüz uymuyor: 118 üretilmiş soru, 25 SHGM örnek sorusuyla aynı GB-01…05
konu bölümlerinde. Kullanıcı yalnız 090'ı istedi; 502'ye dokunmadan önce sor.

**İki dil kuralı (her yeni soru dosyası için).** Uygulama iki dilli; her sorunun iki
karşılığı olmalı, yoksa seçili dil ne olursa olsun kaynak dilinde görünür ve kip içinde
dil karışır. Türkçe yazılmış ders notu/üretilmiş dosyaya dosya düzeyinde `"lang": "tr"`
koy, İngilizcesini `data/en/<dosya-adı>_01.json` (65'lik parçalar, `{"questions":
{"<id>": {"text", "options"}}}`) olarak yaz; İngilizce kaynaklı dosya için tersi
`data/tr/`. Yeni bölüm kodlarının diğer dildeki adını `data/en/_dersler.json` ya da
`data/tr/_dersler.json` içine ekle. `python3 scripts/check_tr.py` ikisini de doğrular —
"toplam N/N ✓" görmeden gönderme. Şıkların sırası kaynakla birebir aynı kalmalı; doğru
cevap ilk şık olduğu için kayan bir çeviri yanlış şıkkı doğru yapar.

## Bulut (Google girişi)

Firebase Auth + Firestore. Yapılandırma `web/firebase-config.json`, `build_web.py`
`__FIREBASE__` yer tutucusuna gömer; dosya yoksa `null` gömülür ve `Cloud.acik` false
kalır — uygulama yalnız `localStorage` ile çalışır. Kurulum `scripts/setup_firebase.sh`,
kurallar `firestore.rules`.

**`web/firebase-config.json` depoya girer ve herkese açıktır, bu doğrudur.** Firebase web
yapılandırması sır değildir; erişimi kurallar kısıtlar (`request.auth.uid == uid`). Bunu
"sızmış anahtar" sanıp gitignore'a ekleme — eklersen derleme bulutu kapatır.

**Her Firestore çağrısı `sureli()` ile sınırlanmalı (12 sn).** Sınır kaldırılırsa
`mesgul` bayrağı takılıp arayüz "Eşitleniyor…"da asılı kalır — bu bir kez yaşandı.
Söz iptal edilmez: zaman aşımından sonra da Firestore yazmayı kuyrukta tutar, sunucu
onaylayınca `gonder()` içindeki `soz.then` durumu kendiliğinden düzeltir. Bağlantı
`initializeFirestore(..., { experimentalAutoDetectLongPolling: true })` ile kurulur;
WebChannel'ın kurulup yanıt döndürmediği ağlarda XHR'a düşmesi için gerekiyor.

Arka plan eşitlemesi ekranı boşuna tazelememeli: `cek()` yalnız aktif profilde gerçek
bir değişiklik olduğunda `true` döner, `esitle()` `home()`'u yalnız o zaman çağırır.

**Gönderim tetikleyicileri eksiksiz olmalı.** `flush()` yalnız 4 sn'lik zamanlayıcı
kurar; sekme kapanırken o zamanlayıcı ateşlenmez. Bu yüzden `pagehide` ve
`visibilitychange`→hidden `Cloud.simdiGonder()` çağırır, çıkıştan önce bekleyen
gönderilir, profil değiştirme/ad değiştirme/sıfırlama bulutu da günceller. Bu
kancalardan birini kaldırırsan sessiz veri kaybı olur.

`Cloud.gonder(ad, veri)` profil adını dışarıdan alır: `switchProfile` eskisini `ME`
değişmeden yakalayıp yollar. `Sıfırla` bulut belgesini de siler — yoksa ilk eşitlemede
veri geri gelir.

**Giriş yapan hesap profili sahiplenir.** `onAuthStateChanged` içinde `bindAccount(u)`
çalışır: profil adı Google'daki **ad soyad** olur (yoksa e-postanın kullanıcı adı, 28
karakterde kesilir), avatar `u.photoURL` olur ve bundan sonraki her kayıt — çözülen
soru, ayar, tur, geçilen sınav — bu profile, yani hesaba yazılır.

- Misafirken çözülenler kaybolmaz: profil **yeniden adlandırılır** (`renameProfile`),
  veri olduğu gibi taşınır. Hesabın profili bu tarayıcıda zaten varsa ona geçilir ve
  misafir profili yerinde bırakılır.
- Girişteki yeniden adlandırma buluta **hemen yazmaz** (`renameProfile(…, true)`):
  hesabın belgesinde başka cihazın verisi olabilir, `setDoc` onu ezerdi. Ardından gelen
  `esitle()` önce çeker, kaynaştırır, sonra gönderir. Bu üçüncü parametreyi kaldırma.
**Giriş üst çubukta durur** (`#bLogin`, Google logolu "Giriş"), Durum panelinde
aranmaz; girince gizlenir. `paintCloud()` görünürlüğü yönetir.

Girişten sonra gelen bulut ilerlemesi ekranı tazeler: `esitle()` değişiklik varsa
`home()`'un yanında `refreshSheet()` de çağırır — açık Durum paneli eski sayılarla
kalmasın (kaydırma konumu korunur). Ayrıca `girisSonrasi` bayrağı ile bir kez
`reselectAfterSync()` çalışır: başka cihazda bitirilmiş bir modül seçiliyse en son
çalışılan ve soru kalan modüle geçer. İçinde iş kalan modüle ve elle kurulmuş çoklu
kapsama dokunmaz — seçim kullanıcınındır.

- Bağ uid başına `atpl.acct:<uid>` içinde durur. Girişten sonra adı elle değiştirirsen
  bağ yeni ada taşınır ve sonraki giriş adı geri almaz; profil değiştirirsen hesap
  artık o profile yazar.

**Profil resmi yerelde durur** (`atpl.pics`, ad → adres); buluta gönderilmez, çünkü her
cihaz kendi girişinde aynı adresi zaten alıyor. `avatar()` baş harfleri yazar ve resmi
üstüne serer; resim yüklenemezse `onerror` img'yi silip `pic` sınıfını kaldırır, baş
harfler geri gelir. Çıkışta resim düşer, ad ve veri yerelde kalır.

**Turlar zaman damgasına göre birleştirilmez, ilerlemeye göre birleşir** (`runIleri`):
önce cevaplanmış soru sayısı, eşitse biten kayıt, sonra konum, en son `tN`. Zaman damgası
ölçü alınınca şu oluyordu: açılışta yerel tur `resumeRun` → `step0` → `saveRun` ile
`tN`'sini tazeliyor, böylece başka cihazdaki gerçek ilerlemeyi yeniyor **ve onu buluta
geri yazarak siliyordu**. `runIleri`'yi tekrar `tN`'ye indirgeme.

Açılışta yerel tur hemen sürdürülür, bulut yanıtı sonra gelir; bu yüzden `esitle()`
değişiklik gördüğünde tur içindeysek `adoptRun()` çağırır: kayıt daha ileriyse
`resumeRun` ile o konuma geçilir, başka cihazda bitirilmişse ana ekrana dönülür.

Eşitleme çakışma çözmez, **kaynaştırır**: `mergeState(hedef, gelen)` kart bazında daha çok
görülmüşü, gün sayaçlarında en büyüğü alır. Geçilen sınavlar
`S.pAt` zaman damgasıyla son yazana gider — birleştirmek kaldırılan dersi geri getirirdi.
Ayarlar da bir tercih kümesidir, birleştirilemez: `S.prefAt` damgasıyla son kaydeden
kazanır (`savePref` damgayı basar). Buluttan daha yeni ayar gelirse `merge()` `applyPref()`
çağırıp `F`'i tazeler — `S.pref === F` bağı orada yeniden kurulur, koru.
`flush()` yerel yazmayı `flushLocal()` yapar, ardından `Cloud.schedule()` ile 4 saniye
gecikmeli gönderir; Firestore yazma kotasını düşük tutar.

Artifact'ta bulut çalışmaz (kum havuzu dış kaynağı engeller); `Cloud.init()` yakalar,
`acik` false olur, kutu hiç çizilmez. Bu bilinçli — tek dosya iki yerde de çalışsın diye.

**Google sağlayıcısını API'den açmaya çalışma, yolu yok.** Denendi: Identity Platform
`initializeAuth` faturalandırma istiyor (o ücretli GCIP), `admin/v2/.../config` PATCH/POST
yapılandırma yokken 404 veriyor, IdP oluşturma `client_id` istiyor ve OAuth istemcisi
üreten genel bir API yok. Konsoldaki **Get started → Google → Enable** tıklaması bu
istemciyi üretiyor; tek elle adım budur. Ondan **sonra** izinli alan listesi
`admin/v2/.../config?updateMask=authorizedDomains` ile güncellenebiliyor ve betik bunu
kendisi yapıyor. `CONFIGURATION_NOT_FOUND` hatası "API anahtarı bozuk" demek değildir,
"projede Authentication hiç açılmamış" demektir.

## Sunucu (isteğe bağlı)

Çok cihazlı senkron isteyene FastAPI sürümü duruyor; günlük kullanım için gerekli değil.

```bash
./run.sh                                   # http://127.0.0.1:8778
.venv/bin/python server/test_flow.py       # uçtan uca test (20 kontrol)
```

Değişiklikten sonra testleri çalıştır. Kritik davranışlar:

- **Doğru cevap istemciye gönderilmez.** `/api/tur/{id}/soru/{idx}` yanıtında doğruluk
  bilgisi olmamalı; test bunu kontrol ediyor. Bu kuralı bozacak bir alan ekleme.
- **Giriş zorunlu değil.** Siteye giren herkes otomatik misafir hesabı alır
  (`ensure_user` middleware). Hesap oluşturmak misafiri *yükseltir*, yeni satır açmaz —
  geçmiş korunur.
- **Yanlış defteri:** yanlış → deftere girer, **üst üste iki doğru** → düşer
  (`db.MASTER_STREAK`).
- Kullanıcılar birbirinin turunu göremez; her sorgu `user_id` ile kısıtlıdır.

## Yayın ve kimlik

Depo `ppltr/ppltr.github.io` altında herkese açık; site
**https://ppltr.github.io/** adresinde yayında.

Adres bilerek kısa: organizasyon `ppltr`, depo adı `ppltr.github.io` olduğu için path
boş kalıyor. **İkisinden birini değiştirirsen adres uzar ya da kırılır.** Organizasyon
2026-08-22'de `xmlparser`'dan `ppltr`'ye çevrildi (eski ad serbest bırakıldı). Deponun
`eski-site-2020` dalında 2020'den kalma XML editor sitesi duruyor, silme.

**Yayın otomatik:** Pages kaynağı GitHub Actions (`.github/workflows/pages.yml`).
`web/template.html`, `atpl.db`, `scripts/build_web.py` ya da `notes/` değişip main'e
gidince site kendiliğinden derlenir. Veri değiştiyse `./deploy.sh "mesaj"` kullan
(init_db + build_web + commit + push).

**Commit kimliği bilerek nötrdür:** `PPL Soru Bankası
<noreply@ppl-soru-bankasi.invalid>`. `.invalid` ayrılmış bir TLD olduğu için commit'ler
hiçbir GitHub hesabına bağlanmaz. Depo yerel `git config` ile bu kimliği kullanır —
global kimliğe düşürme, kişisel ad/eposta depoya girmesin. Örnek metinlerde de kişi adı
kullanma.

## Dil

Arayüz, kod yorumları ve commit mesajları Türkçe. Soru metinleri kaynaktaki dilinde
(çoğu İngilizce) bırakılır — sınavda öyle çıkıyor.
