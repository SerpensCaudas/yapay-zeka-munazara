// ===== HAKEM: FİNAL RAPOR =====
// Claude Opus 5.5 tüm münazarayı okur ve yapılandırılmış bir final rapor yazar.

function tartismaKaydi(durum) {
  const turlar = [...new Set(durum.mesajlar.map((m) => m.tur))].sort((a, b) => a - b);
  return turlar.map((t) => {
    const mesajlar = durum.mesajlar.filter((m) => m.tur === t)
      .map((m) => `### ${m.ajan} (${m.saglayici}/${m.model})${m.hata ? ' [HATA]' : ''}\n${m.icerik}`);
    const not = durum.hakemNotlari.find((n) => n.tur === t);
    const notMetni = not ? `\n\n[Hakem notu - uzlaşma %${not.uzlasma_skoru}] ${not.tur_ozeti}` : '';
    return `===== TUR ${t} =====\n\n${mesajlar.join('\n\n')}${notMetni}`;
  }).join('\n\n');
}

const FINAL_SEMASI = {
  type: 'object',
  properties: {
    baslik: { type: 'string' },
    yonetici_ozeti: { type: 'string', description: '3-5 cümlelik yönetici özeti' },
    uzlasma_skoru: { type: 'integer', description: '0-100, münazaranın sonundaki genel uzlaşma' },
    uzlasilan_bulgular: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          bulgu: { type: 'string' },
          kanit: { type: 'string', description: 'Verideki somut rakam(lar)' },
          guven: { type: 'integer', description: '1-10 arası güven skoru' },
          destekleyenler: { type: 'array', items: { type: 'string' } },
        },
        required: ['bulgu', 'kanit', 'guven', 'destekleyenler'],
        additionalProperties: false,
      },
    },
    tartismali_noktalar: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          konu: { type: 'string' },
          gorusler: { type: 'string', description: 'Hangi ajan ne düşünüyor' },
          hakem_degerlendirmesi: { type: 'string', description: 'Verinin hangi tarafı daha çok desteklediği' },
        },
        required: ['konu', 'gorusler', 'hakem_degerlendirmesi'],
        additionalProperties: false,
      },
    },
    aksiyon_onerileri: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          oneri: { type: 'string' },
          dayanak: { type: 'string' },
          oncelik: { type: 'string', enum: ['yüksek', 'orta', 'düşük'] },
        },
        required: ['oneri', 'dayanak', 'oncelik'],
        additionalProperties: false,
      },
    },
    veri_uyarilari: { type: 'array', items: { type: 'string' }, description: 'Veri kalitesi sorunları ve analizin sınırları' },
    ajan_karnesi: {
      type: 'array',
      description: 'Her tartışmacı ajan için hakemin değerlendirmesi',
      items: {
        type: 'object',
        properties: {
          ajan: { type: 'string' },
          puan: { type: 'integer', description: '1-10: veriye dayalılık, tartışmaya katkı, doğruluk' },
          en_iyi_hamlesi: { type: 'string', description: 'En değerli katkısı (en fazla 15 kelime)' },
          hakemin_elestirisi: { type: 'string', description: 'Hakemin beğenmediği yanı (en fazla 15 kelime)' },
        },
        required: ['ajan', 'puan', 'en_iyi_hamlesi', 'hakemin_elestirisi'],
        additionalProperties: false,
      },
    },
  },
  required: ['baslik', 'yonetici_ozeti', 'uzlasma_skoru', 'uzlasilan_bulgular', 'tartismali_noktalar', 'aksiyon_onerileri', 'veri_uyarilari', 'ajan_karnesi'],
  additionalProperties: false,
};

// --- n8n giriş noktası ---
const durum = $input.first().json;

let veri = `ANALİZ SORUSU: ${durum.soru}\n\n${durum.veriOzeti}`;
if (durum.hamVeriCsv) veri += `\n\n## HAM VERİNİN TAMAMI (CSV)\n${durum.hamVeriCsv}`;

const yanit = await llmCagir({
  saglayici: durum.hakem.saglayici,
  model: durum.hakem.model,
  efor: 'high',
  maxToken: 32000,
  jsonSema: FINAL_SEMASI,
  sistem: `Sen bir yapay zeka münazarasının tarafsız hakemisin. Münazara bitti; şimdi final raporu yazıyorsun.
Kurallar:
- Sadece veriyle desteklenen bulguları "uzlaşılan bulgular"a koy. Çoğunluğun söylediği ama verinin desteklemediği şeyi bulgu sayma.
- Güven skorunu kanıtın gücüne göre ver: tek bir aykırı değere dayanan bulgu düşük, tutarlı çok aylık bir trend yüksek güven alır.
- Tartışmalı noktalarda tarafları adil özetle, sonra verinin hangi tarafı daha çok desteklediğini söyle.
- Raporu okuyan kişi veriyi görmemiş bir yönetici; açık, somut ve KISA yaz. En fazla 5 bulgu, 3 tartışmalı nokta, 4 aksiyon.
- Her ajanı tarafsızca puanla: veriye dayanan, haklı itiraz eden ajan yüksek; dayanaksız iddia eden, tekrar eden ya da yanılan ajan düşük puan alır.
Tüm metinleri Türkçe yaz.`,
  kullanici: `${veri}\n\n---\nTAM MÜNAZARA KAYDI:\n\n${tartismaKaydi(durum)}\n\n---\nFinal raporu yaz.`,
});

const rapor = jsonAyikla(yanit);
return [{ json: { ...durum, rapor } }];
