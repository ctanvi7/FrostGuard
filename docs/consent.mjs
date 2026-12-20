// Real Cedar authorization, run locally in WebAssembly. No clinical data enters the engine.
// The caller must enforce the decision before initiating the device share sheet.
export const POLICIES = {
  consent_required: 'permit(principal == User::"self", action == Action::"shareCheckIn", resource == Resource::"caregiverMessage") when { context.consent && (!context.includePulse || (context.pulseConsent && context.hasPulse)) };',
  prevent_unconsented_pulse: 'forbid(principal, action == Action::"shareCheckIn", resource) when { context.includePulse && !context.pulseConsent };'
};
export function authorizeSharing(cedar, context) {
  if (!cedar || typeof cedar.isAuthorized !== "function") return {allowed:false, reason:"Cedar engine is unavailable; sharing blocked."};
  try {
    const result = cedar.isAuthorized({
      principal:{type:"User",id:"self"},action:{type:"Action",id:"shareCheckIn"},resource:{type:"Resource",id:"caregiverMessage"},
      context:{consent:context.consent===true,includePulse:context.includePulse===true,pulseConsent:context.pulseConsent===true,hasPulse:context.hasPulse===true},
      policies:{staticPolicies:POLICIES},entities:[]
    });
    if(result.type!=="success")return {allowed:false,reason:"Cedar policy evaluation failed; sharing blocked."};
    return {allowed:result.response.decision==="allow",reason:result.response.decision==="allow"?"Cedar ALLOW — explicit consent recorded.":"Cedar DENY — required sharing consent or measurement is missing.",diagnostics:result.response.diagnostics};
  }catch{return {allowed:false,reason:"Cedar evaluation error; sharing blocked."}}
}
