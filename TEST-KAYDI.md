# PanoLab devre ve pano denetimi

## Başlangıç bulguları

| Alan | Tespit |
| --- | --- |
| Laboratuvar panosu | L2, L3 ve jeneratör kaynakları L1 etiketiyle birleştiriliyordu. |
| Saha uçları | Komütatör, ara anahtar ve priz pano modeline aktarılmıyordu. |
| Zaman rölesi | Oto trafolu örnekte iki ayrı devre düğümü aynı fiziksel ortak uca (KT1:15) atanıyordu. |
| Pano izleme | Seçilen tel fareyle üzerine gelindiği anda değişiyordu. Motorun ve beslemenin dış uçları uç listesine girmiyordu. |
| RCD | Pano ve güç paftasında kumanda dönüşü ve RCD sonrası besleme görünmüyordu. Kumanda sigortası üzerinden RCD açması dolaylı olarak sıfırlanabiliyordu. |
| Öğren | Güç sigortası görevi motor koruma şalteri ayarında tamamlanamıyordu. Bazı adımlar istenen eylemi veya motorun gerçekten durduğunu doğrulamıyordu. |
| PLC | Kumanda sigortası taramayı kesmiyordu. Pano üçten fazla motor çıkışını atıyor ve yalnızca ilk motorun saha uçlarını çiziyordu. |
| Termik röle | Motor modeli termik açtığında, yardımcı kontak kaynaklı olsa da güç devresini doğrudan kesiyordu. |
| Sürücü | P07 görevi enerji kesildiğinde DI1'in enerjili olmasını beklediği için tarif edilen yöntemle tamamlanamıyordu. |
| PLC alıştırmaları | HMI süre görevi var olan uyarı çıkışını kullanıyordu. Depo koruma süresi modelin taşma süresinden uzundu. TOF alıştırmasında saha Stop’u bırakıldığında yeniden kalkış olabiliyordu. |
| GES | Yoğun gölge görevini hafif gölge de tamamlıyordu. Ters polarite açıklaması dizi tarafında kalabilecek gerilimi atlıyordu. |

## Yapılan düzeltmeler

1. Şema düğümleri, tel numaraları ve pano uçları karşılaştırıldı. L2, L3 ve jeneratör ayrı kaynaklara bağlandı. Zaman rölesinin NO ve NC uçları yalnızca aynı devre düğümüne bağlıysa ortak uç kullanıyor. Priz, komütatör ve ara anahtar uçları panoya eklendi. Saha ile pano arasında ortak her potansiyel için bir klemens gösteriliyor.
2. RCD'nin faz ve nötr çıkışları ayrıldı. PE koruma cihazının dışında kaldı. Termik rölenin 95–96 yardımcı kontağı ile motor koruma şalterinin ana kutupları simülasyonda ayrı davranıyor. Sigorta açıldığında kontaktörün konumu bobin durumuna göre gösteriliyor.
3. Pano tel seçimi sabitlendi ve motor, besleme, saha ucu ve klemens adları tel izine eklendi. Yeni görev güç ve kumanda paftalarını açmayı, ardından motor PE ve bobin A2 uçlarını doğru tel üzerinden bulmayı doğruluyor. Birleşik pafta da destekleniyor.
4. PLC'de F2 CPU beslemesini kesiyor. Güç sigortası, termikler ve ters yön kilidi pano durumunu ve süreçte çalışan motorları etkiliyor. Motor başına ayrı klemens ve PE, valfler için bobin gösterimi eklendi. Toplam sekiz motor çıkışı çizimle sınandı.
5. Yönergeleri farklı sonuca götüren öğrenme koşulları ve PLC alıştırma metinleri düzeltildi. Sürücü yeniden kalkış görevi artık fiziksel anahtar konumunu ve kalkış engelini ayrı denetliyor. GES yoğun gölge görevi yalnızca istenen gölge ayarında tamamlanıyor.

## Doğrulama

| Komut | Geçen kapsam |
| --- | --- |
| `node test/engine.test.js` | 189 mevcut devre motoru kontrolü |
| `node --test test/project.test.js` | 187 test. 43 hazır devrenin anlatımı, koruma ve pafta seçenekleri, 25 arıza devresi, 27 rehberli görev, 6 PLC programı, 11 PLC sahnesi, 22 Ladder alıştırması, 14 sürücü görevi ve 11 GES alıştırması. Pano uçları ve üretilen SVG de denetlendi. |
| `python3 build.py` | Bağımsız ve Artifact HTML çıktıları yeniden üretildi. |

Tarayıcı, hem yerel dosyaya araç üzerinden erişimi hem de yerel HTTP test adresi için gerekli izni engelledi. Canlı tarayıcıda tıklama, yakınlaştırma ve görsel yerleşim doğrulaması açık kaldı. JavaScript testleri simülasyon, bağlantı modeli ve oluşturulan çizim içeriğini kapsıyor. Faz kaybında motorun durması, aktüatörler ve koruma davranışları eğitim amaçlı modellerdir. Bir cihazın montaj çizimi veya emniyet devresi için cihazın üretici dokümanı esas alınır.

## Başvurulan teknik belgeler

- NHP Motor Control Pocket Book, Bölüm 5 ve 6. Doğrudan yol verme, yön değiştirme ve yıldız-üçgen. [Proje referansı](../NHP-Motor-Control-Pocket-Book.pdf)
- TeSys termik rölenin 95–96 ve 97–98 yardımcı kontak işlevleri. [Schneider Electric terminal açıklaması](https://www.se.com/no/no/faqs/FA107663/)
- Yıldız-üçgen güç bağlantıları ve kumanda kilitlemesi. [Schneider Electric TeSys kataloğu](https://download.se.com/files?filename=Catalog&p_Doc_Ref=MKTED210011EN#page=87)
- PLC AC beslemesi, L+/M sensör çıkışı, giriş ortak ucu ve röle çıkış ortakları. [Siemens S7-1200 bağlantı örnekleri](https://cache.industry.siemens.com/dl/files/129/109764129/att_974298/v1/s71200_system_manual_en-US_en-US.pdf#page=1385)
