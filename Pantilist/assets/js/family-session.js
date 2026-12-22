// One account per remembered browser profile. A tab-only login never stores a refresh token.
export function familySession(base, request, environment = globalThis) {
    const key = "pantilist:family:session:" + base;
    const validId = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
    // A refresh may rotate tokens but never extend this local deadline.
    const maxAge = 14 * 86400000;
    let storage;
    let current = null;
    let pending;

    function read(source) {
        try {
            const value = JSON.parse(source.getItem(key));
            if (!value || !validId.test(value.userId) || !Number.isFinite(value.expiresAt) ||
                typeof value.accessToken !== "string" || !value.accessToken) return null;
            return value;
        } catch {
            return null;
        }
    }

    function restore() {
        for (const name of ["sessionStorage", "localStorage"]) {
            try {
                const source = environment[name];
                const value = read(source);
                if (value) {
                    if (name === "localStorage") {
                        if (value.until === undefined) {
                            // Bound existing profiles once on upgrade.
                            value.until = Date.now() + maxAge;
                            source.setItem(key, JSON.stringify(value));
                        }
                        if (!Number.isFinite(value.until) || value.until <= Date.now() || value.until > Date.now()+maxAge) {
                            source.removeItem(key);
                            continue;
                        }
                    } else {
                        delete value.refreshToken;
                    }
                    storage = source;
                    current = value;
                    break;
                }
            } catch { /* Browser storage can be disabled. */ }
        }
    }

    function clear() {
        const previous = current;
        current = null;
        if (previous && storage && read(storage)?.accessToken === previous.accessToken) {
            storage.removeItem(key);
        }
        storage = undefined;
    }

    function save(data, remember, until = Date.now()+maxAge) {
        if (!validId.test(data?.user?.id) || typeof data.access_token !== "string" ||
            !data.access_token || !Number.isFinite(data.expires_in) || data.expires_in <= 0) {
            throw Error("Anmeldung konnte nicht bestätigt werden.");
        }
        if (remember && until <= Date.now()) {
            clear();
            throw Error("Bitte erneut anmelden.");
        }
        current = {
            userId: data.user.id,
            accessToken: data.access_token,
            expiresAt: Date.now() + data.expires_in * 1000
        };
        if (remember && typeof data.refresh_token === "string" && data.refresh_token) {
            current.refreshToken = data.refresh_token;
            current.until = until;
        }
        try {
            // A new sign-in must not leave the prior profile available on reload.
            environment[remember ? "sessionStorage" : "localStorage"]?.removeItem(key);
            storage = environment[remember ? "localStorage" : "sessionStorage"];
            storage.setItem(key, JSON.stringify(current));
        } catch {
            storage = undefined;
        }
    }

    function info() {
        if (current && (current.until <= Date.now() || (current.expiresAt <= Date.now() && !current.refreshToken))) clear();
        return current ? {userId: current.userId, expiresAt: current.until || current.expiresAt} : null;
    }

    async function renew(previous) {
        if (current !== previous) return;
        if (storage) {
            const latest = read(storage);
            if (!latest || latest.userId !== previous.userId) {
                clear();
                throw Error("Bitte erneut anmelden.");
            }
            current = latest;
            if (latest.expiresAt > Date.now() + 30000) return;
        }
        const original = current;
        let data;
        try {
            data = await request("/auth/v1/token?grant_type=refresh_token", {
                method: "POST", auth: false, body: {refresh_token: original.refreshToken}
            });
        } catch (error) {
            if (current === original && error.code === "expired") clear();
            throw error;
        }
        if (current !== original || (storage && read(storage)?.accessToken !== original.accessToken)) {
            throw Error("Anmeldung hat sich geändert. Bitte erneut öffnen.");
        }
        if (data?.user?.id !== original.userId || !data?.refresh_token) {
            clear();
            throw Error("Bitte erneut anmelden.");
        }
        save(data, true, original.until);
    }

    async function access() {
        if (!info()) throw Error("Bitte erneut anmelden.");
        const previous = current;
        if (previous.refreshToken && previous.expiresAt <= Date.now() + 30000) {
            const locks = environment.navigator?.locks;
            pending ??= (locks ? locks.request(key, () => renew(previous)) : renew(previous))
                .finally(() => { pending = undefined; });
            await pending;
        }
        if (!current || current.userId !== previous.userId) throw Error("Bitte erneut anmelden.");
        return current.accessToken;
    }

    function onStorageChange(event) {
        if (!storage || event.storageArea !== storage || (event.key !== key && event.key !== null)) return false;
        const latest = read(storage);
        if (current && latest?.userId === current.userId && latest.until === current.until && latest.until > Date.now()) {
            current = latest;
            return false;
        }
        current = null;
        storage = undefined;
        return true;
    }

    if (base) restore();
    return {info, save, clear, access, onStorageChange, token: () => current?.accessToken};
}
