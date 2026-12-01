-- Münazara kayıtları için ayrı bir veritabanı (n8n'in kendi verisinden ayrı tutulur)
CREATE DATABASE munazara;

\connect munazara

-- Her mesaj: tartışmacıların konuşmaları ve hakemin tur değerlendirmeleri
CREATE TABLE IF NOT EXISTS debate_messages (
    id           BIGSERIAL PRIMARY KEY,
    debate_id    TEXT        NOT NULL,
    tur          INTEGER     NOT NULL,
    ajan         TEXT        NOT NULL,
    rol          TEXT,
    saglayici    TEXT,
    model        TEXT,
    icerik       TEXT        NOT NULL,
    hata         BOOLEAN     NOT NULL DEFAULT FALSE,
    olusturma    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS debate_messages_debate_idx ON debate_messages (debate_id, tur);

-- Her münazaranın özeti ve final raporu
CREATE TABLE IF NOT EXISTS debates (
    debate_id      TEXT PRIMARY KEY,
    soru           TEXT,
    sheet_url      TEXT,
    satir_sayisi   INTEGER,
    tur_sayisi     INTEGER,
    uzlasma_skoru  INTEGER,
    rapor_json     JSONB,
    rapor_html     TEXT,
    olusturma      TIMESTAMPTZ NOT NULL DEFAULT now()
);
