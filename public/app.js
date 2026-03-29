const state = {
  models: [],
  conversations: [],
  activeConversationId: null,
};

const elements = {
  conversationList: document.querySelector("#conversationList"),
  historySearch: document.querySelector("#historySearch"),
  modelSearch: document.querySelector("#modelSearch"),
  modelSelect: document.querySelector("#modelSelect"),
  freeOnlyToggle: document.querySelector("#freeOnlyToggle"),
  systemPrompt: document.querySelector("#systemPrompt"),
  temperature: document.querySelector("#temperature"),
  statusBar: document.querySelector("#statusBar"),
  messages: document.querySelector("#messages"),
  composer: document.querySelector("#composer"),
  userInput: document.querySelector("#userInput"),
  newChatButton: document.querySelector("#newChatButton"),
  clearButton: document.querySelector("#clearButton"),
  sendButton: document.querySelector("#sendButton"),
  messageTemplate: document.querySelector("#messageTemplate"),
  presetChips: document.querySelectorAll(".preset-chip"),
};

const STORAGE_KEY = "openrouter-ui-conversations-v1";
const SETTINGS_KEY = "openrouter-ui-settings-v1";

function uid() {
  return crypto.randomUUID();
}

function getActiveConversation() {
  return state.conversations.find((item) => item.id === state.activeConversationId);
}

function saveConversations() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.conversations));
}

function saveSettings() {
  localStorage.setItem(
    SETTINGS_KEY,
    JSON.stringify({
      model: elements.modelSelect.value,
      freeOnly: elements.freeOnlyToggle.checked,
      systemPrompt: elements.systemPrompt.value,
      temperature: elements.temperature.value,
      modelSearch: elements.modelSearch.value,
    }),
  );
}

function loadLocalState() {
  const savedConversations = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
  state.conversations = savedConversations;

  const savedSettings = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
  elements.freeOnlyToggle.checked = savedSettings.freeOnly ?? true;
  elements.systemPrompt.value = savedSettings.systemPrompt || "";
  elements.temperature.value = savedSettings.temperature || "0.7";
  elements.modelSearch.value = savedSettings.modelSearch || "";

  if (state.conversations.length) {
    state.activeConversationId = state.conversations[0].id;
  } else {
    createConversation();
  }
}

function createConversation() {
  const conversation = {
    id: uid(),
    title: "New chat",
    createdAt: Date.now(),
    updatedAt: Date.now(),
    messages: [],
  };
  state.conversations.unshift(conversation);
  state.activeConversationId = conversation.id;
  saveConversations();
  renderConversationList();
  renderMessages();
}

function setStatus(message, isError = false) {
  elements.statusBar.textContent = message;
  elements.statusBar.style.color = isError ? "#8b1e1e" : "";
}

function renderConversationList() {
  const query = elements.historySearch.value.trim().toLowerCase();
  const filtered = state.conversations.filter((conversation) => {
    if (!query) return true;
    const haystack = [
      conversation.title,
      ...conversation.messages.map((message) => message.content),
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(query);
  });

  elements.conversationList.innerHTML = "";

  for (const conversation of filtered) {
    const button = document.createElement("button");
    button.className =
      "conversation-item" +
      (conversation.id === state.activeConversationId ? " active" : "");
    button.type = "button";
    button.innerHTML = `
      <div class="conversation-title">${escapeHtml(conversation.title)}</div>
      <div class="conversation-meta">${new Date(conversation.updatedAt).toLocaleString()}</div>
    `;
    button.addEventListener("click", () => {
      state.activeConversationId = conversation.id;
      renderConversationList();
      renderMessages();
    });
    elements.conversationList.appendChild(button);
  }
}

function renderMessages() {
  const conversation = getActiveConversation();
  elements.messages.innerHTML = "";

  if (!conversation || !conversation.messages.length) {
    const empty = document.createElement("div");
    empty.className = "message assistant";
    empty.innerHTML = `
      <div class="message-header"><div class="message-role">Assistant</div></div>
      <div class="message-content">Start a conversation, switch models, and save everything locally in this browser.</div>
    `;
    elements.messages.appendChild(empty);
    return;
  }

  for (const message of conversation.messages) {
    const node = elements.messageTemplate.content.firstElementChild.cloneNode(true);
    node.classList.add(message.role);
    node.querySelector(".message-role").textContent = message.role;
    node.querySelector(".message-content").textContent = message.content;
    elements.messages.appendChild(node);
  }

  elements.messages.scrollTop = elements.messages.scrollHeight;
}

function renderModelOptions() {
  const freeOnly = elements.freeOnlyToggle.checked;
  const query = elements.modelSearch.value.trim().toLowerCase();
  const previous = elements.modelSelect.value;
  const models = state.models.filter((model) => {
    if (freeOnly && !model.isFree) return false;
    if (!query) return true;
    return (
      model.id.toLowerCase().includes(query) ||
      model.name.toLowerCase().includes(query) ||
      model.description.toLowerCase().includes(query)
    );
  });

  elements.modelSelect.innerHTML = "";

  for (const model of models) {
    const option = document.createElement("option");
    option.value = model.id;
    option.textContent = model.isFree ? `${model.id}  free` : model.id;
    elements.modelSelect.appendChild(option);
  }

  if (models.some((model) => model.id === previous)) {
    elements.modelSelect.value = previous;
  } else if (models.some((model) => model.id === "openrouter/free")) {
    elements.modelSelect.value = "openrouter/free";
  } else if (models[0]) {
    elements.modelSelect.value = models[0].id;
  }

  saveSettings();
}

function updateConversationTitle(conversation) {
  const firstUserMessage = conversation.messages.find((message) => message.role === "user");
  conversation.title = firstUserMessage
    ? firstUserMessage.content.slice(0, 48)
    : "New chat";
}

function escapeHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

async function loadModels() {
  setStatus("Loading models...");
  const response = await fetch("/api/models");
  const payload = await response.json();

  if (!response.ok) {
    throw new Error(payload.error || "Failed to load models");
  }

  state.models = payload.models;
  renderModelOptions();
  setStatus(`Loaded ${state.models.length} models. Ready.`);
}

async function sendMessage(event) {
  event.preventDefault();
  const prompt = elements.userInput.value.trim();
  if (!prompt) return;

  const conversation = getActiveConversation();
  if (!conversation) return;

  const systemPrompt = elements.systemPrompt.value.trim();
  const messages = [];

  if (systemPrompt) {
    messages.push({ role: "system", content: systemPrompt });
  }

  conversation.messages.push({ role: "user", content: prompt });
  messages.push(...conversation.messages);
  conversation.updatedAt = Date.now();
  updateConversationTitle(conversation);
  saveConversations();
  renderConversationList();
  renderMessages();
  elements.userInput.value = "";
  saveSettings();

  elements.sendButton.disabled = true;
  setStatus(`Sending to ${elements.modelSelect.value}...`);

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: elements.modelSelect.value,
        messages,
        temperature: Number(elements.temperature.value || "0.7"),
      }),
    });
    const payload = await response.json();

    if (!response.ok) {
      throw new Error(payload.error || "Chat request failed");
    }

    conversation.messages.push({
      role: payload.message.role || "assistant",
      content: payload.message.content || "",
    });
    conversation.updatedAt = Date.now();
    saveConversations();
    renderConversationList();
    renderMessages();
    setStatus(`Reply received from ${payload.model || elements.modelSelect.value}.`);
  } catch (error) {
    setStatus(error.message || "Request failed", true);
  } finally {
    elements.sendButton.disabled = false;
  }
}

elements.composer.addEventListener("submit", sendMessage);
elements.newChatButton.addEventListener("click", createConversation);
elements.clearButton.addEventListener("click", () => {
  const conversation = getActiveConversation();
  if (!conversation) return;
  conversation.messages = [];
  conversation.updatedAt = Date.now();
  updateConversationTitle(conversation);
  saveConversations();
  renderConversationList();
  renderMessages();
  setStatus("Conversation cleared.");
});

elements.historySearch.addEventListener("input", renderConversationList);
elements.modelSearch.addEventListener("input", renderModelOptions);
elements.freeOnlyToggle.addEventListener("change", renderModelOptions);
elements.modelSelect.addEventListener("change", saveSettings);
elements.systemPrompt.addEventListener("input", saveSettings);
elements.temperature.addEventListener("input", saveSettings);
elements.userInput.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
    elements.composer.requestSubmit();
  }
});

elements.presetChips.forEach((chip) => {
  chip.addEventListener("click", () => {
    const preset = chip.dataset.prompt;
    const clears = chip.dataset.clearSystem === "true";
    elements.systemPrompt.value = clears ? "" : preset || "";
    saveSettings();
    setStatus(clears ? "System prompt cleared." : "System prompt preset applied.");
  });
});

loadLocalState();
renderConversationList();
renderMessages();
loadModels().catch((error) => setStatus(error.message || "Could not load models", true));
