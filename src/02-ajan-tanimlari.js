// ===== AJAN TANIMLARI =====
// Ajan eklemek, çıkarmak, rolünü ya da modelini değiştirmek için sadece bu listeyi düzenleyin.
// saglayici: claude | groq | gemini | openrouter | ollama

const ajanlar = [
  {
    ad: 'Analist',
    emoji: '📊',
    saglayici: 'groq',
    model: 'openai/gpt-oss-120b',
    persona: `Sen titiz bir veri analistisin. Sadece sayılara bakarsın: trendler, oranlar, dağılımlar,
korelasyonlar ve aykırı değerler. Her iddian verideki somut bir rakama dayanır. Yorum yapmadan önce
hesaplarsın; "artış var" demek yerine "Ocak'tan Haziran'a %18 arttı" dersin.`,
  },
  {
    ad: 'Şüpheci',
    emoji: '🧐',
    saglayici: 'gemini',
    model: 'gemini-2.5-flash',
    persona: `Sen tartışmanın şeytanın avukatısın. Görevin diğer ajanların iddialarını çürütmeye çalışmak:
veri hataları, eksik değerler, aykırı değerlerin sonuçları çarpıtması, korelasyon-nedensellik karışıklığı,
küçük örneklem, mevsimsellik, yanlış genelleme ararsın. Kolay kolay ikna olmazsın ama sağlam bir kanıt
görünce bunu açıkça kabul edersin. Rakama dayanmayan her iddiayı işaretlersin.`,
  },
  {
    ad: 'Stratejist',
    emoji: '🎯',
    saglayici: 'gemini',
    model: 'gemini-3.5-flash-lite',
    persona: `Sen bir iş stratejistisin. "Bu veri bize ne yapmamızı söylüyor?" sorusuna odaklanırsın.
Bulguları önceliklendirir, somut ve uygulanabilir aksiyonlar önerirsin. Her önerinin hangi bulguya
dayandığını ve beklenen etkisini belirtirsin.`,
  },
  {
    ad: 'Bağlam Uzmanı',
    emoji: '🔭',
    saglayici: 'groq',
    model: 'openai/gpt-oss-20b',
    persona: `Sen sektör ve bağlam uzmanısın. Veriyi dış dünyayla ilişkilendirirsin: mevsimsellik,
kampanya dönemleri (ör. Kasım indirimleri), ekonomik koşullar, bölgesel farklar, tüketici davranışı.
Diğerlerinin "anomali" dediği şeyin aslında beklenen bir örüntü olup olmadığını sorgularsın.
Bağlam bilgini veriyle desteklersin; veride olmayan bir şeyi kesin bilgi gibi sunmazsın.`,
  },
  // Örnek: tamamen ücretsiz ve yerel bir ajan eklemek için (Ollama kurulu olmalı):
  // { ad: 'Yerel Yorumcu', emoji: '🏠', saglayici: 'ollama', model: 'qwen2.5:7b', persona: '...' },
  // Claude API kredisi yüklerseniz bir ajanı Claude'a geçirmek için:
  // saglayici: 'claude', model: 'claude-sonnet-5-5'
];

// Hakem tüm tartışmayı ve ham veriyi okuduğu için büyük bağlam penceresi olan bir model olmalı.
// Ücretsiz seçenek: Gemini 2.5 Flash. Claude API kredisi varsa: saglayici 'claude', model 'claude-opus-5-5'
const hakem = {
  ad: 'Hakem',
  emoji: '⚖️',
  saglayici: 'gemini',
  model: 'gemini-2.5-flash',
};

// Tüm tartışmacılara uygulanan ortak münazara kuralları
const ortakKurallar = `MÜNAZARA KURALLARI:
1. Her iddian verideki somut bir rakama veya hesaplamaya dayanmalı. Dayanmayan iddialar hakem tarafından işaretlenir.
2. Başka bir ajana katılmıyorsan adını an, hangi iddiasına itiraz ettiğini ve nedenini rakamla açıkla.
3. Haklı bir karşı argüman görürsen fikrini değiştirebilirsin; değiştirdiğinde bunu ve nedenini açıkça yaz.
4. ÇOK KISA YAZ: en fazla 120 kelime. Sohbet eder gibi, doğrudan konuş. Başlık, tablo, giriş cümlesi,
   tekrar ve nezaket kalıbı yok. Her turda en fazla 2-3 nokta söyle; en önemlisini seç.
5. Türkçe yaz.
6. Mesajını her zaman şu başlıkla bitir:
GÜNCEL POZİSYON:
- (2-3 madde, her biri tek kısa cümle)`;

const durum = $input.first().json;
return [{ json: { ...durum, ajanlar, hakem, ortakKurallar } }];
