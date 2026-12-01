// ===== ORTAK: Yapay zeka çağrı yardımcısı (build.py bu bloğu LLM çağıran her Code node'a ekler) =====
// Desteklenen sağlayıcılar:
//   claude      -> Anthropic Messages API (ücretli; hakem ve 2 tartışmacı)
//   groq        -> Groq, OpenAI uyumlu (ücretsiz katman)
//   gemini      -> Google Gemini, OpenAI uyumlu uç nokta (ücretsiz katman)
//   openrouter  -> OpenRouter ":free" modelleri (ücretsiz)
//   ollama      -> Mac'te yerel Ollama (ücretsiz)

const SAGLAYICILAR = {
  groq:       { url: 'https://api.groq.com/openai/v1/chat/completions', anahtar: 'GROQ_API_KEY' },
  gemini:     { url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', anahtar: 'GEMINI_API_KEY' },
  openrouter: { url: 'https://openrouter.ai/api/v1/chat/completions', anahtar: 'OPENROUTER_API_KEY' },
  ollama:     { url: null, anahtar: null },
};

function ortamDegiskeni(ad) {
  try { return $env[ad]; } catch (e) { return undefined; }
}

function bekle(ms) { return new Promise((r) => setTimeout(r, ms)); }

// n8n'in HTTP yardımcısı (Code node'un en üst seviyesinde "this.helpers" olarak gelir)
const helpersRef = (typeof this !== 'undefined' && this && this.helpers)
  ? this.helpers
  : (typeof helpers !== 'undefined' ? helpers : null);

async function httpPost(url, headers, body) {
  if (!helpersRef) throw new Error('n8n HTTP yardımcısı bulunamadı (this.helpers)');
  return await helpersRef.httpRequest({
    method: 'POST', url, headers, body, json: true,
    timeout: 300000, returnFullResponse: true, ignoreHttpStatusErrors: true,
  });
}

// opts: { saglayici, model, sistem, kullanici, maxToken, efor, jsonSema }
async function llmCagir(opts) {
  const { saglayici, model, sistem, kullanici } = opts;
  let url, headers, body;

  if (saglayici === 'claude') {
    const key = ortamDegiskeni('ANTHROPIC_API_KEY');
    if (!key) throw new Error('ANTHROPIC_API_KEY tanımlı değil (.env dosyasını kontrol edin)');
    url = 'https://api.anthropic.com/v1/messages';
    headers = {
      'x-api-key': key,
      'anthropic-version': '2026-10-21',
      // Güvenlik sınıflandırıcısı bir isteği reddederse API aynı isteği uygun bir modelle tekrar dener
      'anthropic-beta': 'server-side-fallback-2026-07-01',
      'content-type': 'application/json',
    };
    body = {
      model,
      // Akışsız (non-streaming) isteklerde zaman aşımına düşmemek için en fazla 16000
      max_tokens: Math.min(opts.maxToken || 16000, 16000),
      system: sistem,
      messages: [{ role: 'user', content: kullanici }],
      fallbacks: 'default',
      output_config: { effort: opts.efor || 'medium' },
    };
    if (opts.jsonSema) body.output_config.format = { type: 'json_schema', schema: opts.jsonSema };
  } else {
    const s = SAGLAYICILAR[saglayici];
    if (!s) throw new Error('Bilinmeyen sağlayıcı: ' + saglayici);
    url = saglayici === 'ollama'
      ? (ortamDegiskeni('OLLAMA_BASE_URL') || 'http://host.docker.internal:11434/v1') + '/chat/completions'
      : s.url;
    headers = { 'content-type': 'application/json' };
    if (s.anahtar) {
      const key = ortamDegiskeni(s.anahtar);
      if (!key) throw new Error(s.anahtar + ' tanımlı değil (.env dosyasını kontrol edin)');
      headers.authorization = 'Bearer ' + key;
    }
    let sistemMetni = sistem;
    if (opts.jsonSema) {
      sistemMetni += '\n\nYANIT BİÇİMİ: Yanıtını yalnızca aşağıdaki JSON şemasına uyan geçerli bir JSON nesnesi olarak ver. '
        + 'JSON dışında hiçbir metin, açıklama veya kod bloğu yazma.\n' + JSON.stringify(opts.jsonSema);
    }
    body = {
      model,
      max_tokens: opts.maxToken || 4000,
      messages: [{ role: 'system', content: sistemMetni }, { role: 'user', content: kullanici }],
    };
    // Düşünme (reasoning) ayarları: düşünme token'ları max_tokens'a dahil olduğu için cevap kesilmesin diye sınırlanır
    if (saglayici === 'gemini') {
      body.reasoning_effort = opts.efor === 'high' ? 'medium' : 'low';
    } else if (saglayici === 'groq' && /gpt-oss/.test(model)) {
      body.reasoning_effort = opts.efor === 'high' ? 'medium' : 'low';
    } else if (saglayici === 'groq' && /qwen/.test(model)) {
      body.reasoning_format = 'hidden';
    }
    if (opts.jsonSema) {
      body.response_format = saglayici === 'gemini'
        ? { type: 'json_schema', json_schema: { name: 'cikti', schema: opts.jsonSema } }
        : { type: 'json_object' };
    }
  }

  // Ücretsiz katmanlarda hız limiti (429) sık görülür -> bekleyip tekrar dene
  const beklemeler = [10000, 30000, 65000];
  let sonHata = '';
  for (let deneme = 0; deneme <= beklemeler.length; deneme++) {
    let yanit;
    try {
      yanit = await httpPost(url, headers, body);
    } catch (e) {
      sonHata = 'Bağlantı hatası: ' + e.message;
      if (deneme < beklemeler.length) { await bekle(beklemeler[deneme]); continue; }
      break;
    }
    const kod = yanit.statusCode;
    const veri = typeof yanit.body === 'string' ? guvenliJson(yanit.body) : yanit.body;
    if (kod >= 200 && kod < 300) return yanitMetni(saglayici, veri);
    sonHata = `HTTP ${kod}: ${JSON.stringify(veri).slice(0, 400)}`;
    const tekrarDenenir = kod === 429 || kod === 408 || kod === 529 || kod >= 500;
    if (!tekrarDenenir || deneme >= beklemeler.length) break;
    await bekle(beklemeler[deneme]);
  }
  throw new Error(`${saglayici}/${model} çağrısı başarısız. ${sonHata}`);
}

function guvenliJson(s) { try { return JSON.parse(s); } catch (e) { return { ham: s }; } }

function yanitMetni(saglayici, veri) {
  if (saglayici === 'claude') {
    if (veri.stop_reason === 'refusal') {
      const kat = veri.stop_details && veri.stop_details.category;
      throw new Error('Claude isteği reddetti' + (kat ? ` (kategori: ${kat})` : ''));
    }
    const metin = (veri.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
    if (!metin) throw new Error('Claude boş yanıt döndü (stop_reason: ' + veri.stop_reason + ')');
    if (veri.stop_reason === 'max_tokens') return metin + '\n[Yanıt uzunluk sınırında kesildi]';
    return metin;
  }
  const secim = veri.choices && veri.choices[0];
  const metin = secim && secim.message && secim.message.content;
  if (!metin) throw new Error('Boş yanıt: ' + JSON.stringify(veri).slice(0, 300));
  // Bazı modeller <think>...</think> bölümü ekler; tartışmaya sadece cevabı al
  return String(metin).replace(/<think>[\s\S]*?<\/think>/g, '').trim();
}

// Modelin JSON çıktısını güvenle ayrıştır (kod bloğu içinde gelse bile)
function jsonAyikla(metin) {
  const t = String(metin).trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try { return JSON.parse(t); } catch (e) {}
  const bas = t.indexOf('{'), son = t.lastIndexOf('}');
  if (bas >= 0 && son > bas) return JSON.parse(t.slice(bas, son + 1));
  throw new Error('JSON ayrıştırılamadı: ' + t.slice(0, 200));
}
// ===== ORTAK BLOK SONU =====
