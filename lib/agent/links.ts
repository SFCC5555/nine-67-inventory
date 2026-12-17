// Which links in an agent answer may become real links: only the app's own ops screens (no outside sites,
// no other app areas, no "..", plain URL characters only).
export const isAppPath = (href: string) => /^\/ops(\/[\w\-/]*)?(\?[\w\-=&]*)?$/.test(href);
