// Public project URL and publishable client key, NEVER a secret or service-role key.
// Preview-only UX gate, NOT authorization. Database permissions enforce security.
export const developmentHost = "pantilist-git-feature-family-foundation-p4ntimus-projects.vercel.app";
export function getFamilyConfig(hostname=globalThis.location?.hostname||""){
    return Object.freeze(hostname===developmentHost
        ? {url:"https://qnmehyuqbiaeyayyplcp.supabase.co",publishableKey:"sb_publishable_12-sA_XuH7kOD8Id5LUozA_q0AYZRtA"}
        : {url:"",publishableKey:""});
}
export const familyConfig=getFamilyConfig();
