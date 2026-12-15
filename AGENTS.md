# PanoLab çalışma talimatları

## Canlı yayın

PanoLab, GitHub Actions üzerinden GitHub Pages ile https://panolab.academictranslate.com/ adresinde yayınlanır. `origin/main` dalına yapılan push ve dağıtım iş akışını elle başlatma canlı yayını tetikler.

- Değişiklikleri yerelde hazırla ve doğrula. Yayına hazır sürümün kapsamını ve test sonucunu kullanıcıya bildir.
- Her canlı yayın için kullanıcıdan o sürüme ait açık onay al. Onay gelene kadar `origin/main` dalına push yapma, canlı yayını tetikleyen PR’ı birleştirme, GitHub Actions dağıtımını elle başlatma veya yeniden çalıştırma.
- Onay sonrasında doğrulanmış commit’i yayınla. GitHub Actions sonucunu takip et ve canlı sitenin derlenen sürümü sunduğunu kontrol et. Sonucu ve yayın bağlantısını bildir.

Yerel doğrulama için `node test/engine.test.js`, `node --test test/project.test.js` ve `python3 build.py` kullanılır.
