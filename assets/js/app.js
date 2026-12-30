(() => {
  const PRODUK = window.PRODUK || {};
  const rupiah = n => 'Rp' + Math.round(n).toLocaleString('id-ID');
  const $ = id => document.getElementById(id);

  document.querySelectorAll('a[href]').forEach(link => {
    const href = link.getAttribute('href');
    if (!href || href.startsWith('#') || href.startsWith('http') || href.startsWith('mailto:') || href.startsWith('javascript:')) return;
    link.addEventListener('click', ev => {
      if (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;
      ev.preventDefault();
      document.body.classList.add('transisi-halaman');
      setTimeout(() => { window.location.href = href; }, 220);
    });
  });

  const header = document.querySelector('.menu-atas');
  const sesuaikanHeader = () => header?.classList.toggle('menu-atas-scroll', window.scrollY > 20);
  window.addEventListener('scroll', sesuaikanHeader, { passive: true });
  sesuaikanHeader();

  document.addEventListener('click', ev => {
    const tombol = ev.target.closest('[data-lihat-ulasan]');
    if (!tombol) return;
    ev.preventDefault();
    document.querySelectorAll('.ulasan-lainnya').forEach(el => {
      el.classList.remove('d-none');
      el.hidden = false;
    });
    tombol.hidden = true;
  });

  document.addEventListener('click', async ev => {
    const tombol = ev.target.closest('[data-salin]');
    if (!tombol) return;
    const elemen = $(tombol.dataset.salin);
    if (!elemen) return;
    const teks = elemen.textContent.trim();
    let tersalin = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(teks);
        tersalin = true;
      }
    } catch {
      tersalin = false;
    }
    if (!tersalin) {
      const input = document.createElement('textarea');
      input.value = teks;
      input.setAttribute('readonly', '');
      input.style.position = 'fixed';
      input.style.top = '-9999px';
      document.body.appendChild(input);
      input.select();
      input.setSelectionRange(0, input.value.length);
      try { tersalin = document.execCommand('copy'); } catch { tersalin = false; }
      input.remove();
    }
    if (tersalin) {
      tombol.textContent = 'Kode tersalin ✓';
      setTimeout(() => tombol.textContent = 'Salin Kode', 1800);
    } else {
      const dipilih = window.prompt('Salin kode pesanan:', teks);
      if (dipilih === null) return;
    }
  });

  // ---------- Keranjang (localStorage) ----------
  const baca = () => { try { return JSON.parse(localStorage.getItem('keranjang')) || {}; } catch { return {}; } };
  const tulis = k => { try { localStorage.setItem('keranjang', JSON.stringify(k)); } catch {} gambarKeranjang(); };
  if ($('pesanan-sukses')) { try { localStorage.removeItem('keranjang'); } catch {} }

  function gambarKeranjang() {
    const k = baca();
    let jumlah = 0, subtotal = 0, po = 0, html = '', rincian = '';
    for (const [id, isi] of Object.entries(k)) {
      const p = PRODUK[id], qty = p ? Math.min(p.stok, 99, Math.floor(Number(isi))) : 0;
      if (!p || !(qty > 0)) continue;
      rincian += `<li class="d-flex justify-content-between gap-3"><span>${p.nama} × ${qty}</span><span>${rupiah(p.harga * qty)}</span></li>`;
      jumlah += qty; subtotal += p.harga * qty; po = Math.max(po, p.po);
      html += `<div class="kotak d-flex gap-3 align-items-center mb-2 flex-wrap">
        <img src="assets/img/${p.img}" alt="" class="rounded foto-mini">
        <div class="flex-grow-1"><a href="product-${id}.html"><strong>${p.nama}</strong></a><br><small>${rupiah(p.harga)}</small></div>
        <div class="btn-group"><button class="btn btn-outline-secondary btn-sm" data-ubah="${id}" data-d="-1">−</button>
        <span class="btn btn-sm">${qty}</span><button class="btn btn-outline-secondary btn-sm" data-ubah="${id}" data-d="1" ${qty >= p.stok ? 'disabled' : ''}>+</button></div>
        <strong>${rupiah(p.harga * qty)}</strong>
        <button class="btn btn-link text-danger btn-sm" data-hapus="${id}">Hapus</button></div>`;
    }
    if ($('jumlah-keranjang')) $('jumlah-keranjang').textContent = jumlah;
    if ($('isi-keranjang')) {
      $('isi-keranjang').innerHTML = html || '<div class="kotak">Keranjang kosong. <a href="catalog.html">Lihat katalog</a>.</div>';
      $('r-rincian').innerHTML = rincian;
      $('kosongkan').hidden = !jumlah;
      $('r-jumlah').textContent = jumlah;
      $('r-subtotal').textContent = rupiah(subtotal);
      $('r-po').textContent = po ? po + ' hari' : '-';
      $('input-keranjang').value = JSON.stringify(k);
      $('tombol-pesan').disabled = !jumlah;
    }
  }

  document.addEventListener('click', ev => {
    const t = ev.target.closest('[data-tambah],[data-ubah],[data-hapus]');
    if (!t) return;
    const k = baca(), d = t.dataset;
    if (d.tambah) {
      const n = d.dari ? Math.max(1, Math.floor(Number($(d.dari).value)) || 1) : 1;
      const stok = Math.max(0, Number(PRODUK[d.tambah]?.stok) || 0);
      k[d.tambah] = Math.min(stok, 99, (Number(k[d.tambah]) || 0) + n);
      t.textContent = 'Ditambahkan ✓';
      setTimeout(() => t.textContent = '+ Keranjang', 1200);
    } else if (d.ubah) {
      const stok = Math.max(0, Number(PRODUK[d.ubah]?.stok) || 0);
      k[d.ubah] = Math.min(stok, 99, (k[d.ubah] || 0) + Number(d.d));
      if (k[d.ubah] <= 0) delete k[d.ubah];
    } else delete k[d.hapus];
    tulis(k);
  });
  if ($('kosongkan')) $('kosongkan').addEventListener('click', () => { if (confirm('Kosongkan semua isi keranjang?')) tulis({}); });
  window.addEventListener('storage', gambarKeranjang);   // sinkron antar tab
  gambarKeranjang();

  // ---------- Filter katalog ----------
  if ($('filter')) {
    const items = [...document.querySelectorAll('.item')];
    let batas = 10;
    // kategori yang ditawarkan mengikuti ruangan yang dipilih
    const sesuaikanKategori = () => {
      const ruang = $('f-ruang').value;
      for (const o of $('f-kategori').options) {
        o.hidden = o.disabled = !!(ruang && o.value && o.dataset.ruang !== ruang);
        if (o.disabled && o.selected) $('f-kategori').value = '';
      }
    };
    const saring = () => {
      sesuaikanKategori();
      const cari = $('f-cari').value.toLowerCase().trim(), ruang = $('f-ruang').value, kategori = $('f-kategori').value;
      const [min, maks] = $('f-harga').value.split('-').map(Number), urut = $('f-urut').value;
      let cocokSemua = 0;
      [...items].sort((a, b) => urut === 'murah' ? a.dataset.harga - b.dataset.harga
                              : urut === 'mahal' ? b.dataset.harga - a.dataset.harga
                              : b.dataset.bayes - a.dataset.bayes)
        .forEach(el => {
          const harga = Number(el.dataset.harga);
          const cocok = cari.split(/\s+/).every(w => el.dataset.nama.includes(w))
            && (!ruang || el.dataset.ruang === ruang) && (!kategori || el.dataset.kategori === kategori)
            && harga >= min && harga <= maks;
          if (cocok) cocokSemua++;
          el.hidden = !cocok || cocokSemua > batas;
          $('daftar').appendChild(el);
        });
      $('info-hasil').textContent = `Menampilkan ${Math.min(batas, cocokSemua)} dari ${cocokSemua} produk`;
      $('kosong').hidden = cocokSemua > 0;
    };
    $('filter').addEventListener('input', () => { saring(); });
    $('jumlah-tampil').addEventListener('change', () => {
      batas = Number($('jumlah-tampil').value) || 10;
      saring();
    });
    $('f-reset').addEventListener('click', () => {
      $('f-cari').value = $('f-ruang').value = $('f-kategori').value = '';
      $('f-harga').selectedIndex = $('f-urut').selectedIndex = 0;
      $('jumlah-tampil').value = '10';
      batas = 10;
      saring();
    });
    saring();
  }

  // ---------- Estimasi custom (rumus sama dengan custom-order.html) ----------
  const f = $('form-custom');
  if (f) {
    const m = JSON.parse(f.dataset.model);
    const hitung = () => {
      const [bp, bl, bt, dasar] = m.jenis[$('jenis').value];
      const p = +$('panjang').value, l = +$('lebar').value, t = +$('tinggi').value;
      if (Math.min(p, l, t) < 20 || Math.max(p, l, t) > 400) { $('estimasi').textContent = 'Ukuran 20–400 cm'; return; }
      const h = dasar * Math.pow((p * l * t) / (bp * bl * bt), m.pangkat) * m.kayu[$('kayu').value] * m.finishing[$('finishing').value];
      const bulat = x => Math.round(x / 10000) * 10000;
      $('estimasi').textContent = rupiah(bulat(h));
    };
    // ganti jenis furniture = isi ukuran standarnya
    const ukuranStandar = () => ['panjang', 'lebar', 'tinggi'].forEach((k, i) => $(k).value = m.jenis[$('jenis').value][i]);
    $('jenis').addEventListener('change', () => { ukuranStandar(); hitung(); });
    f.addEventListener('input', hitung);
    hitung();
  }
})();
