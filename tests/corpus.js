/*
 * Korpus evaluasi: kalimat berisi data FIKTIF dengan label {{jenis|nilai}}.
 * Kalimat tanpa label adalah jebakan: tidak boleh ada yang terdeteksi.
 * NIK memakai kode kabupaten 99 (tidak ada di dunia nyata), kartu memakai nomor uji resmi.
 */
module.exports = [
    // NIK
    'NIK pemohon {{nik|3299014506900002}} sesuai KTP.',
    'Nomor induk kependudukan: {{nik|3599011203850003}}',
    'Data KTP {{nik|7399020101800004}} dan {{nik|5199014107000006}} sudah dicek.',
    'Nomor 1234567890123456 adalah nomor seri dokumen, bukan NIK.',
    'NIK 3201013002900001 tidak valid karena tanggal 30 Februari.',
    'Kode 9901010101900001 memakai kode provinsi yang tidak ada.',

    // Telepon
    'Hubungi {{phone|0812-3456-7890}} atau {{phone|081398765432}} pada jam kerja.',
    'WA: {{phone|+62 812 3456 7890}}',
    'Kantor pusat {{phone|(021) 5551234}}, cabang Yogyakarta {{phone|0274 512345}}.',
    'Nomor surat 0812/SK/2026 diterbitkan bulan lalu.',
    'Kode promo 08123 berlaku sampai akhir tahun.',

    // Email
    'Kirim berkas ke {{email|budi.santoso@example.com}} sebelum Jumat.',
    'Tembusan: {{email|rina_w+arsip@contoh.co.id}}',

    // NPWP
    'NPWP perusahaan {{npwp|01.234.567.8-901.000}}.',
    'NPWP {{npwp|012345678901000}} terdaftar di KPP Pratama.',
    'Kode barang 012345678901234 tersedia di gudang.',

    // Kartu
    'Bayar dengan kartu {{card|4111 1111 1111 1111}}.',
    'Kartu kredit {{card|5555-5555-5555-4444}} ditolak.',
    'Nomor Amex {{card|378282246310005}} untuk pengujian.',
    'Nomor pesanan 4111 1111 1111 1112 sedang diproses.',

    // Rekening
    'Transfer ke No. Rek: {{account|1234567890}} a.n. {{name|Dewi Lestari}}.',
    'Rekening Mandiri {{account|123-00-1234567-8}} untuk pembayaran.',
    'Lihat rekomendasi 12345678 pada lampiran.',

    // Paspor
    'Paspor No. {{passport|B1234567}} berlaku hingga 2030.',
    'Nomor paspor: {{passport|X 7654321}}',

    // Tanggal lahir
    'Tanggal lahir: {{dob|17-08-1985}}',
    'TTL: {{dob|Surabaya, 2 Januari 1979}}',
    'Ia lahir di {{dob|Medan, 21 April 1990}}.',
    'Rapat dilaksanakan tanggal 3 Desember 2026 pukul 10.00.',

    // Nama
    'Surat ini ditujukan kepada Bapak {{name|Budi Santoso}} dan Ibu {{name|Rina Wulandari}}.',
    'Sdr. {{name|Andi Pratama}} hadir sebagai saksi.',
    'Terdakwa {{name|AHMAD FAUZI}} didampingi penasihat hukum.',
    'Penggugat, {{name|Siti Aminah}}, mengajukan gugatan pada 2025.',
    'Nama: {{name|Joko Susilo}}',
    'Pak Haji {{name|Ahmad Dahlan}} memimpin rapat warga.',
    'Ibu Kota Jakarta akan dipindahkan.',
    'Pak RT sudah menandatangani surat pengantar.',
    'Tergugat II tidak hadir dalam persidangan.',
    'Majelis Hakim menunda sidang.',

    // Alamat
    'Alamat: {{address|Jl. Merdeka No. 10, Bandung}}',
    'Klien tinggal di {{address|Jalan Gatot Subroto Kav. 5, Jakarta Selatan}} dan bekerja di Bekasi.',
    'Rumahnya di {{address|Perum Griya Asri Blok C2 No. 7}}.',
    'Surat pengantar dari {{address|RT 02/RW 05}} terlampir.',
    'Ia jalan kaki ke kantor setiap pagi.',
    'Jalan menuju kesepakatan masih panjang.',

    // Campuran seperti dokumen nyata
    'Yth. Ibu {{name|Maya Kusuma}}, NIK {{nik|1299031512990005}}, alamat {{address|Jl. Cempaka Putih No. 21, Medan}}, HP {{phone|0857 1234 5678}}.',
    'Pelapor atas nama {{name|Hendra Wijaya}} ({{email|hendra.w@example.com}}) melaporkan kejadian pada 12 Mei 2026.',
];
