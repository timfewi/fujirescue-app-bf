import { test as base } from "@playwright/test";

// These scenarios exercise returning visitors with local storage enabled.
export const test = base.extend({
  storageState: async ({ baseURL }, use) => {
    await use({
      cookies: [
        {
          name: "fuji_choices_v1",
          value: "1111",
          domain: new URL(baseURL!).hostname,
          path: "/",
          expires: -1,
          httpOnly: false,
          secure: false,
          sameSite: "Lax",
        },
      ],
      origins: [],
    });
  },
});
export { expect, type Locator, type Page } from "@playwright/test";
