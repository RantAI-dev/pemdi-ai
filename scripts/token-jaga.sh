#!/bin/sh
# Perbarui token JWT lakehouse (oidc-mock) sebelum kedaluwarsa. Dijalankan oleh layanan token-jaga
# di stack Portainer (scripts/portainer-stack.py), lewat soket Docker host.
#
#   scripts/token-jaga.sh            perbarui bila sisa masa berlaku admin.jwt kurang dari SISA_HARI
#   scripts/token-jaga.sh --now      perbarui sekarang
#   scripts/token-jaga.sh --harian   periksa tiap hari pukul JAM_UTC (cara layanan token-jaga memakainya)
#
# Langkahnya sama dengan `scripts/portainer.sh token` (jalur manual lewat API Portainer); ubah
# keduanya bersama. Hanya tanggal yang dicetak, tidak pernah isi token. Keluar bukan nol bila gagal.
set -eu

OIDC=pemdi-ai-oidc-mock-1
PEMAKAI="lakekeeper clickhouse lakehouse-api dagster-code-location dagster-daemon dagster-webserver"
# Token berlaku 30 hari; 9 hari sisa berarti diperbarui tiap ~21 hari, dengan cadangan seminggu
# bila satu atau beberapa jalan harian gagal.
SISA_HARI=9
# Pembaruan me-restart layanan lakehouse beberapa menit: 19:00 UTC = 02:00 WIB, saat sepi.
JAM_UTC=19

catat() { echo "$(date -u '+%Y-%m-%dT%H:%M:%SZ') token-jaga: $*"; }
tanggal() { date -u -d "@$1" '+%Y-%m-%d %H:%M UTC'; }
# To stderr, so a failure inside $(...) is still shown instead of being captured.
gagal() { catat "GAGAL, $*" >&2; exit 1; }

# Klaim `exp` admin.jwt (detik epoch), kosong bila berkasnya tidak ada. Bila oidc-mock tidak bisa
# ditanya sama sekali, berhenti: gangguan sesaat tidak boleh dianggap "token hilang, perbarui".
kedaluwarsa() {
  jwt=$(docker exec "$OIDC" sh -c 'cat /tokens/admin.jwt 2>/dev/null; exit 0') || gagal "oidc-mock tidak bisa ditanya"
  p=$(printf '%s' "$jwt" | cut -d. -f2 | tr '_-' '/+')
  case $((${#p} % 4)) in 2) p="$p==" ;; 3) p="$p=" ;; esac
  printf '%s' "$p" | base64 -d 2>/dev/null | grep -o '"exp": *[0-9]*' | grep -o '[0-9]*$' || true
}

periksa() {
  exec 9>/tmp/token-jaga.lock
  flock -n 9 || { catat "jalan lain masih berlangsung, dilewati"; return 0; }

  lama=$(kedaluwarsa)
  if [ "${1:-}" != "--now" ] && [ -n "$lama" ]; then
    sisa=$(((lama - $(date +%s)) / 86400))
    if [ "$sisa" -ge "$SISA_HARI" ]; then
      catat "dilewati: $sisa hari, berlaku sampai $(tanggal "$lama")"
      return 0
    fi
  fi

  # Kunci penanda tangan tetap, jadi cukup pindahkan token lama, restart oidc-mock agar membuat
  # yang baru, lalu restart pemakainya agar membaca token baru.
  docker exec "$OIDC" sh -c 'ls /tokens/*.jwt >/dev/null 2>&1 || exit 0; d=/tokens/lama-$(date -u +%Y%m%d%H%M); mkdir -p "$d" && mv /tokens/*.jwt "$d"/' \
    || gagal "token lama tidak bisa dipindahkan"
  docker restart "$OIDC" >/dev/null || gagal "oidc-mock tidak bisa di-restart"
  n=0
  until [ "$(docker exec "$OIDC" sh -c 'ls /tokens/*.jwt 2>/dev/null | wc -l' 2>/dev/null | tr -dc 0-9)" -ge 9 ] 2>/dev/null; do
    n=$((n + 1))
    [ "$n" -le 60 ] || gagal "oidc-mock tidak membuat 9 token dalam 2 menit"
    sleep 2
  done
  for c in $PEMAKAI; do
    docker restart "pemdi-ai-$c-1" >/dev/null || gagal "pemdi-ai-$c-1 tidak bisa di-restart"
  done

  # oidc-mock reuses a token file it finds, so a token that was not moved comes back unchanged.
  baru=$(kedaluwarsa)
  [ -n "$baru" ] && [ "$baru" -gt $(($(date +%s) + SISA_HARI * 86400)) ] || gagal "token baru tidak terbaca atau tidak diperbarui"
  catat "diperbarui, berlaku sampai $(tanggal "$baru")"
}

if [ "${1:-}" = "--harian" ]; then
  catat "berjalan; pemeriksaan tiap hari pukul $JAM_UTC:00 UTC"
  while :; do
    sleep $(((JAM_UTC * 3600 - $(date +%s) % 86400 + 86400) % 86400 + 1))
    (periksa) || true
  done
fi
periksa "${1:-}"
