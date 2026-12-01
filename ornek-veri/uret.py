#!/usr/bin/env python3
"""Münazarayı test etmek için örnek bir e-ticaret satış veri seti üretir (Google Sheets'e yüklenir).

Veriye bilerek gizlenmiş örüntüler var; ajanların bunları bulup tartışması beklenir:
  1. Ege bölgesinde Elektronik cirosu Temmuz'dan itibaren sert düşüyor.
  2. Kasım'da (indirim dönemi) ciro patlıyor ama indirim oranı ve iadeler de artıyor.
  3. Kozmetik yıl boyunca istikrarlı büyüyor.
  4. Pazarlama harcaması ile ciro korele, ama bunun büyük kısmı Kasım etkisi (yanıltıcı korelasyon).
  5. Bir satırda veri giriş hatası var (ciro 10 kat fazla girilmiş).
  6. Bazı satırlarda müşteri puanı eksik.
"""
import csv
import random
from pathlib import Path

random.seed(42)

bolgeler = {"Marmara": 1.8, "Ege": 1.0, "İç Anadolu": 1.1, "Akdeniz": 0.9, "Karadeniz": 0.6}
kategoriler = {"Elektronik": 4200, "Giyim": 950, "Ev & Yaşam": 1300, "Kozmetik": 480}
temel_siparis = {"Elektronik": 180, "Giyim": 520, "Ev & Yaşam": 300, "Kozmetik": 640}
mevsim = {1: 0.85, 2: 0.8, 3: 0.95, 4: 1.0, 5: 1.05, 6: 1.0, 7: 0.95, 8: 0.95, 9: 1.0, 10: 1.05, 11: 1.75, 12: 1.3}

satirlar = []
for ay in range(1, 13):
    for bolge, b_kat in bolgeler.items():
        for kat, sepet in kategoriler.items():
            carpan = mevsim[ay] * b_kat
            if kat == "Kozmetik":
                carpan *= 1 + 0.045 * (ay - 1)            # istikrarlı büyüme
            if kat == "Elektronik" and bolge == "Ege" and ay >= 7:
                carpan *= 0.55 - 0.04 * (ay - 7)          # Ege elektronik çöküşü
            if kat == "Giyim" and ay in (6, 7, 8):
                carpan *= 1.15                            # yaz sezonu

            siparis = max(5, round(temel_siparis[kat] * carpan * random.uniform(0.9, 1.1)))
            indirim = 0.08 + random.uniform(-0.03, 0.03)
            if ay == 11:
                indirim += 0.17
            elif ay == 12:
                indirim += 0.06
            ort_sepet = sepet * random.uniform(0.92, 1.08) * (1 - indirim * 0.5)
            ciro = round(siparis * ort_sepet)

            iade_orani = 0.04 + (0.05 if kat == "Giyim" else 0) + (0.035 if ay == 11 else 0) + random.uniform(-0.01, 0.01)
            iade = round(siparis * iade_orani)

            pazarlama = round(ciro * random.uniform(0.06, 0.09) * (1.6 if ay == 11 else 1.0))
            puan = round(min(5, max(1, 4.3 - (0.4 if ay == 11 else 0) - (0.5 if (bolge == "Ege" and kat == "Elektronik" and ay >= 7) else 0) + random.uniform(-0.25, 0.25))), 1)

            satirlar.append({
                "tarih": f"2025-{ay:02d}-01",
                "bolge": bolge,
                "kategori": kat,
                "siparis_sayisi": siparis,
                "ciro_tl": ciro,
                "indirim_orani": round(indirim, 3),
                "iade_sayisi": iade,
                "pazarlama_harcamasi_tl": pazarlama,
                "musteri_puani": puan,
            })

# Veri giriş hatası: bir satırın cirosu 10 kat
hatali = next(s for s in satirlar if s["tarih"] == "2025-04-01" and s["bolge"] == "Karadeniz" and s["kategori"] == "Ev & Yaşam")
hatali["ciro_tl"] *= 10

# Eksik müşteri puanları
for s in random.sample(satirlar, 9):
    s["musteri_puani"] = ""

cikti = Path(__file__).parent / "satis-verisi-2025.csv"
with cikti.open("w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=list(satirlar[0].keys()))
    w.writeheader()
    w.writerows(satirlar)
print(f"Yazıldı: {cikti.name}  ({len(satirlar)} satır)")
