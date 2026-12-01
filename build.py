#!/usr/bin/env python3
"""src/ klasöründeki kodlardan n8n'e içe aktarılabilir workflow JSON'unu üretir.

Kullanım:  python3 build.py   ->  workflow/munazara-workflow.json
Kodları src/ içinde düzenleyip bu komutu tekrar çalıştırın, sonra JSON'u n8n'e yeniden aktarın.
"""
import json
import uuid
from pathlib import Path

KOK = Path(__file__).parent
SRC = KOK / "src"
NS = uuid.UUID("6f1c2b1e-9a4d-4c55-8b0a-1d3e5f7a9c21")


def kimlik(ad: str) -> str:
    return str(uuid.uuid5(NS, ad))


def kod(dosya: str, llm: bool = False) -> str:
    metin = (SRC / dosya).read_text(encoding="utf-8")
    if llm:
        metin = (SRC / "llm.js").read_text(encoding="utf-8") + "\n\n" + metin
    return metin


def code_node(ad, dosya, konum, llm=False, not_=None):
    n = {
        "parameters": {"jsCode": kod(dosya, llm)},
        "id": kimlik(ad),
        "name": ad,
        "type": "n8n-nodes-base.code",
        "typeVersion": 2,
        "position": konum,
    }
    if not_:
        n["notes"] = not_
        n["notesInFlow"] = True
    return n


def atama(ad, deger, tip="string"):
    return {"id": kimlik("ayar-" + ad), "name": ad, "value": deger, "type": tip}


def postgres_insert(ad, tablo, konum):
    return {
        "parameters": {
            "operation": "insert",
            "schema": {"__rl": True, "mode": "list", "value": "public"},
            "table": {"__rl": True, "mode": "name", "value": tablo},
            "columns": {
                "mappingMode": "autoMapInputData",
                "value": {},
                "matchingColumns": [],
                "schema": [],
                "attemptToConvertTypes": False,
                "convertFieldsToString": False,
            },
            "options": {},
        },
        "id": kimlik(ad),
        "name": ad,
        "type": "n8n-nodes-base.postgres",
        "typeVersion": 2.5,
        "position": konum,
        # Kayıt başarısız olsa bile münazara devam etsin
        "onError": "continueRegularOutput",
    }


def yapiskan(ad, metin, konum, genislik, yukseklik, renk=None):
    p = {"content": metin, "height": yukseklik, "width": genislik}
    if renk:
        p["color"] = renk
    return {
        "parameters": p,
        "id": kimlik(ad),
        "name": ad,
        "type": "n8n-nodes-base.stickyNote",
        "typeVersion": 1,
        "position": konum,
    }


nodes = [
    yapiskan(
        "Not: Genel",
        "## 🤖 Yapay Zeka Münazara Sistemi\n"
        "1. **Ayarlar** node'unda Google Sheets linkini, soruyu ve e-posta adresini girin.\n"
        "2. **Veriyi Oku**, **Mesajları Kaydet**, **Münazarayı Kaydet** ve **E-posta Gönder** node'larında kimlik bilgisini seçin.\n"
        "3. *Execute workflow* ile başlatın.\n\n"
        "Ajanların rollerini ve modellerini **Ajan Tanımları** node'unda değiştirebilirsiniz.",
        [-80, 20], 560, 220,
    ),
    yapiskan(
        "Not: Döngü",
        "## 🔁 Münazara döngüsü\n"
        "Tur 0'da ajanlar veriyi bağımsız yorumlar. Sonraki turlarda birbirlerinin argümanlarına yanıt verirler.\n"
        "Hakem (Claude Opus 5.5) her turdan sonra uzlaşmayı ölçer. **Uzlaşma ≥ eşik** ya da **azami tur** dolunca döngü biter.",
        [1080, 60], 660, 180, 5,
    ),
    {
        "parameters": {},
        "id": kimlik("Manuel Başlat"),
        "name": "Manuel Başlat",
        "type": "n8n-nodes-base.manualTrigger",
        "typeVersion": 1,
        "position": [0, 340],
    },
    {
        "parameters": {
            "assignments": {
                "assignments": [
                    atama("sheetUrl", "https://docs.google.com/spreadsheets/d/BURAYA_SHEET_ID/edit"),
                    atama("sayfaAdi", "Sayfa1"),
                    atama("soru", "Bu satış verisine göre işin genel durumu nedir? En önemli sorunlar ve fırsatlar neler, önümüzdeki çeyrekte neye öncelik verilmeli?"),
                    atama("maxTur", 3, "number"),
                    atama("uzlasmaEsigi", 80, "number"),
                    atama("hamVeriSatirLimiti", 500, "number"),
                    atama("eposta", "alici@ornek.com"),
                    atama("gonderen", "munazara@ornek.com"),
                ]
            },
            "options": {},
        },
        "id": kimlik("Ayarlar"),
        "name": "Ayarlar",
        "type": "n8n-nodes-base.set",
        "typeVersion": 3.4,
        "position": [220, 340],
    },
    {
        "parameters": {
            "operation": "read",
            "documentId": {"__rl": True, "value": "={{ $json.sheetUrl }}", "mode": "url"},
            "sheetName": {"__rl": True, "value": "={{ $json.sayfaAdi }}", "mode": "name"},
            "options": {},
        },
        "id": kimlik("Veriyi Oku"),
        "name": "Veriyi Oku",
        "type": "n8n-nodes-base.googleSheets",
        "typeVersion": 4.5,
        "position": [440, 340],
    },
    code_node("Veriyi Özetle", "01-veriyi-ozetle.js", [660, 340], not_="İstatistik özeti çıkarır"),
    code_node("Ajan Tanımları", "02-ajan-tanimlari.js", [880, 340], not_="Roller ve modeller burada"),
    code_node("Tartışma Turu", "03-tartisma-turu.js", [1120, 340], llm=True, not_="Tüm ajanlar paralel konuşur"),
    code_node("Hakem: Tur Değerlendirmesi", "04-hakem-tur.js", [1340, 340], llm=True, not_="Claude Opus 5.5"),
    {
        "parameters": {
            "conditions": {
                "options": {"caseSensitive": True, "leftValue": "", "typeValidation": "loose", "version": 2},
                "conditions": [
                    {
                        "id": kimlik("kosul-devam"),
                        "leftValue": "={{ $json.devam }}",
                        "rightValue": "",
                        "operator": {"type": "boolean", "operation": "true", "singleValue": True},
                    }
                ],
                "combinator": "and",
            },
            "looseTypeValidation": True,
            "options": {},
        },
        "id": kimlik("Devam mı?"),
        "name": "Devam mı?",
        "type": "n8n-nodes-base.if",
        "typeVersion": 2.2,
        "position": [1560, 340],
    },
    code_node("Kayıt Satırları", "05-kayit-satirlari.js", [1560, 580]),
    postgres_insert("Mesajları Kaydet", "debate_messages", [1780, 580]),
    code_node("Hakem: Final Rapor", "06-hakem-final.js", [1800, 360], llm=True, not_="Claude Opus 5.5"),
    code_node("E-posta HTML", "07-eposta-html.js", [2020, 360]),
    {
        "parameters": {
            "fromEmail": "={{ $json.gonderen }}",
            "toEmail": "={{ $json.eposta }}",
            "subject": "={{ $json.epostaKonu }}",
            "emailFormat": "html",
            "html": "={{ $json.epostaHtml }}",
            "options": {},
        },
        "id": kimlik("E-posta Gönder"),
        "name": "E-posta Gönder",
        "type": "n8n-nodes-base.emailSend",
        "typeVersion": 2.1,
        "position": [2260, 260],
        "webhookId": kimlik("eposta-webhook"),
    },
    code_node("Münazara Satırı", "08-munazara-satiri.js", [2260, 480]),
    postgres_insert("Münazarayı Kaydet", "debates", [2480, 480]),
]


def bag(*hedefler):
    return [[{"node": h, "type": "main", "index": 0} for h in hedefler]]


connections = {
    "Manuel Başlat": {"main": bag("Ayarlar")},
    "Ayarlar": {"main": bag("Veriyi Oku")},
    "Veriyi Oku": {"main": bag("Veriyi Özetle")},
    "Veriyi Özetle": {"main": bag("Ajan Tanımları")},
    "Ajan Tanımları": {"main": bag("Tartışma Turu")},
    "Tartışma Turu": {"main": bag("Hakem: Tur Değerlendirmesi")},
    "Hakem: Tur Değerlendirmesi": {"main": bag("Devam mı?", "Kayıt Satırları")},
    "Devam mı?": {
        "main": [
            [{"node": "Tartışma Turu", "type": "main", "index": 0}],       # true  -> yeni tur
            [{"node": "Hakem: Final Rapor", "type": "main", "index": 0}],  # false -> final rapor
        ]
    },
    "Kayıt Satırları": {"main": bag("Mesajları Kaydet")},
    "Hakem: Final Rapor": {"main": bag("E-posta HTML")},
    "E-posta HTML": {"main": bag("E-posta Gönder", "Münazara Satırı")},
    "Münazara Satırı": {"main": bag("Münazarayı Kaydet")},
}

workflow = {
    "name": "Yapay Zeka Münazara Sistemi",
    "nodes": nodes,
    "connections": connections,
    "settings": {"executionOrder": "v1"},
    "pinData": {},
}

cikti = KOK / "workflow" / "munazara-workflow.json"
cikti.parent.mkdir(exist_ok=True)
cikti.write_text(json.dumps(workflow, ensure_ascii=False, indent=2), encoding="utf-8")
print(f"Yazıldı: {cikti.relative_to(KOK)}  ({len(nodes)} node)")
