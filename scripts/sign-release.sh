#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${ANDROID_KEYSTORE_BASE64:?Missing Android keystore}"
: "${ANDROID_STORE_PASSWORD:?Missing store password}"
: "${ANDROID_KEY_ALIAS:?Missing key alias}"
: "${ANDROID_KEY_PASSWORD:?Missing key password}"
: "${ANDROID_CERT_SHA256:?Missing pinned signing certificate}"
expected=$(printf '%s' "$ANDROID_CERT_SHA256" | tr -d ':' | tr 'A-F' 'a-f')
[[ $expected =~ ^[0-9a-f]{64}$ ]] || { echo "Invalid signing certificate fingerprint" >&2; exit 1; }
input=$1
output=$2
signer=$3
[[ -s $input && -x $signer && ! -e $output ]]
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
printf '%s' "$ANDROID_KEYSTORE_BASE64" | base64 --decode > "$tmp/store"
unset ANDROID_KEYSTORE_BASE64
"$signer" sign --ks "$tmp/store" --ks-key-alias "$ANDROID_KEY_ALIAS" \
  --ks-pass env:ANDROID_STORE_PASSWORD --key-pass env:ANDROID_KEY_PASSWORD \
  --out "$tmp/signed.apk" "$input"
"$signer" verify --verbose --print-certs "$tmp/signed.apk" > "$tmp/report"
if grep -qi 'CN=Android Debug' "$tmp/report"; then echo "Debug signing rejected" >&2; exit 1; fi
actual=$(awk '/^Signer #[0-9]+ certificate SHA-256 digest:/ {print tolower($NF)}' "$tmp/report")
[[ $actual == "$expected" ]] || { echo "Signing identity mismatch" >&2; exit 1; }
install -m 644 "$tmp/signed.apk" "$output"
