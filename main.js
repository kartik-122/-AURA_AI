import { GoogleGenerativeAI, HarmCategory, HarmBlockThreshold } from "@google/generative-ai";

const apiKey = import.meta.env.VITE_GOOGLE_API_KEY;
const genAI = new GoogleGenerativeAI(apiKey);

const messageInput = document.getElementById("message-input");
const sendButton = document.getElementById("send-button");
const chatHistoryContainer = document.getElementById("chat-history");
const typingIndicator = document.getElementById("typing-indicator");
const saveChatButton = document.getElementById("save-chat-button");
const seeHistoryButton = document.getElementById("see-history-button");
const historyModal = document.getElementById("history-modal");
const closeHistoryModal = document.getElementById("close-history-modal");
const fullHistoryContainer = document.getElementById("full-history-container");
const clearChatButton = document.getElementById("clear-chat-button");
const exportChatButton = document.getElementById("export-chat-button");
const welcomeContainer = document.getElementById("welcome-container");
const samplePrompts = document.querySelectorAll(".sample-prompt");

let chat;
let currentChatHistory = [];
const converter = new showdown.Converter();
let model;

async function initializeChat() {
    try {
        model = genAI.getGenerativeModel({ model: "gemini-1.5-flash-latest" });

        chat = model.startChat({
            history: [], // Start with an empty history
            generationConfig: {
                maxOutputTokens: 1000, // Increased for longer conversations
            },
            safetySettings: [
                {
                    category: HarmCategory.HARM_CATEGORY_HARASSMENT,
                    threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH,
                },
                {
                    category: HarmCategory.HARM_CATEGORY_HATE_SPEECH,
                    threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
                },
                {
                    category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
                    threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
                },
                {
                    category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
                    threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
                },
            ],
        });

    } catch (error) {
        console.error("Error initializing chat:", error);
        displayInitializationError();
    }
    toggleWelcomeMessage();
}

async function sendMessage() {
    const message = messageInput.value;
    if (!message || !chat) return;

    appendMessage(message, "user");
    currentChatHistory.push({ role: "user", parts: [{ text: message }] });
    messageInput.value = "";
    showTypingIndicator();
    toggleWelcomeMessage();

    try {
        const result = await chat.sendMessageStream(message);
        hideTypingIndicator();

        let text = '';
        const modelMessageElement = appendMessage("", "model");
        const messageText = modelMessageElement.querySelector("p");

        for await (const chunk of result.stream) {
            const chunkText = chunk.text();
            text += chunkText;
            const html = converter.makeHtml(text);
            messageText.innerHTML = html;
        }
        
        currentChatHistory.push({ role: "model", parts: [{ text: text }] });

        const copyButton = document.createElement("button");
        copyButton.innerText = "Copy";
        copyButton.classList.add("copy-button");
        copyButton.addEventListener("click", () => {
            navigator.clipboard.writeText(text);
        });
        modelMessageElement.appendChild(copyButton);

    } catch (error) {
        console.error("Error sending message:", error);
        hideTypingIndicator();
        displayMessageError(error);
    }
}

function appendMessage(message, sender, container = chatHistoryContainer) {
    const messageElement = document.createElement("div");
    messageElement.classList.add(`${sender}-message`);

    const messageText = document.createElement('p');
    if (sender === 'model') {
        const html = converter.makeHtml(message);
        messageText.innerHTML = html;
    } else {
        messageText.innerText = message;
    }
    messageElement.appendChild(messageText);

    if (sender === "model" && message) {
        const copyButton = document.createElement("button");
        copyButton.innerText = "Copy";
        copyButton.classList.add("copy-button");
        copyButton.addEventListener("click", () => {
            navigator.clipboard.writeText(message);
        });
        messageElement.appendChild(copyButton);
    }
    container.appendChild(messageElement);
    container.scrollTop = container.scrollHeight;
    return messageElement;
}

function saveCurrentChat() {
    if (currentChatHistory.length === 0) {
        alert("There is no chat to save.");
        return;
    }

    const topic = currentChatHistory[0].parts[0].text.substring(0, 40) + "...";
    const savedChats = getSavedChats();

    const newSavedChat = { 
        id: Date.now(), // Unique ID for the chat
        topic: topic, 
        history: currentChatHistory 
    };

    savedChats.push(newSavedChat);
    localStorage.setItem("savedChats", JSON.stringify(savedChats));
    alert("Chat saved!");
}

function getSavedChats() {
    const savedChats = localStorage.getItem("savedChats");
    return savedChats ? JSON.parse(savedChats) : [];
}

function loadChat(chatId) {
    const savedChats = getSavedChats();
    const chatToLoad = savedChats.find(c => c.id === chatId);

    if (chatToLoad) {
        chatHistoryContainer.innerHTML = ""; 
        currentChatHistory = chatToLoad.history;
        
        // Re-initialize the chat with the loaded history
        chat = model.startChat({
            history: currentChatHistory,
             generationConfig: {
                maxOutputTokens: 1000,
            }
        });

        // Render the history in the main chat window
        for (const message of currentChatHistory) {
            appendMessage(message.parts[0].text, message.role);
        }

        historyModal.classList.add("hidden"); // Close modal after loading
        toggleWelcomeMessage();
    }
}

function renderFullHistory() {
    const savedChats = getSavedChats();
    fullHistoryContainer.innerHTML = ""; // Clear the list

    for (const savedChat of savedChats) {
        const chatItem = document.createElement("div");
        chatItem.classList.add("history-chat-item");

        const topic = document.createElement("h3");
        topic.innerText = savedChat.topic;
        chatItem.appendChild(topic);

        for (const message of savedChat.history) {
            appendMessage(message.parts[0].text, message.role, chatItem);
        }

        const loadButton = document.createElement("button");
        loadButton.innerText = "Load Chat";
        loadButton.classList.add("load-chat-button");
        loadButton.addEventListener("click", () => loadChat(savedChat.id));
        chatItem.appendChild(loadButton);

        fullHistoryContainer.appendChild(chatItem);
    }
}

function showTypingIndicator() {
    typingIndicator.classList.remove("hidden");
}

function hideTypingIndicator() {
    typingIndicator.classList.add("hidden");
}

function clearChat() {
    chatHistoryContainer.innerHTML = "";
    currentChatHistory = [];
    initializeChat();
    toggleWelcomeMessage();
}

function exportChat() {
    if (currentChatHistory.length === 0) {
        alert("There is no chat to export.");
        return;
    }

    let chatContent = "";
    for (const message of currentChatHistory) {
        chatContent += `${message.role}: ${message.parts[0].text}\n`;
    }

    const blob = new Blob([chatContent], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "chat-history.txt";
    a.click();
    URL.revokeObjectURL(url);
}

function toggleWelcomeMessage() {
    if (currentChatHistory.length === 0) {
        welcomeContainer.classList.remove("hidden");
    } else {
        welcomeContainer.classList.add("hidden");
    }
}

// Error Display Functions
function displayInitializationError() {
    const errorElement = document.createElement("div");
    errorElement.classList.add("model-message");
    errorElement.innerText = "Error initializing chat. Please check your API key and network connection and try again.";
    chatHistoryContainer.appendChild(errorElement);
}

function displayMessageError(error) {
    let errorMessage = "An unexpected error occurred. Please try again.";
    if (error.message && error.message.includes("API key not valid")) {
        errorMessage = "Invalid API key. Please check your API key and try again.";
    } else if (error.message && error.message.includes("fetch")) {
        errorMessage = "Network error. Please check your internet connection and try again.";
    }
    const errorElement = document.createElement("div");
    errorElement.classList.add("model-message");
    errorElement.innerText = errorMessage;
    chatHistoryContainer.appendChild(errorElement);
}

// Event Listeners
sendButton.addEventListener("click", sendMessage);
messageInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
        sendMessage();
    }
});
saveChatButton.addEventListener("click", saveCurrentChat);
seeHistoryButton.addEventListener("click", () => {
    renderFullHistory();
    historyModal.classList.remove("hidden");
});
closeHistoryModal.addEventListener("click", () => {
    historyModal.classList.add("hidden");
});
clearChatButton.addEventListener("click", clearChat);
exportChatButton.addEventListener("click", exportChat);
window.addEventListener("click", (event) => {
    if (event.target == historyModal) {
        historyModal.classList.add("hidden");
    }
});

samplePrompts.forEach(prompt => {
    prompt.addEventListener("click", () => {
        messageInput.value = prompt.innerText.replace(/"/g, "");
        sendMessage();
    });
});

// Initial load
initializeChat();