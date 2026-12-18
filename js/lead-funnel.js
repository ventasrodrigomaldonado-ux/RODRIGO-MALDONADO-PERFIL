(() => {
  "use strict";
  const form = document.getElementById("rm-lead-form");
  if (!form || !window.supabase || !window.RM_SUPABASE_URL || !window.RM_SUPABASE_PUBLISHABLE_KEY) return;
  const client = window.supabase.createClient(window.RM_SUPABASE_URL, window.RM_SUPABASE_PUBLISHABLE_KEY);
  const field = name => form.elements.namedItem(name);
  const submit = document.getElementById("rm-lead-submit");
  const status = document.getElementById("rm-lead-status");
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const details = String(field("interest_details").value || "").trim();
    if (details.length < 100) {
      status.textContent = "Necesito que nos compartas un poco más sobre tu proyecto. Describe tu búsqueda con al menos 100 caracteres.";
      field("interest_details").focus();
      return;
    }
    const record = {
      full_name: String(field("full_name").value || "").trim(),
      phone: String(field("phone").value || "").trim(),
      email: String(field("email").value || "").trim(),
      operation_type: "compra",
      property_type: null,
      purchase_goal: null,
      needs: details,
      interest_details: details,
      preferred_zone: null,
      budget_min: null,
      budget_max: null,
      payment_method: null,
      credit_type: null,
      credit_status: null,
      purchase_timeline: null,
      contact_preference: "WhatsApp",
      additional_notes: null,
      source_page: window.location.href
    };
    submit.disabled = true;
    submit.textContent = "Enviando…";
    status.textContent = "Estamos registrando tu solicitud de forma segura.";
    try {
      const { error } = await client.from("rm_property_leads").insert(record);
      if (error) throw error;
      form.reset();
      status.textContent = "¡Gracias por compartir tu proyecto! Recibimos tu solicitud y nos pondremos en contacto contigo.";
      status.scrollIntoView({behavior:"smooth",block:"center"});
    } catch (error) {
      status.textContent = "No pudimos enviar tu solicitud en este momento. Intenta nuevamente o contáctanos por WhatsApp.";
      console.error("Error al guardar prospecto:", error);
    } finally {
      submit.disabled = false;
      submit.textContent = "Enviar mi solicitud";
    }
  });
})();