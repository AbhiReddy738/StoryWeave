import { useState, useRef, useEffect } from "react";
import axios from "axios";
import { API_BASE_URL } from "../../config";
import { Bot, Send, Sparkles, Trash2, Copy, Check, Lightbulb, Music, BookOpen, Wand2 } from "lucide-react";
import "./AIPage.css";

const QUICK_PROMPTS = [
    { label: "💡 Brainstorm Story Ideas", prompt: "Brainstorm 3 unique story ideas combining fantasy and sci-fi with an unexpected plot twist." },
    { label: "✍️ Continue My Story", prompt: "Here is the beginning of my scene: The ancient library doors swung open on their own, releasing an icy draft. Help me write the next paragraphs building tension." },
    { label: "🎵 Rhyme & Song Lyrics", prompt: "Write a catchy verse and chorus for an upbeat acoustic ballad about starting over in a new city." },
    { label: "✨ Polish My Draft", prompt: "Please polish this draft to make the prose more evocative, descriptive, and rhythmic: 'The hero walked into the dark room and heard a strange sound from behind the wall.'" },
    { label: "🎭 Meme Concepts", prompt: "Generate 3 funny, relatable meme concepts and punchline captions about writers battling writer's block." },
    { label: "👥 Character Motivation", prompt: "Create a compelling antihero character profile with strengths, fatal flaws, and a hidden vulnerability." }
];

const AIGeneralPage = ({ collapsed }) => {
    const [messages, setMessages] = useState([
        {
            role: "ai",
            text: "Hello! I am your StoryWeave AI creative companion. Whether you're brainstorming fresh story arcs, writing song lyrics, looking for rhymes, or polishing your prose, I'm here to help. Pick a quick prompt below or type anything to get started!"
        }
    ]);
    const [input, setInput] = useState("");
    const [loading, setLoading] = useState(false);
    const [copiedIndex, setCopiedIndex] = useState(null);
    const chatEndRef = useRef(null);

    useEffect(() => {
        chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages, loading]);

    const handleSend = async (textToSend = input) => {
        const query = (textToSend || "").trim();
        if (!query) return;

        setMessages(prev => [...prev, { role: "user", text: query }]);
        setInput("");
        setLoading(true);

        try {
            const res = await axios.post(`${API_BASE_URL}/ai/chat`, { prompt: query });
            if (res.data && res.data.result) {
                setMessages(prev => [...prev, { role: "ai", text: res.data.result }]);
            } else {
                setMessages(prev => [...prev, { role: "error", text: "Failed to generate a response. Please try again." }]);
            }
        } catch (error) {
            console.error("AI Chat Error:", error);
            const errText = error.response?.data?.message || "An error occurred while connecting to the AI assistant. Please check your connection and try again.";
            setMessages(prev => [...prev, { role: "error", text: errText }]);
        } finally {
            setLoading(false);
        }
    };

    const handleCopy = (text, index) => {
        navigator.clipboard.writeText(text);
        setCopiedIndex(index);
        setTimeout(() => setCopiedIndex(null), 2000);
    };

    const handleClearChat = () => {
        setMessages([
            {
                role: "ai",
                text: "Chat cleared! How can I assist your writing or lyrics today?"
            }
        ]);
    };

    return (
        <div className={`ai-page ${collapsed ? "collapsed" : ""}`}>
            <div className="ai-page-header">
                <h1 className="ai-page-title">
                    <Bot size={32} />
                    StoryWeave AI Assistant
                </h1>
                <p className="ai-page-subtitle">
                    Brainstorm story continuations, rhyming song lyrics, prose polishing, and creative ideas
                </p>
            </div>

            <div className="ai-column-right" style={{ flex: 1, maxWidth: "1050px", margin: "0 auto", width: "100%", height: "100%" }}>
                {/* Header controls within chat box */}
                <div style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "10px 18px",
                    borderBottom: "1px solid var(--border-color)",
                    background: "var(--surface-color)",
                    fontSize: "13px"
                }}>
                    <span style={{ display: "flex", alignItems: "center", gap: "6px", color: "var(--accent-color)", fontWeight: 600 }}>
                        <Sparkles size={16} /> Creative Assistant Mode
                    </span>
                    <button
                        onClick={handleClearChat}
                        title="Clear conversation"
                        style={{
                            background: "transparent",
                            border: "1px solid var(--border-color)",
                            color: "var(--secondary-text)",
                            borderRadius: "8px",
                            padding: "4px 10px",
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            gap: "5px",
                            fontSize: "12px",
                            transition: "all 0.2s"
                        }}
                    >
                        <Trash2 size={13} /> Clear
                    </button>
                </div>

                {/* Quick Prompts Bar */}
                <div className="ai-quick-prompts" style={{ padding: "10px 16px", borderBottom: "1px solid var(--border-color)" }}>
                    {QUICK_PROMPTS.map((qp, idx) => (
                        <button
                            key={idx}
                            className="ai-quick-prompt-pill"
                            onClick={() => handleSend(qp.prompt)}
                            disabled={loading}
                        >
                            {qp.label}
                        </button>
                    ))}
                </div>

                {/* Chat Messages */}
                <div className="ai-chat-area">
                    {messages.map((msg, idx) => (
                        <div key={idx} className={`ai-message ${msg.role}`} style={{ position: "relative" }}>
                            {msg.text}
                            {msg.role === "ai" && (
                                <button
                                    onClick={() => handleCopy(msg.text, idx)}
                                    title="Copy response"
                                    style={{
                                        position: "absolute",
                                        bottom: "6px",
                                        right: "8px",
                                        background: "rgba(255, 255, 255, 0.08)",
                                        border: "none",
                                        borderRadius: "6px",
                                        padding: "3px 6px",
                                        color: "var(--secondary-text)",
                                        cursor: "pointer",
                                        display: "flex",
                                        alignItems: "center",
                                        gap: "4px",
                                        fontSize: "11px"
                                    }}
                                >
                                    {copiedIndex === idx ? <Check size={12} color="#10b981" /> : <Copy size={12} />}
                                    <span>{copiedIndex === idx ? "Copied" : "Copy"}</span>
                                </button>
                            )}
                        </div>
                    ))}
                    {loading && (
                        <div className="ai-typing-indicator">
                            <span></span><span></span><span></span>
                        </div>
                    )}
                    <div ref={chatEndRef} />
                </div>

                {/* Input Field */}
                <div className="ai-input-area">
                    <div className="ai-input-wrapper">
                        <input
                            type="text"
                            placeholder="Ask for story ideas, lyric rhymes, plot twists, editing advice..."
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            onKeyDown={(e) => e.key === "Enter" && !loading && handleSend()}
                            disabled={loading}
                        />
                        <button
                            className="ai-send-btn"
                            onClick={() => handleSend()}
                            disabled={loading || !input.trim()}
                            title="Send prompt"
                        >
                            <Send size={18} />
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default AIGeneralPage;
