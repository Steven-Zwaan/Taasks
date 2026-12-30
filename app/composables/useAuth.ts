import { useAuth0, type User as Auth0User } from '@auth0/auth0-vue'
import type { User } from '#shared/types'

// The session can no longer be renewed, so nothing syncs until signing in again
const sessionExpired = ref(false)
// Auth0 forgets the user when the session expires, but the todos on this device stay theirs
const expiredUser = ref<Auth0User>()

/**
 * Composable for authentication state and actions
 */
export function useAuth() {
  const auth0 = import.meta.client ? useAuth0() : null

  const isAuthenticated = computed(() => !!auth0?.isAuthenticated.value || !!expiredUser.value)
  const isLoading = computed(() => auth0?.isLoading.value ?? true)
  const user = computed<User | null>(() => {
    const current = auth0?.user.value ?? expiredUser.value
    if (!current) return null
    return {
      id: current.sub ?? '',
      email: current.email ?? '',
      name: current.name ?? '',
      picture: current.picture,
    }
  })

  /**
   * Login with redirect to Auth0
   */
  async function login() {
    if (!auth0) return
    await auth0.loginWithRedirect({
      appState: { target: '/' },
    })
  }

  /**
   * Login with popup (better for PWA)
   */
  async function loginWithPopup() {
    if (!auth0) return
    try {
      await auth0.loginWithPopup()
    } catch (error) {
      // Fallback to redirect if popup blocked
      console.warn('Popup blocked, falling back to redirect')
      await login()
    }
  }

  /**
   * Logout and clear local data
   */
  async function logout() {
    if (!auth0) return
    await auth0.logout({
      logoutParams: {
        returnTo: window.location.origin,
      },
    })
  }

  /**
   * Get access token for API calls
   */
  async function getAccessToken(): Promise<string | null> {
    if (!auth0 || !auth0.isAuthenticated.value) return null
    const current = auth0.user.value
    try {
      const token = await auth0.getAccessTokenSilently()
      sessionExpired.value = false
      return token
    } catch (error) {
      const reason = (error as { error?: string }).error ?? ''
      sessionExpired.value = ['login_required', 'invalid_grant', 'missing_refresh_token'].includes(reason)
      if (sessionExpired.value) expiredUser.value = current
      console.error('Failed to get access token:', error)
      return null
    }
  }

  /**
   * Go on with the login saved on this device, while Auth0 keeps checking it
   */
  async function useSavedLogin() {
    // An extra scope makes this a separate check: the same one would wait for the running check
    await auth0?.checkSession({ cacheMode: 'cache-only', authorizationParams: { scope: 'saved-login' } })
  }

  return {
    isAuthenticated,
    isLoading,
    sessionExpired,
    user,
    login,
    loginWithPopup,
    logout,
    getAccessToken,
    useSavedLogin,
  }
}
