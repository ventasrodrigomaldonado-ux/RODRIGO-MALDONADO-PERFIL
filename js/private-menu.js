/* Acceso privado del perfil. La autorización se valida con Supabase Auth. */
(() => {
  "use strict";
  const CRM_URL = "https://crmarketinmobiliario-del.github.io/CRM-MARKETINMOBILIARIO/crm.html";
  const trigger = document.getElementById("rm-private-trigger");
  const layer = document.getElementById("rm-private-layer");
  const panel = document.getElementById("rm-private-panel");
  const status = document.getElementById("rm-private-status");
  const form = document.getElementById("rm-private-login");
  const emailInput = document.getElementById("rm-private-email");
  const passwordInput = document.getElementById("rm-private-password");
  const content = document.getElementById("rm-private-content");
  const loginView = document.getElementById("rm-private-login-view");
  let client = null;
  let session = null;

  function showStatus(message) {
    if (status) status.textContent = message || "";
  }
  function renderSession(nextSession) {
    session = nextSession || null;
    if (!loginView || !content) return;
    loginView.hidden = Boolean(session);
    content.hidden = !session;
    if (session) {
      content.querySelector("[data-profile-email]").textContent = session.user.email || "Sesión privada";
    }
    showStatus("");
  }
  function openPanel() {
    layer.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    if (session) content.querySelector("[data-profile-email]").textContent = session.user.email || "Sesión privada";
    else emailInput.focus();
  }
  function closePanel() {
    layer.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
  }
  trigger.addEventListener("click", openPanel);
  document.getElementById("rm-private-close").addEventListener("click", closePanel);
  layer.addEventListener("click", event => { if (event.target === layer) closePanel(); });
  document.addEventListener("keydown", event => { if (event.key === "Escape" && !layer.hidden) closePanel(); });

  const config = window.PROFILE_SUPABASE_CONFIG;
  if (!window.supabase?.createClient || !config?.url || !config?.publishableKey) {
    showStatus("No se pudo cargar la autenticación. Revisa tu conexión.");
    return;
  }
  client = window.supabase.createClient(config.url, config.publishableKey, {
    auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true }
  });
  client.auth.onAuthStateChange((_event, nextSession) => renderSession(nextSession));
  client.auth.getSession().then(({ data, error }) => {
    if (error) showStatus("No se pudo comprobar la sesión. Intenta de nuevo.");
    else renderSession(data.session);
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const submit = form.querySelector("button[type=submit]");
    submit.disabled = true;
    showStatus("Verificando acceso…");
    try {
      const { data, error } = await client.auth.signInWithPassword({
        email: emailInput.value.trim(),
        password: passwordInput.value
      });
      if (error) throw error;
      renderSession(data.session);
      passwordInput.value = "";
    } catch (error) {
      showStatus(error.message || "No se pudo validar el acceso.");
    } finally {
      submit.disabled = false;
    }
  });

  document.getElementById("rm-private-crm").addEventListener("click", () => {
    if (!session) return;
    window.location.assign(CRM_URL);
  });
  document.getElementById("rm-private-logout").addEventListener("click", async () => {
    if (!client) return;
    const { error } = await client.auth.signOut();
    if (error) showStatus("No se pudo cerrar la sesión.");
    else renderSession(null);
  });
})();
