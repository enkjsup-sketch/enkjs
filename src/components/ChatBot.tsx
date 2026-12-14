import React, { useState, useRef, useEffect } from 'react';
import { MessageCircle, X, Send, Sparkles } from 'lucide-react';
import { getRegistrations } from '../services/storageService';

interface Message {
  id: string;
  text: string;
  sender: 'user' | 'bot';
  timestamp: Date;
}

const GEMINI_API_KEY = 'AIzaSyBA2hdUrrXti_xUYFPD-evWPTeYl-FBswY';

const ChatBot: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      text: 'Namaste! I am the E.N.K.J.S AI Assistant. Ask me about membership, fees, or registered members.',
      sender: 'bot',
      timestamp: new Date(),
    },
  ]);
  const [inputValue, setInputValue] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isOpen]);

  const getBotResponse = async (input: string): Promise<string> => {
    try {
      const registrations = getRegistrations();
      const dataContext = JSON.stringify(
        registrations.slice(0, 100).map((r) => ({
          n: r.fullName,
          p: r.phoneNumber.slice(-4),
          r: r.role === 'adhyaksh' ? 'Leader' : 'Mem',
          f: r.restorationFees === 'done' ? 'Paid' : 'Due',
          v: r.isEmailVerified ? 'Y' : 'N',
        }))
      );

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: `System: concise bilingual (English/Hindi) AI for E.N.K.J.S Membership Portal.
DB Keys: n=Name, p=PhoneLast4, r=Role, f=FeeStatus, v=EmailVerified_Y/N
DB: ${dataContext}
Context: Fee=100(Leader)/50(Mem). Docs=Adhaar+Shapath. Storage=Supabase Multi-Admin Protected.
Task: Answer user question based on DB and context.
User: ${input}`,
                  },
                ],
              },
            ],
          }),
        }
      );

      const data = await response.json();
      if (data.error) {
        return `Connection Error: ${data.error.message || 'Unknown API Error'}`;
      }
      return data.candidates?.[0]?.content?.parts?.[0]?.text || "I didn't understand that.";
    } catch {
      return 'Connection error. Please check your internet.';
    }
  };

  const handleSend = async () => {
    if (!inputValue.trim() || isTyping) return;
    const userMsg: Message = {
      id: Date.now().toString(),
      text: inputValue,
      sender: 'user',
      timestamp: new Date(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInputValue('');
    setIsTyping(true);

    try {
      const responseText = await getBotResponse(userMsg.text);
      setMessages((prev) => [
        ...prev,
        { id: (Date.now() + 1).toString(), text: responseText, sender: 'bot', timestamp: new Date() },
      ]);
    } finally {
      setIsTyping(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label="Toggle AI Assistant"
        className="cb-fab"
      >
        {isOpen ? <X size={24} /> : <MessageCircle size={24} />}
      </button>

      {isOpen && (
        <div className="cb-window">
          <div className="cb-header">
            <Sparkles size={18} />
            <h3>E.N.K.J.S Assistant</h3>
          </div>

          <div className="cb-messages">
            {messages.map((msg) => (
              <div key={msg.id} className={`cb-msg ${msg.sender}`}>
                {msg.text}
              </div>
            ))}
            {isTyping && <div className="cb-typing">Thinking...</div>}
            <div ref={messagesEndRef} />
          </div>

          <div className="cb-input-row">
            <input
              type="text"
              placeholder="Ask anything..."
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            />
            <button type="button" onClick={handleSend} aria-label="Send message">
              <Send size={17} />
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export default ChatBot;
