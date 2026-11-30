#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
backup_dir="${BACKUP_DIR:-$PWD/backups}"
mkdir -p "$backup_dir"
target="$backup_dir/wa-bot-$(date +%Y%m%d-%H%M%S).tar.gz"
files=(config.js handler-zapo.js index-zapo.js package.json scripts data session-zapo)
existing=()
for f in "${files[@]}"; do [[ -e "$f" ]] && existing+=("$f"); done
tar --exclude='node_modules' --exclude='backups' --exclude='*.log' -czf "$target" "${existing[@]}"
test -s "$target"
tar -tzf "$target" >/dev/null
find "$backup_dir" -maxdepth 1 -type f -name 'wa-bot-*.tar.gz' -printf '%T@ %p\n' | sort -nr | awk 'NR>5 {print $2}' | xargs -r rm -f
printf '%s\n' "$target"
