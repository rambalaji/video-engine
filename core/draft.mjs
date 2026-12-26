/** The scene roles, and the error that means "this input is refused". */
export const ROLES = Object.freeze(['hook', 'ache', 'reveal', 'proof', 'close']);

export class RenderError extends Error {
  name = 'RenderError';
}
