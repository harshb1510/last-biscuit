/** Join links look like /join/BKTR. They are what the QR code will contain. */
export function codeFromUrl(): string {
  return window.location.pathname.match(/^\/join\/([a-z]+)\/?$/i)?.[1]?.toUpperCase() ?? "";
}

/** Keeps the address bar shareable while in a room, without reloading the page. */
export function showCodeInUrl(code: string | null) {
  window.history.replaceState(null, "", code ? `/join/${code}` : "/");
}
