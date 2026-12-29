-- TabakÇatal (tabakcatal.com) - Supabase PostgreSQL Şeması
create extension if not exists pgcrypto;

-- Tek yönetici: melike.com (şifre: melike123)
create table if not exists public.yoneticiler (
  id serial primary key,
  kullanici_adi text unique not null,
  sifre_hash text not null
);

insert into public.yoneticiler (kullanici_adi, sifre_hash)
values ('melike.com', crypt('melike123', gen_salt('bf')))
on conflict (kullanici_adi) do nothing;

-- Kategoriler (Fiyat Listesi Grupları)
create table if not exists public.kategoriler (
  id serial primary key,
  ad text unique not null,
  sira int default 1
);

-- Ürünler
create table if not exists public.urunler (
  id serial primary key,
  kategori_id int references public.kategoriler(id) on delete set null,
  ad text not null,
  aciklama text default '',
  fiyat numeric(10,2) not null check (fiyat >= 0),
  foto_url text default '',
  olusturma_tarihi timestamptz default now()
);

-- Kullanıcı Yorumları
create table if not exists public.yorumlar (
  id serial primary key,
  urun_id int not null references public.urunler(id) on delete cascade,
  yazar text not null,
  puan int not null check (puan between 1 and 5),
  icerik text not null,
  olusturma_tarihi timestamptz default now()
);

-- Kota dostu otomatik metin sıkıştırma
alter table public.urunler alter column aciklama set storage extended;
alter table public.yorumlar alter column icerik set storage extended;

create index if not exists idx_urunler_kategori on public.urunler(kategori_id);
create index if not exists idx_yorumlar_urun on public.yorumlar(urun_id);

-- RLS Güvenlik Politikaları
alter table public.yoneticiler enable row level security;
alter table public.kategoriler enable row level security;
alter table public.urunler enable row level security;
alter table public.yorumlar enable row level security;

drop policy if exists "kategori_okuma" on public.kategoriler;
create policy "kategori_okuma" on public.kategoriler for select using (true);

drop policy if exists "urun_okuma" on public.urunler;
create policy "urun_okuma" on public.urunler for select using (true);

drop policy if exists "yorum_okuma" on public.yorumlar;
create policy "yorum_okuma" on public.yorumlar for select using (true);

drop policy if exists "yorum_ekleme" on public.yorumlar;
create policy "yorum_ekleme" on public.yorumlar for insert
  with check (char_length(yazar) >= 2 and char_length(icerik) >= 2);

-- Yönetici Giriş & İşlem Fonksiyonları
create or replace function public.admin_giris(p_kullanici text, p_sifre text)
returns boolean language plpgsql security definer as $$
begin
  return exists (
    select 1 from public.yoneticiler
    where kullanici_adi = p_kullanici
      and sifre_hash = crypt(p_sifre, sifre_hash)
  );
end;
$$;

create or replace function public.kategori_ekle(p_kullanici text, p_sifre text, p_ad text)
returns void language plpgsql security definer as $$
begin
  if not public.admin_giris(p_kullanici, p_sifre) then
    raise exception 'Yetkisiz giris';
  end if;
  insert into public.kategoriler (ad) values (p_ad) on conflict (ad) do nothing;
end;
$$;

create or replace function public.urun_ekle(
  p_kullanici text, p_sifre text,
  p_kategori_id int, p_ad text, p_aciklama text, p_fiyat numeric, p_foto_url text
)
returns void language plpgsql security definer as $$
begin
  if not public.admin_giris(p_kullanici, p_sifre) then
    raise exception 'Yetkisiz giris';
  end if;
  insert into public.urunler (kategori_id, ad, aciklama, fiyat, foto_url)
  values (p_kategori_id, p_ad, coalesce(p_aciklama, ''), p_fiyat, coalesce(p_foto_url, ''));
end;
$$;

create or replace function public.urun_sil(p_kullanici text, p_sifre text, p_id int)
returns void language plpgsql security definer as $$
begin
  if not public.admin_giris(p_kullanici, p_sifre) then
    raise exception 'Yetkisiz giris';
  end if;
  delete from public.urunler where id = p_id;
end;
$$;

create or replace function public.yorum_sil(p_kullanici text, p_sifre text, p_id int)
returns void language plpgsql security definer as $$
begin
  if not public.admin_giris(p_kullanici, p_sifre) then
    raise exception 'Yetkisiz giris';
  end if;
  delete from public.yorumlar where id = p_id;
end;
$$;

-- Başlangıç menüsü
insert into public.kategoriler (ad, sira) values
  ('Başlangıçlar', 1),
  ('Ana Yemekler', 2),
  ('Tatlılar', 3),
  ('İçecekler', 4)
on conflict (ad) do nothing;

insert into public.urunler (kategori_id, ad, aciklama, fiyat, foto_url)
select k.id, 'Taş Fırın Mercimek Çorbası', 'Kıtır ekmek ve kızgın tereyağlı nane sosu ile.', 110.00, ''
from public.kategoriler k where k.ad = 'Başlangıçlar'
and not exists (select 1 from public.urunler where ad = 'Taş Fırın Mercimek Çorbası');

insert into public.urunler (kategori_id, ad, aciklama, fiyat, foto_url)
select k.id, 'Izgara Köfte Tabağı', 'Közlenmiş biber, domates ve bulgur pilavı eşliğinde.', 320.00, ''
from public.kategoriler k where k.ad = 'Ana Yemekler'
and not exists (select 1 from public.urunler where ad = 'Izgara Köfte Tabağı');

insert into public.urunler (kategori_id, ad, aciklama, fiyat, foto_url)
select k.id, 'Fırın Sütlaç', 'Bol fındıklı, üzeri kızarmış klasik sütlaç.', 140.00, ''
from public.kategoriler k where k.ad = 'Tatlılar'
and not exists (select 1 from public.urunler where ad = 'Fırın Sütlaç');
