# ✨ ABUMAR Gift Exchange 2026 (Versi 2.0)

Aplikasi Gift Exchange keluarga: satu pautan, 23 peserta, bajet RM10, semuanya dalam Bahasa Melayu.
Versi 2.0 menambah hadiah interaktif, kiraan detik Krismas, dua permainan mini, papan markah keluarga dan konsol pentadbir yang lebih lengkap.

Designed & Developed by Emi · Computer Science · Mobile Computing

## Bahagian aplikasi

| Bahagian | Alamat | Perlu kod rahsia? |
|---|---|---|
| Utama (Gift Exchange) | `/` | Ya, kod 4 digit |
| Family Playground (permainan mini) | `/bermain` | Tidak |
| Leaderboard (skor keluarga) | `/papan-markah` | Tidak |
| Pentadbir (konsol selamat) | `/admin` | Kata laluan pentadbir |

## Muzik dan bunyi

- Muzik latar Krismas ialah susunan instrumental asli melodi Jingle Bells (domain awam), dijana terus oleh pelayar (Web Audio): kotak muzik, bass, kord dan loceng kereta salji. Tiada fail audio, tiada rakaman pihak ketiga.
- Pelayar telefon hanya membenarkan bunyi selepas sentuhan pertama, jadi muzik bermula apabila pengguna menyentuh skrin buat kali pertama (atau menekan butang bunyi).
- Butang terapung **Bunyi / Senyap** di penjuru kanan atas sentiasa kelihatan. Satu sentuhan mematikan SEMUA bunyi (muzik dan kesan permainan). Pilihan diingati pada peranti itu sahaja.
- Muzik berterusan apabila berpindah halaman, berhenti apabila tab disembunyikan dan disambung semula apabila kembali. Volum muzik sengaja rendah.
- Kesan permainan berasingan: kutip hadiah, hadiah emas, padan kad, menang.
- Di iPhone, suis senyap (ringer) boleh menyenyapkan bunyi pelayar. Jika tiada bunyi, semak suis di sisi telefon dan volum media.

## Keselamatan (ringkas)

- Semua semakan berlaku di **pelayan**. Pelayar tidak pernah menerima senarai penerima.
- Kod rahsia disimpan sebagai hash scrypt (garam setiap orang + rahsia pelayan). Kod asal hanya dipaparkan sekali kepada pentadbir, dalam memori halaman.
- Selepas **5** kod salah, akaun dikunci 15 minit. Had kadar mengikut akaun dan mengikut alamat. Paparan pentadbir dan mesej pengguna menggunakan satu sumber kunci yang sama.
- Pendedahan hadiah dua langkah: (1) kod disahkan dan token sekali guna 120 saat dikeluarkan, tanpa nama penerima; (2) nama penerima hanya diambil apabila hadiah ditekan. Status "sudah buka" hanya ditanda pada ketika itu.
- Tiada keputusan rahsia dalam `localStorage`/`sessionStorage`. Keputusan disembunyikan selepas 2 minit, apabila tab disembunyikan atau apabila halaman ditinggalkan.
- Undian menggunakan penjana rawak selamat (CSPRNG), disahkan sebelum disimpan, dan hanya yang pertama disimpan. Tukar kod tidak mengubah penerima.
- Kata laluan pentadbir dan rahsia sesi ada dalam pemboleh ubah persekitaran pelayan sahaja. Tiada apa-apa rahsia dalam kod atau GitHub.
- Skor permainan disimpan dalam ruang nama berasingan (`ssgame:`) dan API skor tidak menyentuh data Gift Exchange.
- Pengindeksan enjin carian dimatikan (`robots.txt` + tag noindex).
- Production **enggan** berjalan tanpa pangkalan data sebenar (tiada storan palsu/memori).

### Perkara yang perlu diketahui

- **Gambar keluarga dan senarai nama peserta boleh dilihat oleh sesiapa yang ada pautan awam.** Hanya keputusan penerima dilindungi oleh kod rahsia. Kongsi pautan dalam group keluarga sahaja.
- **Papan markah permainan tidak kalis tipu.** Pelayan menyemak had skor dan masa yang munasabah serta menghadkan penghantaran, tetapi pemain yang bertekad masih boleh menipu. Ia untuk keseronokan keluarga.
- Kod 4 digit mempunyai 10,000 kemungkinan. Had 5 percubaan + kunci 15 minit menjadikan meneka tidak praktikal, tetapi jangan kongsi kod.

## Siapa Pemberi Hadiah Saya? (Mystery Giver Reveal)

Peserta boleh mengetahui siapa yang akan memberi hadiah kepada mereka (carian songsang bagi undian sedia ada). Dibuka pada **Sabtu, 26 Disember 2026, 6:00 petang (Waktu Malaysia)**.

- Kiraan detik berasingan di halaman utama (hari, jam, minit, saat) dengan kotak hadiah berkunci dan butang yang dilumpuhkan. Butang dibuka sendiri apabila pelayan mengesahkan masa telah tiba, tanpa muat semula.
- Masa dikuatkuasakan oleh **jam pelayan** (`/api/santa`, `/api/santa/reveal`, `/api/santa/open`). Menukar tarikh/masa telefon tidak membuka ciri ini. Sebelum masa itu pelayan menolak (403) dan tiada nama dihantar ke pelayar.
- Nama + kod rahsia 4 digit yang sama. Pengesahan, had percubaan dan kunci akaun dikongsi dengan ciri penerima hadiah (`lib/auth.js`). Token sekali guna, jawapan tanpa cache, hanya dua nama milik peserta itu sendiri dipulangkan.
- Hasil: "Saya Memberi Hadiah Kepada" dan "Saya Menerima Hadiah Daripada", dengan animasi hadiah, confetti dan bunyi Krismas.
- Status buka direkod berasingan (`ss26:santaseen:<id>`). Sejarah "sudah lihat penerima", undian, kod rahsia dan kiraan detik hari pertukaran hadiah tidak disentuh.
- Admin: tab **Santa Misteri** (masa buka, status kiraan detik, bilangan dan status setiap peserta, ubah masa dengan menaip **UBAH**). Tarikh asal boleh dipulihkan. Jadual lama 3:00 petang yang tersimpan diabaikan secara automatik (diganti 6:00 petang); masa lain yang anda simpan sendiri dikekalkan.

## Keputusan Penuh Undian (admin sahaja, baca sahaja)

Admin → tab **Keputusan**. Disorokkan secara lalai; tekan **Tunjuk Keputusan** (dengan pengesahan) untuk memuatkannya. Jadual No. / Pemberi Hadiah / Penerima Hadiah, semakan integriti (pemberi unik, penerima unik, tiada diri sendiri), **Salin Semua Keputusan** (teks WhatsApp) dan **Eksport Keputusan CSV**. Hanya membaca `GET /api/admin/results`; tidak mengubah undian, nama, kod rahsia atau status buka, dan tiada kod rahsia dipaparkan. Keluar dari tab menyorok semula keputusan.

## Peserta menarik diri (pembetulan penugasan)

Jika ada peserta yang tidak jadi menyertai SELEPAS undian dibuat, gunakan **Admin → Ringkasan → Peserta Menarik Diri**. Undian TIDAK diulang dan kod rahsia peserta lain TIDAK dijana semula.

1. Tandakan peserta yang keluar, tekan **Pratonton Perubahan**. Tiada apa-apa diubah lagi. Pratonton menunjukkan siapa terkesan (nama penerima disembunyikan secara lalai).
2. Semak. Taip **KELUARKAN** dan tekan **Sahkan dan Ubah Data Produksi**.
3. Hantar mesej daripada kad **Pemberitahuan Perubahan** (satu mesej peribadi bagi setiap orang terkesan, tanpa nama penerima dan tanpa kod rahsia).

Cara ia berfungsi:
- Perubahan diminimumkan (algoritma Hungarian). Peserta yang sudah membuka hadiah diutamakan kekal; hanya yang penerimanya keluar (atau yang terpaksa dilaras supaya tiada orang mendapat diri sendiri) berubah.
- Pendedahan dihentikan beberapa saat semasa pengemaskinian, semua token pendedahan lama dibatalkan, dan semua perubahan ditulis dalam satu transaksi atomik. Salinan penugasan lama disimpan di `ss26:assign:prev`.
- Kod rahsia orang yang keluar dibatalkan; kod peserta lain tidak disentuh. Status buka ditetapkan semula hanya bagi peserta yang penerimanya berubah.
- Tiada apa-apa dijalankan secara automatik semasa deploy.
- JANGAN tekan **Jana Semua Kod Rahsia** selepas undian produksi: ia menjana semula semua kod.

## Family Dice Race (permainan berbilang pemain)

Di `/bermain/dadu`. Sesiapa boleh cipta bilik (kod 5 aksara) atau sertai dengan kod + nama. Pencipta bilik ialah hos bilik itu sahaja (tiada kaitan dengan admin Gift Exchange).
- Hos tetapkan: mata sasaran (10-200), maks pemain (2-23), masa giliran (5-60 saat), format pemenang (pertama / 3 terbaik / kedudukan penuh).
- Setiap lontaran 1-6 dibuat dan disahkan oleh pelayan (kunci Redis setiap bilik + nombor giliran, jadi ketukan berganda tidak dikira). Giliran tamat masa dilangkau secara automatik. Muat semula halaman menyambung semula ke bilik yang sama.
- Data permainan disimpan berasingan (`ssgame:`), tamat tempoh 2 jam tanpa aktiviti (`GAME_ROOM_TTL_SEC` untuk ubah, pilihan). Tiada WebSocket; pelanggan membuat polling ringan hanya semasa bilik aktif.
- Permainan baharu boleh ditambah melalui modul dalam `lib/rooms/` (lihat `dice.js`) dan papan dalam `components/rooms/`.

## ABUMAR Arcade dan permainan bilik

Menu "Arcade" (URL kekal `/bermain`) ialah katalog permainan: grid dua lajur di telefon, penapis Semua / Seorang / Berbilang, dan helaian bawah (bottom sheet) dengan penerangan, cara bermain, bilangan pemain, peraturan menang dan butang Main. Hanya permainan yang siap sepenuhnya dipaparkan.

- **Family Dice Race**, **Mystery Gift Battle** (2-23 pemain; kotak misteri, mata ditentukan pelayan, markah boleh negatif) dan **Teka Nombor Rahsia** (2-23 pemain; nombor rahsia dijana pelayan, petunjuk lebih tinggi/rendah, rahsia tidak pernah didedahkan sebelum tekaan betul) menggunakan enjin bilik yang sama (kod bilik, hos, giliran, tamat masa, sambung semula).
- Seri: Mystery Gift Battle - mata, kemudian lebih banyak kotak bonus, lebih sedikit penalti, kemudian yang masuk bilik lebih awal. Teka Nombor - kemenangan pusingan, kemudian lebih sedikit tekaan, kemudian yang masuk lebih awal.
- Padanan tamat direkodkan sekali sahaja di pelayan; Papan Markah ada bahagian berasingan untuk setiap permainan (kedudukan ikut kemenangan, tidak pernah menjumlah markah mentah antara permainan). Padanan yang dibatalkan tidak direkodkan.
- Tukar bahasa BM/English tidak mengosongkan permainan, borang, bilik atau pemasa (komponen dikemas kini di tempat). Mesej ralat yang sudah dipaparkan kekal dalam bahasa lama sehingga mesej seterusnya.

Ujian: `scripts/test-lang-state.py`, `test-arcade-ui.py` (`ARCADE_GAMES=catcher,memory,dice,gifts,number,quiz,emoji`), `test-newgames.mjs`, `test-newgames-units.mjs`, `test-newgames-ui.py` (semua pelayan baharu).

## Arcade 7 permainan, bilik awam dan Juara Keluarga

- **7 permainan:** Gift Catcher, Gift Memory Match (seorang); Family Dice Race, Mystery Gift Battle, Guess the Secret Number, **ABUMAR Family Quiz** dan **Emoji Challenge** (berbilang pemain, 2–23 orang).
- Kuiz dan Emoji menggunakan enjin ronde serentak (`lib/rooms/rounds.js`): jawapan betul disembunyikan di pelayan sehingga ronde ditutup, satu jawapan seorang setiap ronde, markah 1 mata sebenar betul. Soalan keluarga buatan hos (3–30) disahkan di pelayan.
- **Bilik:** awam (disenaraikan dalam *Bilik Terbuka*: hanya permainan, hos, bilangan pemain) atau peribadi (kod sahaja). Bersedia/Belum Bersedia, hos boleh mengeluarkan pemain sebelum mula, kiraan detik mula 3 saat diselaraskan pelayan. API lalai: peribadi dan tidak memerlukan Bersedia; UI mencipta bilik dengan Bersedia diwajibkan.
- **Skrin keputusan** dikongsi: pemenang, podium, kedudukan penuh, Kongsi Keputusan (teks WhatsApp), Main Lagi, Kembali ke Arcade. Setiap perlawanan siap direkod sekali; perlawanan ditinggalkan tidak direkod.
- **Papan Markah:** satu menu pilih permainan; bahagian **Juara Keluarga ABUMAR** diisih ikut emas, perak, gangsa, kemudian lebih sedikit perlawanan (markah mentah tidak dicampur).
- Tiada konfigurasi Vercel baharu diperlukan.

Ujian baharu: `scripts/test-mobile-v3.py`, `test-rounds.mjs`, `test-rounds-ui.py`, `test-lobby.mjs`, `test-lobby-ui.py` (guna pelayan baharu bagi setiap suite; data setempat dalam memori sahaja).

## Bahasa, nama peserta dan Papan Markah

- **Dua bahasa:** ikon glob di penjuru atas memilih Bahasa Melayu (lalai) atau English; pilihan disimpan pada peranti (`ss26-lang`). Kamus tempatan di `lib/i18n-en.js` (kunci = teks Melayu). Nama peserta tidak pernah diterjemah. Mesej WhatsApp admin dan kata pengesahan taipan (SAHKAN, KOSONGKAN, UBAH, KELUARKAN, UNDI) kekal dalam Bahasa Melayu.
- **Ikon bunyi:** butang bulat kecil (hidup/senyap) di sebelah glob.
- **Pilih nama daripada senarai:** semua permainan (Gift Catcher, Memory Match, Dice Race, "markah terbaik saya") guna senarai 23 peserta aktif. Pelayan mengesahkan ID peserta (`p01`-`p23`); tiada nama bebas, tiada tanpa-nama, tiada pendua dalam satu bilik. PIN Gift Exchange **tidak** diperlukan untuk bermain.
- **Markah lama (nama panggilan):** dikekalkan berasingan di bahagian "Markah lama" dan tidak diberi kepada sesiapa secara automatik. Admin boleh menetapkan satu markah lama kepada peserta (tab *markah*, perlu SAHKAN; markah lebih tinggi dikekalkan).
- **Papan Markah:** penapis Semua / Gift Catcher / Memory Match / Dice Race. Dice Race direkod oleh pelayan sekali sahaja apabila perlawanan tamat (pemenang, Top 3, perlawanan terkini). Kedudukan: menang, kemudian Top 3. Mata dadu mentah tidak dicampur antara bilik. Hanya pemain yang sampai sasaran diberi kedudukan, mengikut format hos. Admin boleh padam satu perlawanan atau kosongkan keputusan Dice.

## Pemboleh ubah persekitaran

Nama sahaja (jangan letak nilai sebenar dalam fail atau GitHub):

| Nama | Keterangan |
|---|---|
| `ADMIN_PASSWORD` | Kata laluan pentadbir, sekurang-kurangnya 8 aksara |
| `SESSION_SECRET` | Rentetan rawak panjang, sekurang-kurangnya 32 aksara |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Ditambah automatik apabila Upstash Redis disambung (atau `KV_REST_API_URL` / `KV_REST_API_TOKEN`, atau `SANTA_KV_REST_API_URL` / `SANTA_KV_REST_API_TOKEN`). URL dan token sentiasa dipadankan sebagai pasangan yang sama. |

Semak penyediaan di `/api/health`: mesti papar `"ok": true` dan `"storage": "redis"`. Ia tidak memaparkan sebarang rahsia.

## Pasang di telefon (GitHub + Vercel + Upstash)

1. **GitHub**: cipta repositori **Private** baharu bernama `abumar-secret-santa-2026`, kemudian muat naik semua fail projek ini (jangan muat naik `.env`, `node_modules`, `.next`).
2. **Vercel**: Add New → Project → pilih repositori itu → Deploy. Percubaan pertama akan memaparkan ralat penyediaan; itu normal sebelum langkah 3 dan 4.
3. **Pemboleh ubah**: Project → Settings → Environment Variables → tambah `ADMIN_PASSWORD` dan `SESSION_SECRET` (anda sendiri taip nilainya di Vercel; jangan hantar dalam sembang).
4. **Pangkalan data**: Project → Storage → Create/Connect → **Upstash Redis** (pilih pelan percuma) → sambungkan ke projek (pemboleh ubah ditambah sendiri).
5. **Redeploy**: Deployments → ⋯ → Redeploy.
6. Buka `https://<projek>.vercel.app/api/health` dan pastikan `"ok": true`, `"storage": "redis"`.
7. Buka `/admin` → Buat Undian → Jana Semua Kod Rahsia → Salin Mesej (hantar satu-satu melalui WhatsApp peribadi).
8. Di tab Ringkasan tekan **Salin Pautan Acara** dan tampal dalam group WhatsApp. Tetapkan tarikh pertukaran hadiah supaya kiraan detik muncul.

Penting: jangan buat undian atau jana kod sehingga `/api/health` menunjukkan `"storage": "redis"`.

## Pembangunan tempatan

```bash
npm install
export SESSION_SECRET="rentetan-rawak-sekurang-kurangnya-32-aksara"
export ADMIN_PASSWORD="kata-laluan-ujian"
npm run dev          # storan memori hanya untuk pembangunan
```

Ujian (pelayan dev di port 3100, dengan pemboleh ubah di atas):

```bash
node scripts/test-units.mjs                 # enjin permainan, kiraan detik, integriti, undian
node scripts/test-env.mjs                   # pemilihan pasangan URL/token pangkalan data
BASE=http://localhost:3800 node scripts/test-rooms.mjs         # Dice Race: API (pelayan baharu)
BASE=http://localhost:3800 python3 scripts/test-rooms-ui.py    # Dice Race: dua pelayar (pelayan baharu)
node scripts/test-i18n.mjs                                      # kamus bahasa (tanpa pelayan)
NODE_OPTIONS="--import $PWD/scripts/seed-legacy.mjs" npx next dev -p 3800   # pelayan ujian dengan 3 markah lama
BASE=http://localhost:3800 node scripts/test-leaderboard.mjs   # pengesahan nama, rekod Dice, kebenaran admin
BASE=http://localhost:3800 python3 scripts/test-header-i18n-ui.py  # header, bahasa, papan markah (pelayan baharu)
BASE=http://localhost:3800 node scripts/test-santa-api.mjs      # Santa Misteri: API (pelayan baharu)
BASE=http://localhost:3900 python3 scripts/test-santa-ui.py     # Santa Misteri: UI (pelayan baharu, ~2 minit)
BASE=http://localhost:3500 python3 scripts/test-results.py   # keputusan penuh (pelayan baharu)
node scripts/test-repair.mjs               # perancang pembetulan (unit)
node scripts/test-audio.mjs                 # susunan muzik
BASE=http://localhost:3100 node scripts/test.mjs      # API (~2.5 minit, termasuk luput token)
BASE=http://localhost:3100 python3 scripts/test-ui.py # UI Playwright (perlu Chrome + playwright)
BASE=http://localhost:3700 node scripts/test-repair-api.mjs   # pembetulan: API (pelayan baharu)
BASE=http://localhost:3400 python3 scripts/test-repair-ui.py  # pembetulan: UI admin (pelayan baharu)
BASE=http://localhost:3100 python3 scripts/test-audio-ui.py # ujian muzik/bunyi (volum, senyap, navigasi)
```

`test-ui.py` mengundi dan menjana kod pada pelayan sasaran, jadi jalankannya pada pelayan dev yang baru dimulakan.

## Struktur

- `app/` halaman dan API (`api/reveal`, `api/reveal/open`, `api/admin/*`, `api/scores`, `api/event`, `api/health`)
- `lib/` logik: keselamatan, storan, undian, integriti, kiraan detik, enjin permainan, pengesahan skor
- `components/` komponen UI dan permainan
- `scripts/` ujian

## Event upgrade (Fasa A–D)

- **Aktif permainan dilindungi / Active-game protection:** while a room is live the 4 bottom-nav items are disabled; **Keluar/Exit** (with confirmation) leaves safely and passes the host role on. Finished rooms never auto-restore; **Main Baharu** returns to the Arcade for a fresh room.
- **Jemputan / Invites:** host gets Copy Code, WhatsApp, QR; every Join area has a camera **Scan QR** (camera only on tap, stopped on close, manual fallback). An invite dies when the host starts. All players see the same server-timed 3-2-1 countdown.
- **Emoji Challenge:** 24 clues per tier; each player gets a DIFFERENT clue each round (no repeats per player, same difficulty mix for all).
- **Family Quiz:** every player (host included) must add at least one original question; the quiz mixes built-in and family questions, nobody sees their own question, everyone gets the same count and mix. The bank stays server-side.
- **Pelepasan 4 PM / Release gate:** Family Quiz and Emoji Challenge are locked until **Sat 26 Dec 2026, 4:00 PM MYT** (`lib/schedule.js`, enforced server-side on create/join/invite/actions; fail-closed). The Mystery Giver reveal (6 PM) is unchanged and separate.
- **Musim acara / Event season:** from 4 PM all leaderboards and the Family Champion start a new **Acara/Event** season; earlier records stay under **Sejarah/History** (nothing is deleted, no cron). A multiplayer match belongs to the season of its server START time; single-player scores are attributed by submission time (a run started just before 4 PM and submitted after counts as event).
- **Podium:** gold/silver/bronze stage above the full ranking (ties share a place).
- Tests: set `GAME_SCHEDULE_NOW_MS` (ignored in production builds) to simulate the clock, e.g. `scripts/test-schedule.mjs` (MODE=pre/post) and `scripts/test-release-ui.py`.

## V3 progress (see RESUME NOTE)

Done and tested: server-stamped single-player runs (season fixed at start; forged/duplicate run ids refused; not cheat-proof), tie-aware standings and podium, safe match references (no room codes in public views), role-aware nav (Admin only with a server-verified admin session; `/api/admin/session`), "ABUMAR Gift Exchange · Family Gathering 2026" branding and page titles, desktop layouts, shared stats adapter (`lib/rooms/stats.js`), Profile page with XP/levels/achievements and PIN-verified nickname/banner (`/api/profile`, `/api/profile/session`).

RESUME NOTE (V4) — done: neutral Family Gathering branding; optional sign-in with Ranked/Practice; avatars + admin approval tab; profile rework; Guess Family Birthday (8th game, locked until 16:00 MYT, official/private only, admin-only consented import, answers/dataset scrubbed at match end); /event-tv; admin Acara tab (Event Control Centre, feedback, birthday import); safe PWA (manifest, neutral icons, static-only service worker); winner certificates (/sijil); rating/feedback; About (/tentang). NOT done (deferred): Tournament mode, match replay. Not received: brand kit zip (neutral original icons are used). Test flag GAME_AUTH_OPTIONAL is ignored in production. Admin leaderboard tools only manage the History boards.

## V5 (targeted fixes + personalised profile) — RESUME NOTE
- Event TV (`/event-tv`) is now a full-viewport presentation layer (portal to `<body>`, normal nav/footer hidden), with an exit link and a user-activated fullscreen button; schedule order 3 PM → 4 PM → 6 PM.
- `lib/gamemeta.js` is the single registry of game names/icons (leaderboard, profile, certificates, TV).
- Birthday Corner: `GET/POST /api/profile/birthday` (no-store, server-side visibility: owner/admin/family-with-opt-in; minors need admin-recorded guardian consent). Maths in `lib/bdcorner.js` (Asia/Kuala_Lumpur; Chinese New Year table 1900–2030; leap-day policy 29 Feb → 28 Feb). Dates are imported/linked/corrected by the admin only (Acara tab); nothing is hardcoded.
- Family-only account `f01` (Emi): `lib/family.js`. NOT a gift/event participant (id never matches `^p\d{2}$`). Provisioned manually by the admin (Acara tab → type SAHKAN); the code is shown once, only its hash is stored. Never created by deploy. Practice rooms only.
- Env test switches (ignored in production): `BDAY_NOW_MS` (birthday clock), plus the existing `GAME_SCHEDULE_NOW_MS`.
- Tests: `scripts/test-v5.mjs`, `test-bdcorner.mjs`, `test-tv-ui.py`, `test-v5-ui.py` (all synthetic).

## V5.1 (universal join, profile hero, live TV + rehearsal) — RESUME NOTE
- Join Room card on `/bermain`: `GET /api/rooms?resolve=1&code=` (rate-limited, returns only valid/reason/game/ranked) routes to the right lobby; per-game join screens still work. Preserved through login.
- Profile: one shared hero (avatar overlaps banner; name once, distinct nickname once, bio only if non-empty and different). Emi gets a compact "Ahli Keluarga" badge and a separate event-status row.
- Avatars: a validated owner upload is auto-approved; family sharing and the new public-TV opt-in (`tv`) stay explicit; admin block (`blk`) is never auto-republished. Admin has a one-time "approve pending" action (type SAHKAN). TV avatars also need adult/guardian clearance (`lib/tvavatar.js`).
- Birthdays: unknown year = AGE UNVERIFIED (fail closed). Admin import is `name,YYYY-MM-DD` CSV with a dry-run preview, then an explicit upsert (no silent overwrite or delete; no auto-linking).
- `/event-tv`: light cheerful theme, 7 s polling (paused when hidden), server-clock countdown, stale banner, one confetti/highlight per new match ref, TV-only snow/sleigh and synthesized Jingle Bells (user-started, independent toggles). Admin-only REHEARSAL/UJIAN mode reads one Practice room (`/api/admin/rehearsal`, read-only, never writes).
- Tests: `scripts/test-v51.mjs` (API), `test-v51-ui.py` (screenshots to /tmp/v51shots), `test-v51-tv-live.py` (needs `GAME_AUTH_OPTIONAL=1`, plays synthetic matches via `scripts/tv-play.mjs`; never use against production).
- Not verified: real phone camera/audio/PWA install, production Redis, deployment.

## V5.2 (mobile dialog + PIN usability) — RESUME NOTE
- `components/Dialog.js`: shared portal-on-body modal (fixed to the viewport, z 1000 above header z90/nav z60, focus trap, Escape, scroll restored). Used by admin confirmations, PIN result, unlock, Emi code regenerate, and the room exit dialog. Root cause of the invisible iPhone dialog: the old `.overlay` rendered inside the page tree, so its centered box could land off-screen when scrolled.
- Stale "Terkunci · baki 1 saat": the countdown tick lagged the refresh time, producing negative elapsed time so every UNLOCKED row showed 1 second. Fixed + locks now reconcile with the server at expiry and on page wake.
- Admin: Jana Semula/Unlock/Emi-regenerate need explicit confirmation; the new PIN is shown in a dialog with Copy PIN / Copy WhatsApp Message (memory only). Login sheet has forgotten-PIN guidance.
- Not built: self-service PIN change (touches the PIN index/uniqueness and lockout; too risky right before the event).
- Test: `scripts/test-v52-modal-ui.py` (screenshots in /tmp/v52shots).

## V5.3 (stabilization, feature freeze) — RESUME NOTE
- Admin: compact Birthday Management (`components/AdminBirthdays.js`: search, filters, one expandable record, `type=date` correction box that never shows stored dates, guardian badge). Pending avatars now use ONE definition (`isPendingAvatar` in `lib/avatar.js`, photo + shared + not approved + not blocked) over gift participants AND family accounts in every admin view.
- Adult birthday sharing needs only the owner's consent (known birth year, 18+). Minors and unknown ages stay closed until an admin records guardian consent.
- Session: `ss_prof` is now INACTIVITY-based (2 h from last activity, refreshed by `GET /api/profile/session` on focus/visible/every 10 min) with an ABSOLUTE cap of 12 h from the PIN login (`iat` never moves). A room is authorised by its own room token, so an expired login never ejects a player from a live room; creating or joining a NEW ranked room after expiry asks for login again.
- Certificates: date added, one-page landscape A4 print/PDF. Source is unchanged: recorded ranked podium finishes only.
- Arcade: Bila Malam Menjelma moved to a separate "Permainan Bonus / Bonus Games" section (8 native cards in the main grid).
- Family guide: `PANDUAN-ACARA.md` (Malay).
- Tests: `scripts/test-v53-admin-ui.py`, `test-v53-session.mjs` (server with `PSESSION_TTL_S=4`), `test-v53-cert.py`, `test-v53-locked-ui.py`.

## Deployment verification (do this on the live URL after every deploy)
1. Vercel shows the deployment as Ready for the commit you expect; open the live URL (no certificate warning).
2. `/api/health` answers ok; `/api/participants` lists the participants. In production, storage must be Upstash Redis (the app refuses in-memory storage).
3. Log in with a REAL PIN on a phone, open `/profil`, `/bermain`, `/sijil`. Do not create test scores on production; use Practice mode for checks.
4. Open `/event-tv` on the TV browser; confirm it loads, the stale banner is absent and Main Muzik works.
5. Admin: log in, check Ringkasan counts (participants 23, draw locked), Avatar tab pending count equals the Acara tab count.
6. Confirm the schedule gates: games locked until 4:00 PM MYT on 26 Dec 2026; the reveal at 6:00 PM MYT.
7. Reload the installed PWA twice to pick up a new version; authenticated pages and `/api` are never cached (`public/sw.js` caches versioned static files only).

## Rollback
- Vercel dashboard: Deployments > pick the last known-good deployment > Promote to Production (instant, no data change). Data lives in Upstash and is untouched by a rollback.
- Known-good commits: `e4304cb` (V5.2), then this V5.3 release commit. Roll back with `git revert <sha>` and push; never force-push.
- Never reset the database, redraw, or regenerate PINs as part of a rollback.

## Known limitations (V5.3)
- Not verified on real devices: camera QR scanning, audio on real speakers, multiplayer on several phones at once, PWA install/update (only Emi PIN recovery was tested by the owner on an iPhone).
- Local tests use in-memory storage; production Redis behaviour is not proven by them.
- Bila Malam Menjelma opens in a new tab by default; iframe embedding is unverified (`NEXT_PUBLIC_EXT_EMBED_MALAM=1` enables the wrapper).
- No self-service PIN change; the admin regenerates a PIN after the person asks.
- Deferred after the freeze: tournaments, replays, friends, other new features.

## V5.4 (final hotfix) — RESUME NOTE
- A1 Universal Join QR: the camera dialog is now portalled to `document.body` (same fix pattern as V5.2), waits for the video element instead of giving up silently, and `Permissions-Policy` is `camera=(self)` (it was `camera=()`, which blocks `getUserMedia` on Chromium browsers). The component is shared with the per-game scanner. NOT reproduced on a real iPhone: the exact cause of the owner's failure is unconfirmed; real-iPhone camera is unverified.
- A2 Safe resume: a login-bound member of a live (not finished) room can re-enter even if the lobby is full or the match started (`joinRoom(..., bound)` rotates that member's token; old token stops working). `resolveRoom(code, viewerId)` lets the Universal Join accept them. Never from a typed name or room code alone; kicked, departed or finished rooms are never recovered. Anonymous Practice has no proof, so it fails closed with guidance (return to the original tab, or create/join a new room). Token lifetime: the room token lives in `localStorage` (`ssgame-room-session`) until the room finishes/closes or the player leaves; the login cookie is 2 h sliding (12 h cap). Same-browser tabs already shared that token.
- B1 Host lobby: big code, large QR with quiet zone, game/mode/occupancy/ready, withdrawn when full. Server withholds `invite` when full.
- B2 (linked Auto Presentation on Event TV): NOT built. A room-scoped, expiring, revocable display authorisation needs new server state and endpoints; too risky for a freeze. The public TV dashboard and admin rehearsal are unchanged.
- C: equal Arcade card heights per row. The Sijil footer is the mandated developer credit line, left unchanged.
- Tests: `test-v54-qr-ui.py` (21), `test-v54-resume.mjs` (19), `test-v54-lobby-ui.py` (19).
- V5.4 leaderboard polish (UI only): medal badges with localized place names (Pertama/Kedua/Ketiga, "Tempat n" after), match references (`M-XXXXXXXX`) no longer shown on `/papan-markah` (still in the API and admin), recent-match cards (game, date, time, settings, player count, avatars, medals, scores), a chosen player's records come from the server for the chosen season ("Belum ada rekod" when none; device-local scores only when nobody is chosen). Test: `test-v54-board-ui.py` (32). Stale card-count assertions in `test-newgames-ui.py`/`test-rounds-ui.py` now exclude the external Bonus card.
