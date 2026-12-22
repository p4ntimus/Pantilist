// One account per remembered browser profile. A tab-only login never stores a refresh token.
export function familySession(base, request, environment = globalThis) {
    const key = "pantilist:family:session:" + base;
    const validId = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
    const maxAge = 90 * 86400000;
    const activityKey = key + ":activity";
    const now = () => environment.Date?.now() ?? Date.now();
    // Activity writes never copy credentials back into storage after another tab signs out.
    function activityDeadline(source, value) {
        if (!value?.idleId) return value?.until;
        try {
            const stamp = JSON.parse(source.getItem(activityKey));
            if (stamp?.id === value.idleId && Number.isFinite(stamp.at) && stamp.at <= now())
                return Math.max(value.until, stamp.at + maxAge);
        } catch { /* Without a valid timestamp keep the earlier deadline. */ }
        return value.until;
    }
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
                        if (!value.idleId && value.refreshToken) {
                            // A valid 052/053 deadline identifies the original 14-day window.
                            if (value.until === undefined) value.until = now() + maxAge;
                            else if (Number.isFinite(value.until) && value.until > now() && value.until <= now()+14*86400000)
                                value.until += maxAge - 14*86400000;
                            else { source.removeItem(key); continue; }
                            value.idleId = crypto.randomUUID();
                            source.setItem(key, JSON.stringify(value));
                        }
                        if (value.idleId) {
                            value.until = activityDeadline(source, value);
                            if (!Number.isFinite(value.until) || value.until <= now() || value.until > now()+maxAge) {
                                source.removeItem(key);
                                source.removeItem(activityKey);
                                continue;
                            }
                        }
                    } else {
                        delete value.refreshToken;
                        delete value.until;
                        delete value.idleId;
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
            if (previous.idleId) storage.removeItem(activityKey);
        }
        storage = undefined;
    }

    function save(data, remember, until = now()+maxAge, idleId = null) {
        if (!validId.test(data?.user?.id) || typeof data.access_token !== "string" ||
            !data.access_token || !Number.isFinite(data.expires_in) || data.expires_in <= 0) {
            throw Error("Anmeldung konnte nicht bestätigt werden.");
        }
        if (remember && until <= now()) {
            clear();
            throw Error("Bitte erneut anmelden.");
        }
        current = {
            userId: data.user.id,
            accessToken: data.access_token,
            expiresAt: now() + data.expires_in * 1000
        };
        if (remember && typeof data.refresh_token === "string" && data.refresh_token) {
            current.refreshToken = data.refresh_token;
            current.until = until;
            current.idleId = idleId || crypto.randomUUID();
        }
        try {
            // A new sign-in must not leave the prior profile available on reload.
            environment[remember ? "sessionStorage" : "localStorage"]?.removeItem(key);
            if (!idleId) environment.localStorage?.removeItem(activityKey);
            storage = environment[remember ? "localStorage" : "sessionStorage"];
            storage.setItem(key, JSON.stringify(current));
        } catch {
            storage = undefined;
        }
    }

    function recordActivity() {
        if (!info() || !current.idleId || !storage) return;
        const at = now();
        if (at + maxAge <= current.until) return;
        try {
            const stored = read(storage);
            if (stored?.idleId !== current.idleId || stored.userId !== current.userId) return;
            storage.setItem(activityKey, JSON.stringify({id:current.idleId, at}));
            current.until = at + maxAge;
        } catch { /* A blocked write must not interrupt local shopping. */ }
    }

    function info() {
        if (current?.idleId && current.until <= now() && storage)
            current.until = activityDeadline(storage,current);
        if (current && (current.until <= now() || (current.expiresAt <= now() && !current.refreshToken))) clear();
        return current ? {userId: current.userId, expiresAt: current.until || current.expiresAt} : null;
    }

    async function renew(previous) {
        if (current !== previous) return;
        if (storage) {
            const latest = read(storage);
            if (!latest || latest.userId !== previous.userId || latest.idleId !== previous.idleId) {
                clear();
                throw Error("Bitte erneut anmelden.");
            }
            latest.until = activityDeadline(storage,latest);
            current = latest;
            if (!info()) throw Error("Bitte erneut anmelden.");
            if (latest.expiresAt > now() + 30000) return;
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
        save(data, true, activityDeadline(storage,original), original.idleId);
    }

    async function access() {
        if (!info()) throw Error("Bitte erneut anmelden.");
        const previous = current;
        if (previous.refreshToken && previous.expiresAt <= now() + 30000) {
            const locks = environment.navigator?.locks;
            pending ??= (locks ? locks.request(key, () => renew(previous)) : renew(previous))
                .finally(() => { pending = undefined; });
            await pending;
        }
        if (!info() || current.userId !== previous.userId || current.idleId !== previous.idleId) throw Error("Bitte erneut anmelden.");
        return current.accessToken;
    }

    function onStorageChange(event) {
        if (!storage || event.storageArea !== storage) return false;
        if (event.key === activityKey) {
            if (current?.idleId) current.until = activityDeadline(storage,current);
            return false;
        }
        if (event.key !== key && event.key !== null) return false;
        const latest = read(storage);
        if (current?.idleId && latest?.userId === current.userId && latest.idleId === current.idleId &&
            activityDeadline(storage,latest) > now()) {
            // Preserve object identity if only the activity time changed during a refresh.
            latest.until = activityDeadline(storage,latest);
            if (latest.accessToken !== current.accessToken) current = latest;
            else current.until = latest.until;
            return false;
        }
        current = null;
        storage = undefined;
        return true;
    }

    if (base) restore();
    return {info, save, clear, access, recordActivity, onStorageChange, token: () => current?.accessToken};
}
