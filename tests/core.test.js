// Jalankan: node --test   (Node 18 ke atas, tanpa dependensi)
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../assets/samarkan-core.js');
const { evaluate, mainCorpus, hardCorpus } = require('./evaluate.js');

const typesOf = text => S.detect(text).map(d => d.type);
const valuesOf = (text, type) => S.detect(text).filter(d => d.type === type).map(d => d.value);

test('validasi NIK memeriksa provinsi, tanggal lahir, dan nomor urut', () => {
    assert.equal(S.isValidNik('3299014506900002'), true, 'perempuan: tanggal + 40');
    assert.equal(S.isValidNik('3599011203850003'), true);
    assert.equal(S.isValidNik('9901010101900001'), false, 'provinsi 99 tidak ada');
    assert.equal(S.isValidNik('3201013002900001'), false, '30 Februari');
    assert.equal(S.isValidNik('3299014506900000'), false, 'nomor urut 0000');
    assert.equal(S.isValidNik('3200014506900002'), false, 'kab/kota 00');
    assert.equal(S.isValidNik('329901450690000'), false, '15 digit');
});

test('Luhn untuk nomor kartu', () => {
    assert.equal(S.luhnValid('4111 1111 1111 1111'), true);
    assert.equal(S.luhnValid('4111 1111 1111 1112'), false);
});

test('mendeteksi tiap jenis data', () => {
    assert.deepEqual(valuesOf('NIK 3299014506900002.', 'nik'), ['3299014506900002']);
    assert.deepEqual(valuesOf('HP 0812-3456-7890 dan +62 811 2233 4455', 'phone'), ['0812-3456-7890', '+62 811 2233 4455']);
    assert.deepEqual(valuesOf('Telp (021) 5551234', 'phone'), ['(021) 5551234']);
    assert.deepEqual(valuesOf('ke budi.s@example.com.', 'email'), ['budi.s@example.com']);
    assert.deepEqual(valuesOf('NPWP 01.234.567.8-901.000', 'npwp'), ['01.234.567.8-901.000']);
    assert.deepEqual(valuesOf('kartu 5555-5555-5555-4444', 'card'), ['5555-5555-5555-4444']);
    assert.deepEqual(valuesOf('No. Rek: 1234567890', 'account'), ['1234567890']);
    assert.deepEqual(valuesOf('Paspor No. B1234567', 'passport'), ['B1234567']);
    assert.deepEqual(valuesOf('TTL: Surabaya, 2 Januari 1979', 'dob'), ['Surabaya, 2 Januari 1979']);
    assert.deepEqual(valuesOf('kepada Bapak Budi Santoso, terima kasih', 'name'), ['Budi Santoso']);
    assert.deepEqual(valuesOf('Alamat: Jl. Merdeka No. 10, Bandung', 'address'), ['Jl. Merdeka No. 10, Bandung']);
});

test('tidak menyamarkan angka dan kata yang bukan data pribadi', () => {
    [
        'Nomor 1234567890123456 adalah nomor seri.',
        'Invoice INV-2026-0001234567890123',
        'Perkara 1234/Pdt.G/2026/PN.Bdg',
        'Nomor surat 0812/SK/2026',
        'Lihat rekomendasi 12345678',
        'Ibu Kota Jakarta, Pak RT, Tergugat II, Majelis Hakim',
        'Ia jalan kaki. Jalan menuju kesepakatan masih panjang.',
        'Rapat tanggal 3 Desember 2026.',
    ].forEach(text => assert.deepEqual(typesOf(text), [], text));
});

test('gelar dan jabatan dibuang dari nama', () => {
    assert.deepEqual(valuesOf('Pak Haji Ahmad Dahlan memimpin rapat', 'name'), ['Ahmad Dahlan']);
    assert.deepEqual(valuesOf('Tergugat II, Siti Aminah, hadir', 'name'), ['Siti Aminah']);
});

test('alamat berhenti di nomor telepon dan di akhir kalimat', () => {
    const text = 'Alamat: Jl. Mawar No. 5, Bandung, Telp 0812-3456-7890';
    assert.deepEqual(valuesOf(text, 'address'), ['Jl. Mawar No. 5, Bandung']);
    assert.deepEqual(valuesOf(text, 'phone'), ['0812-3456-7890']);
    assert.deepEqual(valuesOf('Ia tinggal di Jalan Sudirman No. 5. Kemudian pindah.', 'address'), ['Jalan Sudirman No. 5']);
});

test('jenis yang dimatikan tidak dideteksi', () => {
    const found = S.detect('Email a@example.com, HP 081234567890', { types: ['email'] });
    assert.deepEqual(found.map(d => d.type), ['email']);
});

test('mode sebagian mempertahankan bentuk', () => {
    const s = S.createSession(1);
    assert.equal(S.maskValue('nik', '3299014506900002', 'partial', s), '32************02');
    assert.equal(S.maskValue('phone', '0812-3456-7890', 'partial', s), '0812-****-*890');
    assert.equal(S.maskValue('card', '4111 1111 1111 1111', 'partial', s), '**** **** **** 1111');
    assert.equal(S.maskValue('email', 'budi@example.com', 'partial', s), 'b***@example.com');
    assert.equal(S.maskValue('name', 'Budi Santoso', 'partial', s), 'B*** S***');
});

test('mode label memberi nomor yang konsisten', () => {
    const s = S.createSession(1);
    const text = 'Budi: 0812-3456-7890. Rina: 0813-1111-2222. Budi lagi: 0812 3456 7890.';
    const result = S.maskText(text, S.detect(text), 'label', s).text;
    assert.equal(result, 'Budi: [TELEPON_1]. Rina: [TELEPON_2]. Budi lagi: [TELEPON_1].');
});

test('data palsu konsisten dan tidak mungkin milik orang sungguhan', () => {
    const s = S.createSession(7);
    const nik = S.maskValue('nik', '3299014506900002', 'fake', s);
    assert.equal(nik, S.maskValue('nik', '3299014506900002', 'fake', s));
    assert.match(nik, /^99\d{14}$/);
    assert.equal(S.isValidNik(nik), false);
    assert.match(S.maskValue('email', 'budi@gmail.com', 'fake', s), /@example\.com$/);
    assert.match(S.maskValue('phone', '+62 812-3456-7890', 'fake', s), /^\+62 800-\d{4}-\d{4}$/);
    assert.equal(S.maskValue('phone', '0812-3456-7890', 'fake', s).replace(/\D/g, '').slice(1), S.maskValue('phone', '+62 812-3456-7890', 'fake', s).replace(/\D/g, '').slice(2));
});

test('parser CSV: tanda kutip, baris baru di sel, titik koma, BOM', () => {
    const { rows, delimiter } = S.parseCSV('﻿nama;catatan\r\n"Santoso; Budi";"baris 1\nbaris 2"\r\nRina;"kata ""kutip"""\r\n');
    assert.equal(delimiter, ';');
    assert.deepEqual(rows, [['nama', 'catatan'], ['Santoso; Budi', 'baris 1\nbaris 2'], ['Rina', 'kata "kutip"']]);
    assert.deepEqual(S.parseCSV(S.toCSV(rows, ';')).rows, rows);
});

test('klasifikasi kolom dari header dan isi', () => {
    assert.deepEqual(S.classifyColumn('tgl_lahir', []), { type: 'dob', source: 'header' });
    assert.deepEqual(S.classifyColumn('noHP', []), { type: 'phone', source: 'header' });
    assert.deepEqual(S.classifyColumn('nama_produk', ['Kopi']).type, null);
    assert.deepEqual(S.classifyColumn('id_klien', ['1', '2']).type, null);
    assert.deepEqual(S.classifyColumn('kolom_x', ['3299014506900002', '3599011203850003', '']), { type: 'nik', source: 'content' });
});

test('maskCSV: hapus, biarkan, samarkan, pindai isi', () => {
    const rows = [
        ['id', 'nama', 'email', 'email_cadangan', 'catatan'],
        ['1', 'Budi Santoso', 'budi@example.com', 'budi@example.com', 'Telp 081234567890'],
    ];
    const plans = [
        { action: 'drop' },
        { action: 'mask', type: 'name' },
        { action: 'mask', type: 'email' },
        { action: 'mask', type: 'email' },
        { action: 'scan' },
    ];
    const { rows: out, masked } = S.maskCSV(rows, plans, 'label', S.createSession(1));
    assert.deepEqual(out, [
        ['nama', 'email', 'email_cadangan', 'catatan'],
        ['[NAMA_1]', '[EMAIL_1]', '[EMAIL_1]', 'Telp [TELEPON_1]'],
    ]);
    assert.equal(masked, 4);
});

test('korpus utama: tidak ada yang terlewat atau salah tangkap', () => {
    const { total, errors } = evaluate(mainCorpus);
    assert.deepEqual(errors, []);
    assert.equal(total.fp + total.fn, 0);
});

test('kasus sulit: boleh terlewat, tapi tidak boleh salah tangkap', () => {
    assert.equal(evaluate(hardCorpus).total.fp, 0);
});
