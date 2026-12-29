/** Join links look like /join/BKTR. */
export function codeFromUrl(): string {
  return window.location.pathname.match(/^\/join\/([a-z]+)\/?$/i)?.[1]?.toUpperCase() ?? "";
}

/** The big screen lives at /screen/BKTR. Null on every other page. */
export function screenCodeFromUrl(): string | null {
  return window.location.pathname.match(/^\/screen\/([a-z]+)\/?$/i)?.[1]?.toUpperCase() ?? null;
}

/** Keeps the address bar shareable while in a room, without reloading the page. */
export function showCodeInUrl(code: string | null) {
  window.history.replaceState(null, "", code ? `/join/${code}` : "/");
}
