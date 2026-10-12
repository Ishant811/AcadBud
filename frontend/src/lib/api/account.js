export function createAccountApi(api) {
  return {
    getContext: () => api("/me/context"),
  };
}
