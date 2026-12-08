import React, { useEffect, useRef, useState } from 'react';
import { aiService, ChatLanguage, ChatTurn } from '../../services/aiService';
import { useTheme } from '../../context/ThemeContext';

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  isFallback?: boolean;
}

const LANGUAGE_OPTIONS: { value: ChatLanguage; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'en', label: 'English' },
  { value: 'mr', label: 'मराठी' },
  { value: 'hi', label: 'हिंदी' },
];

const LOCALIZED_STRINGS: Record<
  ChatLanguage,
  {
    greeting: string;
    placeholder: string;
    startersLabel: string;
    starters: string[];
  }
> = {
  auto: {
    greeting:
      'Namaste! I am **GeoTrust Assistant**. Ask me anything about satellite boundary marking, Guntha/Acre conversions, 7/12 documents, Bandhkam Parwanagi, or your parcel status in **English, मराठी, or हिंदी**.',
    placeholder: 'Ask in English, मराठी, or हिंदी...',
    startersLabel: 'Quick Questions',
    starters: [
      'How do I mark my plot on the satellite map?',
      '7/12 उतारा आणि कागदपत्रे कोणती लागतात?',
      'एकड़ को गुंठा में कैसे बदलें?',
      'Why did my boundary turn red?',
    ],
  },
  en: {
    greeting:
      'Hello! I am **GeoTrust Assistant**. How can I help with parcel registration, Esri satellite boundary drawing, 7/12 documents, Bandhkam FSI checks, or verification status?',
    placeholder: 'Type your GeoTrust question in English...',
    startersLabel: 'Suggested Topics',
    starters: [
      'How do I mark my plot on the satellite map?',
      'Why did my boundary turn red?',
      'What documents are required for verification?',
      'How is Acres converted to Guntha?',
    ],
  },
  mr: {
    greeting:
      'नमस्कार! मी **GeoTrust सहाय्यक** आहे. सॅटेलाइट नकाशावर भूखंड नोंदणी, 7/12 उतारा कागदपत्रे, गुंठा-एकर क्षेत्रफळ किंवा बांधकाम परवानगीबद्दल मराठीत प्रश्न विचारा.',
    placeholder: 'मराठीत प्रश्न विचारा...',
    startersLabel: 'झटपट प्रश्न',
    starters: [
      'सॅटेलाइट नकाशावर माझा भूखंड कसा मार्क करावा?',
      '7/12 उतारा आणि कागदपत्रे कोणती लागतात?',
      'माझी सीमा लाल का दिसत आहे?',
      'एकरचे गुंठ्यात रूपांतर कसे होते?',
    ],
  },
  hi: {
    greeting:
      'नमस्ते! मैं **GeoTrust सहायक** हूँ। सैटेलाइट मैप पर प्लॉट पंजीकरण, 7/12 दस्तावेज़, एकड़-गुंठा रूपांतरण या सत्यापन प्रक्रिया के बारे में हिंदी में पूछें।',
    placeholder: 'हिंदी में अपना प्रश्न लिखें...',
    startersLabel: 'त्वरित प्रश्न',
    starters: [
      'सैटेलाइट मैप पर अपना प्लॉट कैसे मार्क करें?',
      'एकड़ को गुंठा में कैसे बदलें?',
      'मेरी सीमा लाल क्यों हो गई?',
      'पंजीकरण के लिए कौन से दस्तावेज़ चाहिए?',
    ],
  },
};

function renderInlineFormatting(line: string): React.ReactNode[] {
  const tokens = line.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return (
        <strong key={idx} className="font-semibold">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      return (
        <code
          key={idx}
          className="font-mono text-[11px] px-1 py-0.5 rounded bg-black/10 dark:bg-white/10"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      return (
        <em key={idx} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{token}</React.Fragment>;
  });
}

const FormattedMessage: React.FC<{ text: string }> = ({ text }) => {
  const lines = text.split(/\r?\n/);

  return (
    <div className="flex flex-col gap-1.5 text-[13px] leading-relaxed">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;

        const bulletMatch = line.match(/^([-*•]|\d+\.)\s+(.*)$/);
        if (bulletMatch) {
          const marker = bulletMatch[1];
          const content = bulletMatch[2];
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="font-mono text-mint-emerald dark:text-luminous-mint font-bold shrink-0 mt-0.5">
                {marker === '-' || marker === '*' ? '•' : marker}
              </span>
              <span className="min-w-0">{renderInlineFormatting(content)}</span>
            </div>
          );
        }

        return <p key={idx}>{renderInlineFormatting(line)}</p>;
      })}
    </div>
  );
};

export const GeoTrustChatbot: React.FC = () => {
  const { isDark } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const [language, setLanguage] = useState<ChatLanguage>('auto');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'model',
      text: LOCALIZED_STRINGS.auto.greeting,
    },
  ]);

  const scrollEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const hasUserMessages = messages.some((m) => m.role === 'user');
  const strings = LOCALIZED_STRINGS[language];

  useEffect(() => {
    if (isOpen) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      const timer = window.setTimeout(() => inputRef.current?.focus(), 120);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [isOpen, messages, sending]);

  const handleLanguageChange = (nextLang: ChatLanguage) => {
    setLanguage(nextLang);
    if (!hasUserMessages) {
      setMessages([
        {
          id: 'welcome',
          role: 'model',
          text: LOCALIZED_STRINGS[nextLang].greeting,
        },
      ]);
    }
  };

  const handleClearChat = () => {
    setMessages([
      {
        id: `welcome-${Date.now()}`,
        role: 'model',
        text: LOCALIZED_STRINGS[language].greeting,
      },
    ]);
  };

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || sending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    const historyToSend: ChatTurn[] = messages
      .filter((m) => m.id !== 'welcome' && !m.id.startsWith('welcome-'))
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);

    try {
      const res = await aiService.chat(trimmed, language, historyToSend);
      setMessages((prev) => [
        ...prev,
        {
          id: `m-${Date.now()}`,
          role: 'model',
          text: res.reply || 'Unable to generate a response right now.',
          isFallback: Boolean(res.fallback),
        },
      ]);
    } catch (err) {
      console.error('GeoTrust chat error:', err);
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'model',
          text:
            language === 'mr'
              ? 'क्षमस्व, सर्व्हरशी संपर्क होऊ शकला नाही. कृपया थोड्या वेळाने पुन्हा प्रयत्न करा.'
              : language === 'hi'
              ? 'क्षमा करें, सर्वर से संपर्क नहीं हो सका। कृपया कुछ देर बाद पुनः प्रयास करें।'
              : 'Sorry, could not reach GeoTrust Assistant right now. Please try again in a moment.',
          isFallback: true,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendPrompt(input);
  };

  return (
    <div className="fixed bottom-5 right-5 z-[1030] flex flex-col items-end">
      {/* Expandable Chat Drawer */}
      {isOpen && (
        <section
          aria-label="GeoTrust Multilingual Assistant"
          className={`mb-3 w-[calc(100vw-2.5rem)] sm:w-[380px] h-[min(560px,calc(100vh-6.5rem))] rounded-2xl overflow-hidden border shadow-2xl backdrop-blur-xl flex flex-col transition-all ${
            isDark
              ? 'bg-dark-surface-container/95 border-dark-outline text-dark-on-surface'
              : 'bg-light-surface-container/95 border-light-outline text-light-on-surface'
          }`}
        >
          {/* Drawer Header with 3-Language Switcher */}
          <header className="px-4 py-3 bg-forest-slate dark:bg-[#0D2025] text-white flex flex-col gap-2.5 shrink-0 border-b border-white/10">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full bg-mint-emerald/25 border border-luminous-mint/50 flex items-center justify-center shrink-0">
                  <span
                    className="material-symbols-outlined text-[18px] text-luminous-mint"
                    aria-hidden="true"
                  >
                    support_agent
                  </span>
                </div>
                <div className="min-w-0">
                  <h2 className="font-headline text-sm font-semibold leading-tight truncate">
                    GeoTrust Assistant
                  </h2>
                  <p className="font-mono text-[11px] text-white/75 truncate">
                    EN • मराठी • हिंदी GIS Guide
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleClearChat}
                  title="Clear conversation"
                  aria-label="Clear conversation"
                  className="w-7 h-7 rounded-full inline-flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 transition"
                >
                  <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                    refresh
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  title="Minimize assistant"
                  aria-label="Minimize assistant"
                  className="w-7 h-7 rounded-full inline-flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 transition"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>
            </div>

            {/* Language Quick Switcher */}
            <div
              role="group"
              aria-label="Select chat language"
              className="flex items-center gap-1 bg-black/25 p-1 rounded-full"
            >
              {LANGUAGE_OPTIONS.map((opt) => {
                const active = language === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleLanguageChange(opt.value)}
                    aria-pressed={active}
                    className={`flex-1 py-1 px-2 rounded-full font-label text-[11px] transition-colors ${
                      active
                        ? 'bg-luminous-mint text-on-luminous-mint font-semibold shadow-sm'
                        : 'text-white/80 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </header>

          {/* Messages Scroll Area */}
          <div className="flex-1 overflow-y-auto px-3.5 py-3 flex flex-col gap-3">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 ${
                      isUser
                        ? 'bg-forest-slate dark:bg-luminous-mint text-on-forest-slate dark:text-on-luminous-mint rounded-br-sm shadow-sm'
                        : 'bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline text-light-on-surface dark:text-dark-on-surface rounded-bl-sm'
                    }`}
                  >
                    {isUser ? (
                      <p className="text-[13px] leading-relaxed whitespace-pre-wrap">
                        {msg.text}
                      </p>
                    ) : (
                      <FormattedMessage text={msg.text} />
                    )}
                  </div>
                </div>
              );
            })}

            {/* One-Click Starter Prompts */}
            {!hasUserMessages && !sending && (
              <div className="flex flex-col gap-1.5 pt-1">
                <span className="font-label text-[11px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant px-1">
                  {strings.startersLabel}
                </span>
                <div className="flex flex-col gap-1.5">
                  {strings.starters.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendPrompt(prompt)}
                      className="text-left px-3 py-2 rounded-xl bg-soft-sage/55 dark:bg-luminous-mint/10 border border-mint-emerald/30 hover:border-mint-emerald dark:hover:border-luminous-mint font-body text-xs text-light-on-surface dark:text-dark-on-surface transition-colors flex items-center justify-between gap-2"
                    >
                      <span>{prompt}</span>
                      <span
                        className="material-symbols-outlined text-sm text-deep-emerald dark:text-luminous-mint shrink-0"
                        aria-hidden="true"
                      >
                        north_east
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Typing Indicator */}
            {sending && (
              <div className="flex justify-start">
                <div className="px-4 py-3 rounded-2xl rounded-bl-sm bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-mint-emerald dark:bg-luminous-mint animate-bounce" />
                  <span
                    className="w-2 h-2 rounded-full bg-mint-emerald dark:bg-luminous-mint animate-bounce"
                    style={{ animationDelay: '150ms' }}
                  />
                  <span
                    className="w-2 h-2 rounded-full bg-mint-emerald dark:bg-luminous-mint animate-bounce"
                    style={{ animationDelay: '300ms' }}
                  />
                </div>
              </div>
            )}

            <div ref={scrollEndRef} />
          </div>

          {/* Input Composer */}
          <form
            onSubmit={handleSubmit}
            className="p-2.5 border-t border-light-outline dark:border-dark-outline bg-light-surface/90 dark:bg-dark-surface/90 flex items-center gap-2 shrink-0"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={strings.placeholder}
              aria-label={strings.placeholder}
              disabled={sending}
              className="flex-1 min-w-0 px-3.5 py-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-xs text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-mint-emerald focus:border-mint-emerald disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={sending || input.trim().length === 0}
              aria-label="Send message"
              className="w-9 h-9 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald inline-flex items-center justify-center shadow-sm hover:opacity-95 disabled:opacity-45 disabled:cursor-not-allowed transition shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                send
              </span>
            </button>
          </form>
        </section>
      )}

      {/* Compact Floating Mint-Emerald Trigger Icon */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-label={isOpen ? 'Close GeoTrust Assistant' : 'Open GeoTrust Assistant'}
        title="GeoTrust Assistant • EN | मराठी | हिंदी"
        className="relative w-12 h-12 rounded-full bg-mint-emerald dark:bg-luminous-mint text-on-mint-emerald inline-flex items-center justify-center shadow-[0_10px_28px_-6px_rgba(16,185,129,0.55)] hover:-translate-y-0.5 hover:scale-105 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-slate dark:focus-visible:ring-white"
      >
        <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
          {isOpen ? 'keyboard_arrow_down' : 'support_agent'}
        </span>
        {!isOpen && (
          <span
            className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-forest-slate dark:bg-dark-surface border-2 border-mint-emerald dark:border-luminous-mint"
            aria-hidden="true"
          />
        )}
      </button>
    </div>
  );
};
