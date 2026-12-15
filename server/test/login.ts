import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import { auth } from '../src/lib/auth.js';

const testAuth = betterAuth({ ...auth.options, plugins: [testUtils()] });

export async function loginSession(userId: string) {
  const { test } = await testAuth.$context;
  const login = await test.login({ userId });
  const [cookie] = login.cookies;
  return { ...login, cookie: `${cookie.name}=${cookie.value}` };
}

export async function loginCookie(userId: string): Promise<string> {
  const { cookie } = await loginSession(userId);
  return cookie;
}
