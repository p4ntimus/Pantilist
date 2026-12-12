// Keep favorites from older versions and imported backups as suggestion sources.
export function* savedFavorites(list) {
    for (const [category, entries] of Object.entries(list.favorites || {})) {
        for (const entry of entries) {
            yield {text: typeof entry === "string" ? entry : entry.text, category};
        }
    }
}
