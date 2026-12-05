# Samarkan

Samarkan NIK, nomor HP, rekening, dan data pribadi Indonesia lainnya di teks atau file CSV sebelum dibagikan. Semua proses berjalan di browser, tanpa AI dan tanpa server, jadi datanya tidak pernah keluar dari komputer pengguna.

**Demo:** https://javasalfreda.github.io/samarkan/

![Tampilan Samarkan: teks asli di kiri, hasil penyamaran berwarna per jenis data di kanan](docs/screenshot.png)

## Fitur

- **Mode teks:** tempel surat, catatan konsultasi, atau email. Hasilnya langsung tampil dengan penanda berwarna per jenis data. Klik penanda untuk mengembalikan teks yang ternyata bukan data pribadi.
- **Mode CSV:** unggah file, lalu atur tindakan per kolom: samarkan seluruh sel, pindai isi sel, biarkan, atau hapus kolom. Jenis kolom ditebak dari nama kolom dan isinya. Pemisah koma, titik koma, dan tab dikenali otomatis.
- **Tiga cara menyamarkan:** sebagian, label bernomor, atau data palsu yang konsisten.
- **Pilih jenis data:** setiap jenis bisa dimatikan kalau tidak perlu disamarkan.

## Privasi

- Tidak ada server. Situs ini hanya file statis (HTML, CSS, JavaScript) tanpa library pihak ketiga.
- Content Security Policy di `index.html` memasang `connect-src 'none'`, sehingga browser memblokir semua `fetch`, XHR, dan WebSocket. Halaman ini secara teknis tidak bisa mengirim data ke mana pun.
- Font disajikan dari repo sendiri, bukan dari Google Fonts.
- Tidak ada penyimpanan: teks dan file hilang begitu tab ditutup.

## Jenis data yang dikenali

| Jenis | Cara mendeteksi |
| --- | --- |
| NIK | 16 digit, divalidasi strukturnya: kode provinsi, kab/kota dan kecamatan bukan 00, tanggal lahir DDMMYY yang masuk akal (perempuan: tanggal + 40), nomor urut bukan 0000 |
| Nomor telepon | Seluler `08…`, `+62 8…`, `62 8…` (10–13 digit) dan telepon rumah `(021) …`, `0274 …` |
| Email | Pola standar |
| NPWP | Format `99.999.999.9-999.999`, atau 15 digit polos jika ada kata "NPWP" di dekatnya |
| Nomor kartu | 13–19 digit, awalan 3/4/5/6, lolos algoritma Luhn |
| Nomor rekening | 8–16 digit setelah kata kunci (rek, rekening, no. rek) atau nama bank (BCA, BRI, Mandiri, …) |
| Nomor paspor | 1–2 huruf + 6–7 digit setelah kata "paspor" |
| Tanggal lahir | Tanggal setelah label (tanggal lahir, TTL, lahir di) |
| Nama orang | Kata berhuruf kapital setelah sapaan atau peran (Bapak, Ibu, Sdr., a.n., Penggugat, Terdakwa, …) atau label "Nama:". Gelar dan jabatan dibuang |
| Alamat | Label "Alamat:" atau kata kunci Jl., Jalan, Gg., Perum, Blok, RT/RW, dibaca sampai akhir kalimat |

Kalau dua temuan bertumpuk, jenis yang polanya pasti (NIK, telepon, email, dan sejenisnya) menang. Temuan yang lebih kabur (nama, alamat, tanggal lahir) dipotong supaya tidak menimpanya.

## Tiga cara menyamarkan

| Cara | Contoh | Cocok untuk |
| --- | --- | --- |
| Sebagian | `0812-****-*890`, `B*** S***` | Dokumen yang masih perlu dikenali sekilas |
| Label | `[TELEPON_1]`, `[NAMA_2]` | Berbagi dokumen ke pihak lain atau ke alat AI. Nilai yang sama selalu mendapat nomor yang sama |
| Data palsu | `0800-5521-9043`, `pengguna1@example.com` | Data uji. NIK palsu diawali kode provinsi 99 dan email memakai domain `example.com`, jadi tidak mungkin milik orang sungguhan |

## Akurasi

Diukur dengan `npm run evaluate`. Temuan dihitung benar kalau jenisnya sama dan menutupi minimal 50% nilai yang dilabeli.

**Korpus utama** (47 kalimat, `tests/corpus.js`) berisi kasus umum dan jebakan, seperti nomor invoice 16 digit, nomor perkara, "Ibu Kota", "Pak RT", dan "Tergugat II". Korpus ini ditulis bersama aturannya, jadi berfungsi sebagai tes regresi, bukan ukuran akurasi independen.

| Jenis data | Benar | Salah tangkap | Terlewat | Presisi | Recall |
| --- | ---: | ---: | ---: | ---: | ---: |
| NIK | 5 | 0 | 0 | 100% | 100% |
| NPWP | 2 | 0 | 0 | 100% | 100% |
| Nomor paspor | 2 | 0 | 0 | 100% | 100% |
| Nama orang | 10 | 0 | 0 | 100% | 100% |
| Tanggal lahir | 3 | 0 | 0 | 100% | 100% |
| Nomor telepon | 6 | 0 | 0 | 100% | 100% |
| Email | 3 | 0 | 0 | 100% | 100% |
| Alamat | 5 | 0 | 0 | 100% | 100% |
| Nomor kartu | 3 | 0 | 0 | 100% | 100% |
| Nomor rekening | 2 | 0 | 0 | 100% | 100% |
| **Total** | 41 | 0 | 0 | 100% | 100% |

**Kasus sulit** (10 kalimat, `tests/corpus-hard.js`) sengaja berisi penulisan di luar jangkauan aturan dan tidak dipakai untuk menyetel aturan. Hasilnya menunjukkan batas pendekatan tanpa AI: tidak ada salah tangkap, tapi sebagian besar terlewat.

| Jenis data | Benar | Salah tangkap | Terlewat | Presisi | Recall |
| --- | ---: | ---: | ---: | ---: | ---: |
| NIK | 0 | 0 | 1 | 100% | 0% |
| Nama orang | 0 | 0 | 3 | 100% | 0% |
| Tanggal lahir | 0 | 0 | 1 | 100% | 0% |
| Nomor telepon | 1 | 0 | 1 | 100% | 50% |
| Email | 1 | 0 | 1 | 100% | 50% |
| Alamat | 0 | 0 | 1 | 100% | 0% |
| Nomor rekening | 0 | 0 | 1 | 100% | 0% |
| **Total** | 2 | 0 | 9 | 100% | 18% |

Yang terlewat: nama tanpa sapaan, sapaan huruf kecil, alamat tanpa kata kunci jalan, NIK yang diberi spasi, email yang ditulis `[at]`, nomor HP yang ditulis dengan kata, tanggal lahir tanpa label, dan rekening tanpa kata kunci.

## Menjalankan di komputer sendiri

Tidak perlu instalasi. Buka `index.html` langsung di browser, atau jalankan server lokal:

```bash
python3 -m http.server 8000
# buka http://localhost:8000
```

## Tes

Butuh Node.js 18 atau lebih baru, tanpa dependensi tambahan.

```bash
npm test            # 15 tes unit, termasuk korpus evaluasi
npm run evaluate    # tabel presisi dan recall per jenis data
```

## Deploy ke GitHub Pages

1. Buat repository baru bernama `samarkan` dengan visibilitas **Public**. GitHub Pages untuk repo privat butuh paket berbayar.
2. Buka **Settings**, lalu **Pages**. Di bagian **Build and deployment**, ubah **Source** menjadi **GitHub Actions**.
3. Upload semua isi folder proyek ini ke repo, termasuk folder tersembunyi `.github`. Di Mac, tekan Cmd+Shift+. di Finder supaya folder itu terlihat.
4. Buka tab **Actions**. Workflow "Tes dan deploy ke GitHub Pages" akan menjalankan tes lalu mempublikasikan situs ke `https://<username>.github.io/samarkan/`.

Kalau workflow sempat berjalan sebelum langkah 2, buka run yang gagal di tab Actions lalu klik **Re-run all jobs**. Setiap push ke branch `main` akan menjalankan tes dan deploy ulang. Kalau tes gagal, situs tidak diperbarui.

## Struktur proyek

```
index.html                  Halaman (dengan Content Security Policy)
assets/samarkan-core.js     Mesin deteksi, penyamaran, dan CSV (dipakai browser dan Node)
assets/app.js               Antarmuka
assets/style.css            Tampilan
assets/fonts/               Plus Jakarta Sans, IBM Plex Mono (SIL OFL)
tests/core.test.js          Tes unit (node:test)
tests/corpus.js             Korpus utama berlabel
tests/corpus-hard.js        Kasus sulit
tests/evaluate.js           Skrip evaluasi presisi/recall
.github/workflows/deploy.yml  Tes otomatis + deploy ke GitHub Pages
```

## Keterbatasan dan rencana pengembangan

- Hasil penyamaran tetap perlu diperiksa manusia. Alat ini membantu, bukan menjamin anonimisasi.
- Nama dan alamat di kalimat bebas tanpa penanda belum tertangkap. Langkah berikutnya: model NER bahasa Indonesia yang berjalan lokal di browser, supaya data tetap tidak keluar.
- Format lain yang bisa ditambahkan: NIK berspasi, nomor kendaraan, dan file Excel (.xlsx).

## Lisensi

MIT. Font memakai SIL Open Font License 1.1.
