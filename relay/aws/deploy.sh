#!/usr/bin/env bash
# Creates the Hunch relay on Amazon Lightsail. Run it in AWS CloudShell, which is already signed in,
# so no access keys are needed:   bash relay/aws/deploy.sh you@example.com
# Optional: REGION (ap-south-1), BUDGET_USD (10), BUNDLE (nano_3_0), REF (the commit to install).
set -euo pipefail
NAME=hunch-relay
REGION="${REGION:-ap-south-1}"
BUDGET_USD="${BUDGET_USD:-10}"
BUNDLE="${BUNDLE:-nano_3_0}"
REPO="${REPO:-abhigyan24-ops/hunch-attention-twin}"
REF="${REF:-$(git -C "$(dirname "$0")" rev-parse HEAD 2>/dev/null || echo main)}"
EMAIL="${1:-}"
[[ "$EMAIL" =~ ^[^@[:space:]\"\\]+@[^@[:space:]\"\\]+\.[^@[:space:]\"\\]+$ ]] || { echo "Usage: bash deploy.sh you@example.com   (where the cost alerts go)"; exit 1; }
[[ "$BUDGET_USD" =~ ^[0-9]+$ ]] || { echo "BUDGET_USD must be a whole number."; exit 1; }
ls_() { aws lightsail --region "$REGION" "$@"; }

ACCOUNT=$(aws sts get-caller-identity --query Account --output text)

# The budget comes first, so nothing runs without an alert. Credits are left out of the sum:
# with them included the cost reads as zero until the credits are gone, and no alert arrives.
if aws budgets describe-budget --account-id "$ACCOUNT" --budget-name "$NAME-monthly" >/dev/null 2>&1; then
  echo "Budget alert already exists."
else
  alert() { printf '{"Notification":{"NotificationType":"%s","ComparisonOperator":"GREATER_THAN","Threshold":%s,"ThresholdType":"PERCENTAGE"},"Subscribers":[{"SubscriptionType":"EMAIL","Address":"%s"}]}' "$1" "$2" "$EMAIL"; }
  aws budgets create-budget --account-id "$ACCOUNT" \
    --budget "{\"BudgetName\":\"$NAME-monthly\",\"BudgetType\":\"COST\",\"TimeUnit\":\"MONTHLY\",\"BudgetLimit\":{\"Amount\":\"$BUDGET_USD\",\"Unit\":\"USD\"},\"CostTypes\":{\"IncludeCredit\":false,\"IncludeRefund\":false}}" \
    --notifications-with-subscribers "[$(alert ACTUAL 80),$(alert FORECASTED 100)]"
  echo "Budget alert set: \$$BUDGET_USD a month, emails to $EMAIL."
fi

if ls_ get-instance --instance-name "$NAME" >/dev/null 2>&1; then
  IP=$(ls_ get-static-ip --static-ip-name "$NAME-ip" --query staticIp.ipAddress --output text)
  echo "The relay server already exists. Address: wss://${DOMAIN:-${IP//./-}.sslip.io}/ws"
  exit 0
fi

ls_ get-static-ip --static-ip-name "$NAME-ip" >/dev/null 2>&1 || ls_ allocate-static-ip --static-ip-name "$NAME-ip" >/dev/null
IP=$(ls_ get-static-ip --static-ip-name "$NAME-ip" --query staticIp.ipAddress --output text)
# sslip.io turns an IP address into a host name, so TLS works without buying a domain.
HOST="${DOMAIN:-${IP//./-}.sslip.io}"

# Lightsail runs this with sh, so keep it plain.
BOOT="curl -fsSL --retry 5 https://raw.githubusercontent.com/$REPO/$REF/relay/aws/bootstrap.sh -o /root/bootstrap.sh && bash /root/bootstrap.sh '$HOST' '$REF' '$REPO'"
ls_ create-instances --instance-names "$NAME" --availability-zone "${REGION}a" \
  --blueprint-id ubuntu_24_04 --bundle-id "$BUNDLE" --ip-address-type ipv4 --user-data "$BOOT" >/dev/null

echo "Waiting for the server to start..."
for _ in $(seq 60); do
  [ "$(ls_ get-instance-state --instance-name "$NAME" --query state.name --output text 2>/dev/null)" = running ] && break
  sleep 5
done
ls_ attach-static-ip --static-ip-name "$NAME-ip" --instance-name "$NAME" >/dev/null
# Only HTTPS (and HTTP, for the certificate) are public. SSH works from the Lightsail web console only.
ls_ put-instance-public-ports --instance-name "$NAME" --port-infos \
  fromPort=80,toPort=80,protocol=tcp fromPort=443,toPort=443,protocol=tcp \
  fromPort=22,toPort=22,protocol=tcp,cidrListAliases=lightsail-connect >/dev/null

echo "Installing the relay (about five minutes)..."
for _ in $(seq 90); do
  if curl -fsS --max-time 5 "https://$HOST/healthz" >/dev/null 2>&1; then
    echo
    echo "Done. Your relay address:  wss://$HOST/ws"
    exit 0
  fi
  sleep 10
done
echo "The server is up but https://$HOST/healthz is not answering yet."
echo "Open it in the Lightsail console, connect, and run:  sudo tail -50 /var/log/cloud-init-output.log"
exit 1
