// Public project URL and publishable client key, NEVER a secret or service-role key.
// Preview-only UX gate, NOT authorization. Database permissions enforce security.
export const developmentHost = "pantilist-git-feature-family-foundation-p4ntimus-projects.vercel.app";
export function getFamilyConfig(hostname=globalThis.location?.hostname||""){
    return Object.freeze(hostname===developmentHost
        ? {url:"https://qnmehyuqbiaeyayyplcp.supabase.co",publishableKey:"sb_publishable_12-sA_XuH7kOD8Id5LUozA_q0AYZRtA",vapidPublicKey:"BK8EG8sV5Sa-PHXq3Mw9M7hqVAnGx_bbgMW8e9d4r2Tqk6oNBAh-_mAMM0Ci0-Y96en6eUyoSqyKHV_NENGoWac"}
        : {url:"",publishableKey:""});
}
export const familyConfig=getFamilyConfig();
