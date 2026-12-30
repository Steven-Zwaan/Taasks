import type { FetchError } from "ofetch";
import type { Todo } from "#shared/types";
import { db, saveSettings } from "~/utils/db";

type SyncState = "idle" | "syncing" | "offline" | "error" | "pending";

let shared: ReturnType<typeof createOfflineSync> | undefined;

/**
 * Composable for offline-first sync operations
 * Shared by the whole app, so there is one set of listeners and one sync at a time
 */
export function useOfflineSync() {
    // On the server, sharing would leak state between requests
    if (import.meta.server) return createOfflineSync();

    // Detached, or it would stop working when the first component using it is removed
    return (shared ??= effectScope(true).run(createOfflineSync)!);
}

/**
 * Uses timestamp-based conflict resolution - newest updatedAt wins
 */
function createOfflineSync() {
    const { getAccessToken, isAuthenticated, sessionExpired, user } = useAuth();

    // Reactive state
    const syncState = ref<SyncState>("idle");
    const lastSyncAt = ref<string | null>(null);
    const pendingCount = ref(0);
    const isOnline = ref(
        typeof navigator !== "undefined" ? navigator.onLine : true,
    );
    const lastSyncTime = ref<number>(0);
    const showTemporaryBanner = ref(false);
    const temporaryBannerState = ref<
        "syncing" | "offline" | "online" | "error" | null
    >(null);

    // Error handling state
    const hasShownErrorThisSession = ref(false);
    const syncErrorMessage = ref<string | null>(null);

    // Minimum time between syncs when switching back to the app (30 seconds)
    const RESUME_SYNC_COOLDOWN = 30000;
    // Give up on a request after this time (20 seconds), or a bad network blocks the sync
    const SYNC_TIMEOUT = 20000;
    // Retry interval when offline (1 minute)
    const OFFLINE_RETRY_INTERVAL = 60000;
    // Retry interval after error (3 minutes)
    const ERROR_RETRY_INTERVAL = 180000;

    let offlineRetryInterval: ReturnType<typeof setInterval> | null = null;
    let errorRetryInterval: ReturnType<typeof setInterval> | null = null;
    let bannerTimeout: ReturnType<typeof setTimeout> | undefined;
    let syncInProgress = false;
    let pendingSyncRequest = false;
    let pendingFullSync = false;

    // Initialize online status listeners and retry interval
    if (import.meta.client) {
        window.addEventListener("online", () => {
            isOnline.value = true;
            showTemporaryNotification("online");
            stopOfflineRetry();
            stopErrorRetry();
            // Clear session error flag on reconnect
            hasShownErrorThisSession.value = false;
            syncErrorMessage.value = null;
            syncImmediateThrottled();
        });

        window.addEventListener("offline", () => {
            isOnline.value = false;
            syncState.value = "offline";
            showTemporaryNotification("offline");
            startOfflineRetry();
        });

        // Sync when switching back to the app. A window that was only behind another one
        // gets no visibilitychange, just focus
        document.addEventListener("visibilitychange", () => {
            if (document.visibilityState === "visible" && isSyncDue()) {
                syncImmediateThrottled();
            }
        });
        window.addEventListener("focus", () => {
            if (isSyncDue()) syncImmediate(true);
        });
    }

    /**
     * Whether to sync when switching back to the app. After a failure always: phones cut the
     * network of an app in the background, and give no signal when it is back
     */
    function isSyncDue(): boolean {
        const hasFailed = !isOnline.value || syncState.value === "error";
        return (
            !syncInProgress &&
            (hasFailed || Date.now() - lastSyncTime.value > RESUME_SYNC_COOLDOWN)
        );
    }

    /**
     * Full sync when the app comes back, without duplicate requests
     */
    function syncImmediateThrottled(): void {
        showTemporaryNotification("syncing");
        syncImmediate(true);
    }

    /**
     * Start retry interval when offline
     */
    function startOfflineRetry(): void {
        if (offlineRetryInterval) return;

        offlineRetryInterval = setInterval(
            () => syncImmediate(true),
            OFFLINE_RETRY_INTERVAL,
        );
    }

    /**
     * Stop retry interval
     */
    function stopOfflineRetry(): void {
        if (offlineRetryInterval) {
            clearInterval(offlineRetryInterval);
            offlineRetryInterval = null;
        }
    }

    /**
     * Start error retry interval (every 3 minutes)
     */
    function startErrorRetry(): void {
        if (errorRetryInterval) return;

        errorRetryInterval = setInterval(async () => {
            console.log("Retrying sync after error...");
            await syncImmediate();
        }, ERROR_RETRY_INTERVAL);
    }

    /**
     * Stop error retry interval
     */
    function stopErrorRetry(): void {
        if (errorRetryInterval) {
            clearInterval(errorRetryInterval);
            errorRetryInterval = null;
        }
    }

    /**
     * Show temporary notification banner
     */
    function showTemporaryNotification(
        state: "syncing" | "offline" | "online" | "error",
    ): void {
        temporaryBannerState.value = state;
        showTemporaryBanner.value = true;

        clearTimeout(bannerTimeout);
        bannerTimeout = setTimeout(() => {
            showTemporaryBanner.value = false;
            temporaryBannerState.value = null;
        }, 3000);
    }

    /**
     * Todos that still have to be sent to the server
     */
    function unsentTodos() {
        return db.todos
            .where("syncStatus")
            .anyOf("pending", "deleted")
            .filter((todo) => todo.userId === user.value?.id);
    }

    /**
     * Get pending changes count
     */
    async function updatePendingCount(): Promise<void> {
        pendingCount.value = await unsentTodos().count();

        // Update sync state based on pending count
        if (
            pendingCount.value > 0 &&
            isOnline.value &&
            syncState.value === "idle"
        ) {
            syncState.value = "pending";
        } else if (pendingCount.value === 0 && syncState.value === "pending") {
            syncState.value = "idle";
        }
    }

    /**
     * Get last sync timestamp from settings
     */
    async function loadLastSyncAt(): Promise<void> {
        if (!user.value?.id) return;

        const settings = await db.settings.get(user.value.id);
        lastSyncAt.value = settings?.lastSyncAt ?? null;
    }

    /**
     * Save last sync timestamp
     */
    async function saveLastSyncAt(timestamp: string): Promise<void> {
        if (!user.value?.id) return;

        await saveSettings(user.value.id, { lastSyncAt: timestamp });

        lastSyncAt.value = timestamp;
    }

    /**
     * Perform sync with server immediately (no debounce)
     * Uses timestamp-based conflict resolution - newest updatedAt wins
     * A full sync compares everything: "changed since last sync" goes by the time of the
     * edit, so it misses edits another device made offline before that and sent later
     */
    async function syncImmediate(full = false): Promise<boolean> {
        // Prevent concurrent sync operations
        if (syncInProgress) {
            pendingSyncRequest = true;
            pendingFullSync ||= full;
            return false;
        }

        // Claim the sync before waiting for the token, or a second one could start meanwhile
        syncInProgress = true;
        syncState.value = "syncing";
        const token = await getAccessToken();
        if (!token || !user.value?.id) {
            syncInProgress = false;
            if (sessionExpired.value) {
                syncState.value = "error";
            } else if (isAuthenticated.value) {
                // The login server could not be reached
                setOffline();
            } else {
                syncState.value = "idle";
            }
            await updatePendingCount();
            return false;
        }

        pendingSyncRequest = false;
        lastSyncTime.value = Date.now();

        try {
            await loadLastSyncAt();

            const localChanges = await unsentTodos().toArray();

            // Send sync request
            const response = await $fetch("/api/sync", {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${token}`,
                },
                timeout: SYNC_TIMEOUT,
                body: {
                    lastSyncAt: full ? undefined : lastSyncAt.value,
                    changes: localChanges,
                },
            });

            // Process server response
            const {
                serverChanges,
                conflicts = [],
                syncTimestamp,
            } = response as {
                serverChanges: Todo[];
                processedChanges: Todo[];
                conflicts: Todo[];
                syncTimestamp: string;
            };

            // Merge changes into local DB using timestamp comparison
            await db.transaction("rw", db.todos, async () => {
                // Settle what was sent, unless it was changed again meanwhile
                const sentAt = new Map(
                    localChanges.map((todo) => [todo.id, todo.updatedAt]),
                );
                await db.todos
                    .where("id")
                    .anyOf([...sentAt.keys()])
                    .modify((todo, ref) => {
                        if (todo.updatedAt !== sentAt.get(todo.id)) return;
                        if (todo.syncStatus === "deleted") {
                            delete (ref as { value?: Todo }).value;
                        } else {
                            todo.syncStatus = "synced";
                        }
                    });

                // Take over whatever is not older than the local version
                const incoming = [...serverChanges, ...conflicts];
                const locals = await db.todos.bulkGet(
                    incoming.map((todo) => todo.id),
                );
                const accepted = incoming.filter((todo, i) => {
                    const local = locals[i];
                    return (
                        !local ||
                        new Date(todo.updatedAt) >= new Date(local.updatedAt)
                    );
                });
                const isDeleted = (todo: Todo) => todo.syncStatus === "deleted";
                await db.todos.bulkPut(accepted.filter((t) => !isDeleted(t)));
                await db.todos.bulkDelete(
                    accepted.filter(isDeleted).map((todo) => todo.id),
                );

                // A full sync also shows what the server no longer has
                if (full) {
                    const known = new Set([
                        ...sentAt.keys(),
                        ...serverChanges.map((todo) => todo.id),
                    ]);
                    await db.todos
                        .where("syncStatus")
                        .equals("synced")
                        .filter(
                            (todo) =>
                                todo.userId === user.value?.id &&
                                !known.has(todo.id),
                        )
                        .delete();
                }
            });

            // Save sync timestamp
            await saveLastSyncAt(syncTimestamp);
            await updatePendingCount();

            // Sync succeeded - we're online
            if (!isOnline.value) showTemporaryNotification("online");
            isOnline.value = true;
            stopOfflineRetry();

            // Set final state
            if (pendingCount.value > 0) {
                syncState.value = "pending";
            } else {
                syncState.value = "idle";
            }

            // Clear error state on successful sync
            syncErrorMessage.value = null;
            stopErrorRetry();

            syncInProgress = false;

            // Process any pending sync request that came in during sync
            if (pendingSyncRequest) {
                const nextFull = pendingFullSync;
                pendingSyncRequest = false;
                pendingFullSync = false;
                // Use setTimeout to prevent stack overflow
                setTimeout(() => syncImmediate(nextFull), 100);
            }

            return true;
        } catch (error) {
            console.error("Sync failed:", error);
            syncInProgress = false;

            // Without a response the server was not reached. The message says nothing: every
            // browser has its own text for this
            const { name, response } = error as FetchError;

            if (name === "FetchError" && !response) {
                setOffline();
            } else {
                // Show error only once per session
                if (!hasShownErrorThisSession.value) {
                    hasShownErrorThisSession.value = true;
                    syncErrorMessage.value = getErrorMessage(error);
                    showTemporaryNotification("error");
                }

                syncState.value = "error";

                // Unsent changes stay pending until the server accepts them
                startErrorRetry();
            }

            await updatePendingCount();
            return false;
        }
    }

    /**
     * Keep trying until the server can be reached again
     */
    function setOffline(): void {
        isOnline.value = false;
        syncState.value = "offline";
        startOfflineRetry();
    }

    /**
     * Extract user-friendly error message from error
     */
    function getErrorMessage(error: unknown): string {
        if (error instanceof Error) {
            if (
                error.message.includes("401") ||
                error.message.includes("Unauthorized")
            ) {
                return "Authentication expired. Please sign in again.";
            }
            if (error.message.includes("500")) {
                return "Server error. We'll retry automatically.";
            }
            if (error.message.includes("timeout")) {
                return "Request timed out. We'll retry automatically.";
            }
            return "Sync failed. We'll retry automatically.";
        }
        return "Sync failed. We'll retry automatically.";
    }

    /**
     * Dismiss the error banner
     */
    function dismissError(): void {
        syncErrorMessage.value = null;
    }

    /**
     * Debounced sync - for batching rapid changes (legacy compatibility)
     */
    let syncTimeout: ReturnType<typeof setTimeout> | null = null;

    async function sync(): Promise<boolean> {
        if (syncTimeout) {
            clearTimeout(syncTimeout);
        }

        return new Promise((resolve) => {
            syncTimeout = setTimeout(async () => {
                const result = await syncImmediate();
                resolve(result);
            }, 300); // Short debounce for batching
        });
    }

    /**
     * Initialize sync on startup
     */
    async function initialize(): Promise<void> {
        await loadLastSyncAt();
        await updatePendingCount();

        // Always try to sync on startup
        await syncImmediate(true);
    }

    return {
        // State
        syncState,
        lastSyncAt,
        pendingCount,
        isOnline,
        showTemporaryBanner,
        temporaryBannerState,
        syncErrorMessage,
        hasShownErrorThisSession,

        // Actions
        sync,
        syncImmediate,
        updatePendingCount,
        initialize,
        dismissError,
    };
}
