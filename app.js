/* WEP RF · Cargar vehículo — sugerencia de secuencia + carga parcial */

const DEFAULT_ACCOUNT = "Cuenta principal";

const DOOR_OPTIONS = ["Puerta 1", "Puerta 2", "Puerta 3", "Puerta 4", "Puerta 5"];
const STAGE_OPTIONS = ["Stg Emb 1", "Stg Emb 2", "Stg Emb 3", "Stg Empaque"];

const STOPS = [
  { stop: 1, name: "Sucursal Reforma", pallets: 2 },
  { stop: 2, name: "Farmacia del Valle", pallets: 1 },
  { stop: 3, name: "CEDIS Norte", pallets: 2 }
];

/* Secuencia de carga definida en la planeación / embarque */
const SEQUENCE = STOPS.flatMap((entry, stopIndex) =>
  Array.from({ length: entry.pallets }, (_, palletIndex) => ({
    lpn: `WEP000${4501 + stopIndex * 2 + palletIndex}`,
    stop: entry.stop,
    stopName: entry.name
  }))
);

/* Orden: Cuenta → puerta → stage → LPN → confirmar puerta */
const STEP_ORDER = ["door", "stage", "lpn", "confirmDoor"];

const STEPS = {
  door: {
    id: "door",
    label: "Seleccionar puerta",
    type: "select",
    options: DOOR_OPTIONS,
    placeholder: "Seleccionar"
  },
  stage: {
    id: "stage",
    label: "Seleccionar stage",
    type: "select",
    options: STAGE_OPTIONS,
    placeholder: "Seleccionar"
  },
  lpn: {
    id: "lpn",
    label: "Ingresar LPN",
    type: "text",
    placeholder: "LPN"
  },
  confirmDoor: {
    id: "confirmDoor",
    label: "Confirmar puerta",
    type: "text",
    placeholder: "Puerta"
  }
};

const state = {
  step: "door",
  account: DEFAULT_ACCOUNT,
  door: "",
  stage: "",
  pendingLpn: null,
  loaded: []
};

const $ = id => document.getElementById(id);

const el = {
  rowAccount: $("rowAccount"),
  rowAccountValue: $("rowAccountValue"),
  rowDoor: $("rowDoor"),
  rowDoorValue: $("rowDoorValue"),
  rowStage: $("rowStage"),
  rowStageValue: $("rowStageValue"),
  rowLastLpn: $("rowLastLpn"),
  rowLastLpnValue: $("rowLastLpnValue"),
  messageCard: $("messageCard"),
  messageIcon: $("messageIcon"),
  messageTitle: $("messageTitle"),
  messageHero: $("messageHero"),
  messageHeroLabel: $("messageHeroLabel"),
  messageHeroValue: $("messageHeroValue"),
  activeField: $("activeField"),
  activeLabel: $("activeLabel"),
  activeInput: $("activeInput"),
  activeSelectWrap: $("activeSelectWrap"),
  activeSelect: $("activeSelect"),
  escHint: $("escHint"),
  resetButton: $("resetButton"),
  partialToast: $("partialToast"),
  toastText: $("toastText"),
  toastClose: $("toastClose"),
  overlay: $("overlay"),
  modal: $("modal"),
  modalTitle: $("modalTitle"),
  modalStrong: $("modalStrong"),
  modalCopy: $("modalCopy"),
  modalConfirm: $("modalConfirm"),
  modalCancel: $("modalCancel"),
  modalClose: $("modalClose")
};

let toastTimer = null;

const normalize = value => String(value ?? "").trim().replace(/\s+/g, " ").toUpperCase();
const isLoaded = lpn => state.loaded.some(entry => entry.lpn === lpn);
const pending = () => SEQUENCE.filter(item => !isLoaded(item.lpn));
const nextPallet = () => SEQUENCE.find(item => !isLoaded(item.lpn)) ?? null;
const pendingAtStop = stop => pending().filter(item => item.stop === stop).length;

/* ---------- Sugerencia (único flujo con secuencia + respeto de paradas) ---------- */

function renderMessage() {
  const onLpnStep = state.step === "lpn";
  const next = nextPallet();

  el.messageCard.hidden = !onLpnStep;
  if (!onLpnStep) return;

  el.messageCard.classList.toggle("is-complete", !next);
  el.messageIcon.src = next ? "icon-info.svg" : "icon-success.svg";
  el.messageIcon.alt = next ? "Información" : "Carga completa";

  if (!next) {
    el.messageTitle.textContent = "No hay más tarimas por cargar";
    el.messageHeroLabel.textContent = "Tarimas cargadas";
    el.messageHeroValue.textContent = String(state.loaded.length);
    return;
  }

  el.messageTitle.textContent = "Sugerencia por secuencia de carga";
  el.messageHeroLabel.textContent = "LPN sugerido";
  el.messageHeroValue.textContent = next.lpn;
}

/* ---------- Render del wizard ---------- */

function fillSelect(options, placeholder) {
  el.activeSelect.innerHTML =
    `<option value="" selected disabled>${placeholder}</option>` +
    options.map(option => `<option value="${option}">${option}</option>`).join("");
}

function focusActiveControl() {
  const step = STEPS[state.step];
  if (!step || el.activeField.hidden) return;
  if (step.type === "select") el.activeSelect.focus();
  else el.activeInput.focus();
}

function renderRows() {
  el.rowAccount.hidden = !state.account;
  el.rowAccountValue.textContent = state.account;

  el.rowDoor.hidden = !state.door;
  el.rowDoorValue.textContent = state.door;

  el.rowStage.hidden = !state.stage;
  el.rowStageValue.textContent = state.stage;

  const showLpnRow = Boolean(state.pendingLpn) || state.step === "confirmDoor";
  el.rowLastLpn.hidden = !showLpnRow;
  el.rowLastLpnValue.textContent = state.pendingLpn?.lpn ?? "—";
}

function renderActiveField() {
  const step = STEPS[state.step];
  const loadingDone = state.step === "lpn" && !nextPallet() && !state.pendingLpn;

  el.activeField.hidden = loadingDone;
  if (loadingDone) {
    renderEscHint();
    return;
  }

  el.activeLabel.textContent = step.label;
  el.activeLabel.setAttribute("for", step.type === "select" ? "activeSelect" : "activeInput");

  const isSelect = step.type === "select";
  el.activeInput.hidden = isSelect;
  el.activeSelectWrap.hidden = !isSelect;

  if (isSelect) {
    fillSelect(step.options, step.placeholder);
    el.activeSelect.setAttribute("aria-label", step.label);
    el.activeSelect.required = true;
    el.activeSelect.value = "";
  } else {
    el.activeInput.placeholder = step.placeholder;
    el.activeInput.value = "";
  }

  renderEscHint();
}

function renderEscHint() {
  const idx = STEP_ORDER.indexOf(state.step);
  const loadingDone = state.step === "lpn" && !nextPallet() && !state.pendingLpn;

  if (loadingDone || idx <= 0) {
    el.escHint.hidden = true;
    return;
  }

  const prev = STEPS[STEP_ORDER[idx - 1]];
  const escLabel = prev.label.replace(/^Seleccionar\s+/i, "");
  el.escHint.hidden = false;
  el.escHint.textContent = `Esc (cambiar ${escLabel})`;
}

function render() {
  renderRows();
  renderMessage();
  renderActiveField();
}

/* ---------- Toast advertencia (solo informa carga parcial) ---------- */

function showPartialToast(item, suggested) {
  const pendingCount = pendingAtStop(suggested.stop);
  const tarimas = pendingCount === 1 ? "1 tarima" : `${pendingCount} tarimas`;
  el.toastText.textContent =
    `Se cargó un LPN distinto al sugerido. ` +
    `Aún faltan ${tarimas} en la parada ${suggested.stop} · ${suggested.stopName}.`;

  el.partialToast.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(dismissPartialToast, 10000);
}

function dismissPartialToast() {
  window.clearTimeout(toastTimer);
  el.partialToast.hidden = true;
}

/* ---------- Modal (validaciones simples) ---------- */

const modalHandlers = { confirm: null, cancel: null };

function openModal({ title, strong, copy, confirmLabel = "De acuerdo", cancelLabel, onConfirm, onCancel }) {
  el.modalTitle.textContent = title;

  el.modalStrong.hidden = !strong;
  if (strong) el.modalStrong.textContent = strong;

  el.modalCopy.textContent = copy ?? "";

  el.modalConfirm.textContent = confirmLabel;
  el.modalCancel.hidden = !cancelLabel;
  if (cancelLabel) el.modalCancel.textContent = cancelLabel;

  modalHandlers.confirm = onConfirm ?? null;
  modalHandlers.cancel = onCancel ?? null;

  el.overlay.hidden = false;
  el.modal.hidden = false;
  el.modalConfirm.focus();
}

function closeModal(runCancel = false) {
  const cancel = modalHandlers.cancel;
  el.overlay.hidden = true;
  el.modal.hidden = true;
  modalHandlers.confirm = null;
  modalHandlers.cancel = null;
  if (runCancel && cancel) cancel();
  if (!el.activeField.hidden) focusActiveControl();
}

const isModalOpen = () => !el.modal.hidden;

/* ---------- Pasos ---------- */

function goToStep(nextStep) {
  state.step = nextStep;
  render();
  focusActiveControl();
}

function goBack() {
  const idx = STEP_ORDER.indexOf(state.step);
  if (idx <= 0) return;

  const prev = STEP_ORDER[idx - 1];

  if (state.step === "stage") {
    state.door = "";
  } else if (state.step === "lpn") {
    state.stage = "";
  } else if (state.step === "confirmDoor") {
    state.pendingLpn = null;
  }

  goToStep(prev);
}

function acceptPendingLpn(item) {
  state.pendingLpn = item;
  goToStep("confirmDoor");
}

function commitPendingLpn() {
  if (!state.pendingLpn) return;
  state.loaded.push(state.pendingLpn);
  state.pendingLpn = null;
}

function attemptLpnScan(rawValue) {
  const lpn = normalize(rawValue).replace(/\s/g, "");

  if (!lpn) {
    openModal({
      title: "Captura requerida",
      copy: "Ingresa o escanea el LPN de la tarima."
    });
    return;
  }

  if (isLoaded(lpn) || state.pendingLpn?.lpn === lpn) {
    el.activeInput.value = "";
    openModal({
      title: "LPN ya cargado",
      strong: lpn,
      copy: "Esta tarima ya fue registrada en la carga del vehículo."
    });
    return;
  }

  const known = SEQUENCE.find(pallet => pallet.lpn === lpn);
  const next = nextPallet();

  const item = known ?? {
    lpn,
    stop: next?.stop ?? 1,
    stopName: next?.stopName ?? "—",
    partial: false
  };

  /* Si no se ingresa el LPN sugerido → toast informativo de carga parcial y continúa */
  if (next && lpn !== next.lpn) {
    showPartialToast(item, next);
    acceptPendingLpn({ ...item, partial: true });
    return;
  }

  acceptPendingLpn(item);
}

function submitDoorSelection() {
  const door = el.activeSelect.value;
  if (!door) {
    openModal({ title: "Selección requerida", copy: "Selecciona una puerta." });
    return;
  }
  state.door = door;
  goToStep("stage");
}

function submitStageSelection() {
  const stage = el.activeSelect.value;
  if (!stage) {
    openModal({ title: "Selección requerida", copy: "Selecciona un stage de embarque." });
    return;
  }
  state.stage = stage;
  goToStep("lpn");
}

function submitConfirmDoor() {
  const raw = el.activeInput.value.trim();
  if (!raw) {
    openModal({ title: "Captura requerida", copy: "Confirma la puerta." });
    return;
  }
  if (normalize(raw) !== normalize(state.door)) {
    openModal({
      title: "Puerta no coincide",
      copy: `Debes confirmar la puerta ${state.door}.`
    });
    el.activeInput.value = "";
    return;
  }

  commitPendingLpn();
  goToStep("lpn");
}

function submitActiveField() {
  switch (state.step) {
    case "door":
      submitDoorSelection();
      return;
    case "stage":
      submitStageSelection();
      return;
    case "lpn":
      attemptLpnScan(el.activeInput.value);
      return;
    case "confirmDoor":
      submitConfirmDoor();
      return;
    default:
      return;
  }
}

function resetLoading() {
  dismissPartialToast();
  state.step = "door";
  state.account = DEFAULT_ACCOUNT;
  state.door = "";
  state.stage = "";
  state.pendingLpn = null;
  state.loaded = [];
  el.activeInput.value = "";
  render();
  focusActiveControl();
}

/* ---------- Eventos ---------- */

el.activeInput.addEventListener("keydown", event => {
  if (event.key !== "Enter") return;
  event.preventDefault();
  event.stopPropagation();
  submitActiveField();
});

el.activeSelect.addEventListener("change", () => {
  if (state.step === "door" || state.step === "stage") submitActiveField();
});

el.activeSelect.addEventListener("keydown", event => {
  if (event.key !== "Enter") return;
  event.preventDefault();
  event.stopPropagation();
  submitActiveField();
});

el.resetButton.addEventListener("click", resetLoading);

el.toastClose.addEventListener("click", dismissPartialToast);

el.modalConfirm.addEventListener("click", () => {
  const handler = modalHandlers.confirm;
  if (handler) handler();
  else closeModal();
});

el.modalCancel.addEventListener("click", () => closeModal(true));
el.modalClose.addEventListener("click", () => closeModal(true));
el.overlay.addEventListener("click", () => closeModal(true));

document.addEventListener("keydown", event => {
  if (isModalOpen()) {
    if (event.key === "Escape") {
      event.preventDefault();
      closeModal(true);
    } else if (event.key === "Enter") {
      event.preventDefault();
      el.modalConfirm.click();
    }
    return;
  }

  if (event.key === "Escape") {
    event.preventDefault();
    goBack();
  }
});

render();
focusActiveControl();
