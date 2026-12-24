/** Wraps an async handler: known errors carry a status and a message meant for people; anything else is logged and hidden. */
export const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    if (res.headersSent) return res.end();
    if (err.status && err.status < 600) return res.status(err.status).json({ error: err.code || 'REQUEST_FAILED', message: err.message });
    console.error(`${req.method} ${req.baseUrl}${req.path}:`, err.message);
    return res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.' });
  }
};
export const fail = (status, message, code) => Object.assign(new Error(message), { status, code });
export const parse = (schema, body) => {
  const r = schema.safeParse(body);
  if (!r.success) throw fail(400, r.error.issues[0]?.message || 'Check the values and try again.', 'VALIDATION_ERROR');
  return r.data;
};
