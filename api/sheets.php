<?php
// Semua urusan kirim dan ambil data (Google Sheets / mode demo)

/* ---------- Penyimpanan: Google Sheets atau file JSON (demo) ---------- */
function panggil_sheets(array $payload): ?array {
    $payload['token'] = APPS_SCRIPT_TOKEN;
    $ch = curl_init(APPS_SCRIPT_URL);
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => json_encode($payload),
        CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => true,      // otomatis ikuti redirect 302 Google Apps Script
        CURLOPT_SSL_VERIFYPEER => false,     // cegah error sertifikat SSL di InfinityFree
        CURLOPT_TIMEOUT => 30,
    ]);
    $hasil = curl_exec($ch);
    $kodeStatus = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $curlError = curl_errno($ch);
    curl_close($ch);

    if ($curlError !== 0 || $kodeStatus >= 400 || !$hasil) {
        return null;
    }

    $json = json_decode((string)$hasil, true);
    return (is_array($json) && !empty($json['ok'])) ? $json : null;
}

function file_data(string $tabel): string { return __DIR__ . "/../data/$tabel.json"; }

function simpan(string $tabel, array $baris, ?array $berkas = null): bool {
    if (!mode_demo()) {
        $ok = panggil_sheets(['action'=>'append', 'table'=>$tabel, 'row'=>$baris, 'file'=>$berkas]) !== null;
        if ($ok) @unlink(__DIR__ . "/../data/cache/$tabel.json");
        return $ok;
    }
    $fp = fopen(file_data($tabel), 'c+');
    if (!$fp) return false;
    flock($fp, LOCK_EX);
    $data = json_decode(stream_get_contents($fp), true) ?: [];
    $data[] = $baris;
    ftruncate($fp, 0); rewind($fp);
    $ok = fwrite($fp, json_encode($data, JSON_PRETTY_PRINT)) !== false;
    flock($fp, LOCK_UN); fclose($fp);
    return $ok;
}

// $segar = true : abaikan cache (dipakai untuk lacak pesanan)
function ambil(string $tabel, bool $segar = false): array {
    if (mode_demo()) {
        $f = file_data($tabel);
        return is_file($f) ? (json_decode(file_get_contents($f), true) ?: []) : [];
    }
    $cache = __DIR__ . "/../data/cache/$tabel.json";
    if (!$segar && is_file($cache) && time() - filemtime($cache) < 60) {
        return json_decode(file_get_contents($cache), true) ?: [];
    }
    $res = panggil_sheets(['action'=>'list', 'table'=>$tabel]);
    if ($res === null) return is_file($cache) ? (json_decode(file_get_contents($cache), true) ?: []) : [];
    $baris = array_map(function (array $row): array {
        $alias = [
            'Kode'=>'kode', 'Tanggal'=>'tanggal', 'Nama'=>'nama', 'WhatsApp'=>'wa',
            'Wa'=>'wa', 'WA'=>'wa', 'wa'=>'wa',
            'Alamat'=>'alamat', 'Item'=>'item', 'Jumlah'=>'jumlah', 'Subtotal'=>'subtotal',
            'Metode Pembayaran'=>'metode_pembayaran', 'metode_pembayaran'=>'metode_pembayaran',
            'Metode_pembayaran'=>'metode_pembayaran',
            'Status'=>'status', 'Jenis'=>'jenis', 'Panjang'=>'panjang', 'Lebar'=>'lebar',
            'Tinggi'=>'tinggi', 'Kayu'=>'kayu', 'Finishing'=>'finishing', 'Catatan'=>'catatan',
            'Estimasi_min'=>'estimasi_min', 'Estimasi Min'=>'estimasi_min',
            'Estimasi_max'=>'estimasi_max', 'Estimasi Max'=>'estimasi_max',
            'Referensi'=>'referensi', 'Produk_id'=>'produk_id', 'Produk ID'=>'produk_id',
            'produk_id'=>'produk_id', 'ProdukID'=>'produk_id', 'Rating'=>'rating',
            'Komentar'=>'komentar', 'Approved'=>'status', 'approved'=>'status', 'status'=>'status',
        ];
        $normal = [];
        foreach ($row as $kunci => $nilai) {
            $kunciBersih = trim((string)$kunci);
            $normal[$alias[$kunciBersih] ?? $kunciBersih] = $nilai;
        }
        return $normal;
    }, $res['rows']);
    @file_put_contents($cache, json_encode($baris), LOCK_EX);
    return $baris;
}
