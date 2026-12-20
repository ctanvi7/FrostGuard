#!/usr/bin/env bash
set -euo pipefail
REGION="${AWS_REGION:-ap-south-1}"
STACK="${FROSTGUARD_STACK:-frostguard}"
FN=$(aws cloudformation describe-stacks --region "$REGION" --stack-name "$STACK" --query 'Stacks[0].Outputs[?OutputKey==`FunctionName`].OutputValue | [0]' --output text)
echo "Invoking $FN..."
aws lambda invoke --region "$REGION" --function-name "$FN" --cli-binary-format raw-in-base64-out --payload '{}' /tmp/frostguard-result.json --no-cli-pager
cat /tmp/frostguard-result.json
echo
echo "A published status confirms SNS accepted the message; check your inbox to confirm delivery. A not_due status means the scheduled check-in already reserved the current interval."
