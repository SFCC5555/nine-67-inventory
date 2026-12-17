#!/usr/bin/env bash
# API security tests: what an outsider, a signed-out browser or a signed-in ops lead can and cannot do, tested from
# outside with curl against the live app and the Supabase API directly (the publishable key is public by design,
# so the database itself must refuse). Read-only except where noted: every write attempt below must be refused.
#
# This file has placeholders only. Copy it to docs/api-security-tests.local.sh (git-ignored), fill in the values,
# and run:  bash docs/api-security-tests.local.sh
set -u

APP_URL="https://your-app.vercel.app"
SUPABASE_URL="https://your-project.supabase.co"
PUBLISHABLE_KEY="sb_publishable_..."
OPS_EMAIL="ops@example.com"
OPS_PASSWORD="..."
ADMIN_EMAIL="admin@example.com"
ADMIN_PASSWORD="..."

pass=0
fail=0
check() { # check "<description>" <condition exit code>
  if [ "$2" -eq 0 ]; then pass=$((pass + 1)); echo "  ok    $1"; else fail=$((fail + 1)); echo "  FAIL  $1"; fi
}
status() { curl -s -o /dev/null -w "%{http_code}" "$@"; }
body() { curl -s "$@"; }
rest() { # rest <token> <method> <path> [json body]
  curl -s -X "$2" "$SUPABASE_URL/rest/v1/$3" -H "apikey: $PUBLISHABLE_KEY" -H "Authorization: Bearer $1" \
    -H "Content-Type: application/json" -H "Prefer: return=representation" ${4:+-d "$4"}
}
sign_in() { # prints the access token
  curl -s -X POST "$SUPABASE_URL/auth/v1/token?grant_type=password" -H "apikey: $PUBLISHABLE_KEY" \
    -H "Content-Type: application/json" -d "{\"email\":\"$1\",\"password\":\"$2\"}" |
    grep -o '"access_token":"[^"]*"' | cut -d'"' -f4
}
refused() { # a PostgREST answer that is an error or no rows at all
  [ "$1" = "[]" ] || echo "$1" | grep -qE '"code":"(42501|PGRST|P0001)|permission denied|not_allowed'
}

echo "App: signed out"
check "/ops redirects to the login" "$([ "$(status "$APP_URL/ops")" = "307" ]; echo $?)"
check "/ops/tools/settings redirects to the login" "$([ "$(status "$APP_URL/ops/tools/settings")" = "307" ]; echo $?)"
check "the agent API refuses a question (401)" \
  "$([ "$(status -X POST "$APP_URL/api/agent" -H 'Content-Type: application/json' -d '{"question":"hi"}')" = "401" ]; echo $?)"

echo "App: no secrets in what the browser downloads"
login_html="$(body "$APP_URL/login")"
chunks="$(echo "$login_html" | grep -o '/_next/static/[^"]*\.js' | sort -u)"
leaks=0
for c in $chunks; do body "$APP_URL$c" | grep -qE 'sb_secret_|sk-ant-|SUPABASE_SECRET_KEY|ANTHROPIC_API_KEY' && leaks=1; done
echo "$login_html" | grep -qE 'sb_secret_|sk-ant-' && leaks=1
check "no secret key or Claude key in the login page or its $(echo "$chunks" | wc -w) scripts" "$leaks"

echo "Supabase API: anonymous (publishable key only)"
check "can't read products" "$(refused "$(rest "$PUBLISHABLE_KEY" GET 'products?select=sku&limit=1')"; echo $?)"
check "can't read the audit log" "$(refused "$(rest "$PUBLISHABLE_KEY" GET 'audit_log?select=id&limit=1')"; echo $?)"
check "can't adjust stock" "$(refused "$(rest "$PUBLISHABLE_KEY" POST 'rpc/adjust_stock' '{"p_product_id":1,"p_counted_qty":0,"p_reason":"other"}')"; echo $?)"
check "can't reset the demo" "$(refused "$(rest "$PUBLISHABLE_KEY" POST 'rpc/reset_demo' '{}')"; echo $?)"
check "can't place a store order directly" \
  "$(refused "$(rest "$PUBLISHABLE_KEY" POST 'rpc/place_store_order' '{"p_idempotency_key":"00000000-0000-0000-0000-000000000000","p_lines":[]}')"; echo $?)"

echo "Supabase API: signed in as an ops lead"
OPS_TOKEN="$(sign_in "$OPS_EMAIL" "$OPS_PASSWORD")"
check "signs in" "$([ -n "$OPS_TOKEN" ]; echo $?)"
check "reads products (allowed)" "$(rest "$OPS_TOKEN" GET 'products?select=sku&limit=1' | grep -q '"sku"'; echo $?)"
check "can't change settings" "$(refused "$(rest "$OPS_TOKEN" PATCH 'settings?id=eq.true' '{"service_level":0.99}')"; echo $?)"
check "can't change a product price" "$(refused "$(rest "$OPS_TOKEN" PATCH 'products?sku=eq.OG-013' '{"unit_price":1}')"; echo $?)"
check "can't delete products" "$(refused "$(rest "$OPS_TOKEN" DELETE 'products?sku=eq.OG-013')"; echo $?)"
check "can't write to the audit log" \
  "$(refused "$(rest "$OPS_TOKEN" POST 'audit_log' '{"action":"fake","entity":"settings"}')"; echo $?)"
check "can't change their own role" "$(refused "$(rest "$OPS_TOKEN" PATCH 'profiles?role=eq.ops_lead' '{"role":"admin"}')"; echo $?)"
check "can't reset the demo" "$(refused "$(rest "$OPS_TOKEN" POST 'rpc/reset_demo' '{}')"; echo $?)"
check "can't import (insert suppliers)" \
  "$(refused "$(rest "$OPS_TOKEN" POST 'suppliers' '{"code":"HACK","name":"x","city":"x","country":"x","quoted_lead_time_days":1}')"; echo $?)"

echo "Supabase API: signed in as an admin (read-only checks)"
ADMIN_TOKEN="$(sign_in "$ADMIN_EMAIL" "$ADMIN_PASSWORD")"
check "signs in" "$([ -n "$ADMIN_TOKEN" ]; echo $?)"
check "reads settings (allowed)" "$(rest "$ADMIN_TOKEN" GET 'settings?select=service_level' | grep -q service_level; echo $?)"
check "can't delete products (no role deletes)" "$(refused "$(rest "$ADMIN_TOKEN" DELETE 'products?sku=eq.OG-013')"; echo $?)"
check "can't write to the audit log" \
  "$(refused "$(rest "$ADMIN_TOKEN" POST 'audit_log' '{"action":"fake","entity":"settings"}')"; echo $?)"

echo
echo "$pass passed, $fail failed"
[ "$fail" -eq 0 ]
