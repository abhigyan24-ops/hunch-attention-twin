#!/usr/bin/env bash
# Deletes what deploy.sh created, so nothing keeps costing money. Run in AWS CloudShell.
set -euo pipefail
NAME=hunch-relay
REGION="${REGION:-ap-south-1}"
ls_() { aws lightsail --region "$REGION" "$@"; }
read -r -p "Delete the Hunch relay server, its address and its budget alert? Type yes: " answer
[ "$answer" = yes ] || { echo "Nothing deleted."; exit 1; }

# Each step is checked first, so a failure that is not "already gone" stops the script.
if ls_ get-instance --instance-name "$NAME" >/dev/null 2>&1; then ls_ delete-instance --instance-name "$NAME" >/dev/null; echo "Server deleted."; fi
# A static address that is not attached to a server is billed, so release it.
if ls_ get-static-ip --static-ip-name "$NAME-ip" >/dev/null 2>&1; then ls_ release-static-ip --static-ip-name "$NAME-ip" >/dev/null; echo "Address released."; fi
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
if aws budgets describe-budget --account-id "$ACCOUNT" --budget-name "$NAME-monthly" >/dev/null 2>&1; then aws budgets delete-budget --account-id "$ACCOUNT" --budget-name "$NAME-monthly"; echo "Budget alert deleted."; fi
echo "Remaining servers and addresses in $REGION (should not list $NAME):"
ls_ get-instances --query 'instances[].name' --output text
ls_ get-static-ips --query 'staticIps[].name' --output text
