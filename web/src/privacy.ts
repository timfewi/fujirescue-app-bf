const name = "fuji_choices_v1";
export const purposes = ["history", "contacts", "preferences", "wallet"] as const;
type Purpose = (typeof purposes)[number];

export function choices() {
  try {
    const value = document.cookie
      .split("; ")
      .find((field) => field.startsWith(name + "="))
      ?.split("=")[1];
    if (value && /^[01]{4}$/.test(value)) return value;
  } catch {
    // A blocked cookie leaves optional storage off.
  }
}

export function allows(purpose: Purpose) {
  return choices()?.[purposes.indexOf(purpose)] === "1";
}

export function saveChoices(value: string) {
  const domain = ["fujirescue.app", "chat.fujirescue.app"].includes(location.hostname)
    ? "; Domain=fujirescue.app"
    : "";
  const secure = location.protocol === "https:" ? "; Secure" : "";
  try {
    document.cookie =
      name + "=" + value + "; Path=/; Max-Age=15552000; SameSite=Lax" + domain + secure;
    return choices() === value;
  } catch {
    return false;
  }
}
