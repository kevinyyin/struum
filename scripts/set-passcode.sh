#!/bin/bash
# Set your own passcode for the hosted copy: asks for it (hidden), saves it in .env,
# sets it on Vercel, and redeploys. Or edit STRUM_PASSCODE in .env and run it with --from-env. Browsers logged in with the old passcode are logged out.
set -e
cd "$(dirname "$0")/.."

# --from-env: use the STRUM_PASSCODE you already wrote in .env (no typing here).
if [ "$1" = "--from-env" ]; then
  pc=$(grep '^STRUM_PASSCODE=' .env | tail -1 | cut -d= -f2-)
else
  read -rsp "New passcode: " pc; echo
  read -rsp "Type it again: " again; echo
  if [ "$pc" != "$again" ]; then echo "They don't match. Nothing changed."; exit 1; fi
fi
if [ ${#pc} -lt 8 ]; then echo "Use at least 8 characters. Nothing changed."; exit 1; fi

if [ "$1" != "--from-env" ]; then
  tmp=$(mktemp)
  grep -v '^STRUM_PASSCODE=' .env > "$tmp" || true
  printf 'STRUM_PASSCODE=%s\n' "$pc" >> "$tmp"
  mv "$tmp" .env
fi

echo "Setting it on Vercel…"
for env in production preview; do
  printf %s "$pc" | npx --yes vercel@latest env add STRUM_PASSCODE --environment "$env" --force 2>&1 | grep -E "Error|Overrode|Added" || true
done

# A deploy started right after the change can still pick up the old value: check the live site, retry once.
body=$(python3 -c 'import json,sys; print(json.dumps({"passcode": sys.argv[1]}))' "$pc")
for attempt in 1 2; do
  echo "Redeploying (about half a minute)…"
  if ! out=$(npx --yes vercel@latest deploy --prod --yes 2>&1); then
    echo "The deploy failed:"; echo "$out" | tail -5
    continue # no login check: the site still has the old passcode, and wrong guesses count toward its lockout
  fi
  code=$(curl -s -o /dev/null -w '%{http_code}' -X POST -H 'content-type: application/json' -d "$body" https://struum.vercel.app/api/login) || true
  if [ "$code" = 204 ]; then echo "Done. Open https://struum.vercel.app and use your new passcode."; exit 0; fi
  sleep 10
done
echo "Could not confirm that the new passcode is live${code:+ (HTTP $code)}. Run this script again, or check the project's environment variables on vercel.com."
exit 1
