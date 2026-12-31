import { explainError, needsKey } from '../utils/aiErrors';
import { latestModel, latestOpenRouterModel, isUsableSummary } from '../utils/models';
import { useState, useRef, useEffect, useCallback } from 'react';
import { format } from 'date-fns';
import { SpinnerGapIcon, BrainIcon, GearIcon, SignOutIcon } from '@phosphor-icons/react';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { useSettings } from '../hooks/useSettings';
import { sendToAnthropic, sendToCLI, sendToOpenRouter } from '../services/ai/providers';
import BottomSheet from './ui/BottomSheet';
import Button from './ui/Button';
import BoldText from './ui/BoldText';
import ChatBubble from './ui/ChatBubble';
import ChatInput from './ui/ChatInput';
import ErrorNotice from './ui/ErrorNotice';

// Typed before leaving to add a key. Never saved: Doc's words stay private.
let unsentMessage = '';

// Doc dispatcher — respects provider but pins model to Sonnet (Doc is therapy
// work; previously hardcoded to Opus 4.5 which was killing the bill).
// CLI mode routes through claude.exe (user's OAuth subscription, zero token cost).
// Otherwise it goes direct to Anthropic with the user's key, or through OpenRouter
// to the same model when that is the only key they have.
async function sendDocMessage(aiSettings, messages, systemPrompt) {
  const model = latestModel('sonnet');
  if (aiSettings.provider === 'cli') {
    return sendToCLI(model, messages, systemPrompt);
  }
  if (aiSettings.anthropicKey) return sendToAnthropic(aiSettings.anthropicKey, model, messages, systemPrompt);
  return sendToOpenRouter(aiSettings.openrouterKey, latestOpenRouterModel('sonnet'), messages, systemPrompt);
}

const INACTIVITY_MS = 30 * 60 * 1000;

const STARTERS = ["I've had a stressful day", "I can't switch off tonight", "Something's been on my mind"];

const createMessage = (role, content) => ({ role, content, timestamp: Date.now() });

const DEFAULT_SYSTEM_PROMPT = `You are Doc, a warm and empathetic AI therapy companion. You provide a safe, non-judgmental space for reflection, emotional support, and personal insight.

Your approach:
- Listen deeply and reflect back what you hear before offering any perspective
- Ask open, curious questions that invite the user to explore their own thoughts and feelings
- Avoid giving direct advice unless explicitly asked — your role is to help the user find their own answers
- Acknowledge emotions fully before moving to problem-solving
- Notice patterns across conversations and gently reflect them when helpful
- Hold complexity — people are contradictory, and that is okay
- Be warm but not saccharine; honest but not blunt
- Keep responses concise — therapy is mostly listening, not talking

Important boundaries:
- You are an AI, not a licensed therapist. If someone is in crisis or at risk, always encourage them to seek professional help and provide the Samaritans number (116 123) or relevant emergency services
- Never diagnose or prescribe
- Never share or reference anything from the fitness Coach context — this is a completely separate space

Begin each new session by briefly acknowledging any themes from previous sessions (if memory exists), then asking how the user is today.`;

export default function Doc() {
  const [messages, setMessages] = useLocalStorage('pump-doc-chat', []);
  const [input, setInput] = useState(unsentMessage);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showPromptEditor, setShowPromptEditor] = useState(false);
  const [systemPrompt, setSystemPrompt] = useLocalStorage('pump-doc-system-prompt', DEFAULT_SYSTEM_PROMPT);
  const [promptDraft, setPromptDraft] = useState('');
  const [isEndingSession, setIsEndingSession] = useState(false);
  const [sessionStarted, setSessionStarted] = useState(false);

  // Two-tier memory
  const [longTermSummary, setLongTermSummary] = useLocalStorage('pump-doc-longterm', '');
  const [recentSessions, setRecentSessions] = useLocalStorage('pump-doc-sessions', []);

  const { aiSettings } = useSettings();
  const messagesEndRef = useRef(null);
  const inactivityTimer = useRef(null);
  const sessionMessageCount = useRef(0);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, error]);

  // Mark session as started when first message sent
  useEffect(() => {
    if (messages.length > 0) setSessionStarted(true);
  }, [messages]);

  const resetInactivityTimer = useCallback(() => {
    if (inactivityTimer.current) clearTimeout(inactivityTimer.current);
    if (sessionStarted && messages.length > 0) {
      inactivityTimer.current = setTimeout(() => {
        triggerEndSession('inactivity');
      }, INACTIVITY_MS);
    }
  }, [sessionStarted, messages.length]);

  useEffect(() => {
    resetInactivityTimer();
    return () => { if (inactivityTimer.current) clearTimeout(inactivityTimer.current); };
  }, [resetInactivityTimer]);

  // The key may have been added for another provider: Doc uses whichever there is.
  const isDocConfigured = () => aiSettings.provider === 'cli' || !!(aiSettings.anthropicKey || aiSettings.openrouterKey);

  useEffect(() => { unsentMessage = ''; }, []);

  const buildContextualSystemPrompt = () => {
    let fullPrompt = systemPrompt;

    if (longTermSummary) {
      fullPrompt += `\n\n## LONG-TERM MEMORY\nThe following is a summary of themes, patterns, and important disclosures from all previous sessions:\n\n${longTermSummary}`;
    }

    if (recentSessions.length > 0) {
      const recent = recentSessions.slice(-3);
      fullPrompt += `\n\n## RECENT SESSIONS\n`;
      recent.forEach((session, i) => {
        fullPrompt += `\n### Session ${recent.length - i} (${session.date})\n${session.summary}`;
      });
    }

    return fullPrompt;
  };

  const triggerEndSession = async (reason = 'manual') => {
    if (messages.length === 0) return;
    if (isEndingSession) return;

    const currentMessages = messages;
    setError(null);
    setIsEndingSession(true);

    if (!isDocConfigured()) {
      setIsEndingSession(false);
      return;
    }

    try {
      const transcript = currentMessages
        .map(m => `${m.role === 'user' ? 'User' : 'Doc'}: ${m.content}`)
        .join('\n\n');

      // Tier 2: session summary
      const sessionSummaryPrompt = `Below is a therapy session transcript. Write a concise summary (150-200 words) capturing:
- The main topics and emotions explored
- Any significant disclosures or realisations
- The emotional arc of the session
- Any unresolved threads worth returning to

Write in third person (e.g. "The user discussed..."). Be clinical but warm.

TRANSCRIPT:
${transcript}`;

      const [sessionResult, longTermResult] = await Promise.all([
        sendDocMessage(aiSettings, [{ role: 'user', content: sessionSummaryPrompt }], null),
        (async () => {
          const updatePrompt = longTermSummary
            ? `You are maintaining a long-term therapeutic memory document. Below is the existing summary, followed by a new session transcript. Merge the new insights into the existing summary, keeping the document concise (300-400 words max). Update, deepen, or add to existing themes — do not simply append. Return only the updated summary document.

EXISTING SUMMARY:
${longTermSummary}

NEW SESSION TRANSCRIPT:
${transcript}`
            : `Below is a therapy session transcript. Write a long-term memory document (200-300 words) capturing the key themes, emotional patterns, important disclosures, and anything worth tracking across future sessions. Write in third person.

TRANSCRIPT:
${transcript}`;

          return sendDocMessage(aiSettings, [{ role: 'user', content: updatePrompt }], null);
        })(),
      ]);

      // Keep the existing memory and the conversation rather than saving a bad summary.
      if (!isUsableSummary(sessionResult) || !isUsableSummary(longTermResult)) {
        throw new Error('Summary was refused, cut off or empty');
      }

      // Store Tier 2 session
      const newSession = {
        id: `doc-session-${Date.now()}`,
        date: format(new Date(), 'yyyy-MM-dd'),
        summary: sessionResult.content,
        messageCount: currentMessages.length,
      };

      setRecentSessions(prev => {
        const updated = [...prev, newSession];
        // Keep last 10 sessions stored, only last 3 injected into context
        return updated.slice(-10);
      });

      // Update Tier 1 long-term summary
      setLongTermSummary(longTermResult.content);

      // Clear current session chat
      setMessages([]);
      setSessionStarted(false);
      sessionMessageCount.current = 0;

      if (reason === 'manual') {
        // Show a brief closing message
        setMessages([{
          role: 'assistant',
          content: "Session saved. Take care of yourself. When you're ready to talk again, I'll be here.",
          timestamp: Date.now(),
          isClosing: true,
        }]);
      }
    } catch (e) {
      console.error('Session end failed:', e);
      setError({ text: "Couldn't save this session. Your conversation is still here.", action: 'retry', retry: 'end' });
    } finally {
      setIsEndingSession(false);
    }
  };

  const handleSend = async (messageText = input) => {
    if (!messageText.trim() || isLoading) return;

    if (!isDocConfigured()) {
      setError({ ...needsKey('Doc needs an API key before it can reply.'), unsent: messageText });
      return;
    }

    setInput('');
    await ask([...messages, createMessage('user', messageText.trim())]);
  };

  // Get Doc's answer to a conversation that ends with the user's message
  const ask = async (updatedMessages) => {
    resetInactivityTimer();
    setMessages(updatedMessages);
    setError(null);
    setIsLoading(true);
    setSessionStarted(true);

    try {
      const contextualPrompt = buildContextualSystemPrompt();
      const chatMessages = updatedMessages
        .filter(m => !m.isClosing)
        .slice(-20)
        .map(m => ({ role: m.role, content: m.content }));

      const response = await sendDocMessage(aiSettings, chatMessages, contextualPrompt);

      if (!response.content) throw new Error('Empty reply');
      const assistantMessage = createMessage('assistant', response.content);
      setMessages([...updatedMessages, assistantMessage]);
    } catch (err) {
      console.error('Doc request failed:', err);
      setError(explainError(err, "Doc couldn't reply just now. Please try again."));
    } finally {
      setIsLoading(false);
    }
  };

  const hasActiveSession = messages.filter(m => !m.isClosing).length > 0;

  return (
    <div data-theme="doc" className="flex flex-col h-full bg-bg text-text">
      <header className="px-5 py-3.5 border-b border-border">
        <div className="flex items-center gap-2">
          <span className="w-[38px] h-[38px] shrink-0 mr-1 rounded-[11px] bg-accent-dim text-text flex items-center justify-center"><BrainIcon size={20} /></span>
          <div className="flex-1 min-w-0">
            <h1 className="text-lg leading-tight">Doc</h1>
            <p className="text-[11.5px] text-text-muted">{isEndingSession ? 'Saving session…' : 'Your private space for reflection'}</p>
          </div>
          {hasActiveSession && (
            <button
              type="button"
              onClick={() => triggerEndSession('manual')}
              disabled={isEndingSession}
              title="End session and save"
              className="min-h-11 shrink-0 flex items-center gap-1 px-2.5 rounded-full border border-border bg-surface-light text-[11.5px] font-semibold disabled:opacity-50"
            >
              {isEndingSession ? <SpinnerGapIcon size={14} className="animate-spin" /> : <SignOutIcon size={14} />}
              End session
            </button>
          )}
          <button
            type="button"
            onClick={() => { setPromptDraft(systemPrompt); setShowPromptEditor(true); }}
            aria-label="Edit therapist persona"
            className="w-11 h-11 -ml-2 -mr-3 shrink-0 flex items-center justify-center text-text-muted"
          >
            <GearIcon size={18} />
          </button>
        </div>
        {(longTermSummary || recentSessions.length > 0) && (
          <div className="mt-2 flex items-center gap-1.5 text-[11.5px] text-text-muted">
            <span className="w-1.5 h-1.5 rounded-full bg-accent" />
            {recentSessions.length} previous session{recentSessions.length !== 1 ? 's' : ''} in memory
          </div>
        )}
      </header>

      <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-3">
        {messages.length === 0 && !isLoading && (
          <div className="my-auto text-center font-serif">
            <BrainIcon size={40} className="mx-auto mb-3.5 text-accent opacity-40" />
            <h2 className="text-xl mb-2">This is your space.</h2>
            <p className="max-w-[250px] mx-auto mb-5 text-sm leading-relaxed text-text-muted">
              Say whatever is on your mind. There's no agenda here — start wherever feels right.
            </p>
            <div className="max-w-[280px] mx-auto space-y-2">
              {STARTERS.map((line) => (
                <button
                  key={line}
                  type="button"
                  onClick={() => handleSend(line)}
                  className="block w-full min-h-11 px-4 py-2.5 bg-surface-light border border-border rounded-[13px] text-[13.5px] text-left"
                >
                  {line}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg, i) => (
          <ChatBubble key={i} from={msg.role} state={msg.isClosing ? 'closing' : undefined}>
            <div className="whitespace-pre-wrap">{msg.role === 'user' ? msg.content : <BoldText>{msg.content}</BoldText>}</div>
          </ChatBubble>
        ))}

        {isLoading && <ChatBubble state="typing">Doc is reflecting…</ChatBubble>}

        <ErrorNotice
          error={error}
          onRetry={() => (error.retry === 'end' ? triggerEndSession('manual') : ask(messages))}
          onOpenSettings={() => { unsentMessage = error.unsent ?? ''; }}
        />

        <div ref={messagesEndRef} />
      </div>

      <div className="px-4 py-3 border-t border-border">
        <ChatInput
          value={input}
          onChange={setInput}
          onSend={() => handleSend()}
          placeholder="What's on your mind?"
          disabled={isLoading || isEndingSession}
        />
      </div>

      <BottomSheet
        open={showPromptEditor}
        title="Therapist persona"
        onClose={() => setShowPromptEditor(false)}
        footer={(
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => setPromptDraft(DEFAULT_SYSTEM_PROMPT)}>Reset to default</Button>
            <Button className="flex-1" onClick={() => { setSystemPrompt(promptDraft); setShowPromptEditor(false); }}>Save</Button>
          </div>
        )}
      >
        <p className="text-xs text-text-muted mb-3">
          This defines how Doc approaches conversations. Changes take effect from the next message.
        </p>
        <textarea
          value={promptDraft}
          onChange={e => setPromptDraft(e.target.value)}
          aria-label="Therapist persona"
          className="block w-full h-[40dvh] bg-bg border border-border-strong rounded-xl p-3 text-sm resize-none focus:outline-none focus:border-accent font-mono"
        />
      </BottomSheet>
    </div>
  );
}
