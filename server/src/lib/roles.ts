const masterAdminEmail = process.env.MASTER_ADMIN_EMAIL;

export function getRole(user: {
  email: string;
  emailVerified: boolean;
  role: 'participant' | 'admin';
}) {
  return user.emailVerified && isMasterAdminEmail(user.email)
    ? 'master_admin'
    : user.role;
}

export function isMasterAdminEmail(email: string) {
  return Boolean(
    masterAdminEmail &&
    normalizeEmail(email) === normalizeEmail(masterAdminEmail),
  );
}

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}
