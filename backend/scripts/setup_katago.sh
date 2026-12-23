#!/usr/bin/env bash
# Install official pinned CPU (Eigen AVX2) KataGo and two models locally.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ "$(uname -s)" != Linux || "$(uname -m)" != x86_64 ]] || ! grep -qw avx2 /proc/cpuinfo; then
  echo 'This installer requires Linux x86_64 with AVX2. See https://github.com/lightvector/KataGo/releases' >&2
  exit 1
fi
for tool in curl unzip sha256sum; do
  command -v "$tool" >/dev/null || { echo "Install $tool first" >&2; exit 1; }
done
mkdir -p .katago/kata
cd .katago
download() {
  local name="$1" url="$2" digest="$3"
  if [[ ! -f "$name" ]] || ! printf '%s  %s\n' "$digest" "$name" | sha256sum -c --status; then
    curl -fL --retry 3 "$url" -o "$name.part"
    printf '%s  %s\n' "$digest" "$name.part" | sha256sum -c
    mv "$name.part" "$name"
  fi
}
download katago.zip 'https://github.com/lightvector/KataGo/releases/download/v1.19.0/katago-v1.19.0-eigenavx2-linux-x64.zip' '26cd577b80600e07de45a691104fcdedd9e26b8709e2fb7af860ec90e5f18bac'
download human.bin.gz 'https://github.com/lightvector/KataGo/releases/download/v1.15.0/b18c384nbt-humanv0.bin.gz' '637746e44f0efe00ad1245a50aa9bbf0716efe364c43965ead97bd6835d84ab5'
download main.txt.gz 'https://media.katagotraining.org/uploaded/networks/models/kata1/kata1-b10c128-s1141046784-d204142634.txt.gz' '3d8a24697ba25fe4da39af4c2b6bd405907b0ad8295322f5a550fa2d8fe4a2f4'
unzip -oq katago.zip -d kata
chmod +x kata/katago
# Extract AppImage to run without FUSE.
(cd kata && ./katago --appimage-extract >/dev/null)
base="$PWD"
{
  printf 'export GO_BOT_ENGINE=katago\n'
  printf 'export KATAGO_BIN=%q\n' "$base/kata/squashfs-root/AppRun"
  printf 'export KATAGO_MODEL=%q\n' "$base/main.txt.gz"
  printf 'export KATAGO_HUMAN_MODEL=%q\n' "$base/human.bin.gz"
  printf 'export KATAGO_CONFIG=%q\n' "$base/kata/gtp_human5k_example.cfg"
  printf 'export KATAGO_VISITS=8\n'
} > env.sh
echo 'Installed. From backend/: source .katago/env.sh'
