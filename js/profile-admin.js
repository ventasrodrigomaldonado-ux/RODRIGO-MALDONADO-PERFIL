(() => {
  "use strict";

  const OWNER_EMAIL = "ventas.rodrigomaldonado@gmail.com";
  const BUCKET = "rm-profile-media";
  const client = window.supabase.createClient(
    window.RM_SUPABASE_URL,
    window.RM_SUPABASE_PUBLISHABLE_KEY
  );

  const $ = id => document.getElementById(id);
  const loginPanel = $("rm-admin-login");
  const dashboard = $("rm-admin-dashboard");
  const loginForm = $("rm-admin-login-form");
  const loginStatus = $("rm-admin-login-status");
  const profileForm = $("rm-admin-profile-form");
  const spacesList = $("rm-admin-spaces-list");
  const spaceForm = $("rm-admin-space-form");
  const spaceStatus = $("rm-admin-space-status");
  let editingId = null;
  let currentSession = null;
  let recoveryMode = false;

  if (!loginPanel || !dashboard) return;

  function message(target, value) {
    target.textContent = value || "";
  }

  function publicImage(path) {
    if (!path) return "";
    if (/^(https?:|data:)/i.test(path) || path.startsWith("./") || path.startsWith("images/")) return path;
    return client.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  }

  async function uploadImage(file, prefix) {
    if (!file) return null;
    if (!file.type.startsWith("image/")) throw new Error("Selecciona un archivo de imagen.");
    if (file.size > 10 * 1024 * 1024) throw new Error("La imagen no debe superar 10 MB.");
    const extension = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
    const path = prefix + "/" + crypto.randomUUID() + "." + extension;
    const { error } = await client.storage.from(BUCKET).upload(path, file, {
      cacheControl: "3600",
      upsert: false,
      contentType: file.type
    });
    if (error) throw error;
    return path;
  }

  async function loadProfile() {
    const { data, error } = await client.from("rm_profile_settings").select("*").eq("id", true).maybeSingle();
    if (error) throw error;
    if (!data) return;
    $("rm-profile-name").value = data.full_name || "";
    $("rm-profile-title").value = data.professional_title || "";
    $("rm-profile-bio").value = data.biography || "";
    $("rm-profile-phone").value = data.phone || "";
    $("rm-profile-whatsapp").value = data.whatsapp || "";
    $("rm-profile-email").value = data.email || "";
    $("rm-profile-facebook").value = data.social_links?.facebook || "";
    $("rm-profile-instagram").value = data.social_links?.instagram || "";
    $("rm-profile-zones").value = (data.professional_data?.zonas || []).join(", ");
    $("rm-profile-specialties").value = (data.professional_data?.especialidades || []).join(", ");
    $("rm-profile-photo").value = data.personal_photo_path || "";
    $("rm-profile-professional-photo").value = data.professional_photo_path || "";
  }

  async function saveProfile(event) {
    event.preventDefault();
    const button = $("rm-profile-save");
    button.disabled = true;
    try {
      let personalPhoto = $("rm-profile-photo").value.trim();
      let professionalPhoto = $("rm-profile-professional-photo").value.trim();
      const personalFile = $("rm-profile-photo-file").files[0];
      const professionalFile = $("rm-profile-professional-photo-file").files[0];
      if (personalFile) personalPhoto = await uploadImage(personalFile, "profile");
      if (professionalFile) professionalPhoto = await uploadImage(professionalFile, "profile");
      const record = {
        id: true,
        full_name: $("rm-profile-name").value.trim(),
        professional_title: $("rm-profile-title").value.trim(),
        biography: $("rm-profile-bio").value.trim(),
        phone: $("rm-profile-phone").value.trim(),
        whatsapp: $("rm-profile-whatsapp").value.trim(),
        email: $("rm-profile-email").value.trim(),
        personal_photo_path: personalPhoto || null,
        professional_photo_path: professionalPhoto || null,
        social_links: {
          facebook: $("rm-profile-facebook").value.trim(),
          instagram: $("rm-profile-instagram").value.trim()
        },
        professional_data: {
          zonas: $("rm-profile-zones").value.split(",").map(value => value.trim()).filter(Boolean),
          especialidades: $("rm-profile-specialties").value.split(",").map(value => value.trim()).filter(Boolean)
        }
      };
      const { error } = await client.from("rm_profile_settings").upsert(record, { onConflict: "id" });
      if (error) throw error;
      $("rm-profile-photo").value = personalPhoto || "";
      $("rm-profile-professional-photo").value = professionalPhoto || "";
      message($("rm-profile-status"), "Datos del perfil guardados.");
    } catch (error) {
      message($("rm-profile-status"), error.message || "No se pudieron guardar los datos.");
    } finally {
      button.disabled = false;
    }
  }

  function resetSpaceForm() {
    editingId = null;
    spaceForm.reset();
    $("rm-space-id").value = "";
    $("rm-space-form-title").textContent = "Agregar espacio";
    $("rm-space-save").textContent = "Guardar espacio";
  }

  function fillSpaceForm(space) {
    editingId = space.id;
    $("rm-space-id").value = space.id;
    $("rm-space-title").value = space.title || "";
    $("rm-space-slug").value = space.slug || "";
    $("rm-space-category").value = space.category || "";
    $("rm-space-location").value = space.location || "";
    $("rm-space-summary").value = space.summary || "";
    $("rm-space-description").value = space.description || "";
    $("rm-space-price").value = space.price_label || "";
    $("rm-space-cover").value = space.cover_path || "";
    $("rm-space-url").value = space.public_url || "";
    $("rm-space-section").value = space.display_section || "listado";
    $("rm-space-published").checked = !!space.is_published;
    $("rm-space-order").value = space.sort_order ?? 0;
    $("rm-space-form-title").textContent = "Editar espacio";
    $("rm-space-save").textContent = "Actualizar espacio";
    $("rm-space-title").focus();
  }

  async function loadSpaces() {
    const { data, error } = await client.from("rm_spaces").select("*").order("display_section").order("sort_order").order("created_at");
    if (error) throw error;
    spacesList.replaceChildren();
    (data || []).forEach(space => {
      const item = document.createElement("div");
      item.className = "rm-admin-space-row";
      const info = document.createElement("div");
      const name = document.createElement("strong");
      name.textContent = space.title;
      const detail = document.createElement("small");
      detail.textContent = (space.display_section === "principal" ? "Principal" : "Listado") + " · " + (space.is_published ? "Publicado" : "Oculto");
      info.append(name, detail);
      const actions = document.createElement("div");
      actions.className = "rm-admin-space-actions";
      const edit = document.createElement("button");
      edit.type = "button";
      edit.textContent = "Editar";
      edit.addEventListener("click", () => fillSpaceForm(space));
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.textContent = space.is_published ? "Ocultar" : "Publicar";
      toggle.addEventListener("click", async () => {
        const { error: updateError } = await client.from("rm_spaces").update({ is_published: !space.is_published }).eq("id", space.id);
        if (updateError) message(spaceStatus, updateError.message);
        else await loadSpaces();
      });
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Eliminar";
      remove.addEventListener("click", async () => {
        if (!window.confirm("¿Eliminar el espacio " + space.title + "?")) return;
        const { error: deleteError } = await client.from("rm_spaces").delete().eq("id", space.id);
        if (deleteError) message(spaceStatus, deleteError.message);
        else {
          if (editingId === space.id) resetSpaceForm();
          await loadSpaces();
        }
      });
      actions.append(edit, toggle, remove);
      item.append(info, actions);
      spacesList.append(item);
    });
  }

  async function saveSpace(event) {
    event.preventDefault();
    const button = $("rm-space-save");
    button.disabled = true;
    try {
      let cover = $("rm-space-cover").value.trim();
      const file = $("rm-space-cover-file").files[0];
      if (file) cover = await uploadImage(file, "spaces");
      const title = $("rm-space-title").value.trim();
      const record = {
        title,
        slug: $("rm-space-slug").value.trim() || title.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
        category: $("rm-space-category").value.trim(),
        location: $("rm-space-location").value.trim(),
        summary: $("rm-space-summary").value.trim(),
        description: $("rm-space-description").value.trim(),
        price_label: $("rm-space-price").value.trim(),
        cover_path: cover || null,
        public_url: $("rm-space-url").value.trim(),
        display_section: $("rm-space-section").value,
        is_published: $("rm-space-published").checked,
        sort_order: Number($("rm-space-order").value || 0)
      };
      const result = editingId
        ? await client.from("rm_spaces").update(record).eq("id", editingId)
        : await client.from("rm_spaces").insert(record);
      if (result.error) throw result.error;
      message(spaceStatus, "Espacio guardado.");
      resetSpaceForm();
      await loadSpaces();
    } catch (error) {
      message(spaceStatus, error.message || "No se pudo guardar el espacio.");
    } finally {
      button.disabled = false;
    }
  }

  async function renderPublicContent() {
    const [{ data: profile }, { data: spaces }] = await Promise.all([
      client.from("rm_profile_settings").select("*").eq("id", true).maybeSingle(),
      client.from("rm_spaces").select("*").eq("is_published", true).order("display_section").order("sort_order")
    ]);
    if (profile) {
      const name = document.querySelector("#perfil .section-header h2");
      const bio = document.querySelectorAll("#perfil .about-text p");
      const image = document.querySelector("#perfil .about-image img");
      if (name && profile.full_name) name.textContent = profile.full_name;
      if (bio[0] && profile.biography) bio[0].textContent = profile.biography;
      if (bio[1] && profile.professional_title) bio[1].textContent = profile.professional_title;
      if (image && profile.personal_photo_path) image.src = publicImage(profile.personal_photo_path);
      const tags = document.querySelector(".about-tags");
      if (tags && profile.professional_data?.zonas) {
        tags.replaceChildren();
        [...profile.professional_data.zonas, ...(profile.professional_data.especialidades || [])].forEach(value => {
          const tag = document.createElement("span");
          tag.textContent = value;
          tags.append(tag);
        });
      }
    }
        if (profile) {
      const publicName = profile.full_name || "";
      if (publicName) {
        document.querySelectorAll(".nav-logo, .footer-contact-card h2, #perfil .section-header h2").forEach(node => {
          node.textContent = publicName;
        });
      }
      const publicTitle = profile.professional_title || "";
      if (publicTitle) {
        document.querySelectorAll(".hero-badge, .footer-role").forEach(node => {
          node.textContent = publicTitle;
        });
      }
      const publicPhone = (profile.phone || "").trim();
      const publicPhoneHref = publicPhone.replace(/[^0-9+]/g, "");
      if (publicPhone && publicPhoneHref) {
        document.querySelectorAll('a[href^="tel:"]').forEach(node => {
          node.href = "tel:" + publicPhoneHref;
          node.textContent = publicPhone;
        });
      }
      const publicWhatsapp = (profile.whatsapp || profile.phone || "").replace(/[^0-9]/g, "");
      if (publicWhatsapp) {
        document.querySelectorAll('a[href^="https://wa.me/"]').forEach(node => {
          const current = new URL(node.href);
          node.href = "https://wa.me/" + publicWhatsapp + current.search;
        });
      }
      const publicEmail = (profile.email || "").trim();
      if (publicEmail) {
        document.querySelectorAll('a[href^="mailto:"]').forEach(node => {
          node.href = "mailto:" + publicEmail;
          node.textContent = publicEmail;
        });
      }
    }

    // Retira cualquier ficha residual de Casa Gobernadores, sea estática o dinámica.
    const normalizePropertyTitle = value => (value || "")
      .normalize("NFD")
      .replace(/[\\u0300-\\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
    document.querySelectorAll(".anchor-card, .property-item").forEach(card => {
      const title = card.querySelector("h3")?.textContent || "";
      if (normalizePropertyTitle(title).includes("gobernador")) card.remove();
    });

    const anchors = document.querySelector(".anchor-grid");
    const list = document.querySelector(".property-list");
    if (!anchors || !list || !Array.isArray(spaces)) return;

    // Mantiene las propiedades originales y actualiza únicamente las tarjetas administradas en Supabase.
    anchors.querySelectorAll("[data-rm-space-id]").forEach(node => node.remove());
    list.querySelectorAll("[data-rm-space-id]").forEach(node => node.remove());

    const contactNumber = (profile?.whatsapp || profile?.phone || "523221340289").replace(/[^0-9]/g, "");

    // Evita duplicar propiedades que ya están publicadas de forma fija en el HTML.
    // También bloquea Casa Gobernadores y deduplica registros dinámicos.
    const normalizeTitle = value => (value || "")
      .normalize("NFD")
      .replace(/[\\u0300-\\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
    const staticTitles = new Set(
      [...document.querySelectorAll(".anchor-grid .anchor-card h3, .property-list .property-item h3")]
        .map(node => normalizeTitle(node.textContent))
        .filter(Boolean)
    );
    const seenDynamic = new Set();
    const uniqueSpaces = spaces.filter(space => {
      const title = normalizeTitle(space.title);
      if (!title || title.includes("gobernador")) return false;
      if (staticTitles.has(title) || seenDynamic.has(title)) return false;
      seenDynamic.add(title);
      return true;
    });

    uniqueSpaces.forEach(space => {
      const href = space.public_url || "#contacto";
      const imageUrl = publicImage(space.cover_path);
      if (space.display_section === "principal") {
        const card = document.createElement("div");
        card.className = "anchor-card";
        card.dataset.rmSpaceId = space.id;
        const img = document.createElement("img");
        img.src = imageUrl;
        img.alt = space.title;
        img.loading = "lazy";
        img.decoding = "async";
        const content = document.createElement("div");
        content.className = "anchor-content";
        const title = document.createElement("h3");
        title.textContent = space.title;
        const location = document.createElement("p");
        location.className = "property-location";
        location.textContent = space.location || "";
        const summary = document.createElement("p");
        summary.className = "anchor-location";
        summary.textContent = space.summary || "";
        const price = document.createElement("p");
        price.className = "anchor-price";
        price.textContent = space.price_label || "";
        const description = document.createElement("p");
        description.textContent = space.description || "";
        const buttons = document.createElement("div");
        buttons.className = "anchor-buttons";
        const view = document.createElement("a");
        view.className = "btn btn-outline";
        view.href = href;
        view.target = "_blank";
        view.rel = "noopener";
        view.textContent = "Ver propiedad";
        const contact = document.createElement("a");
        contact.className = "btn btn-gold";
        contact.href = "https://wa.me/" + contactNumber;
        contact.target = "_blank";
        contact.rel = "noopener";
        contact.textContent = "Concertar visita";
        buttons.append(view, contact);
        content.append(title, location, summary, price, description, buttons);
        card.append(img, content);
        anchors.append(card);
      } else {
        const item = document.createElement("div");
        item.className = "property-item";
        item.dataset.rmSpaceId = space.id;
        const img = document.createElement("img");
        img.src = imageUrl;
        img.alt = space.title;
        img.loading = "lazy";
        img.decoding = "async";
        const info = document.createElement("div");
        info.className = "property-info";
        const title = document.createElement("h3");
        title.textContent = space.title;
        const location = document.createElement("p");
        location.className = "property-location";
        location.textContent = space.location || "";
        const summary = document.createElement("p");
        summary.className = "property-meta";
        summary.textContent = space.summary || space.category || "";
        const view = document.createElement("a");
        view.className = "btn btn-outline";
        view.href = href;
        view.target = "_blank";
        view.rel = "noopener";
        view.textContent = "Ver propiedad";
        info.append(title, location, summary, view);
        const price = document.createElement("div");
        price.className = "property-price";
        price.textContent = space.price_label || "";
        item.append(img, info, price);
        list.append(item);
      }
    });
  }


  async function loadLeads() {
    const target = $("rm-admin-leads-list");
    const status = $("rm-leads-status");
    if (!target) return;
    message(status, "Cargando prospectos…");
    const { data, error } = await client.from("rm_property_leads").select("*").order("created_at", { ascending: false }).limit(100);
    if (error) throw error;
    target.replaceChildren();
    if (!data?.length) {
      message(status, "Todavía no hay solicitudes recibidas.");
      return;
    }
    message(status, data.length + " prospecto(s) recientes.");
    data.forEach(lead => {
      const card = document.createElement("article");
      card.className = "rm-lead-admin-card";
      const heading = document.createElement("div");
      heading.className = "rm-lead-admin-heading";
      const name = document.createElement("strong");
      name.textContent = lead.full_name;
      const date = document.createElement("small");
      date.textContent = new Date(lead.created_at).toLocaleString("es-MX");
      heading.append(name, date);
      const detail = document.createElement("p");
      detail.textContent = [lead.property_type, lead.purchase_goal, lead.preferred_zone].filter(Boolean).join(" · ");
      const budget = document.createElement("p");
      const money = value => value == null ? "" : Number(value).toLocaleString("es-MX", {style:"currency",currency:"MXN",maximumFractionDigits:0});
      budget.textContent = "Presupuesto: " + (money(lead.budget_min) || "Sin mínimo") + " – " + (money(lead.budget_max) || "Sin máximo");
      const payment = document.createElement("p");
      payment.textContent = "Pago: " + (lead.payment_method || "No indicado") + (lead.credit_type ? " · " + lead.credit_type : "") + (lead.credit_status ? " · " + lead.credit_status : "");
      const needs = document.createElement("p");
      needs.textContent = "Necesidades: " + (lead.needs || "No indicó");
      const contact = document.createElement("p");
      contact.textContent = "Tel. " + lead.phone + " · " + lead.email + " · Prefiere: " + lead.contact_preference;
      const notes = document.createElement("p");
      notes.textContent = "Notas: " + (lead.additional_notes || "Sin notas");
      const actions = document.createElement("div");
      actions.className = "rm-lead-admin-actions";
      const state = document.createElement("select");
      ["nuevo","contactado","calificado","visita","negociacion","cerrado","descartado"].forEach(value => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = value.replace("_"," ");
        state.append(option);
      });
      state.value = lead.lead_status || "nuevo";
      state.addEventListener("change", async () => {
        state.disabled = true;
        const { error: updateError } = await client.from("rm_property_leads").update({lead_status:state.value}).eq("id",lead.id);
        if (updateError) {
          message(status, "No se pudo actualizar el estado: " + updateError.message);
          state.value = lead.lead_status || "nuevo";
        } else {
          lead.lead_status = state.value;
          message(status, "Estado actualizado.");
        }
        state.disabled = false;
      });
      const whatsapp = document.createElement("a");
      whatsapp.className = "rm-private-action";
      whatsapp.href = "https://wa.me/" + lead.phone.replace(/[^0-9]/g,"");
      whatsapp.target = "_blank";
      whatsapp.rel = "noopener";
      whatsapp.textContent = "WhatsApp";
      actions.append(state, whatsapp);
      card.append(heading, detail, budget, payment, needs, contact, notes, actions);
      target.append(card);
    });
  }

  async function showSession(session) {
    currentSession = session || null;
    const user = currentSession?.user;
    const allowed = user && user.email?.toLowerCase() === OWNER_EMAIL;
    const unlocked = window.rmPrivateMenuUnlocked === true;
    loginPanel.hidden = !unlocked || !!allowed || recoveryMode;
    dashboard.hidden = !unlocked || !allowed || recoveryMode;
    $("rm-admin-new-password-form").hidden = !recoveryMode;
    if (!allowed) {
      if (user) {
        await client.auth.signOut();
        currentSession = null;
        message(loginStatus, "Esta cuenta no tiene permiso para administrar el perfil.");
      }
      return;
    }
    if (!unlocked) return;
    $("rm-admin-account").textContent = user.email;
    try {
      await Promise.all([loadProfile(), loadSpaces(), loadLeads()]);
    } catch (error) {
      message($("rm-profile-status"), error.message || "No se pudo cargar la administración.");
    }
  }

  loginForm.addEventListener("submit", async event => {
    event.preventDefault();
    const email = $("rm-admin-email").value.trim().toLowerCase();
    const password = $("rm-admin-password").value;
    if (email !== OWNER_EMAIL) {
      message(loginStatus, "Usa el correo administrador autorizado.");
      return;
    }
    if (!password) {
      message(loginStatus, "Escribe la contraseña de administración.");
      return;
    }
    message(loginStatus, "Verificando credenciales…");
    const { error } = await client.auth.signInWithPassword({ email, password });
    $("rm-admin-password").value = "";
    if (error) message(loginStatus, "No se pudo iniciar sesión. Verifica el correo y la contraseña de administración.");
    else message(loginStatus, "Acceso administrativo autorizado.");
  });

  $("rm-leads-refresh")?.addEventListener("click", () => loadLeads().catch(error => message($("rm-leads-status"), error.message)));
  $("rm-admin-signout").addEventListener("click", async () => {
    await client.auth.signOut();
    await showSession(null);
  });
  profileForm.addEventListener("submit", saveProfile);
  spaceForm.addEventListener("submit", saveSpace);
  $("rm-space-new").addEventListener("click", resetSpaceForm);
  $("rm-space-cancel").addEventListener("click", resetSpaceForm);

  $("rm-admin-password-reset").addEventListener("click", async () => {
    const email = $("rm-admin-email").value.trim().toLowerCase();
    if (email !== OWNER_EMAIL) {
      message(loginStatus, "Usa el correo administrador autorizado.");
      return;
    }
    message(loginStatus, "Enviando enlace para crear o recuperar tu contraseña…");
    const { error } = await client.auth.resetPasswordForEmail(email, {
      redirectTo: "https://ventasrodrigomaldonado-ux.github.io/RODRIGO-MALDONADO-PERFIL/"
    });
    if (error) message(loginStatus, "No se pudo enviar el enlace. " + error.message);
    else message(loginStatus, "Te enviamos un enlace seguro. Abre tu correo para crear una contraseña nueva.");
  });

  $("rm-admin-new-password-form").addEventListener("submit", async event => {
    event.preventDefault();
    const password = $("rm-admin-new-password").value;
    const confirmation = $("rm-admin-confirm-password").value;
    if (password.length < 8) {
      message(loginStatus, "La contraseña debe tener al menos 8 caracteres.");
      return;
    }
    if (password !== confirmation) {
      message(loginStatus, "Las contraseñas no coinciden.");
      return;
    }
    const { error } = await client.auth.updateUser({ password });
    if (error) {
      message(loginStatus, "No se pudo guardar la contraseña. " + error.message);
      return;
    }
    $("rm-admin-new-password-form").reset();
    recoveryMode = false;
    message(loginStatus, "Contraseña creada correctamente. Ahora entra con tu correo y tu nueva contraseña.");
    await client.auth.signOut();
    await showSession(null);
  });

  client.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY") {
      recoveryMode = true;
      loginPanel.hidden = true;
      dashboard.hidden = true;
      $("rm-admin-new-password-form").hidden = false;
      message(loginStatus, "Crea tu nueva contraseña para la administración.");
      return;
    }
    if (event === "SIGNED_OUT") recoveryMode = false;
    showSession(session).catch(error => message(loginStatus, error.message));
  });
  window.addEventListener("rm-private-state", () => {
    showSession(currentSession).catch(error => message(loginStatus, error.message));
  });
  client.auth.getSession().then(({ data }) => showSession(data.session));
  renderPublicContent().catch(error => console.warn("No se pudo cargar contenido administrable:", error));

  // Sincronización en vivo: cualquier cambio en PC o Android se refleja en las demás sesiones.
  const liveSync = client
    .channel("rm-profile-live-sync")
    .on("postgres_changes", {
      event: "*",
      schema: "public",
      table: "rm_profile_settings"
    }, async () => {
      try {
        await renderPublicContent();
        if (currentSession?.user?.email?.toLowerCase() === OWNER_EMAIL && window.rmPrivateMenuUnlocked === true) {
          await loadProfile();
        }
      } catch (error) {
        console.warn("No se pudo sincronizar el perfil en vivo:", error);
      }
    })
    .on("postgres_changes", {
      event: "*",
      schema: "public",
      table: "rm_spaces"
    }, async () => {
      try {
        await renderPublicContent();
        if (currentSession?.user?.email?.toLowerCase() === OWNER_EMAIL && window.rmPrivateMenuUnlocked === true) {
          await loadSpaces();
        }
      } catch (error) {
        console.warn("No se pudieron sincronizar los espacios en vivo:", error);
      }
    })
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "rm_property_leads" }, async () => {
      if (currentSession?.user?.email?.toLowerCase() === OWNER_EMAIL && window.rmPrivateMenuUnlocked === true) {
        try { await loadLeads(); } catch (error) { message($("rm-leads-status"), error.message); }
      }
    })
    .subscribe(status => {
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        console.warn("Sincronización en vivo desconectada:", status);
      }
    });

  window.addEventListener("pagehide", () => {
    client.removeChannel(liveSync);
  }, { once: true });
})();
