const authUser = require('./authUser');
const isAdminUser = require('../utils/isAdminUser');
const { auth: firebaseAuth } = require('../config/firebase');

/**
 * Middleware: verify Firebase ID token AND admin custom claim.
 * Requires authUser to pass first, then checks admin: true claim.
 */
async function authAdmin(req, res, next) {
  // Skip ban check for admin
  req._skipBanCheck = true;
  // Run user auth first
  await new Promise((resolve) => authUser(req, res, resolve));

  // If authUser sent a response, stop here
  if (res.headersSent) return;

  const user = req.user;

  // Check custom claim OR env-based admin UID
  if (!isAdminUser(user)) {
    return res.status(403).json({ error: 'FORBIDDEN' });
  }

  // Admins authorized through ADMIN_SECRET_UID also need a Firebase custom
  // claim so the browser can securely subscribe to indexed RTDB order updates.
  // Preserve existing custom claims; never grant this based on client input.
  if (process.env.ADMIN_SECRET_UID && user.uid === process.env.ADMIN_SECRET_UID && user.admin !== true) {
    try {
      const account = await firebaseAuth.getUser(user.uid);
      await firebaseAuth.setCustomUserClaims(user.uid, {
        ...(account.customClaims || {}),
        admin: true,
      });
    } catch (error) {
      console.error('[authAdmin] failed to sync admin custom claim:', error.message);
      return res.status(503).json({ error: 'ADMIN_REALTIME_SETUP_FAILED', message: 'Gagal menyiapkan akses realtime admin. Coba login ulang.' });
    }
  }

  next();
}

module.exports = authAdmin;
