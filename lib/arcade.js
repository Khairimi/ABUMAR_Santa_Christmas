import { t } from "./i18n";
// ABUMAR Arcade catalog. Only fully implemented games are listed (and therefore playable).
// kind "single" -> opens the existing participant selection + game flow on /bermain; "multi" -> room create/join page.
export const arcadeGames = () => [
  { id: "catcher", kind: "single", title: t("Santa Gift Catcher"), players: t("1 pemain"),
    desc: t("Tangkap hadiah yang jatuh dengan Santa. 30 saat, makin lama makin laju!"),
    how: [t("Seret jari pada skrin, guna butang besar, atau tekan anak panah ← →."), t("Tangkap hadiah yang jatuh untuk mendapat mata."), t("Anda ada 30 saat. Makin lama makin laju!")],
    win: t("Dapatkan markah setinggi mungkin dalam 30 saat. Selepas tamat, pilih nama anda daripada senarai untuk menghantar markah ke Papan Markah.") },
  { id: "memory", kind: "single", title: t("Christmas Memory Match"), players: t("1 pemain"),
    desc: t("Cari pasangan gambar Krismas. Pilih mod Mudah (4 pasang) atau Biasa (8 pasang)."),
    how: [t("Pilih mod Mudah atau Biasa."), t("Buka dua kad dan cari gambar yang sama."), t("Padankan semua pasangan dengan langkah paling sedikit.")],
    win: t("Siapkan semua pasangan. Masa dan langkah yang lebih baik memberi markah lebih tinggi. Pilih nama anda untuk menghantar markah.") },
  { id: "dice", kind: "multi", href: "/bermain/dadu", title: t("Santa Dice Race"), players: t("2–23 pemain"),
    desc: t("Balas dadu bersama keluarga. Siapa sampai sasaran dahulu?"),
    how: [t("Hos mencipta bilik dan berkongsi kod."), t("Pemain lain menyertai dengan kod itu."), t("Bergilir membaling dadu dan kumpul mata.")],
    win: t("Pemain pertama yang mencapai sasaran menang. Hos memilih sama ada hanya pemenang, 3 teratas atau semua kedudukan.") },
  { id: "gifts", kind: "multi", href: "/bermain/hadiah", title: t("Mystery Gift Battle"), players: t("2–23 pemain"),
    desc: t("Buka kotak hadiah misteri. Ada mata untung, mata rugi dan bonus!"),
    how: [t("Hos mencipta bilik dan memilih bilangan pusingan."), t("Setiap pemain membuka satu kotak pada gilirannya. Kotak yang sudah dibuka tidak boleh dipilih lagi."), t("Pelayan menyembunyikan mata dalam setiap kotak: ada yang positif, negatif dan bonus.")],
    win: t("Jumlah mata tertinggi selepas semua pusingan menang. Jika seri: lebih banyak kotak bonus, kemudian lebih sedikit penalti, kemudian yang masuk bilik dahulu. Mata permainan sahaja, tiada wang sebenar.") },
  { id: "number", kind: "multi", href: "/bermain/nombor", title: t("Guess the Secret Number"), players: t("2–23 pemain"),
    desc: t("Teka nombor rahsia. Petunjuk lebih tinggi atau lebih rendah membantu anda!"),
    how: [t("Hos memilih julat nombor dan jumlah kemenangan pusingan."), t("Pemain bergilir meneka. Anda akan diberitahu jika nombor rahsia lebih tinggi atau lebih rendah."), t("Tekaan yang betul memenangi pusingan dan pusingan baharu bermula.")],
    win: t("Pemain pertama yang memenangi bilangan pusingan sasaran menang. Jika seri pada akhir: tekaan lebih sedikit, kemudian yang masuk bilik dahulu.") },
];
