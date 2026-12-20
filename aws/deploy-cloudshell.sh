#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
REGION="${AWS_REGION:-ap-south-1}"
STACK="${FROSTGUARD_STACK:-frostguard}"
CITY="${1:-srinagar}"
read -rp "Your own email address for optional SNS reminders: " EMAIL
if [[ "$EMAIL" != *@*.* ]]; then echo "Enter a valid email address."; exit 1; fi
aws sts get-caller-identity --region "$REGION" --no-cli-pager
echo "This creates AWS Lambda, DynamoDB, EventBridge, SNS and a least-privilege IAM execution role in $REGION. Usage may incur charges."
read -rp "Deploy stack $STACK? Type yes to continue: " confirm
[[ "$confirm" == "yes" ]] || exit 0
aws cloudformation deploy --region "$REGION" --stack-name "$STACK" --template-file cloudformation.yaml --capabilities CAPABILITY_IAM --parameter-overrides "City=$CITY" "SubscriberEmail=$EMAIL" --no-cli-pager
aws cloudformation describe-stacks --region "$REGION" --stack-name "$STACK" --query 'Stacks[0].Outputs' --output table --no-cli-pager
echo "Confirm the SNS subscription email before testing. Then run: bash test-cloudshell.sh"
