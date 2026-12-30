/**
 * Auth middleware - protects routes requiring authentication
 */
export default defineNuxtRouteMiddleware(async (to) => {
    // Skip on server
    if (import.meta.server) return;

    const { isAuthenticated, isLoading, useSavedLogin } = useAuth();

    // Wait for auth to initialize
    if (isLoading.value) {
        await new Promise<void>((resolve) => {
            const stop = watch(
                isLoading,
                (loading) => {
                    if (!loading) {
                        stop();
                        resolve();
                    }
                },
                { immediate: true },
            );
            // On a bad network checking the login can take half a minute
            setTimeout(() => {
                stop();
                resolve();
            }, 3000);
        });
        // While returning from the login page there is no saved login yet
        if (isLoading.value && !window.location.search.includes("code=")) {
            await useSavedLogin();
        }
    }

    // Public routes that don't require auth
    const publicRoutes = ["/login", "/callback"];
    if (publicRoutes.includes(to.path)) {
        return;
    }

    // Redirect to login if not authenticated
    if (!isAuthenticated.value) {
        return navigateTo("/login");
    }
});
