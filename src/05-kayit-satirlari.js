// ===== KAYIT SATIRLARI =====
// Bu turun mesajlarını ve hakem değerlendirmesini debate_messages tablosunun kolonlarına çevirir.
// (Postgres node'u kolonları isimden otomatik eşler, bu yüzden sadece tablo kolonları döndürülür.)

const durum = $input.first().json;
const tur = durum.tur;

const satirlar = durum.mesajlar.filter((m) => m.tur === tur).map((m) => ({
  debate_id: durum.debateId,
  tur,
  ajan: m.ajan,
  rol: m.rol,
  saglayici: m.saglayici,
  model: m.model,
  icerik: m.icerik,
  hata: m.hata,
}));

const not = durum.hakemNotlari.find((n) => n.tur === tur);
if (not) {
  satirlar.push({
    debate_id: durum.debateId,
    tur,
    ajan: durum.hakem.ad,
    rol: 'hakem',
    saglayici: durum.hakem.saglayici,
    model: durum.hakem.model,
    icerik: JSON.stringify(not),
    hata: false,
  });
}

return satirlar.map((s) => ({ json: s }));
