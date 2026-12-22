/**
 * Loads the course data the directorates sent (December 2026, from the requirements doc) and,
 * unless SEED_DEMO=false, demo users and sample applications so every screen has something to show.
 *
 * Run with: pnpm db:seed   (wipes and rebuilds ./data/app.db)
 */
import { migrate } from "drizzle-orm/libsql/migrator";
import { eq } from "drizzle-orm";
import { db, schema } from "../src/db";
import { hashPassword } from "../src/server/password";
import { DEMO_PASSWORD } from "../src/server/demo";
import { tcknFromPrefix } from "../src/domain/tckn";
import { SMS_TEMPLATE_DEFAULTS } from "../src/server/sms";
import { DEFAULT_CATEGORIES as CATEGORIES } from "../src/domain/categories";
import { createApplication, enrollApplication } from "../src/server/enrollment";
import type { GenderRule } from "../src/db/schema";

const DEMO = process.env.SEED_DEMO !== "false";

// ---- Source data: a fictional municipality shaped like a real one ------------------------------

const MERKEZLER = `kod,ad,mudurluk,acik_saatler,not
PAPATYA,Papatya Kadın Merkezi,KADIN,,
CINAR,Çınar Kadın Yaşam Merkezi,KADIN,,
MERKEZKUT,Merkez Halk Kütüphanesi,KULTUR,Her gün 08.00-18.00,kadın ve erkek ayrı grup
MEYDAN,Meydan Kültür Merkezi,KULTUR,Pazar hariç her gün 08.00-17.00,
YESILVADI,Yeşilvadi Kütüphanesi,KULTUR,Her gün 08.00-16.30,yaş sınırı yok; kadın ve erkek ayrı grup
CICEKLI,Çiçekli Kütüphanesi,KULTUR,Her gün 08.00-16.30,yaş sınırı yok; kadın ve erkek ayrı grup
GULBAHAR,Gülbahar Kütüphanesi,KULTUR,Her gün 08.00-16.30,yaş sınırı yok; kadın ve erkek ayrı grup
COCUKEVI,Çocuk Evi,,,`;

const GRUPLAR = `mudurluk,merkez,kurs,kategori,gunler,baslangic,bitis,yas_min,yas_max,cinsiyet,egitmen,not
GENCLIK,,Basketbol,Spor,,,,7,14,,Deniz,haftada 4 gün
GENCLIK,,Futbol,Spor,,,,7,14,,Emre; Kerem; Songül,haftada 4 gün
GENCLIK,,Satranç,Akıl oyunları,,,,7,14,,Elif,haftada 4 gün
GENCLIK,,Akıl-Zeka,Akıl oyunları,,,,6,10,,Elif,haftada 2 gün
GENCLIK,,Voleybol,Spor,,,,7,14,,Tolga,haftada 4 gün
GENCLIK,,Tekvando,Spor,,,,7,14,,Gizem,haftada 4 gün
GENCLIK,,Jimnastik,Spor,,,,6,12,,Sibel,haftada 4 gün
GENCLIK,,Step-Aerobik,Spor,,,,,,K,Ebru; Merve,haftada 6 gün; yaş belirtilmemiş
GENCLIK,,İngilizce,Dil,,,,7,14,,Rojbin,haftada 4 gün
GENCLIK,,Marangoz Atölyesi,Atölye,,,,6,12,,Hakan,haftada 2 gün
GENCLIK,,Dikkat Atölyesi,Atölye,,,,6,12,,Serkan,haftada 2 gün
GENCLIK,,Kürtçe,Dil,,,,,,,Baran,haftada 4 gün; kadınlar ve çocuklar
GENCLIK,,Masa Tenisi,Spor,,,,7,14,,Kerem,haftada 2 gün
GENCLIK,,Kort Tenisi,Spor,,,,18,,,Emre,haftada 2 gün; yetişkinler
KADIN,PAPATYA,Tasarım Atölyesi (sabah),Atölye,Perşembe Cuma,09:00,11:30,18,,K,,
KADIN,PAPATYA,Tasarım Atölyesi (öğle),Atölye,Perşembe Cuma,13:00,15:00,18,,K,,
KADIN,PAPATYA,Okuma-Yazma Atölyesi (sabah),Okuma-yazma,Çarşamba Perşembe Cuma,09:00,11:30,18,,K,,
KADIN,PAPATYA,Okuma-Yazma Atölyesi (öğle),Okuma-yazma,Çarşamba Perşembe Cuma,13:00,15:00,18,,K,,
KADIN,CINAR,Tasarım Atölyesi (sabah),Atölye,Pazartesi Salı Çarşamba,09:30,11:30,18,,K,,
KADIN,CINAR,Tasarım Atölyesi (öğle),Atölye,Pazartesi Salı Çarşamba,13:30,15:30,18,,K,,
KADIN,CINAR,Okuma-Yazma Atölyesi (sabah),Okuma-yazma,Pazartesi Salı,09:30,11:30,18,,K,,
KADIN,CINAR,Okuma-Yazma Atölyesi (öğle),Okuma-yazma,Pazartesi Salı,13:30,15:30,18,,K,,
KADIN,CINAR,Spor-Fitness Atölyesi (sabah),Spor,Pazartesi Salı Çarşamba Perşembe Cuma,10:00,11:00,18,,K,,
KADIN,CINAR,Spor-Fitness Atölyesi (öğle),Spor,Pazartesi Salı Çarşamba Perşembe Cuma,13:30,14:30,18,,K,,
KADIN,CINAR,Oyun Odası (sabah),Çocuk,Pazartesi Salı Çarşamba Perşembe Cuma,09:30,11:30,4,6,,,
KADIN,CINAR,Oyun Odası (öğle),Çocuk,Pazartesi Salı Çarşamba Perşembe Cuma,13:30,15:30,4,6,,,
KADIN,,Gitar,Müzik ve sanat,Cumartesi Pazar,10:00,17:00,8,40,,,Müzik ve Sanat Kursları; merkez belirsiz
KADIN,,Bağlama,Müzik ve sanat,Cumartesi Pazar,11:00,17:00,10,,,,Müzik ve Sanat Kursları; merkez belirsiz
KADIN,,Erbane,Müzik ve sanat,Cumartesi Pazar,,,,,,,Müzik ve Sanat Kursları; saat ve yaş belirtilmemiş
KADIN,,Çocuk Korosu,Müzik ve sanat,Cumartesi Pazar,15:00,16:00,6,14,,,Müzik ve Sanat Kursları; merkez belirsiz
KADIN,,Çocuk Halk Oyunları,Müzik ve sanat,Cumartesi Pazar,12:00,14:00,6,14,,,Müzik ve Sanat Kursları; merkez belirsiz
KADIN,,Kadın Halk Oyunları,Müzik ve sanat,Cumartesi Pazar,12:00,14:00,14,,K,,Müzik ve Sanat Kursları; merkez belirsiz
KADIN,,Piyano,Müzik ve sanat,Çarşamba Perşembe Cuma,10:00,16:00,7,,,,Müzik ve Sanat Kursları; merkez belirsiz
KULTUR,MERKEZKUT,Üniversiteye hazırlık (kadın grubu),Akademik,,,,,,K,,12. sınıf ve mezunlar; ders gün ve saati yok
KULTUR,MERKEZKUT,Üniversiteye hazırlık (erkek grubu),Akademik,,,,,,E,,12. sınıf ve mezunlar; ders gün ve saati yok
KULTUR,MEYDAN,Gitar,Müzik ve sanat,,,,10,,,,ders gün ve saati yok
KULTUR,MEYDAN,Bağlama,Müzik ve sanat,,,,10,,,,ders gün ve saati yok
KULTUR,MEYDAN,Halk Oyunları,Müzik ve sanat,,,,10,,,,ders gün ve saati yok
KULTUR,MEYDAN,Erbane,Müzik ve sanat,,,,10,,,,ders gün ve saati yok
KULTUR,MEYDAN,Drama,Müzik ve sanat,,,,10,,,,ders gün ve saati yok
KULTUR,MEYDAN,Çocuk Korosu,Müzik ve sanat,,,,10,,,,ders gün ve saati yok
KULTUR,MEYDAN,Ritim Eğitimi,Müzik ve sanat,,,,10,,,,ders gün ve saati yok
,COCUKEVI,Çocuk Evi ders programı,Çocuk,Pazartesi Salı Çarşamba Perşembe Cuma,10:00,16:10,,,,,İngilizce; Resim; Müzik; Matematik; Kitap okuma; Sinema; sabah 10.00-11.40 öğle 13.30-16.10`;

/** Kadın ve Aile also lists music courses that Meydan Kültür Merkezi runs; the demo keeps one copy. */
const SKIP_DUPLICATES = new Set(["KADIN|Gitar", "KADIN|Bağlama", "KADIN|Erbane", "KADIN|Çocuk Korosu"]);

const DIRECTORATES = [
  {
    code: "GENCLIK",
    nameTr: "Gençlik Hizmetleri Müdürlüğü",
    nameKmr: "Midûriyeta Xizmetên Ciwanan",
    nameZza: "Müdürlüğê Xızmetanê Ciwanan",
    shortTr: "Gençlik",
    shortKmr: "Ciwan",
    shortZza: "Ciwanî",
    aboutTr:
      "Çocuk ve gençlere yönelik spor, dil, akıl oyunları ve atölye kursları düzenler. Kurslar ücretsizdir.",
    aboutKmr: "Ji bo zarok û ciwanan kursên werzîş, ziman, lîstikên aqil û atolyeyan amade dike. Kurs belaş in.",
    aboutZza: "Seba domanan û ciwanan kursê sporî, ziwanî, kayanê aqılî û atolyeyan amade keno. Kursî bê pere yê.",
    color: "#0f766e",
    services: [
      { icon: "trophy", titleTr: "Spor kursları", titleKmr: "Kursên werzîşê", titleZza: "Kursê sporî" },
      { icon: "puzzle", titleTr: "Akıl oyunları", titleKmr: "Lîstikên aqil", titleZza: "Kayê aqılî" },
      { icon: "languages", titleTr: "Dil kursları", titleKmr: "Kursên ziman", titleZza: "Kursê ziwanî" },
    ],
  },
  {
    code: "KADIN",
    nameTr: "Kadın ve Aile Hizmetleri Müdürlüğü",
    nameKmr: "Midûriyeta Xizmetên Jin û Malbatê",
    nameZza: "Müdürlüğê Xızmetanê Cinî û Keyeyî",
    shortTr: "Kadın ve Aile",
    shortKmr: "Jin û Malbat",
    shortZza: "Cinî û Keye",
    aboutTr:
      "Kadın merkezlerinde tasarım, okuma-yazma ve spor atölyeleri; çocuklar için oyun odası hizmeti sunar.",
    aboutKmr:
      "Li navendên jinan atolyeyên sêwiranê, xwendin-nivîsandinê û werzîşê; ji bo zarokan odeya lîstikê pêşkêş dike.",
    aboutZza:
      "Merkezanê cinîyan de atolyeyê dizaynî, wendış-nuştışî û sporî; seba domanan odaya kayî pêşkêş keno.",
    color: "#be185d",
    services: [
      { icon: "scissors", titleTr: "Tasarım atölyesi", titleKmr: "Atolyeya sêwiranê", titleZza: "Atolyeya dizaynî" },
      { icon: "book-open", titleTr: "Okuma-yazma", titleKmr: "Xwendin-nivîsandin", titleZza: "Wendış-nuştış" },
      { icon: "baby", titleTr: "Oyun odası", titleKmr: "Odeya lîstikê", titleZza: "Odaya kayî" },
    ],
  },
  {
    code: "KULTUR",
    nameTr: "Kültür Sanat ve Sosyal İşler Müdürlüğü",
    nameKmr: "Midûriyeta Çand, Huner û Karên Civakî",
    nameZza: "Müdürlüğê Kultur, Huner û Karanê Sosyalan",
    shortTr: "Kültür Sanat",
    shortKmr: "Çand û Huner",
    shortZza: "Kultur û Huner",
    aboutTr:
      "Meydan Kültür Merkezi'nde müzik ve sahne sanatları kursları, halk kütüphanelerinde üniversiteye hazırlık ve kütüphane hizmetleri yürütür.",
    aboutKmr:
      "Li Navenda Çandê ya Meydanê kursên muzîk û hunerên şanoyê, li pirtûkxaneyan amadekariya zanîngehê û xizmetên pirtûkxaneyê pêşkêş dike.",
    aboutZza:
      "Merkezê Kulturî yê Meydanî de kursê muzikî û hunerê sahneyî, kıtabxaneyan de hadreyîya ûniversîteyî û xızmetê kıtabxaneyî pêşkêş keno.",
    color: "#7c3aed",
    services: [
      { icon: "music", titleTr: "Müzik kursları", titleKmr: "Kursên muzîkê", titleZza: "Kursê muzikî" },
      { icon: "library", titleTr: "Halk kütüphaneleri", titleKmr: "Pirtûkxaneyên gel", titleZza: "Kıtabxaneyê şarî" },
      { icon: "graduation-cap", titleTr: "Üniversiteye hazırlık", titleKmr: "Amadekariya zanîngehê", titleZza: "Hadreyîya ûniversîteyî" },
    ],
  },
];


const COURSE_TEXT: Record<string, { kmr?: string; zza?: string; desc: string }> = {
  Basketbol: { kmr: "Basketbol", zza: "Basketbol", desc: "Temel top sürme, pas ve şut teknikleri; takım oyunu ve fair-play." },
  Futbol: { kmr: "Futbol", zza: "Futbol", desc: "Yaşa uygun antrenmanlarla temel futbol teknikleri ve takım çalışması." },
  Satranç: { kmr: "Şetrenc", zza: "Satranc", desc: "Taşların hareketinden açılış ve oyun sonu stratejilerine satranç eğitimi." },
  "Akıl-Zeka": { kmr: "Aqil û Jîrî", zza: "Aqıl û Zekayî", desc: "Zekâ oyunlarıyla dikkat, mantık ve problem çözme becerileri." },
  Voleybol: { kmr: "Voleybol", zza: "Voleybol", desc: "Manşet, parmak pas, servis ve takım oyunu." },
  Tekvando: { kmr: "Taekwondo", zza: "Taekwondo", desc: "Disiplin, denge ve öz savunma temelli tekvando eğitimi." },
  Jimnastik: { kmr: "Jîmnastîk", zza: "Jimnastik", desc: "Esneklik, denge ve koordinasyon çalışmaları." },
  "Step-Aerobik": { kmr: "Step-Aerobîk", zza: "Step-Aerobik", desc: "Kadınlara yönelik müzik eşliğinde kondisyon çalışması." },
  İngilizce: { kmr: "Îngilîzî", zza: "Îngılızki", desc: "Çocuklar için oyunlarla temel İngilizce." },
  "Marangoz Atölyesi": { kmr: "Atolyeya Xerattiyê", zza: "Atolyeya Dar", desc: "Güvenli ahşap işleri ile el becerisi ve tasarım." },
  "Dikkat Atölyesi": { kmr: "Atolyeya Baldariyê", zza: "Atolyeya Dikkatî", desc: "Dikkat ve odaklanmayı güçlendiren etkinlikler." },
  Kürtçe: { kmr: "Kurdî", zza: "Kurdki", desc: "Kadınlar ve çocuklar için Kürtçe okuma, yazma ve konuşma." },
  "Masa Tenisi": { kmr: "Tenîsa Maseyê", zza: "Tenisê Maseyî", desc: "Raket tutuşu, servis ve oyun teknikleri." },
  "Kort Tenisi": { kmr: "Tenîs", zza: "Tenis", desc: "Yetişkinler için temel tenis eğitimi." },
  "Tasarım Atölyesi": { kmr: "Atolyeya Sêwiranê", zza: "Atolyeya Dizaynî", desc: "Kadınlar için dikiş, nakış ve el sanatlarıyla tasarım çalışmaları." },
  "Okuma-Yazma Atölyesi": { kmr: "Atolyeya Xwendin-Nivîsandinê", zza: "Atolyeya Wendış-Nuştışî", desc: "Okuma-yazma bilmeyen ya da geliştirmek isteyen kadınlar için." },
  "Spor-Fitness Atölyesi": { kmr: "Atolyeya Werzîş-Fitnessê", zza: "Atolyeya Spor-Fitnessî", desc: "Kadınlara yönelik eğitmen eşliğinde fitness ve hareket." },
  "Oyun Odası": { kmr: "Odeya Lîstikê", zza: "Odaya Kayî", desc: "4-6 yaş çocuklar için oyun ve etkinlik odası; anneler atölyedeyken çocuklar güvende." },
  "Çocuk Halk Oyunları": { kmr: "Govendên Zarokan", zza: "Govendê Domanan", desc: "Çocuklar için yöresel halk oyunları." },
  "Kadın Halk Oyunları": { kmr: "Govendên Jinan", zza: "Govendê Cinîyan", desc: "Kadınlar için yöresel halk oyunları." },
  Piyano: { kmr: "Piyano", zza: "Piyano", desc: "Nota bilgisi ve temel piyano çalışmaları." },
  "Üniversiteye hazırlık": { kmr: "Amadekariya Zanîngehê", zza: "Hadreyîya Ûniversîteyî", desc: "12. sınıf öğrencileri ve mezunlar için kütüphanede üniversite sınavına hazırlık." },
  Gitar: { kmr: "Gîtar", zza: "Gitar", desc: "Akor bilgisi, ritim ve şarkı eşliği." },
  Bağlama: { kmr: "Saz", zza: "Saz", desc: "Bağlama tavrı, tezene ve türkü çalışmaları." },
  "Halk Oyunları": { kmr: "Govend", zza: "Govend", desc: "Yöresel halk oyunları ve sahne çalışmaları." },
  Erbane: { kmr: "Erbane", zza: "Erbane", desc: "Erbane ve def ile ritim çalışmaları." },
  Drama: { kmr: "Drama", zza: "Drama", desc: "Doğaçlama, beden dili ve sahne çalışmaları." },
  "Çocuk Korosu": { kmr: "Koroya Zarokan", zza: "Koroya Domanan", desc: "Çocuklar için şan ve koro çalışmaları." },
  "Ritim Eğitimi": { kmr: "Perwerdehiya Rîtmê", zza: "Perwerdeyê Rîtmî", desc: "Vurmalı çalgılarla ritim ve tempo." },
  "Çocuk Evi ders programı": { kmr: "Bernameya Dersan a Mala Zarokan", zza: "Programê Dersanê Keyeyê Domanan", desc: "Çocuklar için hafta içi İngilizce, resim, müzik, matematik, kitap okuma ve sinema dersleri." },
};

/** Each branch gets its own icon and accent colour (all AA against white text). */
const COURSE_THEME: Record<string, [string, string]> = {
  Basketbol: ["volleyball", "#c2410c"],
  Futbol: ["goal", "#15803d"],
  Voleybol: ["volleyball", "#1d4ed8"],
  Tekvando: ["shield", "#b91c1c"],
  Jimnastik: ["person-standing", "#be185d"],
  "Step-Aerobik": ["heart-pulse", "#be123c"],
  "Masa Tenisi": ["target", "#0e7490"],
  "Kort Tenisi": ["target", "#4d7c0f"],
  "Spor-Fitness Atölyesi": ["dumbbell", "#c2410c"],
  Satranç: ["chess-knight", "#334155"],
  "Akıl-Zeka": ["brain", "#15803d"],
  "Dikkat Atölyesi": ["brain", "#0f766e"],
  "Marangoz Atölyesi": ["hammer", "#92400e"],
  "Tasarım Atölyesi": ["scissors", "#b45309"],
  İngilizce: ["languages", "#1d4ed8"],
  Kürtçe: ["languages", "#be123c"],
  Gitar: ["guitar", "#7e22ce"],
  Bağlama: ["guitar", "#6d28d9"],
  Piyano: ["piano", "#4338ca"],
  Erbane: ["drum", "#9d174d"],
  "Ritim Eğitimi": ["drum", "#a21caf"],
  "Çocuk Korosu": ["mic-vocal", "#7e22ce"],
  Drama: ["drama", "#86198f"],
  "Halk Oyunları": ["activity", "#b45309"],
  "Çocuk Halk Oyunları": ["activity", "#be185d"],
  "Kadın Halk Oyunları": ["activity", "#b45309"],
  "Oyun Odası": ["blocks", "#be185d"],
  "Çocuk Evi ders programı": ["blocks", "#0e7490"],
};

const DAY = { Pazartesi: 1, Salı: 2, Çarşamba: 3, Perşembe: 4, Cuma: 5, Cumartesi: 6, Pazar: 7 } as Record<string, number>;

const parseCsv = (s: string) => {
  const [head, ...rows] = s.trim().split("\n");
  const keys = head.split(",");
  return rows.map((r) => Object.fromEntries(r.split(",").map((v, i) => [keys[i], v.trim()])) as Record<string, string>);
};

// ---- Helpers ---------------------------------------------------------------------------------------

// The well-known demo password is only for demo data; a real install must choose its own.
const DEFAULT_PASSWORD = process.env.SEED_PASSWORD ?? (DEMO ? DEMO_PASSWORD : "");

async function reset() {
  await migrate(db, { migrationsFolder: "./drizzle" });
  const tables = [
    "application_documents", "requirement_rules", "attendance", "certificates", "enrollments", "consents", "sms_messages", "sms_batches", "applications",
    "guardianships", "persons", "group_instructors", "groups", "instructors", "courses", "terms", "centers",
    "categories", "sms_templates", "otp_codes", "sessions", "audit_log", "announcements", "settings", "users",
    "directorates",
  ];
  await db.run("PRAGMA foreign_keys = OFF");
  for (const t of tables) await db.run(`DELETE FROM ${t}`);
  await db.run("DELETE FROM sqlite_sequence");
  await db.run("PRAGMA foreign_keys = ON");
}

function rng(seed: number) {
  return () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
}

async function main() {
  if (!DEMO && DEFAULT_PASSWORD.length < 12)
    throw new Error("SEED_DEMO=false needs SEED_PASSWORD with at least 12 characters for the initial accounts.");
  // Seeding wipes every table; never do that to a database with data unless asked explicitly.
  await migrate(db, { migrationsFolder: "./drizzle" });
  const existing = await db.select({ id: schema.users.id }).from(schema.users).limit(1);
  if (existing.length && process.env.SEED_RESET !== "true")
    throw new Error("The database already has data. Seeding deletes all of it; rerun with SEED_RESET=true to confirm.");
  await reset();

  // Directorates, categories, centers
  const dir: Record<string, number> = {};
  for (const [i, d] of DIRECTORATES.entries()) {
    const [r] = await db.insert(schema.directorates).values({ ...d, sortOrder: i }).returning();
    dir[d.code] = r.id;
  }
  const cat: Record<string, number> = {};
  for (const [i, c] of CATEGORIES.entries()) {
    const [r] = await db.insert(schema.categories).values({ ...c, sortOrder: i }).returning();
    cat[c.nameTr] = r.id;
  }
  const center: Record<string, number> = {};
  const CENTER_THEME: Record<string, [string, string]> = {
    PAPATYA: ["flower", "#be185d"],
    CINAR: ["grape", "#86198f"],
    COCUKEVI: ["sprout", "#0e7490"],
    MEYDAN: ["theater", "#7e22ce"],
    MERKEZKUT: ["library-big", "#4338ca"],
    YESILVADI: ["book-open", "#0f766e"],
    CICEKLI: ["feather", "#9d174d"],
    GULBAHAR: ["book-heart", "#b45309"],
  };
  const libraryServices = ["Kütüphane", "Ders çalışma salonu"];
  for (const m of parseCsv(MERKEZLER)) {
    const library = m.ad.includes("Kütüphane");
    const [r] = await db
      .insert(schema.centers)
      .values({
        code: m.kod,
        name: m.ad,
        // A centre listed without a directorate goes under Kadın ve Aile.
        directorateId: dir[m.mudurluk || "KADIN"],
        openHours: m.acik_saatler || null,
        note: m.not || null,
        services: library ? libraryServices : m.kod === "CINAR" ? ["Oyun odası"] : [],
        icon: CENTER_THEME[m.kod]?.[0] ?? null,
        color: CENTER_THEME[m.kod]?.[1] ?? null,
      })
      .returning();
    center[m.kod] = r.id;
  }

  // Terms
  const [winter] = await db
    .insert(schema.terms)
    .values({
      name: "2026-2027 Kış Dönemi",
      applyOpensAt: new Date("2026-12-01T09:00:00+03:00"),
      applyClosesAt: new Date("2027-01-10T23:59:00+03:00"),
      classesStart: "2027-01-12",
      classesEnd: "2027-05-28",
      maxCoursesPerPerson: 2,
    })
    .returning();

  // Instructors (first names only, as directorates often send them)
  const instr: Record<string, number> = {};
  async function instructor(name: string, directorateId: number, branches: string) {
    if (instr[name]) return instr[name];
    const [r] = await db
      .insert(schema.instructors)
      // Made-up numbers in the 0530 000 range so SMS to instructors can be tried with the mock provider.
      .values({ fullName: name, directorateId, branches, showOnSite: true, phone: `0530000${String(Object.keys(instr).length + 1).padStart(4, "0")}` })
      .returning();
    return (instr[name] = r.id);
  }

  // Courses and groups
  const courseIds = new Map<string, number>();
  const groupIdsByKey: Record<string, number> = {};
  for (const row of parseCsv(GRUPLAR)) {
    const dcode = row.mudurluk || "KADIN";
    const m = row.kurs.match(/^(.*?)\s*\((.+)\)$/);
    const courseName = m ? m[1] : row.kurs;
    const label = m ? m[2][0].toLocaleUpperCase("tr") + m[2].slice(1) : null;
    if (SKIP_DUPLICATES.has(`${dcode}|${courseName}`)) continue;

    const key = `${dcode}|${courseName}`;
    let courseId = courseIds.get(key);
    const text = COURSE_TEXT[courseName] ?? { desc: "" };
    const groupGender = (row.cinsiyet || null) as GenderRule | null;
    if (!courseId) {
      const isAcademic = courseName === "Üniversiteye hazırlık";
      const [c] = await db
        .insert(schema.courses)
        .values({
          directorateId: dir[dcode],
          categoryId: cat[row.kategori],
          nameTr: courseName === "Çocuk Evi ders programı" ? "Çocuk Evi Programı" : courseName,
          nameKmr: text.kmr,
          nameZza: text.zza,
          icon: COURSE_THEME[courseName]?.[0] ?? null,
          color: COURSE_THEME[courseName]?.[1] ?? null,
          descTr: text.desc,
          ageMin: row.yas_min ? Number(row.yas_min) : null,
          ageMax: row.yas_max ? Number(row.yas_max) : null,
          // Gender split courses (kadın/erkek grubu) stay mixed at course level; the group carries the rule.
          gender: label?.includes("grubu") ? "mixed" : (groupGender ?? "mixed"),
          educationReq: isAcademic ? "12. sınıf öğrencisi ya da mezun" : null,
          requirementsTr: isAcademic ? "12. sınıf öğrencisi ya da lise mezunu olmak." : null,
          note: row.not || null,
        })
        .returning();
      courseId = c.id;
      courseIds.set(key, courseId);
    }

    const days = row.gunler ? row.gunler.split(" ").map((d) => DAY[d]).filter(Boolean) : [];
    const configured = Boolean(row.merkez && days.length && row.baslangic);
    const isChildrenHouse = row.merkez === "COCUKEVI";
    const childrenHouseSlots = isChildrenHouse
      ? [
          { label: "Sabah", start: "10:00", end: "11:40" },
          { label: "Öğle", start: "13:30", end: "16:10" },
        ]
      : [{ label, start: row.baslangic || null, end: row.bitis || null }];
    const daysNote = row.not?.match(/haftada \d gün/)?.[0] ?? null;

    for (const slot of childrenHouseSlots) {
      const [g] = await db
        .insert(schema.groups)
        .values({
          courseId,
          termId: winter.id,
          centerId: row.merkez ? center[row.merkez] : null,
          label: slot.label,
          days,
          daysNote: daysNote ? daysNote[0].toLocaleUpperCase("tr") + daysNote.slice(1) : null,
          startTime: slot.start,
          endTime: slot.end,
          gender: label?.includes("grubu") ? groupGender : null,
          // Capacities have not been sent yet; configured groups get a placeholder so the flow can be tested.
          capacity: configured || isChildrenHouse ? (courseName.startsWith("Oyun") ? 12 : 16) : null,
          waitlistLimit: 8,
          placementMethod: "queue",
          note: configured ? "Kontenjan varsayılan; müdürlük teyidi bekleniyor" : row.not || null,
        })
        .returning();
      groupIdsByKey[`${dcode}|${row.merkez}|${courseName}|${slot.label ?? ""}`] = g.id;
      for (const name of row.egitmen ? row.egitmen.split(";").map((s) => s.trim()) : []) {
        const iid = await instructor(name, dir[dcode], courseName);
        await db.insert(schema.groupInstructors).values({ groupId: g.id, instructorId: iid }).onConflictDoNothing();
      }
    }
  }

  // SMS templates and settings
  for (const [key, t] of Object.entries(SMS_TEMPLATE_DEFAULTS))
    await db.insert(schema.smsTemplates).values({ key, name: t.name, body: t.body });
  const settings: Record<string, unknown> = {
    neighborhoods: [
      "Atatürk", "Bahçelievler", "Barış", "Cumhuriyet", "Esentepe", "Fatih", "Gültepe", "Kültür",
      "Yenimahalle", "Yeşilyurt", "Diğer / belediye sınırları dışı",
    ],
    bulkSmsApprovalThreshold: 100,
    defaultConfirmHours: 48,
    defaultMaxCoursesPerPerson: 2,
    retentionYears: 2,
    mainSiteUrl: "https://www.ornek.bel.tr",
    orgName: { tr: "Örnek Belediyesi", kmr: "Şaredariya Mînak", zza: "Şaredarîya Nımûne" },
    orgShortName: "Örnek",
    setupCompleted: true,
    contactPhone: "",
    contactEmail: "",
  };
  for (const [key, value] of Object.entries(settings)) await db.insert(schema.settings).values({ key, value });

  // Registration rules a typical municipality starts with; staff change them under Ayarlar.
  await db.insert(schema.requirementRules).values([
    { kind: "health", level: "required", scope: "category", scopeId: cat["Spor"] },
    { kind: "contact", level: "required", scope: "category", scopeId: cat["Akademik"] },
    { kind: "documents", level: "optional", scope: "all" },
  ]);

  // Users: one per role (passwords must be changed before go-live)
  const pw = await hashPassword(DEFAULT_PASSWORD);
  const users = [
    { username: "bilgiislem", fullName: "Bilgi İşlem Yöneticisi", role: "admin", directorateId: null },
    { username: "baskan", fullName: "Üst Yönetim", role: "executive", directorateId: null },
    { username: "kadin.yonetici", fullName: "Kadın ve Aile Yöneticisi", role: "manager", directorateId: dir.KADIN },
    { username: "kadin.personel", fullName: "Kadın ve Aile Kayıt Personeli", role: "staff", directorateId: dir.KADIN },
    { username: "genclik.yonetici", fullName: "Gençlik Yöneticisi", role: "manager", directorateId: dir.GENCLIK },
    { username: "genclik.personel", fullName: "Gençlik Kayıt Personeli", role: "staff", directorateId: dir.GENCLIK },
    { username: "kultur.yonetici", fullName: "Kültür Sanat Yöneticisi", role: "manager", directorateId: dir.KULTUR },
    { username: "kultur.personel", fullName: "Kültür Sanat Kayıt Personeli", role: "staff", directorateId: dir.KULTUR },
  ] as const;
  for (const [i, u] of users.entries())
    await db.insert(schema.users).values({ ...u, phone: `0555000000${i}`, passwordHash: pw });

  // Instructor login for Gençlik
  await db.insert(schema.users).values({
    username: "egitmen.elif",
    fullName: "Elif (Eğitmen)",
    role: "instructor",
    directorateId: dir.GENCLIK,
    instructorId: instr["Elif"],
    phone: "05550000010",
    passwordHash: pw,
  });

  await db.insert(schema.announcements).values([
    {
      kind: "announcement",
      titleTr: "Kış dönemi kurs başvuruları açıldı",
      titleKmr: "Serlêdanên kursên demsala zivistanê vebûn",
      titleZza: "Mıracaetê kursanê demsala zımıstanî abiyayî",
      bodyTr:
        "2026-2027 Kış Dönemi başvuruları 10 Ocak 2027 saat 23.59'a kadar kurs.ornek.bel.tr üzerinden ya da merkezlerimizde yüz yüze alınır. Kurslar ücretsizdir.",
      bodyKmr:
        "Serlêdanên Demsala Zivistanê ya 2026-2027 heta 10ê Çileya 2027an saet 23.59 li ser kurs.ornek.bel.tr an jî li navendên me têne wergirtin. Kurs belaş in.",
      bodyZza:
        "Mıracaetê Demsala Zımıstanî ya 2026-2027 heta 10 Çele 2027 saete 23.59 kurs.ornek.bel.tr ser o yan zî merkezanê ma de yenê girewtış. Kursî bê pere yê.",
      date: "2026-12-01",
    },
    {
      kind: "announcement",
      titleTr: "Kesin kayıt için kimliğinizle merkeze gelin",
      titleKmr: "Ji bo qeyda dawî bi nasnameya xwe werin navendê",
      titleZza: "Seba qeydê peyênî bı nasnameyê xo bêrê merkez",
      bodyTr:
        "Yeriniz ayrıldığında SMS ile davet alırsınız. 48 saat içinde kimliğinizle merkeze gelip kesin kaydınızı yaptırın; gelmezseniz yer sıradaki yedeğe geçer.",
      bodyKmr:
        "Dema cihê we were veqetandin, bi SMSê vexwendinê distînin. Di nav 48 saetan de bi nasnameya xwe werin navendê; heke hûn neyên, cih derbasî yê din dibe.",
      bodyZza:
        "Ca şıma rê veqetiya, SMS ra dewetê gênê. 48 saetan de bı nasnameyê xo bêrê merkez; eke nêrê, ca şino yedekê bînî rê.",
      date: "2026-12-02",
    },
  ]);

  if (DEMO) await seedDemo({ dir, center, winter, groupIdsByKey, pw });
  console.log("Seed tamam.", DEMO ? "(örnek verilerle)" : "");
}

// ---- Demo data -------------------------------------------------------------------------------

const FIRST_F = ["Ayşe", "Fatma", "Zeynep", "Rojda", "Berfin", "Hêvî", "Leyla", "Dilan", "Nurcan", "Gülistan", "Sevda", "Zozan", "Elif", "Rengin", "Şilan", "Meryem", "Hatice", "Newroz", "Asya", "Beritan"];
const FIRST_KID = ["Ezel", "Rojin", "Arya", "Mîran", "Dêrsim", "Lorîn", "Ali", "Hevin", "Zana", "Nupelda", "Kawa", "Jiyan"];
const LAST = ["Yılmaz", "Demir", "Aslan", "Kaya", "Özdemir", "Ekinci", "Tekin", "Acar", "Bulut", "Yıldız", "Polat", "Doğan", "Çelik", "Akın", "Kılıç", "Ateş"];

async function seedDemo(ctx: {
  dir: Record<string, number>;
  center: Record<string, number>;
  winter: typeof schema.terms.$inferSelect;
  groupIdsByKey: Record<string, number>;
  pw: string;
}) {
  const rand = rng(2026);
  const pickOne = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];
  let tcSeq = 100000100;
  const nextTc = () => tcknFromPrefix(String((tcSeq += 7)));
  const phone = () => `05${["32", "33", "35", "42", "43", "44", "51", "52"][Math.floor(rand() * 8)]}${String(Math.floor(rand() * 1e7)).padStart(7, "0")}`;
  const hoods = ["Atatürk", "Bahçelievler", "Barış", "Cumhuriyet", "Esentepe", "Fatih", "Gültepe", "Kültür", "Yenimahalle", "Yeşilyurt"];
  const consents = () => ({ privacy: true, photoVideo: rand() > 0.4, smsAnnouncements: rand() > 0.3 });
  const kadinUser = (await db.query.users.findFirst({ where: eq(schema.users.username, "kadin.personel") }))!;

  // Instructor for the Papatya design workshop so the attendance screen can be tried.
  const [demoInstr] = await db
    .insert(schema.instructors)
    .values({ fullName: "Örnek Eğitmen", directorateId: ctx.dir.KADIN, branches: "Tasarım", showOnSite: false, phone: "05300009999" })
    .returning();
  const papatyaSabah = ctx.groupIdsByKey["KADIN|PAPATYA|Tasarım Atölyesi|Sabah"];
  await db.insert(schema.groupInstructors).values({ groupId: papatyaSabah, instructorId: demoInstr.id });
  await db.insert(schema.users).values({
    username: "egitmen.kadin",
    fullName: "Örnek Eğitmen (Kadın ve Aile)",
    role: "instructor",
    directorateId: ctx.dir.KADIN,
    instructorId: demoInstr.id,
    phone: "05550000011",
    passwordHash: ctx.pw,
  });

  const adultWomenGroups = Object.entries(ctx.groupIdsByKey)
    .filter(([k]) => k.startsWith("KADIN|PAPATYA") || (k.startsWith("KADIN|CINAR") && !k.includes("Oyun")))
    .map(([, v]) => v);
  // Fill Papatya morning design to capacity and beyond so the waitlist is visible.
  const targets = [
    ...Array(20).fill(papatyaSabah),
    ...Array.from({ length: 30 }, () => pickOne(adultWomenGroups)),
  ];
  let made = 0;
  for (const groupId of targets) {
    const birth = `${1965 + Math.floor(rand() * 38)}-0${1 + Math.floor(rand() * 9)}-1${Math.floor(rand() * 9)}`;
    const p = phone();
    const desk = rand() < 0.35;
    try {
      const r = await createApplication({
        groupId,
        channel: desk ? "desk" : "online",
        enteredBy: desk ? kadinUser.id : null,
        person: {
          tckn: nextTc(),
          firstName: pickOne(FIRST_F),
          lastName: pickOne(LAST),
          birthDate: birth,
          gender: "K",
          phone: p,
          neighborhood: pickOne(hoods),
        },
        contactPhone: p,
        phoneVerified: !desk || rand() > 0.5,
        idSeen: desk,
        consents: consents(),
        healthDeclared: true,
      });
      if (r.status === "invited" && rand() < 0.5) await enrollApplication(r.id, kadinUser.id);
      made++;
    } catch {
      /* rule violations (conflicts, limits) are expected with random data */
    }
  }

  // Children with guardians: Oyun Odası and the children's house
  const kidGroups = Object.entries(ctx.groupIdsByKey)
    .filter(([k]) => k.includes("Oyun Odası") || k.includes("COCUKEVI"))
    .map(([k, v]) => ({ k, v }));
  for (let i = 0; i < 18; i++) {
    const g = pickOne(kidGroups);
    const age = g.k.includes("Oyun") ? 4 + Math.floor(rand() * 2) : 6 + Math.floor(rand() * 5);
    const birth = `${2027 - age - 1}-0${1 + Math.floor(rand() * 9)}-1${Math.floor(rand() * 9)}`;
    const gp = phone();
    try {
      await createApplication({
        groupId: g.v,
        channel: rand() < 0.3 ? "desk" : "online",
        enteredBy: null,
        idSeen: true,
        person: {
          tckn: nextTc(),
          firstName: pickOne(FIRST_KID),
          lastName: pickOne(LAST),
          birthDate: birth,
          gender: rand() > 0.5 ? "K" : "E",
          phone: null,
          neighborhood: pickOne(hoods),
        },
        guardian: { firstName: pickOne(FIRST_F), lastName: pickOne(LAST), relation: "Anne", phone: gp },
        contactPhone: gp,
        phoneVerified: true,
        consents: consents(),
      });
      made++;
    } catch {
      /* expected for random data */
    }
  }

  // A closed short term with a lottery group so the draw can be demonstrated.
  const [ws] = await db
    .insert(schema.terms)
    .values({
      name: "Yarıyıl Atölyeleri 2027 (örnek)",
      applyOpensAt: new Date("2026-11-20T09:00:00+03:00"),
      applyClosesAt: new Date("2026-12-10T23:59:00+03:00"),
      classesStart: "2027-01-25",
      classesEnd: "2027-02-05",
    })
    .returning();
  const yogaCourse = (await db.query.courses.findFirst({ where: eq(schema.courses.nameTr, "Spor-Fitness Atölyesi") }))!;
  const [lotteryGroup] = await db
    .insert(schema.groups)
    .values({
      courseId: yogaCourse.id,
      termId: ws.id,
      centerId: ctx.center.PAPATYA,
      label: "Yarıyıl",
      days: [6],
      startTime: "10:00",
      endTime: "12:00",
      capacity: 6,
      waitlistLimit: 10,
      placementMethod: "lottery",
      note: "Örnek kura grubu",
    })
    .returning();
  for (let i = 0; i < 14; i++) {
    const p = await db
      .insert(schema.persons)
      .values({
        tckn: nextTc(),
        firstName: pickOne(FIRST_F),
        lastName: pickOne(LAST),
        birthDate: `19${70 + Math.floor(rand() * 30)}-05-1${i % 9}`,
        gender: "K",
        phone: phone(),
        neighborhood: pickOne(hoods),
      })
      .returning();
    await db.insert(schema.applications).values({
      number: `26-9${String(10000 + i).slice(1)}0`,
      personId: p[0].id,
      groupId: lotteryGroup.id,
      channel: "online",
      status: "pending",
      contactPhone: p[0].phone!,
      phoneVerified: true,
    });
  }

  // Past autumn term: completed course with attendance and certificates for reports.
  const [autumn] = await db
    .insert(schema.terms)
    .values({
      name: "2026 Güz Dönemi",
      applyOpensAt: new Date("2026-09-01T09:00:00+03:00"),
      applyClosesAt: new Date("2026-09-20T23:59:00+03:00"),
      classesStart: "2026-09-22",
      classesEnd: "2026-12-04",
      active: false,
    })
    .returning();
  const tasarim = (await db.query.courses.findFirst({ where: eq(schema.courses.nameTr, "Tasarım Atölyesi") }))!;
  const okuma = (await db.query.courses.findFirst({ where: eq(schema.courses.nameTr, "Okuma-Yazma Atölyesi") }))!;
  for (const [course, centerCode, days, s, e] of [
    [tasarim, "PAPATYA", [4, 5], "09:00", "11:30"],
    [okuma, "CINAR", [1, 2], "09:30", "11:30"],
  ] as const) {
    const [g] = await db
      .insert(schema.groups)
      .values({
        courseId: course.id,
        termId: autumn.id,
        centerId: ctx.center[centerCode],
        label: "Sabah",
        days: [...days],
        startTime: s,
        endTime: e,
        capacity: 15,
        waitlistLimit: 5,
      })
      .returning();
    if (course.id === tasarim.id)
      await db.insert(schema.groupInstructors).values({ groupId: g.id, instructorId: demoInstr.id });
    const lessons: string[] = [];
    for (let d = new Date("2026-09-22"); d <= new Date("2026-12-04"); d.setDate(d.getDate() + 1)) {
      const wd = ((d.getDay() + 6) % 7) + 1;
      if ((days as readonly number[]).includes(wd)) lessons.push(d.toISOString().slice(0, 10));
    }
    for (let i = 0; i < 13; i++) {
      const [p] = await db
        .insert(schema.persons)
        .values({
          tckn: nextTc(),
          firstName: pickOne(FIRST_F),
          lastName: pickOne(LAST),
          birthDate: `19${68 + Math.floor(rand() * 35)}-0${1 + (i % 9)}-2${i % 8}`,
          gender: "K",
          phone: phone(),
          phoneVerifiedAt: new Date("2026-09-05"),
          neighborhood: pickOne(hoods),
        })
        .returning();
      const dropped = i >= 11;
      const [a] = await db
        .insert(schema.applications)
        .values({
          number: `26-8${String(1000 + i + course.id * 20).padStart(4, "0")}${i % 10}`,
          personId: p.id,
          groupId: g.id,
          channel: i % 3 ? "online" : "desk",
          status: dropped ? "cancelled" : "enrolled",
          contactPhone: p.phone!,
          phoneVerified: true,
          idSeen: true,
          cancelReason: dropped ? "Vatandaş vazgeçti" : null,
          createdAt: new Date("2026-09-0" + (2 + (i % 7))),
        })
        .returning();
      const [en] = await db
        .insert(schema.enrollments)
        .values({
          applicationId: a.id,
          enrolledAt: new Date("2026-09-21"),
          status: dropped ? "dropped" : "completed",
          exitReason: dropped ? "Vatandaş vazgeçti" : null,
        })
        .returning();
      await db.insert(schema.consents).values({
        personId: p.id, applicationId: a.id, privacyAck: true, photoVideo: true, smsAnnouncements: true, channel: "online",
      });
      const attended = dropped ? lessons.slice(0, 5) : lessons;
      await db.insert(schema.attendance).values(
        attended.map((l) => ({
          groupId: g.id,
          lessonDate: l,
          personId: p.id,
          status: (rand() < 0.88 ? "present" : rand() < 0.5 ? "absent" : "excused") as "present" | "absent" | "excused",
        })),
      );
      void en;
    }
  }

  await db.insert(schema.announcements).values({
    kind: "event",
    titleTr: "Güz dönemi el emeği sergisi (örnek)",
    titleKmr: "Pêşangeha karên destan a demsala payîzê (mînak)",
    titleZza: "Pêşangeha karanê destan a demsala payızî (nımûne)",
    bodyTr: "Tasarım atölyesi kursiyerlerinin güz döneminde ürettiği işler sergileniyor. Giriş serbesttir.",
    bodyKmr: "Karên ku beşdarên atolyeya sêwiranê di demsala payîzê de çêkirine têne pêşandan. Ketin belaş e.",
    bodyZza: "Karê ke beşdarê atolyeya dizaynî demsala payızî de virastê, yenê mocnayış. Kewtış serbest o.",
    date: "2026-12-20",
    location: "Papatya Kadın Merkezi",
    directorateId: ctx.dir.KADIN,
  });

  console.log(`Örnek başvuru: ${made}`);
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
