// ===== HAKEM: TUR DEĞERLENDİRMESİ =====
// Claude Opus 5.5 her turdan sonra tartışmayı okur, uzlaşma düzeyini ölçer ve
// münazaranın devam edip etmeyeceğine karar verir.

function tartismaKaydi(durum) {
  const turlar = [...new Set(durum.mesajlar.map((m) => m.tur))].sort((a, b) => a - b);
  return turlar.map((t) => {
    const baslik = t === 0 ? 'TUR 0 - BAĞIMSIZ ANALİZ' : `TUR ${t} - MÜNAZARA`;
    const mesajlar = durum.mesajlar.filter((m) => m.tur === t)
      .map((m) => `### ${m.ajan} (${m.saglayici}/${m.model})${m.hata ? ' [HATA]' : ''}\n${m.icerik}`);
    return `===== ${baslik} =====\n\n${mesajlar.join('\n\n')}`;
  }).join('\n\n');
}

const TUR_SEMASI = {
  type: 'object',
  properties: {
    uzlasma_skoru: { type: 'integer', description: '0-100 arası: ajanların ana bulgularda ne kadar uzlaştığı' },
    tur_ozeti: { type: 'string', description: 'Bu turun tek cümlelik özeti (en fazla 30 kelime)' },
    olaylar: {
      type: 'array',
      description: 'Bu turda yaşanan en önemli 4-8 olay, sırayla. Bir okuyucu sadece bunu okuyarak turu anlamalı.',
      items: {
        type: 'object',
        properties: {
          tip: { type: 'string', enum: ['iddia', 'itiraz', 'destek', 'fikir_degisikligi', 'hakem_onay', 'hakem_red'] },
          kimden: { type: 'string', description: 'Olayı yapan: ajan adı ya da "Hakem"' },
          kime: { type: 'string', description: 'Hedef ajanın adı; hedef yoksa boş metin' },
          ozet: { type: 'string', description: 'Ne dendi/ne oldu, en fazla 20 kelime, somut rakamla' },
        },
        required: ['tip', 'kimden', 'kime', 'ozet'],
        additionalProperties: false,
      },
    },
    uzlasilan_noktalar: { type: 'array', items: { type: 'string' } },
    acik_tartismalar: { type: 'array', items: { type: 'string' } },
    dayanaksiz_iddialar: {
      type: 'array',
      items: {
        type: 'object',
        properties: { ajan: { type: 'string' }, iddia: { type: 'string' } },
        required: ['ajan', 'iddia'],
        additionalProperties: false,
      },
    },
    sonraki_tur_odagi: { type: 'string', description: 'Bir sonraki turda ajanların odaklanması gereken en önemli anlaşmazlık' },
  },
  required: ['uzlasma_skoru', 'tur_ozeti', 'olaylar', 'uzlasilan_noktalar', 'acik_tartismalar', 'dayanaksiz_iddialar', 'sonraki_tur_odagi'],
  additionalProperties: false,
};

// --- n8n giriş noktası ---
const durum = $input.first().json;
const turNo = durum.tur;

let veri = `ANALİZ SORUSU: ${durum.soru}\n\n${durum.veriOzeti}`;
if (durum.hamVeriCsv) veri += `\n\n## HAM VERİNİN TAMAMI (CSV)\n${durum.hamVeriCsv}`;

const yanit = await llmCagir({
  saglayici: durum.hakem.saglayici,
  model: durum.hakem.model,
  efor: 'high',
  maxToken: 32000,
  jsonSema: TUR_SEMASI,
  sistem: `Sen bir yapay zeka münazarasının tarafsız hakemisin. Tartışmaya katılmazsın, taraf tutmazsın.
Görevin:
- Ajanların iddialarını veriyle karşılaştırıp doğrulamak. Veriyle çelişen ya da veriye dayanmayan iddiaları "dayanaksiz_iddialar" listesine yazmak.
- Uzlaşma düzeyini dürüstçe ölçmek: ajanlar aynı şeyi farklı kelimelerle söylüyorsa bu uzlaşmadır; nezaketen "katılıyorum" deyip farklı sonuç çıkarıyorlarsa uzlaşma değildir.
- Bir sonraki turu en verimli anlaşmazlığa yönlendirmek.
- Turu bir maç anlatıcısı gibi "olaylar" listesine dökmek: kim ne iddia etti, kim kime itiraz etti, kim kimi destekledi,
  kim fikir değiştirdi. Kendi kararlarını da olay olarak ekle: veriyle doğruladığın sağlam bir iddia için "hakem_onay",
  veriye dayanmayan ya da yanlış bir iddia için "hakem_red" (kimden: "Hakem", kime: iddiayı yapan ajan).
  Her olay en fazla 20 kelime olsun; somut ol ("Şüpheci, Analist'in %18 artış iddiasına Nisan'daki hatalı satır yüzünden itiraz etti" gibi).
Tüm metinleri Türkçe ve kısa yaz.`,
  kullanici: `${veri}\n\n---\nTARTIŞMA KAYDI (şu ana kadar):\n\n${tartismaKaydi(durum)}\n\n---\nTur ${turNo} az önce bitti. Bu turu değerlendir.`,
});

const not = { tur: turNo, ...jsonAyikla(yanit) };
not.uzlasma_skoru = Math.max(0, Math.min(100, Number(not.uzlasma_skoru) || 0));

// En az bir münazara turu (Tur 1) yapılır; sonra uzlaşma eşiği veya azami tur sayısında durulur
const devam = turNo < 1 || (turNo < durum.maxTur && not.uzlasma_skoru < durum.uzlasmaEsigi);

return [{ json: { ...durum, hakemNotlari: [...durum.hakemNotlari, not], devam } }];
