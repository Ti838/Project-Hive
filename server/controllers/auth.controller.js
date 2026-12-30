// Domain controllers are kept separate; this module preserves existing imports.
export {
  register,
  verifyEmail,
  resendVerification,
  login,
  refresh,
  logout,
  getMe,
} from './auth.local.controller.js';
export {
  forgotPassword,
  resetPassword,
} from './auth.password.controller.js';
export {
  listProviders, oauthInitiate, oauthCallback, oauthCodeExchange, googleInitiate,
  googleCallback,
  googleCodeExchange,
} from './auth.oauth.controller.js';
