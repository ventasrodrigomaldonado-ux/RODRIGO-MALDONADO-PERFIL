/* Acceso local por PIN al menú personal. El CRM conserva Supabase Auth + RLS. */
(() => {
  "use strict";
  const trigger = document.getElementById("rm-private-trigger");
  const layer = document.getElementById("rm-private-layer");
  const close = document.getElementById("rm-private-close");
  const form = document.getElementById("rm-private-pin-form");
  const input = document.getElementById("rm-private-pin");
  const confirmInput = document.getElementById("rm-private-confirm");
  const confirmLabel = document.getElementById("rm-private-confirm-label");
  const label = document.getElementById("rm-private-pin-label");
  const submit = document.getElementById("rm-private-pin-submit");
  const crm = document.getElementById("rm-private-crm");
  const lock = document.getElementById("rm-private-lock");
  const status = document.getElementById("rm-private-status");
  const STORAGE_KEY = "rm_private_pin_v1";
  if (!trigger || !layer || !close || !form || !input || !confirmInput || !confirmLabel || !crm || !lock) return;

  let unlocked = false;
  window.rmPrivateMenuUnlocked = false;
  let stored = null;

  function bytesToHex(bytes) {
    return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
  }

  async function derivePin(pin, salt) {
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey("raw", encoder.encode(pin), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt: Uint8Array.from(salt.match(/.{2}/g), byte => parseInt(byte, 16)), iterations: 250000, hash: "SHA-256" },
      key,
      256
    );
    return bytesToHex(new Uint8Array(bits));
  }

  function renderLocked() {
    unlocked = false;
    window.rmPrivateMenuUnlocked = false;
    document.getElementById("rm-admin-login")?.setAttribute("hidden", "");
    document.getElementById("rm-admin-dashboard")?.setAttribute("hidden", "");
    window.dispatchEvent(new Event("rm-private-state"));
    crm.hidden = true;
    lock.hidden = true;
    form.hidden = false;
    const creating = !stored;
    label.textContent = creating ? "Crea tu PIN personal de 6 dígitos" : "Ingresa tu PIN personal de 6 dígitos";
    confirmLabel.hidden = !creating;
    confirmInput.hidden = !creating;
    confirmInput.required = creating;
    input.value = "";
    confirmInput.value = "";
    input.autocomplete = creating ? "new-password" : "current-password";
    submit.textContent = creating ? "Guardar PIN" : "Desbloquear menú";
    status.textContent = "";
  }

  function renderUnlocked() {
    unlocked = true;
    window.rmPrivateMenuUnlocked = true;
    window.dispatchEvent(new Event("rm-private-state"));
    form.hidden = true;
    crm.hidden = false;
    lock.hidden = false;
    status.textContent = "Menú desbloqueado. El CRM te identificará con tu cuenta de Supabase.";
  }

  function openPanel() {
    layer.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    renderLocked();
    input.focus();
  }

  function closePanel() {
    renderLocked();
    layer.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    trigger.focus();
  }

  trigger.addEventListener("click", openPanel);
  close.addEventListener("click", closePanel);
  lock.addEventListener("click", renderLocked);
  layer.addEventListener("click", event => {
    if (event.target === layer) closePanel();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !layer.hidden) closePanel();
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const pin = input.value.trim();
    if (!/^[0-9]{6}$/.test(pin)) {
      status.textContent = "El PIN debe contener exactamente 6 números.";
      return;
    }
    if (!stored && confirmInput.value.trim() !== pin) {
      status.textContent = "Los PIN no coinciden. Escríbelos nuevamente.";
      confirmInput.value = "";
      confirmInput.focus();
      return;
    }
    submit.disabled = true;
    try {
      if (!crypto.subtle) throw new Error("Este navegador no permite proteger el PIN. Abre el perfil mediante HTTPS.");
      if (!stored) {
        const saltBytes = crypto.getRandomValues(new Uint8Array(16));
        const salt = bytesToHex(saltBytes);
        const hash = await derivePin(pin, salt);
        const record = { salt, hash };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
        stored = record;
        renderUnlocked();
      } else {
        const hash = await derivePin(pin, stored.salt);
        if (hash !== stored.hash) {
          status.textContent = "PIN incorrecto. Inténtalo de nuevo.";
          input.value = "";
          input.focus();
          return;
        }
        renderUnlocked();
      }
    } catch (error) {
      status.textContent = error.message || "No se pudo validar el PIN.";
    } finally {
      submit.disabled = false;
    }
  });

  try {
    stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (!stored || typeof stored.salt !== "string" || !/^[a-f0-9]{32}$/.test(stored.salt) || typeof stored.hash !== "string" || !/^[a-f0-9]{64}$/.test(stored.hash)) stored = null;
  } catch {
    stored = null;
  }
})();
