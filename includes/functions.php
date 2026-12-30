<?php
require_once __DIR__ . '/config.php';
if (session_status() === PHP_SESSION_NONE) session_start();

function e($s): string { return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }
function rupiah($n): string { return 'Rp' . number_format((float)$n, 0, ',', '.'); }
function produk_semua(): array {
    static $p;
    if ($p !== null) return $p;
    $p = require __DIR__ . '/produk.php';
    $fp = __DIR__ . '/../data/stok.json';
    $stok = is_file($fp) ? (json_decode(file_get_contents($fp), true) ?: []) : [];
    foreach ($p as $id => &$produk) {
        $produk['stok'] = isset($stok[$id]) ? max(0, (int)$stok[$id]) : ($produk['stok'] ?? 50);
    }
    unset($produk);
    return $p;
}
function mode_demo(): bool { return APPS_SCRIPT_URL === ''; }

function kurangi_stok(array $keranjang): bool {
    $dir = __DIR__ . '/../data';
    if (!is_dir($dir) && !mkdir($dir, 0777, true) && !is_dir($dir)) return false;
    $fp = fopen($dir . '/stok.json', 'c+');
    if (!$fp) return false;
    flock($fp, LOCK_EX);
    $stok = json_decode(stream_get_contents($fp), true) ?: [];
    $produk = produk_semua();
    foreach ($keranjang as $id => $qty) {
        $id = (string)$id;
        $qty = max(0, (int)$qty);
        if (!isset($produk[$id]) || !$qty) continue;
        $tersedia = isset($stok[$id]) ? (int)$stok[$id] : (int)($produk[$id]['stok'] ?? 50);
        if ($qty > $tersedia) {
            flock($fp, LOCK_UN);
            fclose($fp);
            return false;
        }
    }
    foreach ($keranjang as $id => $qty) {
        $id = (string)$id;
        $qty = max(0, (int)$qty);
        if (!isset($produk[$id]) || !$qty) continue;
        $tersedia = isset($stok[$id]) ? (int)$stok[$id] : (int)($produk[$id]['stok'] ?? 50);
        $stok[$id] = max(0, $tersedia - $qty);
    }
    ftruncate($fp, 0);
    rewind($fp);
    $ok = fwrite($fp, json_encode($stok, JSON_PRETTY_PRINT)) !== false;
    flock($fp, LOCK_UN);
    fclose($fp);
    return $ok;
}

/* ---------- Keamanan form ---------- */
function csrf_field(): string {
    $_SESSION['csrf'] ??= bin2hex(random_bytes(16));
    return '<input type="hidden" name="csrf" value="' . $_SESSION['csrf'] . '">';
}
function csrf_ok(): bool {
    return isset($_SESSION['csrf'], $_POST['csrf']) && hash_equals($_SESSION['csrf'], (string)$_POST['csrf']);
}
function input(string $k, int $max = 200): string {
    $v = $_POST[$k] ?? '';
    return is_string($v) ? mb_substr(trim($v), 0, $max) : '';
}
function wa_valid(string $wa): bool { return (bool)preg_match('/^(\+?62|0)8\d{7,12}$/', preg_replace('/[\s-]/', '', $wa)); }
function kode_pesanan(string $prefix): string { return $prefix . '-' . date('ymd') . '-' . strtoupper(bin2hex(random_bytes(3))); }

require_once __DIR__ . '/../api/sheets.php';

/* ---------- Ulasan & statistik ---------- */
function ulasan_semua(): array {
    static $u;
    if ($u !== null) return $u;
    $u = ambil('ulasan', true);
    if (mode_demo()) {   // data contoh, hanya muncul di mode demo
        foreach ([['teak-accent-chair',5],['teak-accent-chair',4],['teak-accent-chair',5],['oak-dining-table',5],['oak-dining-table',4],
                  ['walnut-tv-credenza',4],['rattan-boho-bed',5],['walnut-coffee-table',3],['rattan-wardrobe',4],['cane-dining-chair',4]] as [$id,$r]) {
            $u[] = ['produk_id'=>$id, 'nama'=>'Pembeli contoh', 'rating'=>$r, 'komentar'=>'Ini ulasan contoh untuk demo tampilan.', 'status'=>'approved', 'contoh'=>true];
        }
    }
    return $u = array_values(array_filter($u, function ($ulasan): bool {
        $status = strtolower(trim((string)($ulasan['status'] ?? 'pending')));
        $produkId = trim((string)($ulasan['produk_id'] ?? $ulasan['Produk_id'] ?? ''));
        return $status === 'approved' && $produkId !== '';
    }));
}

// Rating rata-rata biasa (R), jumlah ulasan (v), dan rating Bayesian:
// (v*R + m*C) / (v + m), C = rata-rata semua ulasan, m = bobot prior
function rating_produk(string $id, int $m = 5): array {
    $semua = ulasan_semua();
    $nilai = array_map(
        'intval',
        array_column(array_filter($semua, fn($u) => trim((string)($u['produk_id'] ?? $u['Produk_id'] ?? '')) === $id), 'rating')
    );
    $v = count($nilai);
    $R = $v ? array_sum($nilai) / $v : 0;
    $C = $semua ? array_sum(array_column($semua, 'rating')) / count($semua) : 0;
    return ['jumlah'=>$v, 'rata'=>$R, 'bayes'=>($v + $m) ? ($v * $R + $m * $C) / ($v + $m) : 0];
}
function bintang(float $n): string {
    $penuh = (int)round($n);
    return '<span class="bintang" aria-label="' . number_format($n, 1) . ' dari 5">' . str_repeat('★', $penuh) . str_repeat('☆', 5 - $penuh) . '</span>';
}
function median(array $a): float {
    if (!$a) return 0;
    sort($a); $n = count($a); $t = intdiv($n, 2);
    return $n % 2 ? $a[$t] : ($a[$t - 1] + $a[$t]) / 2;
}
function simpangan_baku(array $a): float {   // sampel (n-1)
    $n = count($a);
    if ($n < 2) return 0;
    $rata = array_sum($a) / $n;
    return sqrt(array_sum(array_map(fn($x) => ($x - $rata) ** 2, $a)) / ($n - 1));
}

/* ---------- Komponen ---------- */
// Pakai foto asli kalau ada di assets/img/foto/, kalau belum pakai ilustrasi
function gambar(string $nama): string {
    return is_file(__DIR__ . "/../assets/img/foto/$nama.jpg") ? "assets/img/foto/$nama.jpg" : "assets/img/$nama.svg";
}
function kartu_produk(string $id, array $p): string {
    $r = rating_produk($id);
    $info = $r['jumlah'] ? bintang($r['rata']) . ' <small>' . number_format($r['rata'], 1) . ' (' . $r['jumlah'] . ')</small>' : '<small class="text-muted">Belum ada ulasan</small>';
    $ulasanProduk = array_values(array_filter(
        array_reverse(ulasan_semua()),
        fn($u) => trim((string)($u['produk_id'] ?? $u['Produk_id'] ?? '')) === $id
    ));
    $ringkasanUlasan = '';
    if ($ulasanProduk) {
        $u = $ulasanProduk[0];
        $komentar = trim((string)($u['komentar'] ?? ''));
        if ($komentar !== '') {
            $ringkasanUlasan = '<div class="small teks-lembut mb-2">'
                . '<span aria-label="Ulasan terbaru">“' . e(mb_substr($komentar, 0, 80)) . (mb_strlen($komentar) > 80 ? '...' : '') . '”</span>'
                . ' <strong>' . e((string)($u['nama'] ?? 'Pembeli')) . '</strong>'
                . '</div>';
        }
    }
    $stok = (int)$p['stok'];
    $statusStok = $stok > 0
        ? '<div class="small teks-lembut mb-2">Stok tersedia: <strong>' . $stok . '</strong></div>'
        : '<div class="small text-danger mb-2">Stok habis</div>';
    $tombol = $stok > 0
        ? '<button class="btn btn-jati mt-auto" data-tambah="' . e($id) . '">+ Keranjang</button>'
        : '<button class="btn btn-secondary mt-auto" disabled>Stok Habis</button>';
    return '<div class="card h-100 kartu"><a href="product.php?id=' . e($id) . '"><img src="assets/img/' . e($p['img']) . '" loading="lazy" class="card-img-top" alt="' . e($p['nama']) . '"></a>'
        . '<div class="card-body d-flex flex-column"><span class="label-kategori">' . e($p['kategori']) . ' · ' . e($p['kayu']) . '</span>'
        . '<h3 class="h5 mt-1"><a class="stretched" href="product.php?id=' . e($id) . '">' . e($p['nama']) . '</a></h3>'
        . '<div class="mb-2">' . $info . '</div>' . $ringkasanUlasan . '<div class="harga mb-2">' . rupiah($p['harga']) . '</div>' . $statusStok . $tombol . '</div></div>';
}
