import { useRef, useState } from 'react';
import type { Lang } from '../types';
import { uiText } from '../i18n';
import { apiSend } from '../lib/api';

// Real contact form: the message is saved in PostgreSQL and read in
// Admin → Messages. Validation runs here for instant feedback and
// again on the server. The first error gets focus.
export default function ContactForm({ lang }: { lang: Lang }) {
  const t = uiText(lang);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState(''); // honeypot, humans never see it
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!name.trim()) next.name = t.formErrorName;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = t.formErrorEmail;
    if (message.trim().length < 10) next.message = t.formErrorMessage;
    setErrors(next);
    if (next.name) return nameRef.current?.focus();
    if (next.email) return emailRef.current?.focus();
    if (next.message) return messageRef.current?.focus();

    setState('sending');
    try {
      await apiSend('/api/messages', 'POST', {
        name: name.trim(),
        email: email.trim(),
        message: message.trim(),
        website,
      });
      setState('sent');
      setName('');
      setEmail('');
      setMessage('');
    } catch {
      setState('failed');
    }
  }

  const inputClass =
    'min-h-12 w-full min-w-0 max-w-full rounded-xl border border-border bg-bg/50 px-4 py-3 text-text placeholder:text-faint transition-colors duration-200 hover:border-border-strong focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40';
  const labelClass =
    'mb-2 block font-mono text-xs font-semibold uppercase tracking-[0.16em] text-muted';

  return (
    <form onSubmit={submit} noValidate className="min-w-0 max-w-full space-y-5">
      <div>
        <label htmlFor="contact-name" className={labelClass}>
          {t.formName}
        </label>
        <input
          id="contact-name"
          ref={nameRef}
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="name"
          className={inputClass}
          aria-invalid={Boolean(errors.name)}
        />
        {errors.name && <p className="mt-1 text-sm font-medium text-red-300">{errors.name}</p>}
      </div>
      <div>
        <label htmlFor="contact-email" className={labelClass}>
          {t.formEmail}
        </label>
        <input
          id="contact-email"
          ref={emailRef}
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          className={inputClass}
          aria-invalid={Boolean(errors.email)}
        />
        {errors.email && <p className="mt-1 text-sm font-medium text-red-300">{errors.email}</p>}
      </div>
      <div>
        <label htmlFor="contact-message" className={labelClass}>
          {t.formMessage}
        </label>
        <textarea
          id="contact-message"
          ref={messageRef}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={5}
          className={inputClass}
          aria-invalid={Boolean(errors.message)}
        />
        {errors.message && (
          <p className="mt-1 text-sm font-medium text-red-300">{errors.message}</p>
        )}
      </div>
      {/* Honeypot: hidden from people, filled by spam bots. */}
      <div className="hidden" aria-hidden="true">
        <label>
          Website
          <input
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
        </label>
      </div>
      <button
        type="submit"
        disabled={state === 'sending'}
        className="inline-flex min-h-12 max-w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-accent px-6 text-center sm:px-7 font-semibold text-accent-ink transition-colors duration-200 hover:bg-accent-strong disabled:cursor-wait disabled:opacity-60"
      >
        {state === 'sending' ? t.formSending : t.formSend}
      </button>
      {state === 'sent' && (
        <p
          role="status"
          className="break-words rounded-xl border border-emerald-400/40 bg-emerald-400/10 p-4 text-emerald-200"
        >
          {t.formSuccess}
        </p>
      )}
      {state === 'failed' && (
        <p
          role="alert"
          className="break-words rounded-xl border border-red-400/40 bg-red-400/10 p-4 text-red-200"
        >
          {t.formError}
        </p>
      )}
    </form>
  );
}
