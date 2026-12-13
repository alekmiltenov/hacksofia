if (process.env.NODE_ENV === 'production') {
  const requiredVariables = [
    'DATABASE_URL',
    'BETTER_AUTH_URL',
    'BETTER_AUTH_SECRET',
    'MASTER_ADMIN_EMAIL',
    'RESEND_API_KEY',
    'EMAIL_FROM',
    'TURNSTILE_SECRET_KEY',
  ];
  const missingVariables = requiredVariables.filter(
    (name) => !process.env[name]?.trim(),
  );
  if (missingVariables.length) {
    throw new Error(
      `Missing required environment variables: ${missingVariables.join(', ')}.`,
    );
  }
}

const { app } = await import('./app.js');
const port = Number(process.env.PORT ?? 3000);

app.listen(port);
