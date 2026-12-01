// ===== MÜNAZARA SATIRI =====
// Biten münazaranın özetini debates tablosunun kolonlarına çevirir.

const durum = $input.first().json;
return [{
  json: {
    debate_id: durum.debateId,
    soru: durum.soru,
    sheet_url: durum.sheetUrl,
    satir_sayisi: durum.satirSayisi,
    tur_sayisi: durum.tur + 1,
    uzlasma_skoru: durum.rapor.uzlasma_skoru,
    rapor_json: JSON.stringify(durum.rapor),
    rapor_html: durum.epostaHtml,
  },
}];
