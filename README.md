# PanoLab — kumanda devresi laboratuvarı

Tarayıcıda çalışan, kurulum gerektirmeyen eğitim aracı. Kodu, tasarımı ve devre çizimleri sıfırdan yazılmıştır.

## Kullanım
- Yerelde kullanmak için `python3 build.py` ile `dist/panolab.html` dosyasını üretin ve tarayıcıda açın. İnternet yalnızca yazı tipleri için gerekir.
- Elle çalıştırmaya başlamadan önce gerekli güç ve kumanda sigortalarını 0/OFF konumundan I/ON konumuna alın. Hazır anlatımlar kendi başlangıç koşullarıyla oynatılır.
- Üst çubuktaki **Ses açık / Ses kapalı** düğmesi efektleri yönetir. Efektler ilk tıklama veya tuşa basma sonrasında çalışır.
- Öğrencilerle paylaşmak için bu tek dosyayı herhangi bir statik barındırmaya yükleyin (GitHub Pages, Netlify Drop vb.). O zaman “Paylaşım kodu” penceresindeki bağlantılar da doğrudan açılır.

## Çizim normları
- Semboller TS EN 60617 (IEC 60617), uç numaraları EN 50005/50011/50012, pafta düzeni TS EN 61082.
- Harf kodları ayarlanabilir: TS EN IEC 81346-2 (-Q ana kontaktör, -K röle, -P lamba) ya da atölye/MEB düzeni (-K, -H).
- Her paftada çerçeve, sütun numaraları, antet, kontak yansıtma tablosu, çapraz referans (/sayfa.sütun) ve klemensler (-X1, -X2) var.
- Pafta kenarında sütun numaraları ve satır harfleri (ISO 5457) var; referanslar /sayfa.sütun+satır biçiminde (ör. /2.3B).
- Motor koruması seçilebilir: sigorta + termik röle ya da motor koruma şalteri (-Q1, yardımcı kontak 13-14 / 21-22).
- Kontaktör ana kontakları IEC 60617 kontaktör fonksiyonu işaretiyle (yarım daire) çizilir.
- Pafta düzeni seçilebilir: ayrı paftalar (1: güç, 2: kumanda) ya da tek pafta. Renkli görünümde güç iletkenleri TS HD 60445 renkleriyle gösterilir.
- Elemanlar: acil stop (mantar başlı, kilitli, NC), üç konumlu seçici (I / 0 / II), sınır anahtarı, şamandıralı seviye, basınç ve sıcaklık şalteri (kare içinde P ve θ).
- Sınır (konum) anahtarı: IEC 60617 mekanik itme işaretiyle; 81346-2'de -B, atölye düzeninde -S. Hareketli sahnede (garaj kapısı) kapı anahtara kendisi basar.
- Şamandıralı seviye anahtarı: aynı eleman, “Algılayıcı” ayarından şamandıra seçilir. Su deposu sahnesinde seviye şamandırayı kaldırır, musluk açılıp kapatılabilir.
- Tel (potansiyel) numaraları: birbirine bağlı her iletken grubu bir numara alır.
- Pano görünümü: şemadan otomatik üretilen pano yerleşimi (kablo kanalları, DIN rayında sigorta, kontaktör, termik, zaman rölesi, klemens rayı, motor ve buton kutusu). Uçlardaki yüksükler tel numarasını gösterir; bir tele dokununca aynı numaralı bütün uçlar vurgulanır. Butonlar, sigortalar ve termiğin RESET/TEST tuşları çalışır.

## Bölümler
- **Öğren:** 27 rehberli görev. Güç ve kumanda paftalarını inceleyin, panoda tel uçlarını bulun ve devreyi çalıştırın. Adımlar simülasyon durumundan ve ilgili kullanıcı eyleminden doğrulanır.
- **Sürücü:** frekans sürücüsü laboratuvarı (7 senaryo: tuş takımı, iki/üç telli, yön, potansiyometre, elektronik pot, ileri-geri; parametreler ve arızalar).
- **GES:** güneş enerjisi: ders kartları, tek diziden iki MPPT’ye canlı şema, dizi tasarım aracı ve görevler.
- **Ana sayfa:** üstte kendi kendine çalışan canlı pano gösterisi (yıldız-üçgen); hazır devreler, şema paftası önizlemesiyle çerçeveli kartlarda (üstüne gelince %20 büyür ve devrenin anlatım adımlarını 4x hızla oynatır; dokunmatikte ilk dokunuş oynatır, ikincisi açar; kapı ve depo sahneleri kartta da canlı görünür), bölümlere göre; arama kutusu ve süzgeç (motorlu, sahneli, anlatımlı); “Son açtıklarım”, “Kaldığım yer”, yeni devre, arıza görevleri, devrelerim ve kodla açma. İlk ziyarette açılır, sonrasında son bıraktığınız devreyle devam edilir.
- **Laboratuvar:** 43 hazır devre (kontaktör temelleri, faz-faz bobin, RCD, ATS, Dahlander, oto trafo, pompa-seviye serisi, bina tesisatı dahil): temel bağlantılar, mühürleme, güvenlik (acil stop, emniyet kapağı), yön değiştirme, hız kontrolü (iki hızlı motor), algılayıcılar (şamandıra, basınç, sıcaklık; sahneli depo, kompresör, fırın), zaman röleleri, yol verme (yıldız-üçgen, oto trafolu) ve koruma, çalıştırma, ölçü aleti, serbest çizim editörü, güç devresi ve motor, adım adım anlatım ve kaydı.
- **Arıza görevleri:** 25 hazır görev, yıldız puanı.
- **PLC** bölümünde 6 hazır Ladder programı, 11 süreç sahnesi ve 22 Ladder alıştırması bulunur. Şema ve Görsel sekmeleri 230 V AC CPU beslemesiyle 24 V DC giriş ve çıkış örneklerini gösterir. Pano sekmesinde röle çıkışları lambaları, valf ve kontaktör bobinlerini 230 V AC ile besler. Motorların klemensleri ve PE uçları ayrı ayrı takip edilebilir. Kumanda sigortası CPU beslemesini keser. Güç sigortası ve termikler motor çıkışlarını etkiler. Ters yön grubunda iki kontaktörün NC yardımcı kontakları karşılıklı kilitleme sağlar.
- **Quiz:** canlı devreli sorular.
- **Öğretmen:** kendi arıza görevini ve quizini hazırla, kodla paylaş.

## Geliştirme
Kaynaklar `src/` altında. Değişiklikten sonra:

```bash
python3 build.py        # dist/ altına tek dosya üretir
node test/engine.test.js
node --test test/project.test.js
```

Denetim kapsamı ve bulgular [TEST-KAYDI.md](TEST-KAYDI.md) dosyasında yer alır.

## GitHub Pages dağıtımı

[`deploy.yml`](.github/workflows/deploy.yml), `main` dalına her gönderimde testleri çalıştırır. Ardından `build.py` ile üretilen `dist/panolab.html` dosyasını sitenin kökünde `index.html` olarak yayınlar. Akış GitHub Actions ekranından elle de başlatılabilir.

GitHub deposunda **Settings → Pages** ekranındaki **Source** değeri **GitHub Actions**, **Custom domain** değeri `panolab.academictranslate.com` olmalıdır. `academictranslate.com` DNS bölgesinde `panolab` adlı `CNAME` kaydı `esreferdoganhub.github.io` adresine yönlenir. GitHub sertifikayı hazırladığında **Enforce HTTPS** etkinleştirilir.
