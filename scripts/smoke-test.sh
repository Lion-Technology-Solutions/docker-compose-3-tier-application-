#!/usr/bin/env bash
# Checks that all three tiers work together. Run after: docker compose up -d --build
set -euo pipefail
BASE="${BASE_URL:-http://localhost:8080}"
pass() { echo "  ✔ $1"; }
fail() { echo "  ✘ $1"; exit 1; }

echo "Testing LionTech Finance Corp at $BASE"

curl -fsS "$BASE/" | grep -q "Finance Corp" && pass "Frontend (Nginx) serves the web app" || fail "Frontend not reachable"

health=$(curl -fsS "$BASE/api/health")
echo "$health" | grep -q '"database":"up"' && pass "Backend API is up and connected to the database" || fail "Health check failed: $health"

accounts=$(curl -fsS "$BASE/api/accounts")
echo "$accounts" | grep -q "LTF-1000-0001" && pass "Database sample accounts are loaded" || fail "No sample accounts"

transfer=$(curl -fsS -X POST "$BASE/api/transfers" -H 'Content-Type: application/json' \
  -d '{"from_account":"LTF-1000-0002","to_account":"LTF-1000-0003","amount":"150.25","description":"Smoke test"}')
echo "$transfer" | grep -q '"reference":"TRF-' && pass "Transfer works: $transfer" || fail "Transfer failed: $transfer"

code=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$BASE/api/accounts/LTF-1000-0003/withdraw" \
  -H 'Content-Type: application/json' -d '{"amount":"999999"}')
[ "$code" = "400" ] && pass "Overdraft is refused (HTTP 400)" || fail "Overdraft returned HTTP $code"

opened=$(curl -fsS -X POST "$BASE/api/accounts" -H 'Content-Type: application/json' \
  -d '{"full_name":"Test Student","email":"student@example.com","account_type":"savings","opening_deposit":"500"}')
echo "$opened" | grep -q '"account_number":"LTF-1000-' && pass "New account opened: $(echo "$opened" | grep -o '"account_number":"[^"]*"')" || fail "Open account failed: $opened"

echo "All checks passed."
