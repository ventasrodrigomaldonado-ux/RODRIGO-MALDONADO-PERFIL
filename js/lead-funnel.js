(() => {
  "use strict";
  const form = document.getElementById("rm-lead-form");
  if (!form || !window.supabase || !window.RM_SUPABASE_URL || !window.RM_SUPABASE_PUBLISHABLE_KEY) return;
  const client = window.supabase.createClient(window.RM_SUPABASE_URL, window.RM_SUPABASE_PUBLISHABLE_KEY);
  const steps = [...form.querySelectorAll(".lead-step")];
  const progress = document.getElementById("rm-lead-progress");
  const prev = document.getElementById("rm-lead-prev");
  const next = document.getElementById("rm-lead-next");
  const submit = document.getElementById("rm-lead-submit");
  const status = document.getElementById("rm-lead-status");
  const creditFields = document.getElementById("rm-credit-fields");
  let current = 0;
  const field = name => form.elements.namedItem(name);
  function updateStep() {
    steps.forEach((step, index) => step.classList.toggle("active", index === current));
    progress.style.width = ((current + 1) / steps.length * 100) + "%";
    prev.hidden = current === 0;
    next.hidden = current === steps.length - 1;
    submit.hidden = current !== steps.length - 1;
    status.textContent = "Etapa " + (current + 1) + " de " + steps.length;
  }
  function validCurrentStep() {
    const controls = [...steps[current].querySelectorAll("input,select,textarea")].filter(el => el.type !== "checkbox" || el.required);
    for (const control of controls) {
      if (control.type === "radio") {
        const group = form.querySelectorAll('[name="' + control.name + '"]');
        if (![...group].some(item => item.checked)) {
          status.textContent = "Selecciona una opción para continuar.";
          group[0]?.focus();
          return false;
        }
      } else if (!control.checkValidity()) {
        control.reportValidity();
        return false;
      }
    }
    if (current === 2) {
      const min = Number(field("budget_min").value || 0);
      const max = Number(field("budget_max").value || 0);
      if (min && max && min > max) {
        status.textContent = "El presupuesto mínimo no puede ser mayor que el máximo.";
        field("budget_min").focus();
        return false;
      }
    }
    return true;
  }
  next.addEventListener("click", () => {
    if (!validCurrentStep()) return;
    current = Math.min(current + 1, steps.length - 1);
    updateStep();
    form.scrollIntoView({behavior:"smooth",block:"start"});
  });
  prev.addEventListener("click", () => {
    current = Math.max(current - 1, 0);
    updateStep();
  });
  field("payment_method").addEventListener("change", event => {
    const credit = /crédito|mixto/i.test(event.target.value);
    creditFields.hidden = !credit;
    field("credit_type").required = credit;
    field("credit_status").required = credit;
  });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (current !== steps.length - 1 || !validCurrentStep()) return;
    const data = new FormData(form);
    const min = data.get("budget_min");
    const max = data.get("budget_max");
    const record = {
      full_name: String(data.get("full_name") || "").trim(),
      phone: String(data.get("phone") || "").trim(),
      email: String(data.get("email") || "").trim(),
      operation_type: "compra",
      property_type: String(data.get("property_type") || ""),
      purchase_goal: String(data.get("purchase_goal") || ""),
      needs: [data.get("needs"), data.get("specific_zone") ? "Zona específica: " + data.get("specific_zone") : ""].filter(Boolean).join("\n"),
      preferred_zone: String(data.get("preferred_zone") || "").trim(),
      budget_min: min ? Number(min) : null,
      budget_max: max ? Number(max) : null,
      payment_method: String(data.get("payment_method") || ""),
      credit_type: String(data.get("credit_type") || "") || null,
      credit_status: String(data.get("credit_status") || "") || null,
      purchase_timeline: String(data.get("purchase_timeline") || ""),
      contact_preference: String(data.get("contact_preference") || "WhatsApp"),
      additional_notes: String(data.get("additional_notes") || "").trim(),
      source_page: window.location.href
    };
    submit.disabled = true;
    submit.textContent = "Enviando…";
    status.textContent = "Estamos registrando tu solicitud de forma segura.";
    try {
      const { error } = await client.from("rm_property_leads").insert(record);
      if (error) throw error;
      form.reset();
      creditFields.hidden = true;
      field("credit_type").required = false;
      field("credit_status").required = false;
      current = 0;
      updateStep();
      status.textContent = "¡Solicitud recibida! Gracias. Nos pondremos en contacto contigo para ayudarte a encontrar la mejor opción.";
      status.scrollIntoView({behavior:"smooth",block:"center"});
    } catch (error) {
      status.textContent = "No pudimos enviar tu solicitud en este momento. Intenta nuevamente o contáctanos por WhatsApp.";
      console.error("Error al guardar prospecto:", error);
    } finally {
      submit.disabled = false;
      submit.textContent = "Enviar solicitud";
    }
  });
  updateStep();
})();