import { useCallback, useState } from "react";

// Turnstile tokens are single use. reset() drops the token and mounts a new
// widget, so the screen never shows a green check that no longer works.
export function useCaptcha() {
  const [token, setToken] = useState(null);
  const [widgetKey, setWidgetKey] = useState(0);
  const reset = useCallback(() => {
    setToken(null);
    setWidgetKey((k) => k + 1);
  }, []);
  return { token, setToken, widgetKey, reset };
}
