import { authOrigin } from './auth-origin.js';

type Group = 'search' | 'ai' | 'social' | 'direct' | 'other';

const DIRECT = 'direct';

// The address a visitor comes from, or the utm_source that the site or app puts
// in its links.
const SITES: [name: string, group: Group, hosts: string[]][] = [
  [
    'Google',
    'search',
    [
      'google',
      'google.com',
      'google.bg',
      'com.google.android.googlequicksearchbox',
    ],
  ],
  ['Bing', 'search', ['bing', 'bing.com']],
  ['DuckDuckGo', 'search', ['duckduckgo', 'duckduckgo.com']],
  ['Yahoo', 'search', ['yahoo', 'search.yahoo.com']],
  ['Ecosia', 'search', ['ecosia', 'ecosia.org']],
  ['Brave Search', 'search', ['search.brave.com']],
  ['Yandex', 'search', ['yandex.ru', 'yandex.com', 'ya.ru']],
  ['ChatGPT', 'ai', ['chatgpt', 'openai', 'chatgpt.com', 'chat.openai.com']],
  ['Gemini', 'ai', ['gemini', 'gemini.google.com']],
  ['Claude', 'ai', ['claude', 'claude.ai']],
  ['Perplexity', 'ai', ['perplexity', 'perplexity.ai']],
  ['Copilot', 'ai', ['copilot', 'copilot.com', 'copilot.microsoft.com']],
  ['Grok', 'ai', ['grok', 'grok.com']],
  ['DeepSeek', 'ai', ['deepseek', 'chat.deepseek.com']],
  ['Mistral', 'ai', ['mistral', 'chat.mistral.ai']],
  ['Instagram', 'social', ['ig', 'instagram', 'instagram.com']],
  ['Facebook', 'social', ['fb', 'facebook', 'facebook.com']],
  ['Messenger', 'social', ['messenger', 'messenger.com']],
  ['TikTok', 'social', ['tiktok', 'tiktok.com']],
  ['YouTube', 'social', ['youtube', 'youtube.com']],
  ['LinkedIn', 'social', ['linkedin', 'linkedin.com', 'lnkd.in']],
  ['Discord', 'social', ['discord', 'discord.com']],
  ['Reddit', 'social', ['reddit', 'reddit.com']],
  ['Threads', 'social', ['threads', 'threads.net', 'threads.com']],
  ['X', 'social', ['twitter', 'x.com', 'twitter.com', 't.co']],
];

// Google, ChatGPT, another site's address, the utm_source of one of our own
// links (such as a poster's QR code), or direct.
export function getSource(utmSource: string | null, referrer: string | null) {
  const isOwnLink = referrer === new URL(authOrigin).hostname;
  const origin = utmSource ?? (isOwnLink ? null : referrer);
  if (!origin) return DIRECT;
  // Phones and outgoing links use other names for the same site: l.instagram.com
  const host = origin.replace(/^(www|m|l|lm|out)\./, '');
  const site = SITES.find(([, , hosts]) => hosts.includes(host));
  return site ? site[0] : host;
}

export function getSourceGroup(source: string): Group {
  if (source === DIRECT) return 'direct';
  return SITES.find(([name]) => name === source)?.[1] ?? 'other';
}
