// Lets any API call ask the person at the screen for an email confirmation code.
// The ConfirmGate component registers itself; the API client calls requestConfirmation when a server asks for one.
let handler = null;

export function setConfirmHandler(fn) {
  handler = fn;
  return () => {
    if (handler === fn) handler = null;
  };
}

export function requestConfirmation(details) {
  return new Promise((resolve, reject) => {
    if (!handler) {
      reject(new Error('Email confirmation is not available on this screen.'));
      return;
    }
    handler({ ...details, resolve, reject });
  });
}
