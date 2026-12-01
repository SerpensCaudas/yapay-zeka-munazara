// ===== VERİYİ ÖZETLE =====
// Google Sheets'ten gelen satırları ajanların okuyabileceği kompakt bir özete çevirir.
// Ücretsiz modellerin token limitleri düşük olduğu için ham veri yerine istatistik özeti verilir.

function sayiyaCevir(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return isFinite(v) ? v : null;
  let s = String(v).trim().replace(/\s/g, '').replace(/[₺$€%]/g, '');
  if (s === '') return null;
  // Türkçe biçim: 1.234,56  ->  1234.56
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d+,\d+$/.test(s)) s = s.replace(',', '.');
  else s = s.replace(/,/g, '');
  const n = Number(s);
  return isFinite(n) ? n : null;
}

function tarihMi(v) {
  return typeof v === 'string' && /^\d{4}-\d{2}(-\d{2})?/.test(v.trim());
}

function yuvarla(n) {
  if (n === null || n === undefined || !isFinite(n)) return null;
  const m = Math.abs(n);
  return m >= 100 ? Math.round(n) : m >= 1 ? Math.round(n * 100) / 100 : Math.round(n * 10000) / 10000;
}

function fmt(n) {
  const r = yuvarla(n);
  return r === null ? '-' : r.toLocaleString('tr-TR');
}

function sayisalIstatistik(degerler) {
  const d = degerler.slice().sort((a, b) => a - b);
  const n = d.length;
  const top = d.reduce((a, b) => a + b, 0);
  const ort = top / n;
  const medyan = n % 2 ? d[(n - 1) / 2] : (d[n / 2 - 1] + d[n / 2]) / 2;
  const std = Math.sqrt(d.reduce((a, b) => a + (b - ort) ** 2, 0) / n);
  const q = (p) => d[Math.min(n - 1, Math.floor(p * (n - 1)))];
  const q1 = q(0.25), q3 = q(0.75), iqr = q3 - q1;
  const aykiri = d.filter((x) => x < q1 - 3 * iqr || x > q3 + 3 * iqr);
  return { n, min: d[0], max: d[n - 1], ort, medyan, std, top, q1, q3, aykiriSayisi: aykiri.length, aykiriOrnek: aykiri.slice(-3) };
}

function veriOzetiOlustur(satirlar, ayar) {
  const toplamSatir = satirlar.length;
  if (toplamSatir === 0) throw new Error('Google Sheets boş döndü. Sayfa adını ve paylaşım iznini kontrol edin.');

  const kolonlar = [];
  for (const s of satirlar) for (const k of Object.keys(s)) if (!kolonlar.includes(k) && k !== 'row_number') kolonlar.push(k);

  const kolonBilgi = {};
  for (const k of kolonlar) {
    const ham = satirlar.map((s) => s[k]);
    const dolu = ham.filter((v) => v !== null && v !== undefined && String(v).trim() !== '');
    const sayilar = dolu.map(sayiyaCevir).filter((v) => v !== null);
    let tip = 'kategorik';
    if (dolu.length && dolu.every(tarihMi)) tip = 'tarih';
    else if (dolu.length && sayilar.length / dolu.length >= 0.9) tip = 'sayisal';
    kolonBilgi[k] = { tip, eksik: toplamSatir - dolu.length, dolu, sayilar };
  }

  const satirlarOzet = [];
  satirlarOzet.push(`VERİ SETİ: ${toplamSatir} satır, ${kolonlar.length} kolon`);
  satirlarOzet.push('');
  satirlarOzet.push('## Kolonlar');

  for (const k of kolonlar) {
    const b = kolonBilgi[k];
    const eksik = b.eksik ? ` | eksik: ${b.eksik}` : '';
    if (b.tip === 'sayisal') {
      const st = sayisalIstatistik(b.sayilar);
      b.istatistik = st;
      let satir = `- ${k} (sayısal${eksik}): min ${fmt(st.min)}, Q1 ${fmt(st.q1)}, medyan ${fmt(st.medyan)}, ortalama ${fmt(st.ort)}, Q3 ${fmt(st.q3)}, max ${fmt(st.max)}, std ${fmt(st.std)}, toplam ${fmt(st.top)}`;
      if (st.aykiriSayisi) satir += ` | AŞIRI AYKIRI DEĞER: ${st.aykiriSayisi} adet (ör. ${st.aykiriOrnek.map(fmt).join(', ')})`;
      satirlarOzet.push(satir);
    } else if (b.tip === 'tarih') {
      const t = b.dolu.map((v) => String(v).trim()).sort();
      satirlarOzet.push(`- ${k} (tarih${eksik}): ${t[0]} → ${t[t.length - 1]}, ${new Set(t).size} farklı değer`);
    } else {
      const say = {};
      for (const v of b.dolu) { const s = String(v).trim(); say[s] = (say[s] || 0) + 1; }
      const sirali = Object.entries(say).sort((a, b) => b[1] - a[1]);
      b.benzersiz = sirali.length;
      satirlarOzet.push(`- ${k} (kategorik${eksik}): ${sirali.length} farklı değer. En sık: ${sirali.slice(0, 10).map(([v, c]) => `${v} (${c})`).join(', ')}`);
    }
  }

  const sayisalKolonlar = kolonlar.filter((k) => kolonBilgi[k].tip === 'sayisal');
  const gruplamaKolonlari = kolonlar.filter((k) =>
    (kolonBilgi[k].tip === 'kategorik' && kolonBilgi[k].benzersiz <= 15) ||
    (kolonBilgi[k].tip === 'tarih' && new Set(kolonBilgi[k].dolu.map((v) => String(v).slice(0, 7))).size <= 24));

  // Grup bazında kırılımlar: her gruplama kolonu x her sayısal kolon (toplam ve ortalama)
  if (sayisalKolonlar.length && gruplamaKolonlari.length) {
    satirlarOzet.push('');
    satirlarOzet.push('## Kırılımlar (toplam / ortalama)');
    for (const g of gruplamaKolonlari) {
      const tarihGrubu = kolonBilgi[g].tip === 'tarih';
      const gruplar = {};
      for (const s of satirlar) {
        let anahtar = s[g];
        if (anahtar === null || anahtar === undefined || String(anahtar).trim() === '') continue;
        anahtar = tarihGrubu ? String(anahtar).trim().slice(0, 7) : String(anahtar).trim();
        (gruplar[anahtar] = gruplar[anahtar] || []).push(s);
      }
      const anahtarlar = Object.keys(gruplar).sort();
      satirlarOzet.push(`### ${g}${tarihGrubu ? ' (aylık)' : ''} bazında`);
      satirlarOzet.push(`| ${g} | n | ${sayisalKolonlar.map((k) => `${k} top / ort`).join(' | ')} |`);
      for (const a of anahtarlar) {
        const hucreler = sayisalKolonlar.map((k) => {
          const d = gruplar[a].map((s) => sayiyaCevir(s[k])).filter((v) => v !== null);
          if (!d.length) return '-';
          const t = d.reduce((x, y) => x + y, 0);
          return `${fmt(t)} / ${fmt(t / d.length)}`;
        });
        satirlarOzet.push(`| ${a} | ${gruplar[a].length} | ${hucreler.join(' | ')} |`);
      }
    }
  }

  // Sayısal kolonlar arası korelasyonlar (|r| >= 0.3 olanlar)
  if (sayisalKolonlar.length >= 2) {
    const korelasyonlar = [];
    for (let i = 0; i < sayisalKolonlar.length; i++) {
      for (let j = i + 1; j < sayisalKolonlar.length; j++) {
        const a = sayisalKolonlar[i], b = sayisalKolonlar[j];
        const ciftler = satirlar.map((s) => [sayiyaCevir(s[a]), sayiyaCevir(s[b])]).filter(([x, y]) => x !== null && y !== null);
        if (ciftler.length < 5) continue;
        const mx = ciftler.reduce((t, c) => t + c[0], 0) / ciftler.length;
        const my = ciftler.reduce((t, c) => t + c[1], 0) / ciftler.length;
        let sxy = 0, sxx = 0, syy = 0;
        for (const [x, y] of ciftler) { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; syy += (y - my) ** 2; }
        const r = sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0;
        if (Math.abs(r) >= 0.3) korelasyonlar.push(`${a} ↔ ${b}: r = ${r.toFixed(2)} (n=${ciftler.length})`);
      }
    }
    satirlarOzet.push('');
    satirlarOzet.push('## Pearson korelasyonları (|r| ≥ 0,30)');
    satirlarOzet.push(korelasyonlar.length ? korelasyonlar.map((x) => '- ' + x).join('\n') : '- Belirgin korelasyon yok');
  }

  // Örnek satırlar
  const ornekSayisi = Math.min(10, toplamSatir);
  satirlarOzet.push('');
  satirlarOzet.push(`## İlk ${ornekSayisi} satır`);
  satirlarOzet.push(csvYap(kolonlar, satirlar.slice(0, ornekSayisi)));

  const hamVeriCsv = toplamSatir <= ayar.hamVeriSatirLimiti ? csvYap(kolonlar, satirlar) : null;

  return { veriOzeti: satirlarOzet.join('\n'), hamVeriCsv, satirSayisi: toplamSatir, kolonlar };
}

function csvYap(kolonlar, satirlar) {
  const kac = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return [kolonlar.join(','), ...satirlar.map((s) => kolonlar.map((k) => kac(s[k])).join(','))].join('\n');
}

// --- n8n giriş noktası ---
const ayar = $('Ayarlar').first().json;
const satirlar = $input.all().map((i) => i.json);
const ozet = veriOzetiOlustur(satirlar, { hamVeriSatirLimiti: Number(ayar.hamVeriSatirLimiti) || 0 });

const debateId = 'mnz-' + new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14) + '-' + Math.random().toString(36).slice(2, 6);

return [{
  json: {
    debateId,
    soru: ayar.soru,
    sheetUrl: ayar.sheetUrl,
    maxTur: Number(ayar.maxTur) || 3,
    uzlasmaEsigi: Number(ayar.uzlasmaEsigi) || 80,
    eposta: ayar.eposta,
    gonderen: ayar.gonderen,
    ...ozet,
    tur: -1,          // tamamlanan son tur (-1 = henüz başlamadı)
    mesajlar: [],     // tüm tartışma kaydı
    hakemNotlari: [], // hakemin her tur sonundaki değerlendirmeleri
  },
}];
