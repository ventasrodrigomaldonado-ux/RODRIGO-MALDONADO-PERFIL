/* Menú personal del perfil. No duplica ni suplanta el acceso seguro del CRM. */
(() => {
  "use strict";
  const trigger = document.getElementById("rm-private-trigger");
  const layer = document.getElementById("rm-private-layer");
  const close = document.getElementById("rm-private-close");
  if (!trigger || !layer || !close) return;

  function openPanel() {
    layer.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    close.focus();
  }

  function closePanel() {
    layer.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    trigger.focus();
  }

  trigger.addEventListener("click", openPanel);
  close.addEventListener("click", closePanel);
  layer.addEventListener("click", event => {
    if (event.target === layer) closePanel();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !layer.hidden) closePanel();
  });
})();