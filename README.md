# 🤖 Yapay Zeka Münazara Sistemi (n8n)

Google Sheets'teki bir veri setini 4 yapay zeka ajanına verir. Ajanlar veriyi önce bağımsız olarak yorumlar, sonra birkaç tur boyunca birbirleriyle tartışır. Hakem olan Claude Opus 5.5 her turdan sonra uzlaşmayı ölçer, sonunda bir final rapor yazar ve raporu e-postayla gönderir. Tüm tartışma PostgreSQL'e kaydedilir.

```
Manuel Başlat → Ayarlar → Veriyi Oku (Sheets) → Veriyi Özetle → Ajan Tanımları
      ┌──────────────────────────────────────────────────────────────┘
      ▼
  Tartışma Turu ──► Hakem: Tur Değerlendirmesi ──► Devam mı? ──evet──┐
      ▲                       │                       │              │
      └───────────────────────┼───────────────────────┼──────────────┘
                              ▼                       │ hayır
                   Kayıt Satırları → Postgres         ▼
                                           Hakem: Final Rapor → E-posta HTML → E-posta Gönder
                                                                          └──► Postgres
```

## Ajanlar

| Ajan | Görev | Model | Ücret |
|---|---|---|---|
| 📊 Analist | Trend, oran, aykırı değer | Groq · GPT-OSS 120B | Ücretsiz |
| 🧐 Şüpheci | İddiaları çürütmeye çalışır, veri hatası arar | Google Gemini 2.5 Flash | Ücretsiz |
| 🎯 Stratejist | Aksiyon önerir | Google Gemini 3.5 Flash-Lite | Ücretsiz |
| 🔭 Bağlam Uzmanı | Mevsimsellik, sektör bağlamı | Groq · GPT-OSS 20B | Ücretsiz |
| ⚖️ Hakem | Turları yönetir, final raporu yazar | Google Gemini 2.5 Flash | Ücretsiz |

Varsayılan kurulum tamamen ücretsizdir; sadece Gemini ve Groq anahtarları gerekir. Claude API kredisi yüklerseniz hakemi `claude-opus-5-5`, ajanları `claude-sonnet-5-5` yaparak kaliteyi artırabilirsiniz (Claude Pro aboneliği API kredisi içermez).

Roller ve modeller **Ajan Tanımları** node'unda tek bir listede durur. Ajan eklemek, silmek ya da modelini değiştirmek için sadece o listeyi düzenlemeniz yeterli. Tamamen yerel ve ücretsiz bir ajan için Ollama, ek ücretsiz modeller için OpenRouter da desteklenir.

## Münazara kuralları

- **Tur 0:** Her ajan veriyi diğerlerini görmeden yorumlar.
- **Tur 1+:** Her ajan diğerlerinin son mesajlarını ve hakemin notlarını okur. Katılmadığı iddiaya ajan adıyla ve rakamla itiraz eder.
- **Hakem:** Her turdan sonra uzlaşmayı 0-100 arasında puanlar ve veriye dayanmayan iddiaları işaretler. Bir sonraki turun odağını da o belirler.
- **Bitiş:** En az bir münazara turu yapılır. Uzlaşma eşiği (varsayılan %80) aşılınca ya da azami tur sayısı (varsayılan 3) dolunca münazara biter.
- **Hata toleransı:** Ücretsiz bir model hata verirse o ajan o turu atlar ve münazara devam eder. Hız limitlerinde (429) sistem önce bekler, sonra tekrar dener.

---

## Kurulum

### 1. Docker'ı kurun
[Docker Desktop](https://www.docker.com/products/docker-desktop/) kurulu ve açık olmalı.

### 2. API anahtarlarını alın

| Anahtar | Nereden | Ücret |
|---|---|---|
| `ANTHROPIC_API_KEY` | https://platform.claude.com → API Keys | İsteğe bağlı, ücretli (kredi yüklemeniz gerekir) |
| `GEMINI_API_KEY` | https://aistudio.google.com/apikey | Ücretsiz |
| `GROQ_API_KEY` | https://console.groq.com/keys | Ücretsiz |

### 3. `.env` dosyasını hazırlayın
```bash
cp .env.example .env
```
```bash
openssl rand -hex 32
```
Çıkan değeri `.env` içindeki `N8N_ENCRYPTION_KEY` satırına yazın. Ardından şifreyi ve API anahtarlarını doldurun.

### 4. Sistemi başlatın
```bash
docker compose up -d
```
http://localhost:5678 adresini açın ve n8n yönetici hesabınızı oluşturun.

### 5. Workflow'u içe aktarın
n8n'de **Workflows → sağ üstteki ⋯ → Import from File** yolunu izleyip `workflow/munazara-workflow.json` dosyasını seçin.

### 6. Kimlik bilgilerini tanımlayın (n8n → Credentials)

**Postgres** (*Mesajları Kaydet* ve *Münazarayı Kaydet* node'ları)
- Host: `postgres` · Database: `munazara` · Port: `5432`
- User / Password: `.env` dosyasındaki `POSTGRES_USER` / `POSTGRES_PASSWORD`
- SSL: `disable`

**Google Sheets OAuth2** (*Veriyi Oku* node'u)
1. [Google Cloud Console](https://console.cloud.google.com/)'da bir proje açın. **Google Sheets API** ve **Google Drive API**'yi etkinleştirin.
2. *APIs & Services → Credentials → Create OAuth client ID → Web application* yolunu izleyin.
3. *Authorized redirect URI* alanına n8n'in gösterdiği adresi yazın: `http://localhost:5678/rest/oauth2-credential/callback`
4. Client ID ve Secret'ı n8n'e girin, ardından **Sign in with Google** düğmesine basın.
   - Uygulama "Testing" modundaysa kendi Google hesabınızı *Test users* listesine ekleyin.

**SMTP** (*E-posta Gönder* node'u). Gmail için:
- Host: `smtp.gmail.com` · Port: `465` · SSL/TLS: açık
- User: Gmail adresiniz
- Password: Gmail **uygulama şifresi** (Google Hesabı → Güvenlik → 2 Adımlı Doğrulama → Uygulama şifreleri). Normal Gmail şifreniz burada çalışmaz.

Kimlik bilgilerini oluşturduktan sonra ilgili 4 node'u açıp her birinde doğru kimlik bilgisini seçin.

### 7. Veriyi Google Sheets'e yükleyin
1. Yeni bir Google E-Tablo açın: **Dosya → İçe aktar → Yükle** ile `ornek-veri/satis-verisi-2025.csv` dosyasını seçin. Kendi verinizi de kullanabilirsiniz; ilk satır kolon başlıkları olmalı.
2. Tablonun linkini kopyalayın.

### 8. Ayarları girin ve çalıştırın
**Ayarlar** node'unu açıp şunları doldurun:

| Alan | Açıklama |
|---|---|
| `sheetUrl` | Google Sheets linki |
| `sayfaAdi` | Sayfa sekmesinin adı (Türkçe arayüzde `Sayfa1`, İngilizcede `Sheet1`) |
| `soru` | Ajanların cevaplamaya çalışacağı analiz sorusu |
| `maxTur` | Azami münazara turu (varsayılan 3) |
| `uzlasmaEsigi` | Bu uzlaşma yüzdesine ulaşılınca erken biter (varsayılan 80) |
| `hamVeriSatirLimiti` | Veri bu kadar satır veya daha azsa ham verinin tamamı Claude ajanlarına ve hakeme verilir. 0 yaparsanız sadece özet verilir. |
| `eposta` / `gonderen` | Alıcı ve gönderen adresi |

Son olarak **Execute workflow**'a basın. Bir münazara genellikle 3-10 dakika sürer.

---

## Örnek veri seti hakkında

`ornek-veri/satis-verisi-2025.csv`: 2025 yılına ait aylık bir e-ticaret satış verisi. 240 satırdan oluşuyor (5 bölge × 4 kategori × 12 ay). Ajanların bulup tartışması için içine bilerek bazı örüntüler gizlendi:
- Ege'de elektronik satışları Temmuz'dan itibaren çöküyor.
- Kasım indirimleri ciroyu patlatıyor ama iadeler de artıyor.
- Kozmetik istikrarlı büyüyor.
- Pazarlama harcaması ile ciro arasındaki korelasyon büyük ölçüde Kasım etkisinden kaynaklanıyor (yanıltıcı korelasyon).
- Bir satırda ciro 10 kat yanlış girilmiş.
- Bazı satırlarda müşteri puanı eksik.

İyi bir münazarada Şüpheci'nin veri hatasını ve yanıltıcı korelasyonu yakalaması beklenir.

## Maliyet
- **Gemini ve Groq:** Ücretsiz katmanda kalır. Günlük limitleri var; günde birkaç münazara için yeterli.
- **Claude:** 240 satırlık örnek veride, ham veri açıkken bir münazaranın maliyeti kabaca **1-2 $** tutar.
  - Maliyeti düşürmek için `hamVeriSatirLimiti`'ni 0 yapın.
  - Şüpheci dışındaki Claude ajanını ücretsiz bir modele de geçirebilirsiniz.
- **Ret yedeklemesi:** Claude çağrılarında API'nin yedek model özelliği (`fallbacks: "default"`) açık. Claude'un güvenlik filtresi bir isteği nadiren reddederse, istek aynı çağrı içinde uygun bir yedek modelle tekrar denenir. İstemezseniz `src/llm.js` içindeki `fallbacks` satırını ve `anthropic-beta` başlığını silin.

## Kodu düzenlemek
Code node'larının kaynakları `src/` klasöründe:
- `src/02-ajan-tanimlari.js` – Roller, modeller, münazara kuralları
- `src/03-tartisma-turu.js` – Ajanlara giden mesajlar
- `src/04-hakem-tur.js`, `src/06-hakem-final.js` – Hakem promptları ve rapor yapısı
- `src/llm.js` – Tüm sağlayıcılar için ortak API çağrısı ve tekrar deneme mantığı

Küçük değişiklikleri doğrudan n8n arayüzünde yapabilirsiniz. Daha büyük değişikliklerde `src/` içindeki dosyayı düzenleyin, aşağıdaki komutu çalıştırın ve oluşan JSON'u yeniden içe aktarın:
```bash
python3 build.py
```

## Kayıtları görmek
```bash
docker compose exec postgres psql -U munazara -d munazara -c "SELECT debate_id, tur_sayisi, uzlasma_skoru, olusturma FROM debates ORDER BY olusturma DESC;"
```
Kullanıcı adınızı değiştirdiyseniz komuttaki `munazara` yerine `.env`'deki `POSTGRES_USER` değerini yazın.

## Sorun giderme

| Belirti | Çözüm |
|---|---|
| `ANTHROPIC_API_KEY tanımlı değil` ya da `$env` erişim hatası | `.env`'yi doldurduktan sonra `docker compose up -d` komutunu tekrar çalıştırın. `N8N_BLOCK_ENV_ACCESS_IN_NODE=false` olmalı. |
| Bir ajan `HTTP 400 ... model` hatası veriyor | Ücretsiz sağlayıcılar model adlarını zaman zaman değiştirir. Güncel adı sağlayıcının sitesinden bulup **Ajan Tanımları**'nda düzeltin. |
| `HTTP 429` | Ücretsiz katmanın hız limitine takıldınız. Sistem bekleyip 3 kez tekrar dener, sonra o ajanı o tur için atlar. |
| Code node zaman aşımı | `docker-compose.yml` içindeki `N8N_RUNNERS_TASK_TIMEOUT` değerini artırın. |
| Postgres "column does not exist" | Veritabanı ilk açılışta oluşmamış olabilir. Tabloları elle oluşturmak için: `docker compose exec -T postgres psql -U munazara -d postgres < db/init.sql` |
| Sheets boş geliyor | `sayfaAdi`'nın sekme adıyla birebir aynı olduğundan emin olun. |
