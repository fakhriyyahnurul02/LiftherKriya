<?php
require_once 'includes/functions.php';

$produk = produk_semua();
$pesan = '';
$error = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!csrf_ok()) {
        $error = 'Sesi kedaluwarsa, muat ulang halaman.';
    } else {
        $stokBaru = [];

        if (($_POST['aksi'] ?? '') === 'reset') {
            foreach ($produk as $id => $p) {
                $stokBaru[$id] = 50;
            }
            $pesan = 'Semua stok berhasil dikembalikan ke 50.';
        } else {
            foreach ($produk as $id => $p) {
                $nilai = max(0, (int)($_POST['stok'][$id] ?? 0));
                $stokBaru[$id] = $nilai;
            }
            $pesan = 'Perubahan stok berhasil disimpan.';
        }

        $dir = __DIR__ . '/data';
        if (!is_dir($dir) && !mkdir($dir, 0777, true) && !is_dir($dir)) {
            $error = 'Folder data tidak dapat dibuat.';
        } else {
            $fp = fopen($dir . '/stok.json', 'c');
            if (!$fp) {
                $error = 'File stok tidak dapat dibuka.';
            } else {
                flock($fp, LOCK_EX);
                ftruncate($fp, 0);
                rewind($fp);
                if (fwrite($fp, json_encode($stokBaru, JSON_PRETTY_PRINT)) === false) {
                    $error = 'Perubahan stok gagal disimpan.';
                } else {
                    clearstatcache();
                }
                flock($fp, LOCK_UN);
                fclose($fp);
            }
        }

        if (!$error) {
            foreach ($produk as $id => &$p) {
                $p['stok'] = $stokBaru[$id] ?? 0;
            }
            unset($p);
        }
    }
}

$judul = 'Kelola Stok';
require 'partials/header.php';
?>
<div class="container py-4">
  <div class="d-flex justify-content-between align-items-center gap-3 mb-3">
    <h1 class="mb-0">Kelola Stok Produk</h1>
  </div>

  <?php if ($pesan): ?><div class="alert alert-success"><?= e($pesan) ?></div><?php endif ?>
  <?php if ($error): ?><div class="alert alert-danger"><?= e($error) ?></div><?php endif ?>

  <form method="post" class="kotak">
    <?= csrf_field() ?>
    <div class="table-responsive">
      <table class="table align-middle mb-3">
        <thead>
          <tr>
            <th>Produk</th>
            <th>Kategori</th>
            <th style="width:180px">Stok tersedia</th>
          </tr>
        </thead>
        <tbody>
          <?php foreach ($produk as $id => $p): ?>
          <tr>
            <td><?= e($p['nama']) ?></td>
            <td><?= e($p['kategori']) ?></td>
            <td>
              <input type="number" class="form-control" name="stok[<?= e($id) ?>]" min="0" max="9999" value="<?= (int)$p['stok'] ?>" required>
            </td>
          </tr>
          <?php endforeach ?>
        </tbody>
      </table>
    </div>
    <div class="d-flex flex-wrap gap-2">
      <button type="submit" class="btn btn-jati">Simpan Stok</button>
      <button type="submit" name="aksi" value="reset" class="btn btn-garis" onclick="return confirm('Kembalikan semua stok menjadi 50?')">Reset Semua ke 50</button>
    </div>
  </form>
</div>
<?php require 'partials/footer.php'; ?>
