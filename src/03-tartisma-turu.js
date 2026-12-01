// ===== TARTIŞMA TURU =====
// Tur 0: her ajan veriyi diğerlerini görmeden bağımsız yorumlar.
// Tur 1+: her ajan diğerlerinin son tur mesajlarını ve hakemin notlarını okuyup yanıt verir.
// Tüm ajanlar aynı anda (paralel) çalışır.

function veriBaglami(durum, ajan, kompakt) {
  // Kompakt modda (düşük token limitli sağlayıcılar, münazara turları) örnek satırlar çıkarılır
  const ozet = kompakt ? durum.veriOzeti.split('\n## İlk ')[0] : durum.veriOzeti;
  let metin = `ANALİZ SORUSU: ${durum.soru}\n\n${ozet}`;
  // Ham veri sadece büyük bağlam penceresi olan modellere (Claude, Gemini) verilir; Groq'un dakikalık token limiti düşük
  if (durum.hamVeriCsv && (ajan.saglayici === 'claude' || ajan.saglayici === 'gemini')) {
    metin += `\n\n## HAM VERİNİN TAMAMI (CSV) - iddiaları buradan doğrulayabilirsin\n${durum.hamVeriCsv}`;
  }
  return metin;
}

function hakemNotuMetni(not) {
  if (!not) return '';
  const satirlar = [`HAKEMİN TUR ${not.tur} DEĞERLENDİRMESİ (uzlaşma: %${not.uzlasma_skoru})`, not.tur_ozeti];
  if (not.acik_tartismalar && not.acik_tartismalar.length) satirlar.push('Açık tartışmalar:\n' + not.acik_tartismalar.map((x) => '- ' + x).join('\n'));
  if (not.dayanaksiz_iddialar && not.dayanaksiz_iddialar.length) satirlar.push('Veriye dayanmayan iddialar:\n' + not.dayanaksiz_iddialar.map((x) => `- ${x.ajan}: ${x.iddia}`).join('\n'));
  if (not.sonraki_tur_odagi) satirlar.push('Bu turun odağı: ' + not.sonraki_tur_odagi);
  return satirlar.join('\n');
}

// Bir mesajın "GÜNCEL POZİSYON" bölümünü (yoksa kısaltılmış halini) döndürür
function pozisyonOzeti(icerik, sinir = 900) {
  const i = icerik.lastIndexOf('GÜNCEL POZİSYON');
  const parca = i >= 0 ? icerik.slice(i) : icerik;
  return parca.length > sinir ? parca.slice(0, sinir) + '…' : parca;
}

function kullaniciMesaji(durum, ajan, turNo) {
  // Dakikalık token limiti düşük sağlayıcılarda (Groq vb.) münazara turlarında kısaltılmış bağlam gönderilir
  const kompakt = turNo > 0 && !(ajan.saglayici === 'claude' || ajan.saglayici === 'gemini');
  const baglam = veriBaglami(durum, ajan, kompakt);
  if (turNo === 0) {
    return `${baglam}

---
TUR 0 - BAĞIMSIZ ANALİZ
Diğer ajanların görüşlerini henüz görmüyorsun. Veriyi kendi rolünün bakış açısıyla yorumla.
En önemli 2-3 bulguyu rakamla, kısaca söyle. Verideki bir sorunu (eksik değer, aykırı değer, şüpheli kayıt) fark ettiysen onu da ekle.`;
  }
  const oncekiTur = turNo - 1;
  // Son turda yanıt veremeyen ajanlar için en son başarılı mesajları kullan
  const sonMesaj = (ad) => durum.mesajlar.filter((m) => m.ajan === ad && !m.hata && m.tur <= oncekiTur).pop();
  const kendi = sonMesaj(ajan.ad);
  const digerleri = durum.ajanlar.filter((a) => a.ad !== ajan.ad).map((a) => sonMesaj(a.ad)).filter(Boolean);
  const sonNot = durum.hakemNotlari[durum.hakemNotlari.length - 1];
  // Kompakt modda diğer ajanların sadece "GÜNCEL POZİSYON" kısmı gönderilir
  const metin = (m) => (kompakt ? pozisyonOzeti(m.icerik) : m.icerik);
  return `${baglam}

---
${hakemNotuMetni(sonNot)}

---
SENİN ÖNCEKİ ${kompakt ? 'POZİSYONUN' : 'MESAJIN'} (Tur ${kendi ? kendi.tur : oncekiTur}):
${kendi ? metin(kendi) : '(önceki turda mesajın yok)'}

---
DİĞER AJANLARIN ${kompakt ? 'GÜNCEL POZİSYONLARI' : 'MESAJLARI'}:
${digerleri.map((m) => `### ${m.emoji || ''} ${m.ajan} (Tur ${m.tur})\n${metin(m)}`).join('\n\n')}

---
TUR ${turNo} - MÜNAZARA
Diğerlerine yanıt ver: en fazla bir cümleyle neye katıldığını söyle, sonra en önemli itirazını
ajan adıyla ve rakamla yap ("Analist, Kasım'daki artışı abartıyorsun çünkü..." gibi). Hakemin işaret ettiği açık tartışmalara ve bu turun odağına öncelik ver.
Fikrini değiştirdiysen "FİKİR DEĞİŞİKLİĞİ:" diye açıkça belirt.`;
}

// --- n8n giriş noktası ---
const durum = $input.first().json;
const turNo = durum.tur + 1;

const sonuclar = await Promise.allSettled(durum.ajanlar.map((ajan) => llmCagir({
  saglayici: ajan.saglayici,
  model: ajan.model,
  sistem: `Sen "${ajan.ad}" adlı bir yapay zeka ajanısın ve bir veri seti hakkında diğer ajanlarla münazara ediyorsun.\n\n${ajan.persona}\n\n${durum.ortakKurallar}`,
  kullanici: kullaniciMesaji(durum, ajan, turNo),
  // Groq ücretsiz katmanı istenen max_tokens'ı da dakikalık limite sayar; bu yüzden düşük tutulur
  maxToken: ajan.saglayici === 'claude' ? 16000 : ajan.saglayici === 'gemini' ? 8000 : 2500,
  efor: 'medium',
})));

const yeniMesajlar = sonuclar.map((s, i) => {
  const ajan = durum.ajanlar[i];
  const temel = { tur: turNo, ajan: ajan.ad, emoji: ajan.emoji, rol: 'tartismaci', saglayici: ajan.saglayici, model: ajan.model };
  return s.status === 'fulfilled'
    ? { ...temel, icerik: s.value, hata: false }
    : { ...temel, icerik: `[Bu turda yanıt alınamadı: ${s.reason && s.reason.message}]`, hata: true };
});

if (yeniMesajlar.every((m) => m.hata)) {
  throw new Error(`Tur ${turNo}: hiçbir ajan yanıt veremedi.\n` + yeniMesajlar.map((m) => `${m.ajan}: ${m.icerik}`).join('\n'));
}

return [{ json: { ...durum, tur: turNo, mesajlar: [...durum.mesajlar, ...yeniMesajlar] } }];
