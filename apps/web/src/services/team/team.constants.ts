export const TEAM = {
  whoamiPath: '/hub/whoami',
  signOutPath: '/auth/logout',
  signInPath: '/auth/login',
  xsrfCookie: 'XSRF-TOKEN',
  xsrfHeader: 'X-XSRF-TOKEN',
  passwordPath: '/hub/password',
  queryKey: ['team', 'whoami'],
} as const;
