// ===== E-POSTA HTML =====
// Final raporu ve tartışma kaydını e-posta istemcilerinde düzgün görünen HTML'e çevirir
// (e-posta istemcileri harici CSS desteklemediği için stiller satır içi).

function kac(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Ajan mesajlarındaki basit Markdown'ı HTML'e çevir
function mdHtml(metin) {
  return kac(metin)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/^#{1,4}\s*(.+)$/gm, '<strong>$1</strong>')
    .replace(/\n/g, '<br>');
}

const R = {
  metin: '#1f2328', soluk: '#57606a', cizgi: '#d8dee4', zemin: '#f6f8fa', vurgu: '#0b6bcb',
  yesil: '#1a7f37', sari: '#9a6700', kirmizi: '#cf222e',
};

function guvenRozeti(g) {
  const renk = g >= 8 ? R.yesil : g >= 5 ? R.sari : R.kirmizi;
  return `<span style="display:inline-block;padding:2px 8px;border-radius:10px;background:${renk};color:#fff;font-size:12px;font-weight:600">${kac(g)}/10</span>`;
}

function oncelikRozeti(o) {
  const renk = o === 'yüksek' ? R.kirmizi : o === 'orta' ? R.sari : R.soluk;
  return `<span style="color:${renk};font-weight:600;font-size:12px;text-transform:uppercase">${kac(o)}</span>`;
}

function bolum(baslik, icerik) {
  return `<h2 style="font-size:17px;margin:28px 0 10px;padding-bottom:6px;border-bottom:1px solid ${R.cizgi};color:${R.metin}">${baslik}</h2>${icerik}`;
}

function liste(maddeler) {
  if (!maddeler || !maddeler.length) return `<p style="color:${R.soluk}">-</p>`;
  return `<ul style="margin:0;padding-left:20px">${maddeler.map((m) => `<li style="margin:4px 0">${kac(m)}</li>`).join('')}</ul>`;
}

// --- n8n giriş noktası ---
const durum = $input.first().json;
const r = durum.rapor;
const tarih = new Date().toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' });

const bulgular = (r.uzlasilan_bulgular || []).map((b) => `
  <tr>
    <td style="padding:10px;border-bottom:1px solid ${R.cizgi};vertical-align:top">
      <div style="font-weight:600">${kac(b.bulgu)}</div>
      <div style="color:${R.soluk};font-size:13px;margin-top:4px">Kanıt: ${kac(b.kanit)}</div>
      <div style="color:${R.soluk};font-size:12px;margin-top:4px">Destekleyen: ${kac((b.destekleyenler || []).join(', '))}</div>
    </td>
    <td style="padding:10px;border-bottom:1px solid ${R.cizgi};vertical-align:top;text-align:right;white-space:nowrap">${guvenRozeti(b.guven)}</td>
  </tr>`).join('');

const tartismali = (r.tartismali_noktalar || []).map((t) => `
  <div style="margin:0 0 14px;padding:12px;background:${R.zemin};border-left:3px solid ${R.sari};border-radius:4px">
    <div style="font-weight:600">${kac(t.konu)}</div>
    <div style="margin-top:6px;font-size:14px">${kac(t.gorusler)}</div>
    <div style="margin-top:6px;font-size:14px;color:${R.vurgu}"><strong>Hakem:</strong> ${kac(t.hakem_degerlendirmesi)}</div>
  </div>`).join('');

const aksiyonlar = (r.aksiyon_onerileri || []).map((a) => `
  <li style="margin:8px 0">${oncelikRozeti(a.oncelik)} &nbsp;<strong>${kac(a.oneri)}</strong>
    <div style="color:${R.soluk};font-size:13px">Dayanak: ${kac(a.dayanak)}</div></li>`).join('');

const turlar = [...new Set(durum.mesajlar.map((m) => m.tur))].sort((a, b) => a - b);
const kayit = turlar.map((t) => {
  const not = durum.hakemNotlari.find((n) => n.tur === t);
  const mesajlar = durum.mesajlar.filter((m) => m.tur === t).map((m) => `
    <div style="margin:10px 0;padding:10px 12px;border:1px solid ${R.cizgi};border-radius:6px${m.hata ? ';opacity:.6' : ''}">
      <div style="font-weight:600;margin-bottom:6px">${kac(m.emoji || '')} ${kac(m.ajan)}
        <span style="font-weight:400;color:${R.soluk};font-size:12px">· ${kac(m.saglayici)}/${kac(m.model)}</span></div>
      <div style="font-size:13px;line-height:1.5">${mdHtml(m.icerik)}</div>
    </div>`).join('');
  const notHtml = not ? `<div style="margin:8px 0 0;padding:10px 12px;background:#eef6ff;border-radius:6px;font-size:13px">
      ⚖️ <strong>Hakem · uzlaşma %${kac(not.uzlasma_skoru)}</strong><br>${kac(not.tur_ozeti)}</div>` : '';
  return `<h3 style="font-size:15px;margin:22px 0 4px">${t === 0 ? 'Tur 0 · Bağımsız analiz' : `Tur ${t} · Münazara`}</h3>${mesajlar}${notHtml}`;
}).join('');

const html = `<!doctype html><html><body style="margin:0;background:#ffffff">
<div style="max-width:760px;margin:0 auto;padding:24px 16px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:${R.metin};line-height:1.55;font-size:15px">
  <div style="color:${R.soluk};font-size:12px">YAPAY ZEKA MÜNAZARA RAPORU · ${kac(tarih)} · ${kac(durum.debateId)}</div>
  <h1 style="font-size:22px;margin:6px 0 4px">${kac(r.baslik)}</h1>
  <div style="color:${R.soluk};font-size:13px">Soru: ${kac(durum.soru)}</div>
  <div style="margin:16px 0;padding:14px 16px;background:${R.zemin};border-radius:8px">
    <div style="font-size:13px;color:${R.soluk}">${durum.satirSayisi} satır veri · ${durum.ajanlar.length} ajan · ${durum.tur + 1} tur · son uzlaşma <strong style="color:${R.metin}">%${kac(r.uzlasma_skoru)}</strong></div>
    <p style="margin:8px 0 0">${kac(r.yonetici_ozeti)}</p>
  </div>
  ${bolum('✅ Uzlaşılan bulgular', `<table style="width:100%;border-collapse:collapse">${bulgular}</table>`)}
  ${bolum('⚔️ Tartışmalı noktalar', tartismali || `<p style="color:${R.soluk}">Tartışmalı nokta kalmadı.</p>`)}
  ${bolum('🎯 Aksiyon önerileri', `<ul style="margin:0;padding-left:20px">${aksiyonlar}</ul>`)}
  ${bolum('🔄 Fikir değişiklikleri', liste(r.fikir_degisiklikleri))}
  ${bolum('⚠️ Veri uyarıları ve sınırlar', liste(r.veri_uyarilari))}
  ${bolum('🏅 Ajan performansı', `<p>${kac(r.ajan_performansi)}</p>`)}
  ${bolum('📜 Tartışma kaydı', kayit)}
  <p style="margin-top:32px;color:${R.soluk};font-size:12px">Bu rapor n8n üzerinde çalışan çok ajanlı bir münazara sistemiyle otomatik üretildi. Hakem: ${kac(durum.hakem.model)}.</p>
</div></body></html>`;

return [{
  json: {
    ...durum,
    epostaKonu: `Münazara raporu: ${r.baslik}`,
    epostaHtml: html,
  },
}];
