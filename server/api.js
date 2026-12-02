import { loadData } from './data.js';

/**
 * @param {{ SHEET_ID: string | undefined, TAB_GIDS: string | undefined }} env
 * @param {import('node:http').ServerResponse} res
 * @returns {Promise<void>}
 */
export async function sendData(env, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  try {
    const data = await loadData(env);
    res.end(JSON.stringify(data, null, 2));
  } catch (error) {
    if (!(error instanceof Error)) throw error;
    res.statusCode = 502;
    res.end(JSON.stringify({ error: error.message }));
  }
}
