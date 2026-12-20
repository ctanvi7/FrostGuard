# FrostGuard ❄️
**Team Ice Queen · AWS Winter Hacks · Solo project**

FrostGuard makes cold-weather cardiovascular awareness accessible without a smartwatch. An ordinary smartphone can perform an experimental fingertip optical pulse check. A weather-aware scheduler suggests optional check-ins, while a robust personal baseline highlights deviations from previously recorded resting pulse. It does not diagnose, predict, or rule out a heart attack.

## Run now

No frontend build or dependencies are required.

```sh
git clone https://github.com/ctanvi7/FrostGuard.git
cd FrostGuard
python -m http.server 8000 --directory docs
```

Open http://localhost:8000 on the development computer. For a real phone use HTTPS, not the desktop's plain HTTP LAN address: GitHub Pages or an HTTPS static host works. For GitHub Pages, open repository **Settings → Pages → Deploy from a branch → main → /docs → Save**. When deployment completes, use https://ctanvi7.github.io/FrostGuard/ (availability depends on enabling Pages). Add to your home screen if supported.

### Live demo
1. Select a city and refresh the forecast. Weather is retrieved from Open-Meteo, not fabricated. If offline, the app indicates missing/stale data.
2. On an HTTPS-enabled phone, open the pulse scan; grant camera permission. Rest comfortably, lightly cover the rear camera, and stay still for 30 seconds. Torch support varies. Remove your finger if the device becomes uncomfortable.
3. The app samples red, green and blue intensity and selects the highest-quality consistent channel, resamples the waveform, removes slow trends and computes a spectral estimate with periodicity, motion and quality checks. No qualifying signal means no BPM estimate.
4. Complete at least five separate resting scans to form a preliminary median/MAD baseline. A deviation is not a clinical diagnosis. The baseline works locally and no camera frames leave the device.
5. If optical measurement fails, use the guided 60-second wrist pulse timer. Manual counts are explicitly labelled and excluded from the camera-derived baseline.
6. Enable optional browser reminders and select whether to adapt timing to weather or set a fixed cadence. Open-page reminders can be delayed; the independent AWS email workflow below does not need the app open.
7. Share a check-in request via the native share menu or copy it manually. Emergency call links are always visible.

## AWS open-source integration — Cedar (working locally, no AWS account)

The actual Cedar 4.14.0 policy engine (WebAssembly, Apache-2.0) authorizes the caregiver sharing action. A general consent checkbox enables a basic check-in request; including a saved pulse also requires a distinct consent checkbox and an actual saved reading. Missing consent or an unavailable engine fails closed. No personal measurements are sent to Cedar; only boolean consent and availability flags are evaluated on-device. This is a prototype client-side consent control, not a server-enforced multi-user authorization system.

On the public site, the pinned browser dependency loads from jsDelivr. For a fully local demo:

```sh
npm ci
node scripts/vendor-cedar.mjs
npm test
python -m http.server 8000 --directory docs
```

Open localhost:8000, scroll to **Reach someone you trust**, click **Check consent policy** with unchecked and checked consent, then use the share button if desired. The visible badge reports the actual engine version. The source policy and local evaluation tests are in `docs/consent.mjs` and `tests/cedar.test.mjs`. To demonstrate without disclosing pulse information, leave the include-pulse checkbox off. The cloud reminder stack remains an optional deployment path; it is not claimed to have been deployed.

Cedar project: https://github.com/cedar-policy/cedar (Apache-2.0); package: https://www.npmjs.com/package/@cedar-policy/cedar-wasm

## AWS workflow — deployment required

The SAM infrastructure provisions a Lambda, EventBridge hourly rule, DynamoDB schedule state and SNS opt-in email topic. It does not upload pulse or personal health records. It retrieves real forecast data, determines an illustrative environmental check-in interval (2/4/8 hours), and sends a source-linked precaution email only when due. This is a regional subscription to your own email, not a production multi-user notification system. The web frontend operates independently. No credentials are embedded.

Install AWS CLI and AWS SAM CLI, configure your own AWS account and verify identity. Check available credits and set a billing alert before deployment.

```sh
aws sts get-caller-identity
cd aws
sam validate
sam build
sam deploy --guided
```

Choose a stack name (e.g. frostguard), an AWS region, City and your own SubscriberEmail; accept creation of IAM roles. Confirm the SNS subscription using the email you receive. Find the FunctionName stack output and use the Lambda console Test action with an empty JSON event, or:

```sh
aws lambda invoke --function-name YOUR_FUNCTION_NAME --cli-binary-format raw-in-base64-out --payload '{}' result.json
cat result.json
```

Record the actual result, confirmed email receipt, CloudWatch logs, DynamoDB state and EventBridge rule for judging. A publish response is not delivery confirmation. Repeated immediate invocations should return not_due. Remove infrastructure after the demo with `sam delete` to avoid ongoing charges.

## Architecture

```mermaid
flowchart TD
  Camera[Phone camera + optional motion] --> PPG[Local pulse processor + quality gate]
  PPG --> History[Local pulse history]
  History --> Baseline[Median + MAD]
  Weather[Open-Meteo forecast] --> Web[Browser weather-aware check-ins]
  Baseline --> Web
  Web --> Share[Consent-based manual sharing]
  EventBridge --> Lambda
  Weather --> Lambda
  Lambda --> DynamoDB[Regional reminder state]
  Lambda --> SNS[Confirmed email subscription]
```

## Scientific foundation
- [Cold exposure and cardiovascular outcomes — systematic review and meta-analysis](https://pmc.ncbi.nlm.nih.gov/articles/PMC10083291/)
- [Temperature and myocardial infarction risk, BMJ](https://doi.org/10.1136/bmj.c3823)
- [Mortality attributable to ambient temperature in India, PLOS Medicine](https://doi.org/10.1371/journal.pmed.1002619)
- [Smartphone PPG meta-analysis, JMIR Cardio](https://doi.org/10.2196/cardio.8802)
- [Cold stress and PPG measurement](https://pmc.ncbi.nlm.nih.gov/articles/PMC10267461/)
- [Individual resting heart rate variability](https://doi.org/10.1371/journal.pone.0227709)
- [AHA winter cardiovascular guidance](https://www.heart.org/en/health-topics/consumer-healthcare/what-is-cardiovascular-disease/cold-weather-and-cardiovascular-disease)
- [AHA warning signs](https://www.heart.org/en/health-topics/heart-attack/warning-signs-of-a-heart-attacK)
- [India Emergency Response Support System](https://112.gov.in/)

Cold exposure is associated with cardiovascular outcomes at a population level. It does not establish a precise individual's risk. No synchronized clinical outcome dataset was used or claimed. The pulse signal thresholds, baseline deviation thresholds and scheduling policy are illustrative engineering heuristics, not validated clinical thresholds.

## Tests

```sh
node --test tests/signal.test.mjs
python -m unittest discover -s tests -p 'test_*.py'
```

Synthetic waveforms test basic pulse estimation at several frequencies and rejection of motion, weak signals, interrupted and short recordings. Python tests exercise the reminder policy. Tests do **not** establish clinical accuracy, smartphone performance or AWS deployment success. For an honest evaluation, compare simultaneous resting scans against a validated reference device under safe conditions; record MAE, MAPE, rejection rate, and phone/browser model. Target MAE ≤3 BPM and MAPE ≤5% are goals, not achieved results.

## Implementation status

| Capability | Status |
|---|---|
| Phone camera PPG, signal quality and motion gate | Implemented; needs real device validation |
| Local personal resting baseline | Implemented and unit tested |
| Live city weather | Integrated; requires network |
| Browser reminder | Implemented; open app only, OS/browser restrictions apply |
| Local first privacy, export, delete | Implemented |
| Caregiver support | Manual sharing, not automatic escalation |
| PWA offline app shell | Implemented; requires HTTPS and successful initial cache |
| AWS Lambda, SNS, EventBridge, DynamoDB | Infrastructure and handler provided; deployment and actual cloud execution unverified |
| Wearable integration, native push, Bedrock, clinical ML | Not implemented |
| Temperature / cardiac event prediction | Not supported; no valid clinical training dataset |

## Safety and limitations
This is a research/hackathon prototype, not a medical device, continuous emergency monitor or substitute for professional care. A normal pulse does not rule out a heart attack. If possible cardiac symptoms occur, seek emergency care now (112 in India). Never delay action for any scan or AI response. Outdoor forecast is not actual skin, room or body temperature. Cold fingers and motion may impair optical measurement; reject poor measurements. Local browser storage is not an encrypted clinical record and can be cleared or viewed by someone with device access. Use opt-in reminders and your own email only.

## AI disclosure
ChatGPT assisted with literature review, design and implementation, including source code and tests. Human testing and deployment are still required. No generated test data is represented as patient data.
