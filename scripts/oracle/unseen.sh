#!/usr/bin/env bash
# Review gate for a port slice (docs/port/README.md §5): generates cases with a seed the worker never
# saw and runs the module's parity test on them. The committed case files are never written: the
# cases go to /tmp/pemdi-unseen/ and reach the test through PARITY_CASES.
#
#   scripts/oracle/unseen.sh <module> [seed] [--keep]
#
# seed defaults to the current time. --keep keeps the case file and prints its path. The last line is
# the result; the exit status is cargo's (2, from cases.ts, when the module has no generator).
set -uo pipefail
cd "$(git rev-parse --show-toplevel)" || exit

# Module -> the crate and parity test that read its cases. A newly ported module adds its line here.
parity_test() {
  case "$1" in
    kebutuhan) crate=pemdi-domain test=parity_kebutuhan ;;
    kerangka) crate=pemdi-domain test=parity_kerangka ;;
    makro-hitung) crate=pemdi-domain test=parity_makro ;;
    pemdi) crate=pemdi-domain test=parity_pemdi ;;
    spm-hitung) crate=pemdi-domain test=parity_spm ;;
    *) return 1 ;;
  esac
}

usage() { echo "usage: scripts/oracle/unseen.sh <module> [seed] [--keep]" >&2; exit 2; }

keep=0
args=()
for a in "$@"; do
  case "$a" in
    --keep) keep=1 ;;
    -*) usage ;;
    *) args+=("$a") ;;
  esac
done
[ "${#args[@]}" -ge 1 ] && [ "${#args[@]}" -le 2 ] || usage
mod="${args[0]}"
seed="${args[1]:-$(date +%s)}"
# cases.ts turns a non-number into seed 1, which would make the result line lie about the seed.
[[ "$seed" =~ ^[0-9]+$ ]] || { echo "unseen: seed must be a whole number, got \"$seed\"" >&2; exit 2; }

file="/tmp/pemdi-unseen/$mod-$seed.cases"
mkdir -p /tmp/pemdi-unseen
[ "$keep" = 1 ] || trap 'rm -f "$file"' EXIT
trap 'exit 130' INT TERM

# Generate first, so an unknown module fails with cases.ts's own message and status.
bun scripts/oracle/cases.ts "$mod" "$seed" "$file" >/dev/null || exit $?
parity_test "$mod" || { echo "unseen: no parity test mapped for \"$mod\"; add it to parity_test in $0" >&2; exit 2; }
# Same filter as the parity tests' cases(): skip comments and blank lines.
n=$(grep -cvE '^(#|[[:space:]]*$)' "$file")

out=$(cd rust && PARITY_CASES="$file" cargo test -p "$crate" --test "$test" 2>&1)
status=$?
result=PASS
if [ "$status" -ne 0 ]; then
  result=FAIL
  grep -m1 -A4 -E "^(thread '|error)" <<<"$out" >&2 || tail -n 5 <<<"$out" >&2
fi
[ "$keep" = 1 ] && echo "unseen: kept $file"
echo "unseen: $mod seed=$seed kasus=$n hasil=$result"
exit "$status"
