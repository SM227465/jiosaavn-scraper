import axios from 'axios';

const API_URL = 'https://www.jiosaavn.com/api.php';
const USER_AGENT = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export const LANGUAGES = [
  'hindi', 'english', 'punjabi', 'tamil', 'telugu', 'marathi', 'gujarati', 'bengali',
  'kannada', 'bhojpuri', 'malayalam', 'urdu', 'haryanvi', 'rajasthani', 'odia', 'assamese',
] as const;
export type Language = (typeof LANGUAGES)[number];
export const DEFAULT_LANGUAGE: Language = 'hindi';

export const isLanguage = (value: unknown): value is Language => LANGUAGES.includes(value as Language);

interface CallOptions {
  params?: Record<string, string | number>;
  language?: Language;
  /** Radio calls only answer the Android client. */
  client?: 'web6dot0' | 'android';
}

/** Calls JioSaavn's own JSON API, the one its website uses. Throws on any error response. */
export async function callJioSaavn<T>(call: string, { params, language = DEFAULT_LANGUAGE, client = 'web6dot0' }: CallOptions = {}): Promise<T> {
  const { data } = await axios.get(API_URL, {
    params: { __call: call, _format: 'json', _marker: 0, api_version: 4, ctx: client, ...params },
    headers: { 'User-Agent': USER_AGENT, Cookie: `L=${language}` },
    timeout: 15_000,
  });
  if (!data || typeof data !== 'object') throw new Error(`JioSaavn ${call} did not return JSON`);
  // Errors arrive as a string or as { code, msg }, both with HTTP 200.
  if (data.error) throw new Error(`JioSaavn ${call}: ${data.error.msg ?? data.error.code ?? data.error}`);
  return data as T;
}
