// ===== TARTIŞMA TURU =====
// Tur 0: her ajan veriyi diğerlerini görmeden bağımsız yorumlar.
// Tur 1+: her ajan diğerlerinin son tur mesajlarını ve hakemin notlarını okuyup yanıt verir.
// Tüm ajanlar aynı anda (paralel) çalışır.

function veriBaglami(durum, ajan) {
  let metin = `ANALİZ SORUSU: ${durum.soru}\n\n${durum.veriOzeti}`;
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

function kullaniciMesaji(durum, ajan, turNo) {
  const baglam = veriBaglami(durum, ajan);
  if (turNo === 0) {
    return `${baglam}

---
TUR 0 - BAĞIMSIZ ANALİZ
Diğer ajanların görüşlerini henüz görmüyorsun. Veriyi kendi rolünün bakış açısıyla yorumla.
En önemli 3-5 bulguyu rakamlarla yaz. Verideki olası sorunları (eksik değer, aykırı değer, şüpheli kayıt) da belirt.`;
  }
  const oncekiTur = turNo - 1;
  const kendi = durum.mesajlar.find((m) => m.tur === oncekiTur && m.ajan === ajan.ad && !m.hata);
  const digerleri = durum.mesajlar.filter((m) => m.tur === oncekiTur && m.ajan !== ajan.ad && !m.hata);
  const sonNot = durum.hakemNotlari[durum.hakemNotlari.length - 1];
  return `${baglam}

---
${hakemNotuMetni(sonNot)}

---
SENİN ÖNCEKİ MESAJIN (Tur ${oncekiTur}):
${kendi ? kendi.icerik : '(önceki turda mesajın yok)'}

---
DİĞER AJANLARIN MESAJLARI (Tur ${oncekiTur}):
${digerleri.map((m) => `### ${m.emoji || ''} ${m.ajan}\n${m.icerik}`).join('\n\n')}

---
TUR ${turNo} - MÜNAZARA
Diğer ajanların iddialarına yanıt ver. Katıldığın noktaları kısaca belirt, katılmadığın noktalara
ajan adıyla ve rakamla itiraz et. Hakemin işaret ettiği açık tartışmalara ve bu turun odağına öncelik ver.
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
  maxToken: ajan.saglayici === 'claude' ? 16000 : ajan.saglayici === 'gemini' ? 8000 : 4000,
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
