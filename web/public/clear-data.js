// Access old app storage only on an explicit request. Leave unrelated records alone.
const clearButton = document.querySelector("[data-clear]");
const statusText = document.querySelector("[data-clear-status]");
if (clearButton && statusText) {
  clearButton.hidden = false;
  clearButton.addEventListener("click", async () => {
    if (
      !confirm(
        "Permanently remove saved Fuji Rescue data on this site and this tab’s transaction reminders?",
      )
    )
      return;
    clearButton.disabled = true;
    statusText.textContent = "Clearing saved data…";
    try {
      const domain = ["fujirescue.app", "chat.fujirescue.app"].includes(location.hostname);
      document.cookie =
        "fuji_choices_v1=; Path=/; Max-Age=0" + (domain ? "; Domain=fujirescue.app; Secure" : "");
      document.cookie = "fuji_choices_v2=; Path=/; Max-Age=0";
      for (const key of Object.keys(localStorage)) {
        if (
          key.startsWith("fuji-rescue.recipients.") ||
          ["fuji-rescue.theme", "fuji-rescue.tour-seen", "fuji-rescue.remember-wallet"].includes(
            key,
          )
        ) {
          localStorage.removeItem(key);
        }
      }
      for (const key of ["active-chat", "transfer", "deploy", "sign"]) {
        sessionStorage.removeItem("fuji-rescue." + key);
      }
      await new Promise((resolve, reject) => {
        const request = indexedDB.deleteDatabase("fuji-rescue.chats");
        request.onsuccess = resolve;
        request.onerror = request.onblocked = reject;
      });
      if (/(?:^|; )fuji_choices_v[12]=/.test(document.cookie)) throw new Error("Cookie remains");
      statusText.textContent = "Cleared saved Fuji Rescue data on this site and in this tab.";
      if (document.querySelector("#privacy-dialog")) location.reload();
    } catch {
      statusText.textContent =
        "Could not confirm removal. Close other tabs and clear this site in your browser settings.";
    } finally {
      clearButton.disabled = false;
    }
  });
}
