const input = document.getElementById("url");
const DEFAULTS = "http://localhost:3000 https://toolbox-for-wb.vercel.app";
chrome.storage.local.get("appUrl").then(({ appUrl }) => (input.value = appUrl || DEFAULTS));
document.getElementById("save").onclick = async () => {
  const msg = document.getElementById("msg");
  const origins = [];
  for (const part of input.value.split(/[\s,]+/).filter(Boolean)) {
    try {
      origins.push(new URL(/^https?:\/\//i.test(part) ? part : `https://${part}`).origin);
    } catch {
      msg.style.color = "#b91c1c";
      msg.textContent = `"${part}" isn't a valid address.`;
      return;
    }
  }
  if (!origins.length) {
    msg.style.color = "#b91c1c";
    msg.textContent = "Enter at least one address.";
    return;
  }
  input.value = [...new Set(origins)].join(" ");
  await chrome.storage.local.set({ appUrl: input.value });
  chrome.runtime.sendMessage({ type: "register-relay" });
  msg.style.color = "#166534";
  msg.textContent = "Saved. Reload the Toolbox tabs once.";
};
