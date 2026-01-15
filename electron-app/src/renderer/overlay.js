class SightOSOverlay {
    constructor() {
        this.backendReady = false;
        this.initializeElements();
        this.initializeEventListeners();
        this.initializeElectronListeners();
        this.conversationHistory = [];
    }

    initializeElements() {
        this.minimizeBtn = document.getElementById('minimizeBtn');
        this.closeBtn = document.getElementById('closeBtn');
        this.messageInput = document.getElementById('messageInput');
        this.sendBtn = document.getElementById('sendBtn');
        this.attachBtn = document.getElementById('attachBtn');
        this.messagesContainer = document.getElementById('messages');
        this.chatContainer = document.getElementById('chatContainer');
        this.typingIndicator = document.getElementById('typingIndicator');
        this.contentTypeBadge = document.getElementById('contentType');
        this.quickButtons = document.querySelectorAll('.quick-btn');
    }

    initializeEventListeners() {
        this.minimizeBtn.addEventListener('click', () => {
            window.electronAPI.hideOverlay();
        });

        this.closeBtn.addEventListener('click', () => {
            window.electronAPI.hideOverlay();
        });

        this.sendBtn.addEventListener('click', () => this.sendMessage());
        
        this.messageInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                this.sendMessage();
            }
        });

        this.attachBtn.addEventListener('click', async () => {
            window.electronAPI.showMain();
            window.electronAPI.hideOverlay();
        });

        this.quickButtons.forEach(btn => {
            btn.addEventListener('click', (e) => {
                const query = e.currentTarget.getAttribute('data-query');
                this.messageInput.value = query;
                this.sendMessage();
            });
        });

        setTimeout(() => {
            this.messageInput.focus();
        }, 100);
    }

    initializeElectronListeners() {
        window.electronAPI.onAiResponse((data) => {
            this.hideTyping();
            this.addMessage(data.answer || data.response, 'ai', data.references, data.content_type);
        });

        window.electronAPI.onOcrData((data) => {
            if (data.content_type) {
                this.contentTypeBadge.textContent = data.content_type;
                this.updateContentTypeBadge(data.content_type);
            }
        });

        window.electronAPI.onBackendReady(() => {
            this.backendReady = true;
            this.addSystemMessage('✅ Backend connected successfully! You can now ask questions.');
        });

        window.electronAPI.onBackendWarning((data) => {
            this.addSystemMessage(`⚠ ${data.message}`);
        });

        window.electronAPI.onStartCaptureMode(() => {
            this.addSystemMessage('Click and drag to select screen area, then ask your question.');
        });

        window.electronAPI.onFocusChatInput(() => {
            this.messageInput.focus();
        });
    }

    updateContentTypeBadge(contentType) {
        const colors = {
            'code': { bg: 'rgba(34, 197, 94, 0.15)', color: '#86efac' },
            'error': { bg: 'rgba(239, 68, 68, 0.15)', color: '#fca5a5' },
            'math': { bg: 'rgba(168, 85, 247, 0.15)', color: '#d8b4fe' },
            'mcq': { bg: 'rgba(249, 115, 22, 0.15)', color: '#fdba74' },
            'document': { bg: 'rgba(59, 130, 246, 0.15)', color: '#93c5fd' },
            'webpage': { bg: 'rgba(139, 92, 246, 0.15)', color: '#c4b5fd' }
        };
        
        const style = colors[contentType] || { bg: 'rgba(96, 165, 250, 0.15)', color: '#93c5fd' };
        this.contentTypeBadge.style.background = style.bg;
        this.contentTypeBadge.style.color = style.color;
    }

    async sendMessage() {
        const message = this.messageInput.value.trim();
        if (!message) return;

        this.addMessage(message, 'user');
        this.messageInput.value = '';
        this.showTyping();

        try {
            if (!this.backendReady) {
                setTimeout(() => {
                    this.hideTyping();
                    this.addMessage(
                        "Waiting for backend connection... Please make sure Python backend is running on port 8000.",
                        'ai'
                    );
                }, 1000);
                return;
            }

            const response = await window.electronAPI.sendToBackend({
                query: message,
                options: {
                    include_references: true,
                    detailed_explanation: message.toLowerCase().includes('explain')
                }
            });

            // Response is handled via onAiResponse event
            this.conversationHistory.push({
                role: 'user',
                content: message
            });
            
        } catch (error) {
            this.hideTyping();
            this.addMessage(`Error: ${error.message}`, 'ai');
            console.error('Send error:', error);
        }
    }

    addMessage(content, type, references = null, contentType = null) {
        const messageDiv = document.createElement('div');
        messageDiv.className = `message ${type}-message`;
        
        const header = document.createElement('div');
        header.className = 'message-header';
        header.innerHTML = type === 'user' 
            ? '<i class="fas fa-user"></i> You'
            : `<i class="fas fa-robot"></i> SightOS`;
        
        const contentDiv = document.createElement('div');
        contentDiv.className = 'message-content';
        contentDiv.innerHTML = this.formatMessage(content);
        
        messageDiv.appendChild(header);
        messageDiv.appendChild(contentDiv);
        
        if (references && references.length > 0) {
            const refDiv = document.createElement('div');
            refDiv.className = 'references';
            refDiv.innerHTML = '<strong>References from screen:</strong>';
            
            references.forEach(ref => {
                const refItem = document.createElement('div');
                refItem.className = 'ref-item';
                refItem.textContent = ref;
                refDiv.appendChild(refItem);
            });
            
            messageDiv.appendChild(refDiv);
        }
        
        this.messagesContainer.appendChild(messageDiv);
        this.scrollToBottom();
    }

    addSystemMessage(content) {
        const systemDiv = document.createElement('div');
        systemDiv.className = 'message system-message';
        systemDiv.innerHTML = `
            <div class="message-header">
                <i class="fas fa-info-circle"></i> System
            </div>
            <div class="message-content">${content}</div>
        `;
        this.messagesContainer.appendChild(systemDiv);
        this.scrollToBottom();
    }

    formatMessage(text) {
        let formatted = text
            .replace(/```(\w+)?\n([\s\S]*?)```/g, '<pre><code>$2</code></pre>')
            .replace(/`([^`]+)`/g, '<code>$1</code>')
            .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
            .replace(/\*(.+?)\*/g, '<em>$1</em>')
            .replace(/\n/g, '<br>');
        
        return formatted;
    }

    showTyping() {
        this.typingIndicator.classList.add('active');
        this.scrollToBottom();
    }

    hideTyping() {
        this.typingIndicator.classList.remove('active');
    }

    scrollToBottom() {
        this.chatContainer.scrollTop = this.chatContainer.scrollHeight;
    }
}

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    window.sightOS = new SightOSOverlay();
});