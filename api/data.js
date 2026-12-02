import { sendData } from '../server/api.js';

/**
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @returns {Promise<void>}
 */
export default function handler(req, res) {
  return sendData({
    SHEET_ID: process.env.SHEET_ID,
    TAB_GIDS: process.env.TAB_GIDS,
  }, res);
}
