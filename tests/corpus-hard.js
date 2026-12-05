/*
 * Kasus sulit: penulisan yang sengaja di luar jangkauan aturan.
 * Korpus ini TIDAK dipakai untuk menyetel aturan. Gunanya menunjukkan batas
 * pendekatan tanpa AI secara jujur, dan jadi daftar kerja untuk versi berikutnya.
 */
module.exports = [
    // Nama tanpa sapaan atau label
    '{{name|Budi Santoso}} datang ke kantor kemarin sore.',
    'Saya sudah bicara dengan {{name|Rina}} soal kontraknya.',
    // Sapaan huruf kecil semua
    'mohon dihubungi bapak {{name|budi santoso}} secepatnya.',
    // Alamat tanpa kata kunci jalan
    'Ia tinggal di {{address|Cibeunying Kaler, Bandung}} sejak 2019.',
    // NIK diberi spasi
    'NIK {{nik|3299 0145 0690 0002}} tertera di formulir.',
    // Email disamarkan manual
    'Email saya {{email|budi [at] example [dot] com}}.',
    // Nomor HP ditulis dengan kata
    'Telepon ke {{phone|nol delapan satu dua tiga empat lima enam tujuh delapan}}.',
    // Tanggal lahir tanpa label
    'Klien kelahiran {{dob|17 Agustus 1985}} itu belum hadir.',
    // Rekening tanpa kata kunci
    'Silakan kirim ke {{account|1234567890}} paling lambat besok.',
    // Yang tetap tertangkap walau tidak rapi
    'hp: {{phone|0812 3456 7890}}, email: {{email|BUDI@EXAMPLE.COM}}',
];
