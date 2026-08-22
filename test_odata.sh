#!/usr/bin/env bash
# Test the Datasphere OData endpoint for V_SALESORDERITEM_FABRICS.
#
# Set these three env vars first (values come from the OAuth client you
# created under System -> Administration -> App Integration):
#
#   export DS_TOKEN_URL="https://.../oauth/token"      # Token URL from App Integration
#   export DS_CLIENT_ID="..."
#   export DS_CLIENT_SECRET="..."
#
# Then run:  bash test_odata.sh

set -euo pipefail

: "${DS_TOKEN_URL:?set DS_TOKEN_URL first}"
: "${DS_CLIENT_ID:?set DS_CLIENT_ID first}"
: "${DS_CLIENT_SECRET:?set DS_CLIENT_SECRET first}"

ODATA_URL="https://eddyfi-ds-qa.ca10.hcs.cloud.sap/api/v1/datasphere/consumption/relational/MACTEST/V_SALESORDERITEM_FABRICS/V_SALESORDERITEM_FABRICS"

echo "Requesting access token..."
TOKEN_RESPONSE=$(curl -s -X POST "$DS_TOKEN_URL" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "grant_type=client_credentials" \
  -d "client_id=$DS_CLIENT_ID" \
  -d "client_secret=$DS_CLIENT_SECRET")

ACCESS_TOKEN=$(echo "$TOKEN_RESPONSE" | grep -o '"access_token":"[^"]*"' | cut -d'"' -f4)

if [[ -z "$ACCESS_TOKEN" ]]; then
  echo "! Failed to get access token. Raw response:"
  echo "$TOKEN_RESPONSE"
  exit 1
fi

echo "Got token. Calling OData endpoint..."
curl -s -H "Authorization: Bearer $ACCESS_TOKEN" "$ODATA_URL" | head -c 2000
echo
