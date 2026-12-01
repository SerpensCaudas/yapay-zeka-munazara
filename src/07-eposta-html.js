// ===== E-POSTA HTML =====
// Final raporu ve tartışma kaydını e-posta istemcilerinde düzgün görünen HTML'e çevirir
// (e-posta istemcileri harici CSS desteklemediği için stiller satır içi).

function kac(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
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

// --- Münazara akışı: hakemin her tur için çıkardığı olaylar ---
const emojiler = Object.fromEntries([...durum.ajanlar, durum.hakem].map((a) => [a.ad, a.emoji || '🤖']));
const kim = (ad) => (ad ? `<strong>${kac(emojiler[ad] || '🤖')} ${kac(ad)}</strong>` : '');
const OLAY = {
  iddia:             { ikon: '💬', fiil: 'iddia etti',             renk: '#f6f8fa', kenar: '#d0d7de' },
  itiraz:            { ikon: '⚔️', fiil: 'itiraz etti',            renk: '#fff1f0', kenar: '#cf222e' },
  destek:            { ikon: '🤝', fiil: 'destekledi',             renk: '#eefbf1', kenar: '#1a7f37' },
  fikir_degisikligi: { ikon: '🔄', fiil: 'fikrini değiştirdi',     renk: '#fff8e6', kenar: '#9a6700' },
  hakem_onay:        { ikon: '✅', fiil: 'iddiayı onayladı',       renk: '#eef6ff', kenar: '#0b6bcb' },
  hakem_red:         { ikon: '❌', fiil: 'iddiayı beğenmedi',      renk: '#eef6ff', kenar: '#cf222e' },
};
function olaySatiri(o) {
  const t = OLAY[o.tip] || OLAY.iddia;
  const hedef = o.kime ? ` → ${kim(o.kime)}` : '';
  return `<div style="margin:6px 0;padding:8px 12px;background:${t.renk};border-left:3px solid ${t.kenar};border-radius:4px;font-size:14px">
    ${t.ikon} ${kim(o.kimden)}${hedef} <span style="color:${R.soluk};font-size:12px">${t.fiil}</span><br>
    <span>${kac(o.ozet)}</span></div>`;
}
function uzlasmaCubugu(yuzde) {
  const renk = yuzde >= 80 ? R.yesil : yuzde >= 50 ? R.sari : R.kirmizi;
  return `<table style="width:100%;border-collapse:collapse;margin:4px 0 8px"><tr>
    <td style="width:${Math.max(2, yuzde)}%;background:${renk};height:8px;border-radius:4px 0 0 4px"></td>
    <td style="background:${R.cizgi};height:8px;border-radius:0 4px 4px 0"></td></tr></table>`;
}
const akis = durum.hakemNotlari.map((n) => {
  const hatalar = durum.mesajlar.filter((m) => m.tur === n.tur && m.hata).map((m) => m.ajan);
  const olaylar = (n.olaylar || []).map(olaySatiri).join('');
  return `<div style="margin:18px 0 6px">
      <span style="font-weight:700;font-size:15px">${n.tur === 0 ? 'Tur 0 · Herkes kendi analizini yaptı' : `Tur ${n.tur} · Tartışma`}</span>
      <span style="float:right;font-size:13px;color:${R.soluk}">uzlaşma <strong style="color:${R.metin}">%${kac(n.uzlasma_skoru)}</strong></span>
    </div>
    ${uzlasmaCubugu(Number(n.uzlasma_skoru) || 0)}
    <div style="font-size:13px;color:${R.soluk};margin-bottom:4px">⚖️ ${kac(n.tur_ozeti)}</div>
    ${olaylar}
    ${hatalar.length ? `<div style="font-size:12px;color:${R.soluk}">⏸️ Bu turda yanıt veremedi: ${kac(hatalar.join(', '))}</div>` : ''}`;
}).join('');

// --- Ajan karnesi ---
const karne = (r.ajan_karnesi || []).map((k) => `
  <tr>
    <td style="padding:10px;border-bottom:1px solid ${R.cizgi};vertical-align:top;white-space:nowrap">${kim(k.ajan)}</td>
    <td style="padding:10px;border-bottom:1px solid ${R.cizgi};vertical-align:top;font-size:13px">
      👍 ${kac(k.en_iyi_hamlesi)}<br><span style="color:${R.kirmizi}">👎 ${kac(k.hakemin_elestirisi)}</span></td>
    <td style="padding:10px;border-bottom:1px solid ${R.cizgi};vertical-align:top;text-align:right">${guvenRozeti(k.puan)}</td>
  </tr>`).join('');

const html = `<!doctype html><html><body style="margin:0;background:#ffffff">
<div style="max-width:760px;margin:0 auto;padding:24px 16px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:${R.metin};line-height:1.55;font-size:15px">
  <div style="color:${R.soluk};font-size:12px">YAPAY ZEKA MÜNAZARA RAPORU · ${kac(tarih)}</div>
  <h1 style="font-size:22px;margin:6px 0 4px">${kac(r.baslik)}</h1>
  <div style="color:${R.soluk};font-size:13px">Soru: ${kac(durum.soru)}</div>
  <div style="margin:16px 0;padding:14px 16px;background:${R.zemin};border-radius:8px">
    <div style="font-size:13px;color:${R.soluk}">${durum.satirSayisi} satır veri · ${durum.ajanlar.map((a) => kac(a.emoji + ' ' + a.ad)).join(', ')} · ${durum.tur + 1} tur · son uzlaşma <strong style="color:${R.metin}">%${kac(r.uzlasma_skoru)}</strong></div>
    <p style="margin:8px 0 0">${kac(r.yonetici_ozeti)}</p>
  </div>
  ${bolum('🎙️ Münazara nasıl geçti', akis)}
  ${bolum('🏅 Hakemin ajan karnesi', `<table style="width:100%;border-collapse:collapse">${karne}</table>`)}
  ${bolum('✅ Varılan sonuçlar', `<table style="width:100%;border-collapse:collapse">${bulgular}</table>`)}
  ${bolum('⚔️ Hâlâ tartışmalı', tartismali || `<p style="color:${R.soluk}">Tartışmalı nokta kalmadı.</p>`)}
  ${bolum('🎯 Ne yapılmalı', `<ul style="margin:0;padding-left:20px">${aksiyonlar}</ul>`)}
  ${bolum('⚠️ Veri uyarıları', liste(r.veri_uyarilari))}
  <p style="margin-top:32px;color:${R.soluk};font-size:12px">Ajanların tam mesajları veritabanında saklanır (debate_messages, debate_id: ${kac(durum.debateId)}). Hakem: ${kac(durum.hakem.model)}.</p>
</div></body></html>`;

return [{
  json: {
    ...durum,
    epostaKonu: `Münazara raporu: ${r.baslik}`,
    epostaHtml: html,
  },
}];
