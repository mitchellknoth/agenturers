#!/usr/bin/env bash
# Build the two private rehearsal versions locally. This script does not deploy.
set -euo pipefail
out=${1:?pass an empty output directory}
mkdir -p "$out"
out=$(cd "$out" && pwd)
if [[ -n $(ls -A "$out") ]]; then echo 'output directory must be empty' >&2; exit 1; fi
root=$(git rev-parse --show-toplevel)
cd "$root"
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
for release in old current; do
  source_dir="$scratch/$release"
  mkdir "$source_dir"
  paths=(match-server passport-server entitlements)
  if [[ $release == old ]]; then
    revision=44a07b41a365620962bacebafebb63fbfdd2daab
  else
    revision=d4fd563f8685aec8b00e964795f32e733b6a1103
    paths+=(client/portable)
  fi
  git archive "$revision" "${paths[@]}" | tar -x -C "$source_dir"
  cp proof/c4-hosted/operator.mjs "$source_dir/entry.mjs"
  node_modules/.bin/esbuild "$source_dir/entry.mjs" --bundle --format=esm --platform=browser \
    --external:cloudflare:workers --define:RELEASE="\"$release\"" --minify --outfile="$out/$release.mjs"
done
